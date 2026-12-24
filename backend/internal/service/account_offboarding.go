package service

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/Wei-Shaw/sub2api/internal/pkg/adminaccess"
	"github.com/lib/pq"
)

// 仅向回本页暴露固定字段；数据库视图和本机/飞书共用一套判定。
type Workflow struct {
	HasShadows     bool       `json:"has_shadows"`
	IncidentID     int64      `json:"incident_id"`
	FaultCode      string     `json:"fault_code"`
	FaultAt        *time.Time `json:"fault_at"`
	Handling       string     `json:"handling"`
	Outcome        string     `json:"outcome"`
	OutcomeAt      *time.Time `json:"outcome_at"`
	Round502Count  int64      `json:"round_502_count"`
	LastRefreshAt  *time.Time `json:"last_refresh_at"`
	ProxyID        *int64     `json:"proxy_id"`
	ProxyLabel     string     `json:"proxy_label"`
	ProxyUsed      int        `json:"proxy_used"`
	BindingVersion string     `json:"binding_version"`
	GroupIDs       []int64    `json:"group_ids"`
	CachePending   bool       `json:"cache_pending"`
}

type LifecycleResult struct {
	CachePending bool `json:"cache_pending"`
	Released     int  `json:"released"`
}

func (in LifecycleChange) valid() bool {
	if in.Email == "" || in.Status == "" || in.Revision == nil || *in.Revision < 0 || in.Schedulable == nil || len(in.BindingVersion) != 32 {
		return false
	}
	if in.ProxyID != nil && (in.Action != "relist" || *in.ProxyID <= 0) {
		return false
	}
	switch in.Action {
	case "propose", "invalidate":
		return in.Reason == "revoked" || in.Reason == "blocked" || in.Reason == "retired" || in.Reason == "other"
	case "undo", "release", "retry", "recheck":
		return in.Reason == ""
	case "relist":
		return in.ProxyID != nil && in.Reason == ""
	}
	return false
}

func (w Workflow) allows(action string) bool {
	if w.CachePending {
		return action == "recheck"
	}
	switch action {
	case "propose":
		return w.Handling == "active" || w.Handling == "paused" || w.Handling == "manual" || w.Handling == "retry" || w.Handling == "recovering"
	case "invalidate":
		return w.Handling == "pending" || w.Handling == "manual"
	case "release":
		return w.Handling == "offboarded" && w.ProxyID != nil
	case "retry":
		return w.Handling == "pending" || w.Handling == "manual" || w.Handling == "retry"
	case "undo":
		return w.Handling == "offboarded" && w.ProxyID == nil
	case "relist":
		return (w.Handling == "relisting" || w.Handling == "offboarded") && w.ProxyID == nil
	}
	return false
}

// 先锁原生主号，再锁关联与生命周期；历史采购和凭证永远不参与本接口写入。
func lockWorkflow(ctx context.Context, tx *sql.Tx, id int64) error {
	var locked int64
	err := tx.QueryRowContext(ctx, `SELECT id FROM accounts WHERE id=$1 AND deleted_at IS NULL AND parent_account_id IS NULL
        AND platform='openai' AND type='oauth' FOR UPDATE`, id).Scan(&locked)
	if errors.Is(err, sql.ErrNoRows) {
		return ErrLifecycleConflict
	}
	if err != nil {
		return err
	}
	if _, err = tx.ExecContext(ctx, `SELECT group_id FROM account_groups WHERE account_id=$1 ORDER BY group_id FOR UPDATE`, id); err != nil {
		return err
	}
	if _, err = tx.ExecContext(ctx, `INSERT INTO account_lifecycle(account_id) VALUES($1) ON CONFLICT DO NOTHING`, id); err != nil {
		return err
	}
	_, err = tx.ExecContext(ctx, `SELECT account_id FROM account_lifecycle WHERE account_id=$1 FOR UPDATE`, id)
	return err
}

func readWorkflow(ctx context.Context, q costLedgerQuerier, id int64, in LifecycleChange) (Workflow, error) {
	var w Workflow
	var raw []byte
	err := q.QueryRowContext(ctx, `SELECT to_json(w) FROM tokenpool_account_workflow w JOIN accounts a ON a.id=w.account_id
        WHERE w.account_id=$1 AND `+lifecycleEmailSQL+`=$2 AND a.status=$3 AND a.schedulable=$4
        AND w.revision=$5 AND w.binding_version=$6
        AND NOT EXISTS (SELECT 1 FROM accounts WHERE deleted_at IS NULL AND parent_account_id IS NULL AND id<>$1 AND `+lifecycleEmailSQL+`=$2)
        AND NOT EXISTS (SELECT 1 FROM accounts WHERE parent_account_id=$1 AND deleted_at IS NULL)`, id, in.Email, in.Status, *in.Schedulable, *in.Revision, in.BindingVersion).Scan(&raw)
	if errors.Is(err, sql.ErrNoRows) {
		return w, ErrLifecycleConflict
	}
	if err != nil {
		return w, err
	}
	if err = json.Unmarshal(raw, &w); err != nil {
		return w, err
	}
	// 待人工恢复可由管理员直接确认下架。已清错但尚未开调度的账号不能误下架。
	if in.Action == "invalidate" && (*in.Schedulable || (w.Handling == "manual" && in.Status != "error")) {
		return w, ErrLifecycleConflict
	}
	if !w.allows(in.Action) {
		return w, ErrLifecycleConflict
	}
	return w, nil
}

// 一次请求只提交一个经确认的账号。旧版本、换绑或分组变化返回 409，不重放批次。
func (s *CostLedgerService) ChangeLifecycle(ctx context.Context, id, actor int64, in LifecycleChange) (result LifecycleResult, err error) {
	if paybackPreview || id <= 0 || actor <= 0 || !in.valid() {
		return result, ErrLifecycleInvalid
	}
	var verify func(context.Context, *sql.Tx) error
	if in.Action == "relist" {
		// 网络检查不占用数据库锁，也不能为未授权或过期的页面请求发起探测。
		if _, err = readWorkflow(ctx, s.db, id, in); err != nil {
			return result, err
		}
		verify, err = s.verifyRelist(ctx, id, *in.ProxyID)
		if err != nil {
			return result, err
		}
		if verify == nil {
			return result, ErrLifecycleInvalid
		}
	}
	tx, err := s.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return result, err
	}
	defer tx.Rollback()
	if err = lockWorkflow(ctx, tx, id); err != nil {
		return result, err
	}
	w, err := readWorkflow(ctx, tx, id, in)
	if err != nil {
		return result, err
	}
	if verify != nil {
		if err = verify(ctx, tx); err != nil {
			return result, err
		}
	}
	revision := *in.Revision
	if in.Action != "recheck" {
		revision++
		if err = applyWorkflow(ctx, tx, id, actor, revision, in, w); err != nil {
			return result, err
		}
	}
	if _, err = tx.ExecContext(ctx, `INSERT INTO scheduler_outbox(event_type,account_id,payload) VALUES($1,$2,jsonb_build_object('workflow_revision',$3::bigint))`, SchedulerOutboxEventAccountChanged, id, revision); err != nil {
		return result, err
	}
	if err = tx.Commit(); err != nil {
		return result, err
	}
	if (in.Action == "release" || in.Action == "invalidate") && w.ProxyID != nil {
		result.Released = 1
	}
	// 事务提交后只允许复核缓存，不能将连接失败当作下架失败重做。
	bounded, cancel := context.WithTimeout(context.WithoutCancel(ctx), 3*time.Second)
	defer cancel()
	a, readErr := s.accounts.GetByID(bounded, id)
	if readErr != nil || a == nil || s.cache == nil || s.cache.SetAccount(bounded, a) != nil || !s.verifyWorkflowCache(bounded, a, revision) {
		slog.Warn("lifecycle_cache_pending", "account_id", id)
		result.CachePending = true
	}
	return result, nil
}

func (s *CostLedgerService) verifyWorkflowCache(ctx context.Context, a *Account, revision int64) bool {
	cached, err := s.cache.GetAccount(ctx, a.ID)
	if err != nil || cached == nil || cached.ID != a.ID || cached.Status != a.Status || cached.Schedulable != a.Schedulable ||
		(cached.ProxyID == nil) != (a.ProxyID == nil) || (a.ProxyID != nil && *a.ProxyID != *cached.ProxyID) {
		return false
	}
	res, err := s.db.ExecContext(ctx, `UPDATE account_lifecycle SET cache_pending=false WHERE account_id=$1 AND revision=$2`, a.ID, revision)
	if err != nil {
		return false
	}
	n, err := res.RowsAffected()
	return err == nil && n == 1
}

func applyWorkflow(ctx context.Context, tx *sql.Tx, id, actor, revision int64, in LifecycleChange, w Workflow) error {
	// 仅提请和正式下架需要原因。用操作记录保留原代理、原组和轮次；不移除组关联。
	var incident int64
	err := tx.QueryRowContext(ctx, `UPDATE account_lifecycle SET revision=revision+1,cache_pending=true,
        incident_id=CASE WHEN $2='propose' AND incident_id=0 THEN nextval('tokenpool_incident_id')
                         WHEN $2 IN ('undo','relist') OR ($2='retry' AND fault_code='') THEN 0 ELSE incident_id END,
        fault_at=CASE WHEN $2 IN ('undo','relist') THEN NULL WHEN $2='retry' AND fault_code<>'' THEN coalesce(fault_at,clock_timestamp()) ELSE fault_at END,
        fault_code=CASE WHEN $2 IN ('undo','relist') THEN '' ELSE fault_code END,
        invalidated_at=CASE WHEN $2='invalidate' THEN clock_timestamp() WHEN $2 IN ('undo','relist') THEN NULL ELSE invalidated_at END,
        invalid_reason=CASE WHEN $2='invalidate' THEN $3 WHEN $2 IN ('undo','relist') THEN NULL ELSE invalid_reason END,
        outcome=CASE WHEN $2='propose' THEN 'retired' WHEN $2='retry' AND fault_code<>'' THEN 'retry_requested'
                     WHEN $2='undo' THEN 'relisting' WHEN $2='release' THEN outcome ELSE '' END,
        outcome_at=clock_timestamp(),recovery_pending=CASE WHEN $2 IN ('invalidate','undo','relist') THEN FALSE ELSE recovery_pending END
        WHERE account_id=$1 AND revision=$4 RETURNING incident_id`, id, in.Action, in.Reason, revision-1).Scan(&incident)
	if errors.Is(err, sql.ErrNoRows) {
		return ErrLifecycleConflict
	}
	if err != nil {
		return err
	}
	if w.IncidentID != 0 {
		incident = w.IncidentID
	}
	if _, err = tx.ExecContext(ctx, `INSERT INTO account_lifecycle_actions(account_id,incident_id,revision,action,actor_id,reason,previous_proxy_id,target_proxy_id,group_ids)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`, id, incident, revision, in.Action, actor, in.Reason, w.ProxyID, in.ProxyID, pq.Array(w.GroupIDs)); err != nil {
		return err
	}
	if in.Action == "invalidate" || in.Action == "undo" || (in.Action == "relist" && w.Handling == "offboarded") {
		kind := in.Action
		if kind == "relist" {
			kind = "undo"
		}
		if _, err = tx.ExecContext(ctx, `INSERT INTO account_lifecycle_events(account_id,kind,source_key,actor_id,reason) VALUES($1,$2,$3,$4,NULLIF($5,''))`, id, kind, fmt.Sprintf("manual:%d", revision), actor, in.Reason); err != nil {
			return err
		}
	}
	switch in.Action {
	case "invalidate", "release":
		_, err = tx.ExecContext(ctx, `UPDATE accounts SET status='disabled',schedulable=false,proxy_id=NULL,proxy_fallback_origin_id=NULL,updated_at=clock_timestamp() WHERE id=$1`, id)
	case "propose":
		_, err = tx.ExecContext(ctx, `UPDATE accounts SET status=CASE WHEN status='error' THEN 'error' ELSE 'disabled' END,schedulable=false,updated_at=clock_timestamp() WHERE id=$1`, id)
	case "relist":
		_, err = tx.ExecContext(ctx, `UPDATE accounts SET proxy_id=$2,status='active',schedulable=true,error_message='',updated_at=clock_timestamp() WHERE id=$1`, id, *in.ProxyID)
	}
	return err
}

// 缺登录资料只允许授权范围内的恢复 Key 按现有轮次上报，不能据此下架或改变调度。
type MissingLoginReport struct {
	IncidentID int64  `json:"incident_id" binding:"required,gt=0"`
	Revision   *int64 `json:"revision" binding:"required,gte=0"`
	Outcome    string `json:"outcome" binding:"required,oneof=missing_login"`
}

func (s *CostLedgerService) ReportMissingLogin(ctx context.Context, id int64, in MissingLoginReport) error {
	p := adminaccess.RestrictedFromContext(ctx)
	if paybackPreview || p == nil || p.CreatorID <= 0 || id <= 0 || in.IncidentID <= 0 || in.Revision == nil || in.Outcome != "missing_login" {
		return ErrLifecycleInvalid
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err = lockWorkflow(ctx, tx, id); err != nil {
		return err
	}
	var groups pq.Int64Array
	err = tx.QueryRowContext(ctx, `SELECT w.group_ids FROM tokenpool_account_workflow w JOIN accounts a ON a.id=w.account_id
        WHERE w.account_id=$1 AND w.incident_id=$2 AND w.revision=$3 AND w.handling IN ('recovering','retry','manual')
        AND w.outcome<>'missing_login' AND NOT w.cache_pending AND a.status='error' AND NOT a.schedulable`, id, in.IncidentID, *in.Revision).Scan(&groups)
	if errors.Is(err, sql.ErrNoRows) {
		return ErrLifecycleConflict
	}
	if err != nil {
		return err
	}
	resource := adminaccess.Account{ID: id, GroupIDs: groups, Platform: PlatformOpenAI, Type: AccountTypeOAuth}
	if !p.Policy.AllowsAccount("accounts.recover", resource) || !p.Policy.AllowsAccount("accounts.read", resource) || !p.Policy.AllowsAccount("accounts.refresh", resource) {
		return ErrLifecycleInvalid
	}
	if _, err = tx.ExecContext(ctx, `UPDATE account_lifecycle SET outcome='missing_login',outcome_at=clock_timestamp(),revision=revision+1 WHERE account_id=$1`, id); err != nil {
		return err
	}
	if _, err = tx.ExecContext(ctx, `INSERT INTO account_lifecycle_actions(account_id,incident_id,revision,action,actor_id,group_ids) VALUES($1,$2,$3,'missing_login',$4,$5)`, id, in.IncidentID, *in.Revision+1, p.CreatorID, groups); err != nil {
		return err
	}
	return tx.Commit()
}
