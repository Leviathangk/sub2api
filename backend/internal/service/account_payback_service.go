package service

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"time"
)

var ErrAccountCostLedgerValidation = errors.New("account cost ledger validation error")
var ErrAccountCostLedgerNotFound = errors.New("account cost ledger entry not found")

type AccountCostLedgerError struct {
	Kind    error
	Message string
}

func (e *AccountCostLedgerError) Error() string { return e.Message }
func (e *AccountCostLedgerError) Unwrap() error { return e.Kind }

type AccountCostEntry struct {
	ID                     int64    `json:"id"`
	AccountEmail           string   `json:"account_email"`
	PurchasePriceCNY       *float64 `json:"purchase_price_cny"`
	PurchasedAt            string   `json:"purchased_at"`
	ExpiresAt              *string  `json:"expires_at"`
	PlanType               string   `json:"plan_type"`
	AccountType            string   `json:"account_type"`
	GroupNameSnapshot      string   `json:"group_name_snapshot"`
	RateMultiplierSnapshot *float64 `json:"rate_multiplier_snapshot"`
	Notes                  string   `json:"notes"`
}

type AccountCostEntryInput struct {
	AccountEmail           string   `json:"account_email"`
	PurchasePriceCNY       *float64 `json:"purchase_price_cny"`
	PurchasedAt            string   `json:"purchased_at"`
	ExpiresAt              *string  `json:"expires_at"`
	PlanType               string   `json:"plan_type"`
	AccountType            string   `json:"account_type"`
	GroupNameSnapshot      string   `json:"group_name_snapshot"`
	RateMultiplierSnapshot *float64 `json:"rate_multiplier_snapshot"`
	Notes                  string   `json:"notes"`
}

type AccountPaybackGroup struct {
	GroupID        *int64  `json:"group_id"`
	GroupName      string  `json:"group_name"`
	RateMultiplier float64 `json:"rate_multiplier"`
	Requests       int64   `json:"requests"`
	OfficialUSD    float64 `json:"official_usd"`
	ActualUSD      float64 `json:"actual_usd"`
}

type AccountPaybackRow struct {
	AccountEmail     string                `json:"account_email"`
	PlanType         string                `json:"plan_type"`
	AccountStatus    string                `json:"account_status"`
	Schedulable      bool                  `json:"schedulable"`
	CostCNY          *float64              `json:"cost_cny"`
	CostEntryCount   int                   `json:"cost_entry_count"`
	PricedEntryCount int                   `json:"priced_entry_count"`
	CostComplete     bool                  `json:"cost_complete"`
	OfficialUSD      float64               `json:"official_usd"`
	ActualUSD        float64               `json:"actual_usd"`
	ActualCNY        float64               `json:"actual_cny"`
	Requests         int64                 `json:"requests"`
	ProfitCNY        *float64              `json:"profit_cny"`
	PaybackMultiple  *float64              `json:"payback_multiple"`
	PaybackStatus    string                `json:"payback_status"`
	GroupBreakdown   []AccountPaybackGroup `json:"group_breakdown"`
}

type AccountPaybackSnapshot struct {
	FxCNYPerUSD float64             `json:"fx_cny_per_usd"`
	Entries     []AccountCostEntry  `json:"entries"`
	Accounts    []AccountPaybackRow `json:"accounts"`
}

func NewAccountPaybackSnapshot(ctx context.Context, db *sql.DB, fxCNYPerUSD float64) (*AccountPaybackSnapshot, error) {
	if fxCNYPerUSD <= 0 {
		fxCNYPerUSD = defaultCostLedgerFxCnyPerUsd
	}
	entries, err := listAccountCostEntries(ctx, db)
	if err != nil {
		return nil, err
	}
	accounts, err := listAccountPaybackRows(ctx, db, fxCNYPerUSD)
	if err != nil {
		return nil, err
	}
	return &AccountPaybackSnapshot{FxCNYPerUSD: fxCNYPerUSD, Entries: entries, Accounts: accounts}, nil
}

func CreateAccountCostEntry(ctx context.Context, db *sql.DB, input *AccountCostEntryInput) (*AccountCostEntry, error) {
	normalized, purchasedAt, expiresAt, err := normalizeAccountCostInput(input)
	if err != nil {
		return nil, err
	}
	var id int64
	err = db.QueryRowContext(ctx, `
		INSERT INTO account_cost_ledger
			(account_email, purchase_price_cny, purchased_at, expires_at, plan_type, account_type,
			 group_name_snapshot, rate_multiplier_snapshot, notes)
		VALUES ($1, $2, $3, $4, NULLIF($5, ''), NULLIF($6, ''), NULLIF($7, ''), $8, NULLIF($9, ''))
		RETURNING id`,
		normalized.AccountEmail, normalized.PurchasePriceCNY, purchasedAt, expiresAt,
		normalized.PlanType, normalized.AccountType, normalized.GroupNameSnapshot,
		normalized.RateMultiplierSnapshot, normalized.Notes,
	).Scan(&id)
	if err != nil {
		return nil, err
	}
	return getAccountCostEntry(ctx, db, id)
}

func UpdateAccountCostEntry(ctx context.Context, db *sql.DB, id int64, input *AccountCostEntryInput) (*AccountCostEntry, error) {
	if id <= 0 {
		return nil, &AccountCostLedgerError{Kind: ErrAccountCostLedgerValidation, Message: "成本记录 ID 无效"}
	}
	normalized, purchasedAt, expiresAt, err := normalizeAccountCostInput(input)
	if err != nil {
		return nil, err
	}
	result, err := db.ExecContext(ctx, `
		UPDATE account_cost_ledger
		SET account_email = $2, purchase_price_cny = $3, purchased_at = $4, expires_at = $5,
		    plan_type = NULLIF($6, ''), account_type = NULLIF($7, ''),
		    group_name_snapshot = NULLIF($8, ''), rate_multiplier_snapshot = $9,
		    notes = NULLIF($10, ''), updated_at = NOW()
		WHERE id = $1`, id, normalized.AccountEmail, normalized.PurchasePriceCNY, purchasedAt, expiresAt,
		normalized.PlanType, normalized.AccountType, normalized.GroupNameSnapshot,
		normalized.RateMultiplierSnapshot, normalized.Notes)
	if err != nil {
		return nil, err
	}
	affected, err := result.RowsAffected()
	if err != nil {
		return nil, err
	}
	if affected == 0 {
		return nil, &AccountCostLedgerError{Kind: ErrAccountCostLedgerNotFound, Message: "账号成本记录不存在"}
	}
	return getAccountCostEntry(ctx, db, id)
}

func DeleteAccountCostEntry(ctx context.Context, db *sql.DB, id int64) error {
	result, err := db.ExecContext(ctx, `DELETE FROM account_cost_ledger WHERE id = $1`, id)
	if err != nil {
		return err
	}
	affected, err := result.RowsAffected()
	if err != nil {
		return err
	}
	if affected == 0 {
		return &AccountCostLedgerError{Kind: ErrAccountCostLedgerNotFound, Message: "账号成本记录不存在"}
	}
	return nil
}

func normalizeAccountCostInput(input *AccountCostEntryInput) (*AccountCostEntryInput, time.Time, *time.Time, error) {
	if input == nil {
		return nil, time.Time{}, nil, &AccountCostLedgerError{Kind: ErrAccountCostLedgerValidation, Message: "账号成本参数不能为空"}
	}
	out := *input
	out.AccountEmail = strings.ToLower(strings.TrimSpace(out.AccountEmail))
	if out.AccountEmail == "" || !strings.Contains(out.AccountEmail, "@") {
		return nil, time.Time{}, nil, &AccountCostLedgerError{Kind: ErrAccountCostLedgerValidation, Message: "账号邮箱格式无效"}
	}
	if out.PurchasePriceCNY != nil && *out.PurchasePriceCNY < 0 {
		return nil, time.Time{}, nil, &AccountCostLedgerError{Kind: ErrAccountCostLedgerValidation, Message: "买入价格不能小于 0"}
	}
	if out.RateMultiplierSnapshot != nil && *out.RateMultiplierSnapshot <= 0 {
		return nil, time.Time{}, nil, &AccountCostLedgerError{Kind: ErrAccountCostLedgerValidation, Message: "分组倍率必须大于 0"}
	}
	purchasedAt, err := parseAccountCostTime(out.PurchasedAt)
	if err != nil {
		return nil, time.Time{}, nil, &AccountCostLedgerError{Kind: ErrAccountCostLedgerValidation, Message: "购入日期格式无效，应为 YYYY-MM-DD 或 RFC3339"}
	}
	var expiresAt *time.Time
	if out.ExpiresAt != nil && strings.TrimSpace(*out.ExpiresAt) != "" {
		t, err := parseAccountCostTime(*out.ExpiresAt)
		if err != nil {
			return nil, time.Time{}, nil, &AccountCostLedgerError{Kind: ErrAccountCostLedgerValidation, Message: "到期日期格式无效，应为 YYYY-MM-DD 或 RFC3339"}
		}
		expiresAt = &t
	}
	return &out, purchasedAt, expiresAt, nil
}

func parseAccountCostTime(value string) (time.Time, error) {
	value = strings.TrimSpace(value)
	for _, layout := range []string{time.RFC3339Nano, time.RFC3339, "2006-01-02 15:04:05", "2006-01-02"} {
		if t, err := time.Parse(layout, value); err == nil {
			return t, nil
		}
	}
	return time.Time{}, fmt.Errorf("invalid time")
}

func listAccountCostEntries(ctx context.Context, db *sql.DB) ([]AccountCostEntry, error) {
	rows, err := db.QueryContext(ctx, `
		SELECT id, account_email, purchase_price_cny, purchased_at, expires_at, COALESCE(plan_type, ''),
		       COALESCE(account_type, ''), COALESCE(group_name_snapshot, ''), rate_multiplier_snapshot,
		       COALESCE(notes, '')
		FROM account_cost_ledger
		ORDER BY purchased_at DESC, id DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := make([]AccountCostEntry, 0)
	for rows.Next() {
		entry, err := scanAccountCostEntry(rows)
		if err != nil {
			return nil, err
		}
		result = append(result, entry)
	}
	return result, rows.Err()
}

func getAccountCostEntry(ctx context.Context, db *sql.DB, id int64) (*AccountCostEntry, error) {
	row := db.QueryRowContext(ctx, `
		SELECT id, account_email, purchase_price_cny, purchased_at, expires_at, COALESCE(plan_type, ''),
		       COALESCE(account_type, ''), COALESCE(group_name_snapshot, ''), rate_multiplier_snapshot,
		       COALESCE(notes, '')
		FROM account_cost_ledger WHERE id = $1`, id)
	entry, err := scanAccountCostEntry(row)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, &AccountCostLedgerError{Kind: ErrAccountCostLedgerNotFound, Message: "账号成本记录不存在"}
	}
	if err != nil {
		return nil, err
	}
	return &entry, nil
}

func scanAccountCostEntry(scanner interface{ Scan(...any) error }) (AccountCostEntry, error) {
	var entry AccountCostEntry
	var price, rate sql.NullFloat64
	var purchasedAt time.Time
	var expiresAt sql.NullTime
	if err := scanner.Scan(&entry.ID, &entry.AccountEmail, &price, &purchasedAt, &expiresAt, &entry.PlanType,
		&entry.AccountType, &entry.GroupNameSnapshot, &rate, &entry.Notes); err != nil {
		return entry, err
	}
	if price.Valid {
		entry.PurchasePriceCNY = &price.Float64
	}
	if rate.Valid {
		entry.RateMultiplierSnapshot = &rate.Float64
	}
	entry.PurchasedAt = purchasedAt.Format(time.RFC3339)
	if expiresAt.Valid {
		value := expiresAt.Time.Format(time.RFC3339)
		entry.ExpiresAt = &value
	}
	return entry, nil
}

func listAccountPaybackRows(ctx context.Context, db *sql.DB, fx float64) ([]AccountPaybackRow, error) {
	rows, err := db.QueryContext(ctx, `
WITH emails AS (
    SELECT lower(trim(COALESCE(NULLIF(credentials->>'email', ''), NULLIF(extra->>'email', '')))) AS email
    FROM accounts WHERE deleted_at IS NULL
    UNION
    SELECT account_email FROM account_cost_ledger
), costs AS (
    SELECT account_email,
           SUM(COALESCE(purchase_price_cny, 0)) AS cost_cny,
           COUNT(*) AS cost_entries,
           COUNT(purchase_price_cny) AS priced_entries
    FROM account_cost_ledger GROUP BY account_email
), usage AS (
    SELECT lower(trim(COALESCE(NULLIF(a.credentials->>'email', ''), NULLIF(a.extra->>'email', '')))) AS email,
           COALESCE(SUM(ul.total_cost), 0) AS official_usd,
           COALESCE(SUM(ul.actual_cost), 0) AS actual_usd,
           COUNT(*) AS requests
    FROM usage_logs ul
    JOIN accounts a ON a.id = ul.account_id
    WHERE ul.actual_cost > 0 AND a.deleted_at IS NULL
    GROUP BY lower(trim(COALESCE(NULLIF(a.credentials->>'email', ''), NULLIF(a.extra->>'email', ''))))
), current_accounts AS (
    SELECT DISTINCT ON (lower(trim(COALESCE(NULLIF(credentials->>'email', ''), NULLIF(extra->>'email', '')))))
           lower(trim(COALESCE(NULLIF(credentials->>'email', ''), NULLIF(extra->>'email', '')))) AS email,
           COALESCE(credentials->>'plan_type', extra->>'plan_type', '') AS plan_type,
           status, schedulable
    FROM accounts
    WHERE deleted_at IS NULL
    ORDER BY lower(trim(COALESCE(NULLIF(credentials->>'email', ''), NULLIF(extra->>'email', '')))), id DESC
)
SELECT e.email,
       COALESCE(ca.plan_type, ''), COALESCE(ca.status, 'not_found'), COALESCE(ca.schedulable, false),
       c.cost_cny, COALESCE(c.cost_entries, 0), COALESCE(c.priced_entries, 0),
       COALESCE(u.official_usd, 0), COALESCE(u.actual_usd, 0), COALESCE(u.requests, 0)
FROM emails e
LEFT JOIN costs c ON c.account_email = e.email
LEFT JOIN usage u ON u.email = e.email
LEFT JOIN current_accounts ca ON ca.email = e.email
WHERE e.email <> ''
ORDER BY COALESCE(u.actual_usd, 0) DESC, e.email`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := make([]AccountPaybackRow, 0)
	for rows.Next() {
		var row AccountPaybackRow
		var cost sql.NullFloat64
		if err := rows.Scan(&row.AccountEmail, &row.PlanType, &row.AccountStatus, &row.Schedulable,
			&cost, &row.CostEntryCount, &row.PricedEntryCount, &row.OfficialUSD, &row.ActualUSD, &row.Requests); err != nil {
			return nil, err
		}
		row.CostComplete = row.CostEntryCount > 0 && row.CostEntryCount == row.PricedEntryCount
		if cost.Valid {
			row.CostCNY = &cost.Float64
			row.ActualCNY = row.ActualUSD * fx
			if row.CostComplete {
				profit := row.ActualCNY - cost.Float64
				row.ProfitCNY = &profit
				if cost.Float64 > 0 {
					multiple := row.ActualCNY / cost.Float64
					row.PaybackMultiple = &multiple
				}
			}
		}
		row.PaybackStatus = accountPaybackStatus(row)
		if row.GroupBreakdown, err = listAccountPaybackGroups(ctx, db, row.AccountEmail); err != nil {
			return nil, err
		}
		result = append(result, row)
	}
	return result, rows.Err()
}

func listAccountPaybackGroups(ctx context.Context, db *sql.DB, email string) ([]AccountPaybackGroup, error) {
	rows, err := db.QueryContext(ctx, `
		SELECT ul.group_id, COALESCE(g.name, '未命名分组'),
		       COALESCE(SUM(ul.actual_cost) / NULLIF(SUM(ul.total_cost), 0), AVG(ul.rate_multiplier), 1),
		       COUNT(*), COALESCE(SUM(ul.total_cost), 0), COALESCE(SUM(ul.actual_cost), 0)
		FROM usage_logs ul
		JOIN accounts a ON a.id = ul.account_id
		LEFT JOIN groups g ON g.id = ul.group_id
		WHERE ul.actual_cost > 0
		  AND lower(trim(COALESCE(NULLIF(a.credentials->>'email', ''), NULLIF(a.extra->>'email', '')))) = $1
		GROUP BY ul.group_id, g.name ORDER BY SUM(ul.actual_cost) DESC`, email)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	groups := make([]AccountPaybackGroup, 0)
	for rows.Next() {
		var item AccountPaybackGroup
		var groupID sql.NullInt64
		if err := rows.Scan(&groupID, &item.GroupName, &item.RateMultiplier, &item.Requests, &item.OfficialUSD, &item.ActualUSD); err != nil {
			return nil, err
		}
		if groupID.Valid {
			item.GroupID = &groupID.Int64
		}
		groups = append(groups, item)
	}
	return groups, rows.Err()
}

func (s *CostLedgerService) GetAccountPayback(ctx context.Context, fxCNYPerUSD float64) (*AccountPaybackSnapshot, error) {
	return NewAccountPaybackSnapshot(ctx, s.db, fxCNYPerUSD)
}

func (s *CostLedgerService) CreateAccountCostEntry(ctx context.Context, input *AccountCostEntryInput) (*AccountCostEntry, error) {
	return CreateAccountCostEntry(ctx, s.db, input)
}

func (s *CostLedgerService) UpdateAccountCostEntry(ctx context.Context, id int64, input *AccountCostEntryInput) (*AccountCostEntry, error) {
	return UpdateAccountCostEntry(ctx, s.db, id, input)
}

func (s *CostLedgerService) DeleteAccountCostEntry(ctx context.Context, id int64) error {
	return DeleteAccountCostEntry(ctx, s.db, id)
}
func accountPaybackStatus(row AccountPaybackRow) string {
	if !row.CostComplete || row.CostCNY == nil {
		return "missing_cost"
	}
	if *row.CostCNY <= 0 {
		return "invalid_cost"
	}
	if row.ProfitCNY != nil && *row.ProfitCNY > 0 {
		return "profitable"
	}
	if row.ActualCNY >= *row.CostCNY {
		return "paid_back"
	}
	if row.AccountStatus == "error" || row.AccountStatus == "disabled" || !row.Schedulable {
		return "failed_unpaid"
	}
	return "unpaid"
}
