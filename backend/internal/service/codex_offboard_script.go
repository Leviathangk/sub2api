package service

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"errors"
	"slices"
	"time"

	"github.com/Wei-Shaw/sub2api/internal/pkg/adminaccess"
)

var ErrOffboardPermission = errors.New("仅限已授权的全功能管理密钥")

// 只返回可确认的主号，不公开邮箱、登录资料、代理认证、上游正文或其他账号的账目。
type CodexOffboardItem struct {
	ID            int64   `json:"account_id"`
	Incident      int64   `json:"incident_id"`
	Revision      int64   `json:"revision"`
	ProxyID       *int64  `json:"proxy_id"`
	Reason        string  `json:"reason"`
	FirstPurchase string  `json:"first_purchase"`
	Cost          *string `json:"cost_cny"`
	Billed        string  `json:"billed_cny"`
	Snapshot      string  `json:"snapshot"`
}

type offboardCandidate struct {
	CodexOffboardItem
	email, binding, rowVersion, ledgerVersion string
}

// 仅复用现有全功能管理 Key，不为此接口向权限目录添加新动作。
// 用户会话走原管理页；旧的无作用域管理 Key、报表和恢复 Key 均不可用。
func offboardPrincipal(ctx context.Context) *adminaccess.Principal {
	p := adminaccess.FromContext(ctx)
	if p == nil || !p.Policy.FullAccess || p.CreatorID <= 0 || p.KeyID == "" {
		return nil
	}
	return p
}

// 预览是只读查询。按邮箱分别合并全历史采购与实际计费；缺任一价格不估毛利。
const codexOffboardSQL = `WITH identities AS (
    SELECT id,` + lifecycleEmailSQL + ` AS email,deleted_at,parent_account_id FROM accounts
), candidates AS (
    SELECT a.id, i.email, w.incident_id,w.revision,w.proxy_id,w.binding_version,
           concat_ws(':',a.xmin::text,ag.xmin::text,g.xmin::text) AS row_version
    FROM tokenpool_account_workflow w JOIN accounts a ON a.id=w.account_id
    JOIN identities i ON i.id=a.id JOIN account_groups ag ON ag.account_id=a.id AND ag.group_id=2
    JOIN groups g ON g.id=ag.group_id AND g.name='Codex-Pro' AND g.platform='openai' AND g.deleted_at IS NULL
    WHERE ($1::bigint=0 OR a.id=$1) AND w.group_ids=ARRAY[2]::bigint[] AND w.incident_id>0
      AND w.handling='pending' AND w.fault_code='revoked' AND NOT w.has_shadows AND NOT w.cache_pending
      AND a.platform='openai' AND a.type='oauth' AND a.credentials->>'plan_type'='plus'
      AND a.deleted_at IS NULL AND a.parent_account_id IS NULL AND a.status='error' AND NOT a.schedulable
      AND a.error_message ~* '^Token revoked \(401\)(:|$)' AND i.email IS NOT NULL
      AND NOT EXISTS(SELECT 1 FROM identities x WHERE x.id<>a.id AND x.email=i.email AND x.deleted_at IS NULL AND x.parent_account_id IS NULL)
) SELECT c.id,c.incident_id,c.revision,c.proxy_id,c.email,c.binding_version,c.row_version,
    coalesce(p.first_purchase,'') AS first_purchase,p.cost,coalesce(u.billed,'0') AS billed,coalesce(p.ledger_version,'') AS ledger_version
FROM candidates c CROSS JOIN LATERAL (
    SELECT CASE WHEN count(purchased_at)=count(*) THEN to_char(min(purchased_at) AT TIME ZONE 'Asia/Shanghai','YYYY-MM-DD') END AS first_purchase,
           CASE WHEN bool_and(coalesce(purchase_price_cny,0)>0) THEN sum(purchase_price_cny)::text END AS cost,
           string_agg(id::text||':'||xmin::text,',' ORDER BY id) AS ledger_version
    FROM account_cost_ledger WHERE account_email=c.email
) p CROSS JOIN LATERAL (
    SELECT sum(l.actual_cost)::text AS billed FROM usage_logs l JOIN identities x ON x.id=l.account_id
    WHERE x.email=c.email AND l.actual_cost>0
) u ORDER BY c.id`

func codexOffboardCandidates(ctx context.Context, q costLedgerQuerier, id int64) ([]offboardCandidate, error) {
	rows, err := q.QueryContext(ctx, codexOffboardSQL, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var result []offboardCandidate
	for rows.Next() {
		var r offboardCandidate
		if err = rows.Scan(&r.ID, &r.Incident, &r.Revision, &r.ProxyID, &r.email, &r.binding, &r.rowVersion, &r.FirstPurchase, &r.Cost, &r.Billed, &r.ledgerVersion); err != nil {
			return nil, err
		}
		r.Reason = "revoked"
		result = append(result, r)
	}
	return result, rows.Err()
}

func newOffboardSecret() []byte { key := make([]byte, 32); rand.Read(key); return key }

// 进程重启即失效。有效期和账号快照绑定到同一管理 Key；摘要不能替代权限或管理员确认。
func (s *CostLedgerService) offboardStamp(p *adminaccess.Principal, r offboardCandidate, issued int64) string {
	if len(s.offboardSecret) != 32 {
		return ""
	}
	r.Snapshot = ""
	payload, err := json.Marshal([]any{"codex-offboard-v1", p.KeyID, p.CreatorID, issued, r.CodexOffboardItem, r.email, r.binding, r.rowVersion, r.ledgerVersion})
	if err != nil {
		return ""
	}
	mac := hmac.New(sha256.New, s.offboardSecret)
	mac.Write(payload)
	buf := binary.BigEndian.AppendUint64(nil, uint64(issued))
	buf = append(buf, mac.Sum(nil)[:24]...)
	return hex.EncodeToString(buf)
}
func (s *CostLedgerService) checkOffboardStamp(p *adminaccess.Principal, r offboardCandidate, stamp string, now int64) bool {
	if len(stamp) != 64 {
		return false
	}
	buf, err := hex.DecodeString(stamp)
	if err != nil {
		return false
	}
	issued := int64(binary.BigEndian.Uint64(buf))
	return issued > now-900 && issued <= now && hmac.Equal([]byte(stamp), []byte(s.offboardStamp(p, r, issued)))
}

func (s *CostLedgerService) PreviewCodexOffboarding(ctx context.Context) ([]CodexOffboardItem, error) {
	p := offboardPrincipal(ctx)
	if p == nil || paybackPreview {
		return nil, ErrOffboardPermission
	}
	rows, err := codexOffboardCandidates(ctx, s.db, 0)
	if err != nil {
		return nil, err
	}
	result := make([]CodexOffboardItem, 0, len(rows))
	issued := time.Now().Unix()
	for _, row := range rows {
		row.Snapshot = s.offboardStamp(p, row, issued)
		if row.Snapshot == "" {
			return nil, ErrOffboardPermission
		}
		result = append(result, row.CodexOffboardItem)
	}
	return result, nil
}

func (s *CostLedgerService) ConfirmCodexOffboarding(ctx context.Context, id int64, stamp string) (LifecycleResult, error) {
	var zero LifecycleResult
	p := offboardPrincipal(ctx)
	if p == nil || paybackPreview {
		return zero, ErrOffboardPermission
	}
	if id <= 0 || len(stamp) != 64 {
		return zero, ErrLifecycleInvalid
	}
	tx, err := s.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return zero, err
	}
	defer tx.Rollback()
	// 在取得通用工作流锁前，先限定可接触的账号；不接受客户端提供邮箱或分组。
	var locked int64
	err = tx.QueryRowContext(ctx, `SELECT a.id FROM accounts a JOIN account_groups ag ON ag.account_id=a.id
        JOIN groups g ON g.id=ag.group_id WHERE a.id=$1 AND ag.group_id=2 AND g.name='Codex-Pro'
        AND g.platform='openai' AND g.deleted_at IS NULL AND a.platform='openai' AND a.type='oauth'
        AND a.credentials->>'plan_type'='plus' AND a.deleted_at IS NULL AND a.parent_account_id IS NULL
        AND a.status='error' AND NOT a.schedulable AND NOT EXISTS (SELECT 1 FROM account_groups x WHERE x.account_id=a.id AND x.group_id<>2)
        FOR UPDATE OF a FOR SHARE OF g`, id).Scan(&locked)
	if errors.Is(err, sql.ErrNoRows) {
		return zero, ErrLifecycleConflict
	}
	if err != nil {
		return zero, err
	}
	if err = lockWorkflow(ctx, tx, id); err != nil {
		return zero, err
	}
	rows, err := codexOffboardCandidates(ctx, tx, id)
	if err != nil {
		return zero, err
	}
	if len(rows) != 1 || rows[0].ID != id || !s.checkOffboardStamp(p, rows[0], stamp, time.Now().Unix()) {
		return zero, ErrLifecycleConflict
	}
	row := rows[0]
	sched := false
	in := LifecycleChange{Action: "invalidate", Reason: "revoked", Email: row.email, BindingVersion: row.binding, Revision: &row.Revision, Status: "error", Schedulable: &sched}
	if !in.valid() {
		return zero, ErrLifecycleConflict
	}
	w, err := readWorkflow(ctx, tx, id, in)
	if err != nil {
		return zero, err
	}
	if !slices.Equal(w.GroupIDs, []int64{2}) || w.IncidentID != row.Incident || w.HasShadows {
		return zero, ErrLifecycleConflict
	}
	return s.commitLifecycle(ctx, tx, id, p.CreatorID, in, w)
}
