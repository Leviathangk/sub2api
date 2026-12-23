package service

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"time"
)

type account401Recorder interface {
	RecordAccount401(context.Context, int64, string) error
}
type recorded401 struct{}

// OpenAI 快路径可能提前返回，也可能继续走共用处理器；同一响应只记一次。
func (s *RateLimitService) record401(ctx context.Context, a *Account, headers http.Header, body ...[]byte) context.Context {
	if ctx == nil {
		ctx = context.Background()
	}
	if s == nil || a == nil || a.ID <= 0 || ctx.Value(recorded401{}) != nil {
		return ctx
	}
	recorder, ok := s.accountRepo.(account401Recorder)
	if !ok {
		return ctx
	}
	id := a.ID
	if a.IsShadow() {
		id = *a.ParentAccountID
	}
	key := ""
	if headers != nil {
		if upstream := strings.TrimSpace(headers.Get("X-Request-Id")); upstream != "" {
			key = fmt.Sprintf("upstream:%x", sha256.Sum256([]byte(upstream)))
		}
	}
	if key == "" && len(body) > 0 {
		key = fmt.Sprintf("body:%x", sha256.Sum256(body[0]))
	}
	if key == "" {
		key = fmt.Sprintf("event:%d", time.Now().UTC().UnixNano())
	}
	bounded, cancel := context.WithTimeout(context.WithoutCancel(ctx), time.Second)
	defer cancel()
	if err := recorder.RecordAccount401(bounded, id, key); err != nil {
		slog.Warn("account_401_record_failed", "account_id", id)
		return ctx
	}
	return context.WithValue(ctx, recorded401{}, true)
}

type AccountLifecycle struct {
	ID          int64      `json:"account_id"`
	Revision    int64      `json:"revision"`
	Deleted     bool       `json:"deleted"`
	Ambiguous   bool       `json:"ambiguous"`
	Error401    int64      `json:"error_401_count"`
	Refresh502  int64      `json:"refresh_502_count"`
	Cyber       int64      `json:"cyber_count"`
	Recovery    int64      `json:"recovery_count"`
	LastError   *time.Time `json:"last_error_at"`
	Invalidated *time.Time `json:"invalidated_at"`
	Reason      string     `json:"invalid_reason"`
	Expired     bool       `json:"expired"`
}

const lifecycleEmailSQL = `lower(coalesce(nullif(trim(credentials->>'email'),''),nullif(trim(extra->>'email'),''),nullif(trim(extra->>'email_address'),'')))`

// 只返回最新在用实体的状态；同邮箱存在多条在用记录时，不允许通过汇总页写入。
func loadLifecycles(ctx context.Context, db *sql.DB, accounts []AccountPaybackRow) error {
	if len(accounts) == 0 {
		return nil
	}
	if err := syncLifecycleSourceEvents(ctx, db); err != nil {
		return err
	}
	rows, err := db.QueryContext(ctx, `WITH identities AS (
        SELECT id,`+lifecycleEmailSQL+` AS email,deleted_at,status,schedulable,expires_at
        FROM accounts WHERE parent_account_id IS NULL
    ), targets AS (
        SELECT DISTINCT ON(email) *,count(*) FILTER(WHERE deleted_at IS NULL) OVER(PARTITION BY email) AS live
        FROM identities WHERE email IS NOT NULL ORDER BY email,(deleted_at IS NULL) DESC,id DESC
    ), totals AS (
        SELECT account_id,count(*) FILTER(WHERE kind='401') AS auth,count(*) FILTER(WHERE kind='refresh_502') AS refresh,
        count(*) FILTER(WHERE kind='cyber') AS cyber,count(*) FILTER(WHERE kind='recovery') AS recovered,
        max(occurred_at) FILTER(WHERE kind IN ('401','refresh_502','cyber')) AS last_error
        FROM account_lifecycle_events GROUP BY account_id
    ) SELECT t.email,t.id,t.deleted_at IS NOT NULL,t.live>1,t.status,t.schedulable,coalesce(t.expires_at<=now(),false),
        coalesce(l.revision,0),l.invalidated_at,coalesce(l.invalid_reason,''),coalesce(e.auth,0),coalesce(e.refresh,0),
        coalesce(e.cyber,0),coalesce(e.recovered,0),e.last_error
        FROM targets t LEFT JOIN account_lifecycle l ON l.account_id=t.id LEFT JOIN totals e ON e.account_id=t.id`)
	if err != nil {
		return err
	}
	defer rows.Close()
	byEmail := make(map[string]*AccountPaybackRow, len(accounts))
	for i := range accounts {
		byEmail[accounts[i].AccountEmail] = &accounts[i]
	}
	for rows.Next() {
		var email, status string
		var sched bool
		var l AccountLifecycle
		if err := rows.Scan(&email, &l.ID, &l.Deleted, &l.Ambiguous, &status, &sched, &l.Expired, &l.Revision, &l.Invalidated, &l.Reason, &l.Error401, &l.Refresh502, &l.Cyber, &l.Recovery, &l.LastError); err != nil {
			return err
		}
		if a := byEmail[email]; a != nil {
			a.Lifecycle = &l
			if !l.Deleted {
				a.AccountStatus = status
				a.Schedulable = sched
			}
			finishAccountPayback(a)
		}
	}
	return rows.Err()
}

// syncLifecycleSourceEvents 将可追溯的日志行幂等落入长期事件表，避免日志清理后计数倒退。
func syncLifecycleSourceEvents(ctx context.Context, db *sql.DB) error {
	queries := []string{
		`INSERT INTO account_lifecycle_events(account_id,kind,occurred_at,source_key)
		 SELECT a.id,'refresh_502',l.created_at,'audit:'||l.id FROM audit_logs l
		 JOIN accounts a ON a.id::text=split_part(l.path,'/',6) AND a.type='oauth'
		 WHERE l.method='POST' AND l.status_code=502 AND l.path ~ '^/api/v1/admin/accounts/[0-9]+/refresh$'
		 ON CONFLICT DO NOTHING`,
		`INSERT INTO account_lifecycle_events(account_id,kind,occurred_at,source_key)
		 SELECT account_id,'cyber',created_at,'ops:'||id FROM ops_error_logs
		 WHERE error_type='cyber_policy' AND account_id>0 ON CONFLICT DO NOTHING`,
		`INSERT INTO account_lifecycle_events(account_id,kind,occurred_at,source_key)
		 SELECT account_id,'401',created_at,'system:'||id FROM ops_system_logs
		 WHERE account_id>0 AND (message LIKE '%account_disabled_auth_error%' OR concat(message,extra::text) ~* '(\\m401\\M|token revoked)')
		 ON CONFLICT DO NOTHING`,
	}
	for _, query := range queries {
		if _, err := db.ExecContext(ctx, query); err != nil {
			return err
		}
	}
	return nil
}

type LifecycleChange struct {
	Email       string `json:"email" binding:"required,max=320"`
	Action      string `json:"action" binding:"required,oneof=invalidate undo"`
	Reason      string `json:"reason" binding:"omitempty,oneof=revoked blocked retired other"`
	Revision    *int64 `json:"revision" binding:"required,gte=0"`
	Status      string `json:"status" binding:"required"`
	Schedulable *bool  `json:"schedulable" binding:"required"`
}

var ErrLifecycleConflict = errors.New("账号已变更或不唯一，请刷新后核对")
var ErrLifecycleInvalid = errors.New("无效的生命周期操作或原因")

// 锁账号后再读取版本；撤销只移除标记，绝不恢复 active 或 schedulable。
func (s *CostLedgerService) ChangeLifecycle(ctx context.Context, id, actor int64, in LifecycleChange) (bool, error) {
	invalid := in.Action == "invalidate"
	validReason := in.Reason == "revoked" || in.Reason == "blocked" || in.Reason == "retired" || in.Reason == "other"
	if paybackPreview || id <= 0 || actor <= 0 || in.Email == "" || in.Revision == nil || in.Schedulable == nil ||
		(invalid && !validReason) || (!invalid && (in.Action != "undo" || in.Reason != "")) {
		return false, ErrLifecycleInvalid
	}
	tx, err := s.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return false, err
	}
	defer tx.Rollback()
	var locked int64
	err = tx.QueryRowContext(ctx, `SELECT id FROM accounts WHERE id=$1 AND deleted_at IS NULL AND parent_account_id IS NULL AND `+lifecycleEmailSQL+`=$2 AND status=$3 AND schedulable=$4 FOR UPDATE`, id, in.Email, in.Status, *in.Schedulable).Scan(&locked)
	if errors.Is(err, sql.ErrNoRows) {
		return false, ErrLifecycleConflict
	}
	if err != nil {
		return false, err
	}
	var matches int
	if err = tx.QueryRowContext(ctx, `SELECT count(*) FROM accounts WHERE deleted_at IS NULL AND parent_account_id IS NULL AND `+lifecycleEmailSQL+`=$1`, in.Email).Scan(&matches); err != nil {
		return false, err
	}
	if matches != 1 {
		return false, ErrLifecycleConflict
	}
	if _, err = tx.ExecContext(ctx, `INSERT INTO account_lifecycle(account_id) VALUES($1) ON CONFLICT DO NOTHING`, id); err != nil {
		return false, err
	}
	result, err := tx.ExecContext(ctx, `UPDATE account_lifecycle SET revision=revision+1,
        invalidated_at=CASE WHEN $2 THEN clock_timestamp() END,invalid_reason=NULLIF($3,'')
        WHERE account_id=$1 AND revision=$4 AND (invalidated_at IS NULL)=$2`, id, invalid, in.Reason, *in.Revision)
	if err != nil {
		return false, err
	}
	n, err := result.RowsAffected()
	if err != nil {
		return false, err
	}
	if n != 1 {
		return false, ErrLifecycleConflict
	}
	if _, err = tx.ExecContext(ctx, `UPDATE accounts SET status='disabled',schedulable=false,updated_at=clock_timestamp() WHERE id=$1`, id); err != nil {
		return false, err
	}
	if _, err = tx.ExecContext(ctx, `INSERT INTO account_lifecycle_events(account_id,kind,source_key,actor_id,reason) VALUES($1,$2,$3,$4,NULLIF($5,''))`, id, in.Action, fmt.Sprintf("manual:%d", *in.Revision+1), actor, in.Reason); err != nil {
		return false, err
	}
	if _, err = tx.ExecContext(ctx, `INSERT INTO scheduler_outbox(event_type,account_id) VALUES($1,$2)`, SchedulerOutboxEventAccountChanged, id); err != nil {
		return false, err
	}
	if err = tx.Commit(); err != nil {
		return false, err
	}
	// 已提交后缓存写失败不能让客户端重放；outbox 保证后续重建。
	bounded, cancel := context.WithTimeout(context.WithoutCancel(ctx), 2*time.Second)
	defer cancel()
	a, err := s.accounts.GetByID(bounded, id)
	if err != nil || a == nil || s.cache == nil || s.cache.SetAccount(bounded, a) != nil {
		slog.Warn("lifecycle_cache_pending", "account_id", id)
		return true, nil
	}
	return false, nil
}
