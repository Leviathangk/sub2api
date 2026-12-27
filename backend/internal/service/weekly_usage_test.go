package service

import (
	"context"
	"regexp"
	"testing"
	"time"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/stretchr/testify/require"
)

func TestSettleWeeklyUsage(t *testing.T) {
	db, mock, err := sqlmock.New()
	require.NoError(t, err)
	defer db.Close()
	svc := &CostLedgerService{db: db}

	reset := "2026-12-16T13:40:36+08:00"
	start, err := time.Parse(time.RFC3339, reset)
	require.NoError(t, err)
	start = start.Add(-7 * 24 * time.Hour).UTC()
	end := start.Add(7 * 24 * time.Hour)

	mock.ExpectQuery(regexp.QuoteMeta("SELECT a.id, a.platform, a.name")).WillReturnRows(
		sqlmock.NewRows([]string{"id", "platform", "name", "plan", "percent", "reset_at", "updated_at"}).
			AddRow("12", "openai", "codex-pro", "prolite", "100", reset, ""),
	)
	mock.ExpectQuery(regexp.QuoteMeta("SELECT coalesce(sum(total_cost),0), count(*)")).
		WithArgs(int64(12), start, end).
		WillReturnRows(sqlmock.NewRows([]string{"usage", "requests"}).AddRow(1124.42, 3738))
	mock.ExpectExec(regexp.QuoteMeta("INSERT INTO account_weekly_usage")).
		WithArgs(int64(12), "openai", "prolite", "codex-pro", start, end, 1124.42, int64(3738), "codex_7d_reset_at").
		WillReturnResult(sqlmock.NewResult(1, 1))

	settled, err := svc.SettleWeeklyUsage(context.Background())
	require.NoError(t, err)
	require.Equal(t, 1, settled)
	require.NoError(t, mock.ExpectationsWereMet())
}

func TestListWeeklyUsageFilters(t *testing.T) {
	db, mock, err := sqlmock.New()
	require.NoError(t, err)
	defer db.Close()
	svc := &CostLedgerService{db: db}

	now := time.Now().UTC()
	mock.ExpectQuery(regexp.QuoteMeta("FROM account_weekly_usage WHERE 1=1 AND lower(platform)=lower($1) AND lower(plan_type)=lower($2)")).
		WithArgs("openai", "plus").
		WillReturnRows(sqlmock.NewRows([]string{"account_id", "platform", "plan_type", "account_name", "week_start", "week_end", "usage_amount", "requests", "source", "created_at"}).
			AddRow(int64(6), "openai", "plus", "codex-plus", now.Add(-7*24*time.Hour), now, 66.68, 1966, "codex_7d_reset_at", now))

	rows, err := svc.ListWeeklyUsage(context.Background(), WeeklyUsageFilter{Platform: "openai", PlanType: "plus"})
	require.NoError(t, err)
	require.Len(t, rows, 1)
	require.Equal(t, int64(6), rows[0].AccountID)
	require.Equal(t, "plus", rows[0].PlanType)
	require.InDelta(t, 66.68, rows[0].UsageAmount, 0.001)
	require.NoError(t, mock.ExpectationsWereMet())
}
