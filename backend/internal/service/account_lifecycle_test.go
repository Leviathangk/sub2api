package service

import (
	"context"
	"errors"
	"fmt"
	"github.com/Wei-Shaw/sub2api/internal/pkg/adminaccess"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/stretchr/testify/require"
)

type lifecycleStub struct {
	AccountRepository
	keys []string
	ids  []int64
}

type lifecycleCacheStub struct {
	SchedulerCache
	cached   *Account
	cacheErr error
}

func (s *lifecycleStub) RecordAccount401(_ context.Context, id int64, key string) error {
	s.ids = append(s.ids, id)
	s.keys = append(s.keys, key)
	return nil
}
func (s *lifecycleStub) GetByID(_ context.Context, id int64) (*Account, error) {
	return &Account{ID: id, Status: "disabled"}, nil
}
func (s *lifecycleCacheStub) SetAccount(_ context.Context, a *Account) error {
	s.cached = a
	return s.cacheErr
}
func TestLifecycleCountOnce(t *testing.T) {
	stub := new(lifecycleStub)
	s := RateLimitService{accountRepo: stub}
	parent := int64(9)
	a := &Account{ID: 10, ParentAccountID: &parent}
	headers := http.Header{"X-Request-Id": {"abc"}}
	ctx := s.record401(context.Background(), a, headers)
	s.record401(ctx, a, headers)
	s.record401(context.Background(), a, headers)
	s.record401(context.Background(), a, nil)
	require.Equal(t, []int64{9, 9, 9}, stub.ids)
	require.Equal(t, stub.keys[0], stub.keys[1])
	require.NotEqual(t, "abc", stub.keys[0])
	require.Empty(t, stub.keys[2])
}
func TestLifecycleSnapshot(t *testing.T) {
	db, m, err := sqlmock.New()
	require.NoError(t, err)
	defer db.Close()
	now := time.Now()
	cost := 10.0
	m.ExpectQuery("WITH identities AS").WillReturnRows(sqlmock.NewRows([]string{"email", "id", "deleted", "ambiguous", "status", "sched", "expired", "version", "invalidated", "reason", "401", "502", "cyber", "recoveries", "last", "workflow"}).AddRow("a@test.example", 7, false, false, "disabled", false, false, 1, now, "blocked", 3, 2, 1, 1, now, `{"incident_id":12,"handling":"offboarded","group_ids":[2]}`))
	rows := []AccountPaybackRow{{AccountEmail: "a@test.example", ActualCNY: 15, CostCNY: &cost, CostEntryCount: 1, PricedEntryCount: 1}, {AccountEmail: "b@test.example"}}
	require.NoError(t, loadLifecycles(context.Background(), db, rows))
	require.Nil(t, rows[1].Lifecycle)
	require.Equal(t, "profitable", rows[0].PaybackStatus)
	require.Equal(t, 5.0, *rows[0].ProfitCNY)
	l := rows[0].Lifecycle
	require.NotNil(t, l.Invalidated)
	require.Equal(t, "offboarded", l.Handling)
	require.Equal(t, int64(12), l.IncidentID)
	require.Equal(t, []int64{7, 3, 2, 1, 1}, []int64{l.ID, l.Error401, l.Refresh502, l.Cyber, l.Recovery})
	require.NoError(t, m.ExpectationsWereMet())
}
func (s *lifecycleCacheStub) GetAccount(_ context.Context, _ int64) (*Account, error) {
	return s.cached, nil
}

func expectWorkflowLock(m sqlmock.Sqlmock) {
	ok := sqlmock.NewResult(0, 1)
	m.ExpectBegin()
	m.ExpectQuery("SELECT id FROM accounts .* FOR UPDATE").WithArgs(7).WillReturnRows(sqlmock.NewRows([]string{"id"}).AddRow(7))
	m.ExpectExec("SELECT group_id FROM account_groups").WithArgs(7).WillReturnResult(ok)
	m.ExpectExec("INSERT INTO account_lifecycle").WithArgs(7).WillReturnResult(ok)
	m.ExpectExec("SELECT account_id FROM account_lifecycle").WithArgs(7).WillReturnResult(ok)
}
func TestLifecycleChange(t *testing.T) {
	if paybackPreview {
		t.Skip("preview is read-only")
	}
	for _, mode := range []string{"invalidate", "pending-ordinary", "legacy-manual", "pending-cleared", "pending-schedulable", "pending-cache", "undo", "release", "retry", "recheck", "stale", "ambiguous", "already-recovered", "outbox-failed", "cache-pending"} {
		t.Run(mode, func(t *testing.T) {
			db, m, err := sqlmock.New()
			require.NoError(t, err)
			defer db.Close()
			cache := new(lifecycleCacheStub)
			s := NewCostLedgerService(db, new(lifecycleStub), cache, nil, nil, nil)
			version := int64(4)
			sched := false
			in := LifecycleChange{BindingVersion: strings.Repeat("a", 32), Email: "a@test.example", Status: "error", Action: "invalidate", Reason: "revoked", Revision: &version, Schedulable: &sched}
			handling := "pending"
			fault := "revoked"
			proxy := "3"
			var prior any = int64(3)
			switch mode {
			case "pending-ordinary":
				fault = "401"
			case "legacy-manual":
				handling = "manual"
			case "pending-cleared":
				in.Status = "active"
			case "pending-schedulable":
				sched = true
			case "undo", "release":
				in.Action = mode
				in.Status = "disabled"
				in.Reason = ""
				handling = "offboarded"
				if mode == "undo" {
					proxy = "null"
					prior = nil
				}
			case "retry":
				in.Action = mode
				in.Reason = ""
				handling, fault = "recovering", "401"
			case "recheck":
				in.Action = mode
				in.Reason = ""
			case "already-recovered":
				handling = "active"
			}
			expectWorkflowLock(m)
			rows := sqlmock.NewRows([]string{"workflow"})
			if mode != "stale" && mode != "ambiguous" {
				rows.AddRow(fmt.Sprintf(`{"incident_id":18,"fault_code":"%s","handling":"%s","proxy_id":%s,"group_ids":[2],"cache_pending":%t}`, fault, handling, proxy, mode == "recheck" || mode == "pending-cache"))
			}
			m.ExpectQuery("SELECT to_json.*w.binding_version=.*NOT EXISTS").WithArgs(7, in.Email, in.Status, sched, version, in.BindingVersion).WillReturnRows(rows)
			conflict := mode == "stale" || mode == "ambiguous" || mode == "already-recovered" || mode == "legacy-manual" || strings.HasPrefix(mode, "pending-")
			ok := sqlmock.NewResult(0, 1)
			fail := errors.New("outbox")
			rev := version
			if conflict {
				m.ExpectRollback()
			} else {
				if mode != "recheck" {
					rev++
					m.ExpectQuery("UPDATE account_lifecycle SET revision").WithArgs(7, in.Action, in.Reason, version).WillReturnRows(sqlmock.NewRows([]string{"incident"}).AddRow(18))
					m.ExpectExec("INSERT INTO account_lifecycle_actions").WithArgs(7, 18, rev, in.Action, 4, in.Reason, prior, nil, "{2}").WillReturnResult(ok)
					if in.Action == "invalidate" || in.Action == "undo" {
						m.ExpectExec("INSERT INTO account_lifecycle_events").WithArgs(7, in.Action, "manual:5", 4, in.Reason).WillReturnResult(ok)
					}
					if in.Action == "invalidate" || in.Action == "release" {
						m.ExpectExec("UPDATE accounts SET status='disabled',schedulable=false,proxy_id=NULL,proxy_fallback_origin_id=NULL").WithArgs(7).WillReturnResult(ok)
					}

				}
				out := m.ExpectExec("INSERT INTO scheduler_outbox").WithArgs("account_changed", 7, rev)
				if mode == "outbox-failed" {
					out.WillReturnError(fail)
					m.ExpectRollback()
				} else {
					out.WillReturnResult(ok)
					m.ExpectCommit()
					if mode == "cache-pending" {
						cache.cacheErr = errors.New("cache")
					} else {
						m.ExpectExec("UPDATE account_lifecycle SET cache_pending=false").WithArgs(7, rev).WillReturnResult(ok)
					}
				}
			}
			result, err := s.ChangeLifecycle(context.Background(), 7, 4, in)
			switch {
			case conflict:
				require.ErrorIs(t, err, ErrLifecycleConflict)
				require.Nil(t, cache.cached)
			case mode == "outbox-failed":
				require.ErrorIs(t, err, fail)
				require.Nil(t, cache.cached)
			default:
				require.NoError(t, err)
				require.Equal(t, mode == "cache-pending", result.CachePending)
				require.Equal(t, in.Action == "invalidate" || in.Action == "release", result.Released == 1)
				require.False(t, cache.cached.Schedulable)
			}
			require.NoError(t, m.ExpectationsWereMet())
		})
	}
}
func TestLifecycleValidation(t *testing.T) {
	var s CostLedgerService
	rev := int64(0)
	sched := false
	in := LifecycleChange{BindingVersion: strings.Repeat("v", 32), Status: "error", Action: "invalidate", Email: "a@test.example", Revision: &rev, Schedulable: &sched}
	for _, reason := range []string{"", "unlisted", "retired", "blocked", "other"} {
		in.Reason = reason
		_, err := s.ChangeLifecycle(context.Background(), 1, 2, in)
		require.ErrorIs(t, err, ErrLifecycleInvalid)
	}
	in.Reason = "revoked"
	_, err := s.ChangeLifecycle(context.Background(), 1, 0, in)
	require.ErrorIs(t, err, ErrLifecycleInvalid)
	if paybackPreview {
		_, err = s.ChangeLifecycle(context.Background(), 1, 2, in)
		require.ErrorIs(t, err, ErrLifecycleInvalid)
	}
	require.True(t, Workflow{Handling: "pending", FaultCode: "revoked"}.allows("invalidate"))
	require.False(t, Workflow{Handling: "pending", FaultCode: "401"}.allows("invalidate"))
	require.False(t, Workflow{Handling: "pending", FaultCode: "revoked"}.allows("retry"))
	require.False(t, Workflow{Handling: "active"}.allows("propose"))
	in.Action = "propose"
	require.False(t, in.valid())
	for _, handling := range []string{"manual", "paused", "retry", "recovering", "offboarded", "relisting"} {
		require.False(t, Workflow{Handling: handling}.allows("invalidate"))
	}
	require.False(t, Workflow{Handling: "active"}.allows("invalidate"))
	require.False(t, Workflow{Handling: "offboarded", ProxyID: &rev}.allows("undo"))
	require.False(t, Workflow{Handling: "pending", FaultCode: "revoked", CachePending: true}.allows("invalidate"))
	in.Action = "relist"
	in.Reason = ""
	require.False(t, in.valid())
	in.BindingVersion = ""
	in.Action = "retry"
	require.False(t, in.valid())
}
func TestLifecycleLimitedReport(t *testing.T) {
	if paybackPreview {
		t.Skip("preview is read-only")
	}
	for _, scope := range []int64{2, 3} {
		db, m, err := sqlmock.New()
		require.NoError(t, err)
		s := &CostLedgerService{db: db}
		rev := int64(4)
		request := MissingLoginReport{IncidentID: 8, Revision: &rev, Outcome: "missing_login"}
		require.ErrorIs(t, s.ReportMissingLogin(context.Background(), 7, request), ErrLifecycleInvalid)
		principal := &adminaccess.Principal{CreatorID: 4, Policy: adminaccess.Policy{Rules: []adminaccess.Rule{{AccountTypes: []string{"oauth"}, Platforms: []string{"openai"}, GroupIDs: []int64{scope}, Permissions: []string{"accounts.read", "accounts.refresh", "accounts.recover"}}}}}
		ctx := adminaccess.WithPrincipal(context.Background(), principal)
		expectWorkflowLock(m)
		m.ExpectQuery("SELECT w.group_ids").WithArgs(7, 8, 4).WillReturnRows(sqlmock.NewRows([]string{"groups"}).AddRow("{2}"))
		if scope == 2 {
			m.ExpectExec("UPDATE account_lifecycle SET outcome='missing_login'").WithArgs(7).WillReturnResult(sqlmock.NewResult(0, 1))
			m.ExpectExec("INSERT INTO account_lifecycle_actions").WithArgs(7, 8, 5, 4, "{2}").WillReturnResult(sqlmock.NewResult(0, 1))
			m.ExpectCommit()
			require.NoError(t, s.ReportMissingLogin(ctx, 7, request))
		} else {
			m.ExpectRollback()
			require.ErrorIs(t, s.ReportMissingLogin(ctx, 7, request), ErrLifecycleInvalid)
		}
		require.NoError(t, m.ExpectationsWereMet())
		db.Close()
	}
}
