package service

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/json"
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
func (s *RateLimitService) record401(ctx context.Context, a *Account, headers http.Header) context.Context {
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
	// 无上游请求 ID 时由数据库为本次事件分配行号；相同正文不代表同一次响应。
	bounded, cancel := context.WithTimeout(context.WithoutCancel(ctx), time.Second)
	defer cancel()
	if err := recorder.RecordAccount401(bounded, id, key); err != nil {
		slog.Warn("account_401_record_failed", "account_id", id)
		return ctx
	}
	return context.WithValue(ctx, recorded401{}, true)
}

type AccountLifecycle struct {
	*Workflow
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
        coalesce(e.cyber,0),coalesce(e.recovered,0),e.last_error,to_json(w)
        FROM targets t LEFT JOIN account_lifecycle l ON l.account_id=t.id LEFT JOIN totals e ON e.account_id=t.id
        LEFT JOIN tokenpool_account_workflow w ON w.account_id=t.id`)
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
		var raw []byte
		if err := rows.Scan(&email, &l.ID, &l.Deleted, &l.Ambiguous, &status, &sched, &l.Expired, &l.Revision, &l.Invalidated, &l.Reason, &l.Error401, &l.Refresh502, &l.Cyber, &l.Recovery, &l.LastError, &raw); err != nil {
			return err
		}
		if len(raw) > 0 && !l.Ambiguous && !l.Deleted {
			if err := json.Unmarshal(raw, &l.Workflow); err != nil {
				return err
			}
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

type LifecycleChange struct {
	BindingVersion string `json:"binding_version" binding:"required,len=32"`
	ProxyID        *int64 `json:"proxy_id" binding:"omitempty,gt=0"`
	Email          string `json:"email" binding:"required,max=320"`
	Action         string `json:"action" binding:"required,oneof=propose invalidate retry release undo relist recheck"`
	Reason         string `json:"reason" binding:"omitempty,oneof=revoked blocked retired other"`
	Revision       *int64 `json:"revision" binding:"required,gte=0"`
	Status         string `json:"status" binding:"required"`
	Schedulable    *bool  `json:"schedulable" binding:"required"`
}

var ErrLifecycleConflict = errors.New("账号已变更或不唯一，请刷新后核对")
var ErrLifecycleInvalid = errors.New("无效的生命周期操作或原因")
