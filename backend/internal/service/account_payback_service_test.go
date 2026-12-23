package service

import (
	"context"
	"testing"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/stretchr/testify/require"
)

func TestAccountPaybackBoundProxyCount(t *testing.T) {
	db, mock, err := sqlmock.New()
	require.NoError(t, err)
	defer db.Close()
	mock.ExpectQuery("SELECT id, account_email").WillReturnRows(sqlmock.NewRows([]string{"id"}))
	mock.ExpectQuery("WITH activity AS").WillReturnRows(sqlmock.NewRows([]string{"email"}))
	mock.ExpectExec("INSERT INTO account_lifecycle_events").WillReturnResult(sqlmock.NewResult(0, 0))
	mock.ExpectExec("INSERT INTO account_lifecycle_events").WillReturnResult(sqlmock.NewResult(0, 0))
	mock.ExpectExec("INSERT INTO account_lifecycle_events").WillReturnResult(sqlmock.NewResult(0, 0))
	if paybackPreview {
		mock.ExpectQuery(`SELECT CASE WHEN min\(snapshot_at\)`).
			WillReturnRows(sqlmock.NewRows([]string{"day"}).AddRow("2026-12-23"))
	} else {
		mock.ExpectQuery(`SELECT count\(DISTINCT a.proxy_id\)`).WithArgs(StatusActive).
			WillReturnRows(sqlmock.NewRows([]string{"count"}).AddRow(20))
	}
	snapshot, err := NewAccountPaybackSnapshot(context.Background(), db)
	require.NoError(t, err)
	if paybackPreview {
		require.Nil(t, snapshot.BoundProxyCount)
		require.Equal(t, "2026-12-23", snapshot.SnapshotDay)
	} else {
		require.Empty(t, snapshot.SnapshotDay)
		require.NotNil(t, snapshot.BoundProxyCount)
		require.Equal(t, 20, *snapshot.BoundProxyCount)
	}
	require.NoError(t, mock.ExpectationsWereMet())
}

func TestAccountPaybackPendingPrices(t *testing.T) {
	input, purchase, expiry, err := normalizeAccountCostInput(&AccountCostEntryInput{AccountEmail: " A@Example.test "})
	require.NoError(t, err)
	require.Equal(t, "a@example.test", input.AccountEmail)
	require.Nil(t, purchase)
	require.Nil(t, expiry)
	require.Equal(t, 0.0, *input.PurchasePriceCNY)
	for _, n := range []int{0, 1, 2} {
		r := AccountPaybackRow{CostEntryCount: n, ActualCNY: 100}
		if n > 0 {
			r.CostCNY = input.PurchasePriceCNY
		}
		if n == 2 {
			cost := 10.0
			r.CostCNY = &cost
			r.PricedEntryCount = 1
		}
		finishAccountPayback(&r)
		require.Equal(t, 100.0, r.ActualCNY)
		require.Equal(t, "missing_cost", r.PaybackStatus)
		require.False(t, r.CostComplete)
		require.Nil(t, r.ProfitCNY)
		require.Nil(t, r.PaybackMultiple)
	}
}

func TestAccountPaybackPriced(t *testing.T) {
	cost := 10.0
	r := AccountPaybackRow{CostCNY: &cost, CostEntryCount: 1, PricedEntryCount: 1, Schedulable: true, ActualCNY: 100}
	finishAccountPayback(&r)
	require.Equal(t, "profitable", r.PaybackStatus)
	require.Equal(t, 90.0, *r.ProfitCNY)
	require.Equal(t, 10.0, *r.PaybackMultiple)
	r.ActualCNY = 10
	finishAccountPayback(&r)
	require.Equal(t, "paid_back", r.PaybackStatus)
	r.ActualCNY = 5
	finishAccountPayback(&r)
	require.Equal(t, "unpaid", r.PaybackStatus)
}

func TestAccountPaybackUsesDebitedYuan(t *testing.T) {
	cost := 10.0
	r := AccountPaybackRow{OfficialUSD: 100, ActualCNY: 30, CostCNY: &cost, CostEntryCount: 1, PricedEntryCount: 1, Schedulable: true}
	finishAccountPayback(&r)
	require.Equal(t, 30.0, r.ActualCNY)
	require.Equal(t, 20.0, *r.ProfitCNY)
	require.Equal(t, 3.0, *r.PaybackMultiple)
	r.ActualCNY = 9.99
	finishAccountPayback(&r)
	require.Equal(t, "unpaid", r.PaybackStatus)
	require.Equal(t, -0.01, *r.ProfitCNY)
}
