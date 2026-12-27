package service

import (
	"context"
	"errors"
	"log/slog"
	"strconv"
	"strings"
	"time"
)

// WeeklyUsageRow 是 7d 周满后结算的一周实际用量（usage_logs.total_cost 累计，非官方定价上限、非 0.3x 实扣）。
type WeeklyUsageRow struct {
	AccountID   int64     `json:"account_id"`
	Platform    string    `json:"platform"`
	PlanType    string    `json:"plan_type"`
	AccountName string    `json:"account_name"`
	WeekStart   time.Time `json:"week_start"`
	WeekEnd     time.Time `json:"week_end"`
	UsageAmount float64   `json:"usage_amount"`
	Requests    int64     `json:"requests"`
	Source      string    `json:"source"`
	CreatedAt   time.Time `json:"created_at"`
}

type WeeklyUsageFilter struct {
	Platform string
	PlanType string
}

const weeklyUsageCandidatesSQL = `SELECT a.id, a.platform, a.name,
    coalesce(a.credentials->>'plan_type', a.extra->>'plan_type', ''),
    coalesce(a.extra->>'codex_7d_used_percent',''),
    coalesce(a.extra->>'codex_7d_reset_at',''),
    coalesce(a.extra->>'codex_usage_updated_at','')
FROM accounts a
WHERE a.deleted_at IS NULL AND a.parent_account_id IS NULL
  AND coalesce(nullif(a.extra->>'codex_7d_used_percent',''),'0')::numeric >= 100
ORDER BY a.id`

const weeklyUsageAggregateSQL = `SELECT coalesce(sum(total_cost),0), count(*)
FROM usage_logs WHERE account_id=$1 AND created_at >= $2 AND created_at < $3`

const weeklyUsageInsertSQL = `INSERT INTO account_weekly_usage
    (account_id, platform, plan_type, account_name, week_start, week_end, usage_amount, requests, source)
VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
ON CONFLICT (account_id, week_start) DO NOTHING`

const weeklyUsageListSQL = `SELECT account_id, platform, plan_type, account_name, week_start, week_end,
    usage_amount, requests, source, created_at
FROM account_weekly_usage WHERE 1=1`

// SettleWeeklyUsage 为所有 7d 已满、尚未结算的账号幂等写入该周实际用量。
// 周窗口以 codex_7d_reset_at 为终点反推 7 天；缺失时回退到 codex_usage_updated_at 或当前时间。
func (s *CostLedgerService) SettleWeeklyUsage(ctx context.Context) (int, error) {
	if s == nil || s.db == nil {
		return 0, errors.New("weekly usage service unavailable")
	}
	rows, err := s.db.QueryContext(ctx, weeklyUsageCandidatesSQL)
	if err != nil {
		return 0, err
	}
	defer rows.Close()

	type candidate struct {
		id, platform, plan, name, percent, resetAt, updatedAt string
	}
	var candidates []candidate
	for rows.Next() {
		var c candidate
		if err := rows.Scan(&c.id, &c.platform, &c.name, &c.plan, &c.percent, &c.resetAt, &c.updatedAt); err != nil {
			return 0, err
		}
		candidates = append(candidates, c)
	}
	if err := rows.Err(); err != nil {
		return 0, err
	}

	now := time.Now().UTC()
	settled := 0
	for _, c := range candidates {
		accountID, err := strconv.ParseInt(strings.Trim(c.id, `"`), 10, 64)
		if err != nil || accountID <= 0 {
			logWeeklyUsageSkip(0, "invalid_account_id")
			continue
		}
		weekEnd, source := parseWeeklyUsageEnd(c.resetAt, c.updatedAt, now)
		weekStart := weekEnd.Add(-7 * 24 * time.Hour)
		var usage float64
		var requests int64
		if err := s.db.QueryRowContext(ctx, weeklyUsageAggregateSQL, accountID, weekStart, weekEnd).Scan(&usage, &requests); err != nil {
			return settled, err
		}
		res, err := s.db.ExecContext(ctx, weeklyUsageInsertSQL,
			accountID, c.platform, c.plan, c.name, weekStart, weekEnd, usage, requests, source)
		if err != nil {
			return settled, err
		}
		if affected, err := res.RowsAffected(); err == nil && affected > 0 {
			settled++
		}
	}
	return settled, nil
}

// ListWeeklyUsage 读取已结算的周实际用量台账。
func (s *CostLedgerService) ListWeeklyUsage(ctx context.Context, filter WeeklyUsageFilter) ([]WeeklyUsageRow, error) {
	if s == nil || s.db == nil {
		return nil, errors.New("weekly usage service unavailable")
	}
	query := weeklyUsageListSQL
	var args []any
	if strings.TrimSpace(filter.Platform) != "" {
		args = append(args, strings.TrimSpace(filter.Platform))
		query += " AND lower(platform)=lower($" + strconv.Itoa(len(args)) + ")"
	}
	if strings.TrimSpace(filter.PlanType) != "" {
		args = append(args, strings.TrimSpace(filter.PlanType))
		query += " AND lower(plan_type)=lower($" + strconv.Itoa(len(args)) + ")"
	}
	query += " ORDER BY week_end DESC, account_id"
	rows, err := s.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var result []WeeklyUsageRow
	for rows.Next() {
		var row WeeklyUsageRow
		if err := rows.Scan(&row.AccountID, &row.Platform, &row.PlanType, &row.AccountName,
			&row.WeekStart, &row.WeekEnd, &row.UsageAmount, &row.Requests, &row.Source, &row.CreatedAt); err != nil {
			return nil, err
		}
		result = append(result, row)
	}
	return result, rows.Err()
}

func logWeeklyUsageSkip(accountID int64, reason string) {
	slog.Warn("weekly_usage_settle_skipped", "account_id", accountID, "reason", reason)
}

func parseWeeklyUsageEnd(resetAt, updatedAt string, now time.Time) (time.Time, string) {
	for _, candidate := range []struct {
		raw    string
		source string
	}{{resetAt, "codex_7d_reset_at"}, {updatedAt, "codex_usage_updated_at"}} {
		if candidate.raw == "" {
			continue
		}
		if t, err := time.Parse(time.RFC3339Nano, strings.Trim(candidate.raw, `"`)); err == nil {
			return t.UTC(), candidate.source
		}
	}
	return now, "clock_fallback"
}
