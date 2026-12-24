package service

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/Wei-Shaw/sub2api/internal/pkg/adminaccess"
	"github.com/stretchr/testify/require"
)

func offboardTestPrincipal() *adminaccess.Principal {
	return &adminaccess.Principal{KeyID: "demo", CreatorID: 4, Policy: adminaccess.Policy{FullAccess: true}}
}

func TestOffboardPolicy(t *testing.T) {
	ctx := context.Background()
	require.Nil(t, offboardPrincipal(ctx))
	p := offboardTestPrincipal()
	ctx = adminaccess.WithPrincipal(ctx, p)
	require.NotNil(t, offboardPrincipal(ctx))
	for _, method := range []string{"GET", "POST"} {
		path := "/api/v1/admin/codex-offboarding"
		if method == "POST" {
			path += "/:id/confirm"
		}
		require.True(t, adminaccess.RouteAllowed(p.Policy, method, path))
		restricted := adminaccess.Policy{GlobalPermissions: []string{"cost_ledger.read", "cost_ledger.write"}, Rules: []adminaccess.Rule{{Permissions: []string{"accounts.read", "accounts.recover"}, AllGroups: true, AccountTypes: []string{"oauth"}}}}
		require.False(t, adminaccess.RouteAllowed(restricted, method, path))
		require.Nil(t, offboardPrincipal(adminaccess.WithPrincipal(ctx, &adminaccess.Principal{KeyID: "limited", CreatorID: 4, Policy: restricted})))
	}
	p.CreatorID = 0
	require.Nil(t, offboardPrincipal(ctx))
	p.CreatorID, p.KeyID = 4, ""
	require.Nil(t, offboardPrincipal(ctx))
}

func TestOffboardStamp(t *testing.T) {
	p := offboardTestPrincipal()
	s := &CostLedgerService{offboardSecret: newOffboardSecret()}
	r := offboardCandidate{CodexOffboardItem: CodexOffboardItem{ID: 7, Incident: 15, Revision: 9, Billed: "11.12", Reason: "revoked"}, email: "test@example.invalid", binding: "preview", rowVersion: "1", ledgerVersion: "3"}
	stamp := s.offboardStamp(p, r, 10000)
	require.Len(t, stamp, 64)
	require.True(t, s.checkOffboardStamp(p, r, stamp, 10899))
	require.False(t, s.checkOffboardStamp(p, r, stamp, 10900))
	require.False(t, s.checkOffboardStamp(p, r, stamp, 9999))
	require.False(t, s.checkOffboardStamp(p, r, "bad", 10001))
	for _, change := range []func(*offboardCandidate){func(c *offboardCandidate) { c.ID++ }, func(c *offboardCandidate) { c.Incident++ }, func(c *offboardCandidate) { c.Revision++ }, func(c *offboardCandidate) { c.binding = "new" }, func(c *offboardCandidate) { c.rowVersion = "other" }, func(c *offboardCandidate) { c.ledgerVersion = "change" }, func(c *offboardCandidate) { c.Billed = "0" }, func(c *offboardCandidate) { c.email = "other" }} {
		other := r
		change(&other)
		require.False(t, s.checkOffboardStamp(p, other, stamp, 10001))
	}
	p.KeyID = "different"
	require.False(t, s.checkOffboardStamp(p, r, stamp, 10001))
}

func TestOffboardConfirmTransaction(t *testing.T) {
	if paybackPreview {
		t.Skip("read-only preview build")
	}
	for _, mode := range []string{"success", "changed", "recovered", "cache", "outbox"} {
		t.Run(mode, func(t *testing.T) {
			db, m, err := sqlmock.New()
			require.NoError(t, err)
			defer db.Close()
			p := offboardTestPrincipal()
			ctx := adminaccess.WithPrincipal(context.Background(), p)
			cache := new(lifecycleCacheStub)
			s := NewCostLedgerService(db, new(lifecycleStub), cache, nil, nil, nil)
			binding := strings.Repeat("b", 32)
			candidate := func(version string) *sqlmock.Rows {
				return sqlmock.NewRows([]string{"id", "incident", "rev", "proxy", "email", "version", "xmin", "day", "cost", "billed", "ledger"}).AddRow(7, 18, 4, 3, "test@example.invalid", binding, version, "2026-12-03", "10.1000", "16.80", "private-ledger")
			}
			m.ExpectQuery("WITH identities AS .*w.handling='pending'.*w.fault_code='revoked'").WithArgs(0).WillReturnRows(candidate("private-version"))
			preview, err := s.PreviewCodexOffboarding(ctx)
			require.NoError(t, err)
			require.Len(t, preview, 1)
			require.Equal(t, "10.1000", *preview[0].Cost)
			raw, err := json.Marshal(preview)
			require.NoError(t, err)
			require.NotContains(t, string(raw), "example.invalid")
			require.NotContains(t, string(raw), "private-")
			require.NotContains(t, string(raw), binding)
			ok := sqlmock.NewResult(0, 1)
			m.ExpectBegin()
			m.ExpectQuery("SELECT a.id FROM accounts.*FOR UPDATE OF a FOR SHARE OF g").WithArgs(7).WillReturnRows(sqlmock.NewRows([]string{"id"}).AddRow(7))
			m.ExpectQuery("SELECT id FROM accounts .* FOR UPDATE").WithArgs(7).WillReturnRows(sqlmock.NewRows([]string{"id"}).AddRow(7))
			for _, q := range []string{"SELECT group_id FROM account_groups", "INSERT INTO account_lifecycle", "SELECT account_id FROM account_lifecycle"} {
				m.ExpectExec(q).WithArgs(7).WillReturnResult(ok)
			}
			version := "private-version"
			if mode == "changed" {
				version = "v2"
			}
			m.ExpectQuery("WITH identities AS").WithArgs(7).WillReturnRows(candidate(version))
			if mode != "changed" {
				row := sqlmock.NewRows([]string{"w"})
				if mode != "recovered" {
					row.AddRow(`{"incident_id":18,"handling":"pending","fault_code":"revoked","proxy_id":3,"group_ids":[2]}`)
				}
				m.ExpectQuery("SELECT to_json.*w.binding_version").WithArgs(7, "test@example.invalid", "error", false, 4, binding).WillReturnRows(row)
			}
			if mode == "changed" || mode == "recovered" {
				m.ExpectRollback()
			} else {
				m.ExpectQuery("UPDATE account_lifecycle SET revision").WithArgs(7, "invalidate", "revoked", 4).WillReturnRows(sqlmock.NewRows([]string{"incident"}).AddRow(18))
				m.ExpectExec("INSERT INTO account_lifecycle_actions").WithArgs(7, 18, 5, "invalidate", 4, "revoked", 3, nil, "{2}").WillReturnResult(ok)
				m.ExpectExec("INSERT INTO account_lifecycle_events").WithArgs(7, "invalidate", "manual:5", 4, "revoked").WillReturnResult(ok)
				m.ExpectExec("UPDATE accounts SET status='disabled',schedulable=false,proxy_id=NULL,proxy_fallback_origin_id=NULL").WithArgs(7).WillReturnResult(ok)
				out := m.ExpectExec("INSERT INTO scheduler_outbox").WithArgs("account_changed", 7, 5)
				if mode == "outbox" {
					out.WillReturnError(context.Canceled)
					m.ExpectRollback()
				} else {
					out.WillReturnResult(ok)
					m.ExpectCommit()
					if mode == "cache" {
						cache.cacheErr = context.DeadlineExceeded
					} else {
						m.ExpectExec("UPDATE account_lifecycle SET cache_pending=false").WithArgs(7, 5).WillReturnResult(ok)
					}
				}
			}
			result, err := s.ConfirmCodexOffboarding(ctx, 7, preview[0].Snapshot)
			switch mode {
			case "changed", "recovered":
				require.ErrorIs(t, err, ErrLifecycleConflict)
			case "outbox":
				require.ErrorIs(t, err, context.Canceled)
			default:
				require.NoError(t, err)
				require.Equal(t, 1, result.Released)
				require.Equal(t, mode == "cache", result.CachePending)
			}
			require.NoError(t, m.ExpectationsWereMet())
		})
	}
}

func TestOffboardRejectUnauthorized(t *testing.T) {
	s := new(CostLedgerService)
	_, err := s.PreviewCodexOffboarding(context.Background())
	require.ErrorIs(t, err, ErrOffboardPermission)
	ctx := adminaccess.WithPrincipal(context.Background(), offboardTestPrincipal())
	_, err = s.ConfirmCodexOffboarding(ctx, 0, "bad")
	require.Error(t, err)
	if paybackPreview {
		_, err = s.PreviewCodexOffboarding(ctx)
		require.ErrorIs(t, err, ErrOffboardPermission)
	}
}
