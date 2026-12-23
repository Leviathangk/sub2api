package service

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"testing"
	"time"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/stretchr/testify/require"
)

type lifecycleStub struct {
	AccountRepository
	SchedulerCache
	keys     []string
	ids      []int64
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
func (s *lifecycleStub) SetAccount(_ context.Context, a *Account) error {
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
	for i := 0; i < 3; i++ {
		m.ExpectExec("INSERT INTO account_lifecycle_events").WillReturnResult(sqlmock.NewResult(0, 0))
	}
	m.ExpectQuery("WITH identities AS").WillReturnRows(sqlmock.NewRows([]string{"email", "id", "deleted", "ambiguous", "status", "sched", "expired", "version", "invalidated", "reason", "401", "502", "cyber", "recoveries", "last"}).AddRow("a@test.example", 7, false, false, "disabled", false, false, 1, now, "blocked", 3, 2, 1, 1, now))
	rows := []AccountPaybackRow{{AccountEmail: "a@test.example", ActualCNY: 15, CostCNY: &cost, CostEntryCount: 1, PricedEntryCount: 1}, {AccountEmail: "b@test.example"}}
	require.NoError(t, loadLifecycles(context.Background(), db, rows))
	require.Nil(t, rows[1].Lifecycle)
	require.Equal(t, "profitable", rows[0].PaybackStatus)
	require.Equal(t, 5.0, *rows[0].ProfitCNY)
	l := rows[0].Lifecycle
	require.NotNil(t, l.Invalidated)
	require.Equal(t, []int64{7, 3, 2, 1, 1}, []int64{l.ID, l.Error401, l.Refresh502, l.Cyber, l.Recovery})
	require.NoError(t, m.ExpectationsWereMet())
}
func TestLifecycleChange(t *testing.T) {
	if paybackPreview {
		t.Skip("preview is read-only")
	}
	for _, mode := range []string{"invalidate", "undo", "stale", "ambiguous", "outbox-failed", "cache-pending"} {
		t.Run(mode, func(t *testing.T) {
			db, m, err := sqlmock.New()
			require.NoError(t, err)
			defer db.Close()
			stub := new(lifecycleStub)
			s := NewCostLedgerService(db, stub, stub)
			version := int64(0)
			sched := true
			in := LifecycleChange{Email: "a@test.example", Status: "active", Action: "invalidate", Reason: "retired", Revision: &version, Schedulable: &sched}
			if mode == "undo" {
				in.Action = "undo"
				in.Status = "disabled"
				in.Reason = ""
				version = 1
				sched = false
			}
			m.ExpectBegin()
			m.ExpectQuery("SELECT id FROM accounts .* FOR UPDATE").WithArgs(7, in.Email, in.Status, sched).WillReturnRows(sqlmock.NewRows([]string{"id"}).AddRow(7))
			matches := 1
			if mode == "ambiguous" {
				matches = 2
			}
			m.ExpectQuery("SELECT count").WithArgs(in.Email).WillReturnRows(sqlmock.NewRows([]string{"count"}).AddRow(matches))
			ok := sqlmock.NewResult(0, 1)
			if matches == 1 {
				m.ExpectExec("INSERT INTO account_lifecycle").WithArgs(7).WillReturnResult(ok)
				n := int64(1)
				if mode == "stale" {
					n = 0
				}
				m.ExpectExec("UPDATE account_lifecycle SET revision").WithArgs(7, mode != "undo", in.Reason, version).WillReturnResult(sqlmock.NewResult(0, n))
			}
			fail := errors.New("outbox")
			if mode == "stale" || mode == "ambiguous" {
				m.ExpectRollback()
			} else {
				m.ExpectExec("UPDATE accounts SET status='disabled',schedulable=false").WithArgs(7).WillReturnResult(ok)
				m.ExpectExec("INSERT INTO account_lifecycle_events").WithArgs(7, in.Action, fmt.Sprintf("manual:%d", version+1), 4, in.Reason).WillReturnResult(ok)
				out := m.ExpectExec("INSERT INTO scheduler_outbox").WithArgs("account_changed", 7)
				if mode == "outbox-failed" {
					out.WillReturnError(fail)
					m.ExpectRollback()
				} else {
					out.WillReturnResult(ok)
					m.ExpectCommit()
				}
			}
			if mode == "cache-pending" {
				stub.cacheErr = errors.New("cache")
			}
			pending, err := s.ChangeLifecycle(context.Background(), 7, 4, in)
			switch mode {
			case "stale", "ambiguous":
				require.ErrorIs(t, err, ErrLifecycleConflict)
				require.Nil(t, stub.cached)
			case "outbox-failed":
				require.ErrorIs(t, err, fail)
				require.Nil(t, stub.cached)
			default:
				require.NoError(t, err)
				require.Equal(t, mode == "cache-pending", pending)
				require.Equal(t, "disabled", stub.cached.Status)
				require.False(t, stub.cached.Schedulable)
			}
			require.NoError(t, m.ExpectationsWereMet())
		})
	}
}
func TestLifecycleValidation(t *testing.T) {
	var s CostLedgerService
	rev := int64(0)
	sched := false
	in := LifecycleChange{Action: "invalidate", Email: "a@test.example", Revision: &rev, Schedulable: &sched}
	for _, reason := range []string{"", "unlisted"} {
		in.Reason = reason
		_, err := s.ChangeLifecycle(context.Background(), 1, 2, in)
		require.ErrorIs(t, err, ErrLifecycleInvalid)
	}
	in.Reason = "retired"
	_, err := s.ChangeLifecycle(context.Background(), 1, 0, in)
	require.ErrorIs(t, err, ErrLifecycleInvalid)
	if paybackPreview {
		_, err = s.ChangeLifecycle(context.Background(), 1, 2, in)
		require.ErrorIs(t, err, ErrLifecycleInvalid)
	}
}
