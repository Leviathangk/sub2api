package service

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"math"
	"sort"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/Wei-Shaw/sub2api/internal/pkg/timezone"
	"github.com/lib/pq"
)

const defaultCostLedgerFxCnyPerUsd = 6.735

var (
	ErrCostLedgerValidation = errors.New("cost ledger validation error")
	ErrCostLedgerNotFound   = errors.New("cost ledger item not found")
	ErrCostLedgerConflict   = errors.New("cost ledger conflict")
)

// CostLedgerError carries a user-facing Chinese message while preserving errors.Is matching.
type CostLedgerError struct {
	Kind    error
	Message string
}

func (e *CostLedgerError) Error() string { return e.Message }
func (e *CostLedgerError) Unwrap() error { return e.Kind }

func costLedgerValidationError(format string, args ...any) error {
	return &CostLedgerError{Kind: ErrCostLedgerValidation, Message: fmt.Sprintf(format, args...)}
}

type CostLedgerSettings struct {
	FxCnyPerUsd          float64  `json:"fx_cny_per_usd"`
	RuntimeHoursOverride *float64 `json:"runtime_hours_override"`
}

type CostLedgerItem struct {
	ID           int64     `json:"id"`
	LegacyID     *string   `json:"legacy_id"`
	Category     string    `json:"category"`
	Name         string    `json:"name"`
	Detail       string    `json:"detail"`
	AmountCny    float64   `json:"amount_cny"`
	UnitPriceCny float64   `json:"unit_price_cny"`
	Quantity     int       `json:"quantity"`
	CycleDays    int       `json:"cycle_days"`
	PurchasedAt  time.Time `json:"purchased_at"`
	PlanType     *string   `json:"plan_type"`
	AccountIDs   []int64   `json:"account_ids"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}

type CostLedgerSnapshot struct {
	Settings CostLedgerSettings `json:"settings"`
	Items    []CostLedgerItem   `json:"items"`
}

type CostLedgerItemInput struct {
	LegacyID       *string `json:"legacy_id"`
	Category       string  `json:"category"`
	Name           string  `json:"name"`
	Detail         string  `json:"detail"`
	AmountCny      float64 `json:"amount_cny"`
	Quantity       int     `json:"quantity"`
	CycleDays      int     `json:"cycle_days"`
	PurchasedAt    *string `json:"purchased_at"`
	PlanType       *string `json:"plan_type"`
	AccountIDs     []int64 `json:"account_ids"`
	AccountIDStart *int64  `json:"account_id_start"`
	AccountIDEnd   *int64  `json:"account_id_end"`
}

type CostLedgerSettingsInput struct {
	FxCnyPerUsd               *float64 `json:"fx_cny_per_usd"`
	RuntimeHoursOverride      *float64 `json:"runtime_hours_override"`
	ClearRuntimeHoursOverride bool     `json:"clear_runtime_hours_override"`
}

type CostLedgerImportInput struct {
	CostLedgerSettingsInput
	Items []CostLedgerItemInput `json:"items"`
}

type CostLedgerImportResult struct {
	Imported int                 `json:"imported"`
	Skipped  int                 `json:"skipped"`
	Ledger   *CostLedgerSnapshot `json:"ledger"`
}

type CostLedgerService struct {
	offboardSecret []byte
	db             *sql.DB
	accounts       AccountRepository
	cache          SchedulerCache
	latency        ProxyLatencyCache
	admin          AdminService
	quota          *OpenAIQuotaService
}

func NewCostLedgerService(db *sql.DB, accounts AccountRepository, cache SchedulerCache, latency ProxyLatencyCache, admin AdminService, quota *OpenAIQuotaService) *CostLedgerService {
	return &CostLedgerService{offboardSecret: newOffboardSecret(), db: db, accounts: accounts, cache: cache, latency: latency, admin: admin, quota: quota}
}

type costLedgerQuerier interface {
	ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error)
	QueryContext(ctx context.Context, query string, args ...any) (*sql.Rows, error)
	QueryRowContext(ctx context.Context, query string, args ...any) *sql.Row
}

func (s *CostLedgerService) Get(ctx context.Context) (*CostLedgerSnapshot, error) {
	settings, err := getCostLedgerSettings(ctx, s.db)
	if err != nil {
		return nil, err
	}

	rows, err := s.db.QueryContext(ctx, `
		SELECT id, legacy_id, category, name, detail, amount_cny, quantity, cycle_days,
		       purchased_at, plan_type, created_at, updated_at
		FROM cost_ledger_items
		ORDER BY purchased_at ASC, id ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := make([]CostLedgerItem, 0)
	indexByID := make(map[int64]int)
	for rows.Next() {
		item, err := scanCostLedgerItem(rows)
		if err != nil {
			return nil, err
		}
		item.AccountIDs = []int64{}
		items = append(items, item)
		indexByID[item.ID] = len(items) - 1
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	linkRows, err := s.db.QueryContext(ctx, `
		SELECT item_id, account_id
		FROM cost_ledger_item_accounts
		ORDER BY item_id, account_id`)
	if err != nil {
		return nil, err
	}
	defer linkRows.Close()
	for linkRows.Next() {
		var itemID, accountID int64
		if err := linkRows.Scan(&itemID, &accountID); err != nil {
			return nil, err
		}
		if idx, ok := indexByID[itemID]; ok {
			items[idx].AccountIDs = append(items[idx].AccountIDs, accountID)
		}
	}
	if err := linkRows.Err(); err != nil {
		return nil, err
	}

	return &CostLedgerSnapshot{Settings: settings, Items: items}, nil
}

func (s *CostLedgerService) CreateItem(ctx context.Context, input *CostLedgerItemInput, actorUserID *int64) (*CostLedgerItem, error) {
	if input == nil {
		return nil, costLedgerValidationError("采购项参数不能为空")
	}
	normalized, purchasedAt, err := normalizeCostLedgerItemInput(input)
	if err != nil {
		return nil, err
	}

	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	if normalized.LegacyID != nil {
		exists, err := costLedgerLegacyIDExists(ctx, tx, *normalized.LegacyID, 0)
		if err != nil {
			return nil, err
		}
		if exists {
			return nil, &CostLedgerError{Kind: ErrCostLedgerConflict, Message: "该 legacy_id 已存在"}
		}
	}
	accountIDs, err := resolveCostLedgerAccountIDs(ctx, tx, normalized, true)
	if err != nil {
		return nil, err
	}
	if err := validateCostLedgerAccountQuantity(normalized, accountIDs); err != nil {
		return nil, err
	}

	purchaseTime := time.Now()
	if purchasedAt != nil {
		purchaseTime = *purchasedAt
	}
	id, err := insertCostLedgerItem(ctx, tx, normalized, purchaseTime, accountIDs, actorUserID)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return getCostLedgerItemByID(ctx, s.db, id)
}

func (s *CostLedgerService) UpdateItem(ctx context.Context, id int64, input *CostLedgerItemInput, actorUserID *int64) (*CostLedgerItem, error) {
	if id <= 0 {
		return nil, costLedgerValidationError("采购项 ID 无效")
	}
	if input == nil {
		return nil, costLedgerValidationError("采购项参数不能为空")
	}
	normalized, inputPurchasedAt, err := normalizeCostLedgerItemInput(input)
	if err != nil {
		return nil, err
	}

	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	var existingLegacyID sql.NullString
	var existingPurchasedAt time.Time
	err = tx.QueryRowContext(ctx, `
		SELECT legacy_id, purchased_at
		FROM cost_ledger_items
		WHERE id = $1
		FOR UPDATE`, id).Scan(&existingLegacyID, &existingPurchasedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, &CostLedgerError{Kind: ErrCostLedgerNotFound, Message: "采购项不存在"}
	}
	if err != nil {
		return nil, err
	}

	if normalized.LegacyID == nil && existingLegacyID.Valid {
		v := existingLegacyID.String
		normalized.LegacyID = &v
	}
	if normalized.LegacyID != nil {
		exists, err := costLedgerLegacyIDExists(ctx, tx, *normalized.LegacyID, id)
		if err != nil {
			return nil, err
		}
		if exists {
			return nil, &CostLedgerError{Kind: ErrCostLedgerConflict, Message: "该 legacy_id 已存在"}
		}
	}

	purchasedAt := existingPurchasedAt
	if inputPurchasedAt != nil {
		purchasedAt = *inputPurchasedAt
	}
	accountIDs, err := resolveCostLedgerAccountIDs(ctx, tx, normalized, true)
	if err != nil {
		return nil, err
	}
	if err := validateCostLedgerAccountQuantity(normalized, accountIDs); err != nil {
		return nil, err
	}

	_, err = tx.ExecContext(ctx, `
		UPDATE cost_ledger_items
		SET legacy_id = $2, category = $3, name = $4, detail = $5, amount_cny = $6,
		    quantity = $7, cycle_days = $8, purchased_at = $9, plan_type = $10,
		    updated_at = NOW(), updated_by_user_id = $11
		WHERE id = $1`,
		id,
		nullableStringArg(normalized.LegacyID),
		normalized.Category,
		normalized.Name,
		normalized.Detail,
		normalized.AmountCny,
		normalized.Quantity,
		normalized.CycleDays,
		purchasedAt,
		nullableStringArg(normalized.PlanType),
		nullableInt64Arg(actorUserID),
	)
	if err != nil {
		return nil, err
	}
	if err := replaceCostLedgerItemAccounts(ctx, tx, id, accountIDs); err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return getCostLedgerItemByID(ctx, s.db, id)
}

func (s *CostLedgerService) DeleteItem(ctx context.Context, id int64) error {
	if id <= 0 {
		return costLedgerValidationError("采购项 ID 无效")
	}
	res, err := s.db.ExecContext(ctx, `DELETE FROM cost_ledger_items WHERE id = $1`, id)
	if err != nil {
		return err
	}
	affected, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if affected == 0 {
		return &CostLedgerError{Kind: ErrCostLedgerNotFound, Message: "采购项不存在"}
	}
	return nil
}

func (s *CostLedgerService) UpdateSettings(ctx context.Context, input *CostLedgerSettingsInput, actorUserID *int64) (*CostLedgerSettings, error) {
	if input == nil {
		return nil, costLedgerValidationError("设置参数不能为空")
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	settings, err := applyCostLedgerSettingsInput(ctx, tx, input, actorUserID)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return settings, nil
}

func (s *CostLedgerService) Import(ctx context.Context, input *CostLedgerImportInput, actorUserID *int64) (*CostLedgerImportResult, error) {
	if input == nil {
		return nil, costLedgerValidationError("导入参数不能为空")
	}
	hasSettings := input.FxCnyPerUsd != nil || input.RuntimeHoursOverride != nil || input.ClearRuntimeHoursOverride

	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	if hasSettings {
		if _, err := applyCostLedgerSettingsInput(ctx, tx, &input.CostLedgerSettingsInput, actorUserID); err != nil {
			return nil, err
		}
	}

	imported := 0
	skipped := 0
	now := time.Now()
	for i := range input.Items {
		itemInput := input.Items[i]
		normalized, purchasedAt, err := normalizeCostLedgerItemInput(&itemInput)
		if err != nil {
			return nil, costLedgerValidationError("第 %d 项：%s", i+1, err.Error())
		}
		if normalized.LegacyID == nil || *normalized.LegacyID == "" {
			return nil, costLedgerValidationError("第 %d 项缺少 legacy_id", i+1)
		}
		exists, err := costLedgerLegacyIDExists(ctx, tx, *normalized.LegacyID, 0)
		if err != nil {
			return nil, err
		}
		if exists {
			skipped++
			continue
		}
		if purchasedAt == nil {
			t := now
			purchasedAt = &t
		}
		accountIDs, err := resolveCostLedgerAccountIDs(ctx, tx, normalized, false)
		if err != nil {
			return nil, err
		}
		if _, err := insertCostLedgerItem(ctx, tx, normalized, *purchasedAt, accountIDs, actorUserID); err != nil {
			return nil, err
		}
		imported++
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}

	ledger, err := s.Get(ctx)
	if err != nil {
		return nil, err
	}
	return &CostLedgerImportResult{Imported: imported, Skipped: skipped, Ledger: ledger}, nil
}

func applyCostLedgerSettingsInput(ctx context.Context, q costLedgerQuerier, input *CostLedgerSettingsInput, actorUserID *int64) (*CostLedgerSettings, error) {
	var settings CostLedgerSettings
	settings, err := getCostLedgerSettings(ctx, q)
	if err != nil {
		return nil, err
	}
	if input.FxCnyPerUsd != nil {
		fx := *input.FxCnyPerUsd
		if math.IsNaN(fx) || math.IsInf(fx, 0) || fx <= 0 {
			return nil, costLedgerValidationError("汇率必须大于 0")
		}
		settings.FxCnyPerUsd = fx
	}
	if input.ClearRuntimeHoursOverride && input.RuntimeHoursOverride != nil {
		return nil, costLedgerValidationError("不能同时设置和清除运行时长覆盖值")
	}
	if input.ClearRuntimeHoursOverride {
		settings.RuntimeHoursOverride = nil
	} else if input.RuntimeHoursOverride != nil {
		v := *input.RuntimeHoursOverride
		if math.IsNaN(v) || math.IsInf(v, 0) || v <= 0 {
			return nil, costLedgerValidationError("运行时长的覆盖值必须大于 0")
		}
		settings.RuntimeHoursOverride = &v
	}

	var runtimeArg any
	if settings.RuntimeHoursOverride != nil {
		runtimeArg = *settings.RuntimeHoursOverride
	}
	_, err = q.ExecContext(ctx, `
		INSERT INTO cost_ledger_settings (id, fx_cny_per_usd, runtime_hours_override, updated_at, updated_by_user_id)
		VALUES (1, $1, $2, NOW(), $3)
		ON CONFLICT (id) DO UPDATE SET
			fx_cny_per_usd = EXCLUDED.fx_cny_per_usd,
			runtime_hours_override = EXCLUDED.runtime_hours_override,
			updated_at = NOW(),
			updated_by_user_id = EXCLUDED.updated_by_user_id`,
		settings.FxCnyPerUsd,
		runtimeArg,
		nullableInt64Arg(actorUserID),
	)
	if err != nil {
		return nil, err
	}
	return &settings, nil
}

func normalizeCostLedgerItemInput(input *CostLedgerItemInput) (*CostLedgerItemInput, *time.Time, error) {
	out := *input
	out.Category = strings.TrimSpace(out.Category)
	out.Name = strings.TrimSpace(out.Name)
	out.Detail = strings.TrimSpace(out.Detail)
	if out.LegacyID != nil {
		v := strings.TrimSpace(*out.LegacyID)
		if v == "" {
			out.LegacyID = nil
		} else {
			if len(v) > 100 {
				return nil, nil, costLedgerValidationError("legacy_id 长度不能超过 100")
			}
			out.LegacyID = &v
		}
	}

	switch out.Category {
	case "account", "proxy", "server", "domain", "other":
	default:
		return nil, nil, costLedgerValidationError("成本类别无效")
	}
	if out.Name == "" {
		return nil, nil, costLedgerValidationError("采购项目名称不能为空")
	}
	if utf8.RuneCountInString(out.Name) > 200 {
		return nil, nil, costLedgerValidationError("采购项目名称不能超过 200 个字符")
	}
	if math.IsNaN(out.AmountCny) || math.IsInf(out.AmountCny, 0) || out.AmountCny <= 0 {
		return nil, nil, costLedgerValidationError("采购总支出必须大于 0")
	}
	out.AmountCny = math.Round(out.AmountCny*100) / 100
	if out.AmountCny <= 0 {
		return nil, nil, costLedgerValidationError("采购总支出必须大于 0")
	}
	if out.Quantity <= 0 {
		return nil, nil, costLedgerValidationError("采购数量必须大于 0")
	}
	if out.CycleDays <= 0 {
		return nil, nil, costLedgerValidationError("摊销周期必须大于 0")
	}

	var planType *string
	if out.PlanType != nil {
		v := strings.ToLower(strings.TrimSpace(*out.PlanType))
		if v != "" {
			if v != "plus" && v != "prolite" {
				return nil, nil, costLedgerValidationError("账号规格只能是 plus 或 prolite")
			}
			planType = &v
		}
	}
	if out.Category == "account" {
		if planType == nil {
			return nil, nil, costLedgerValidationError("账号类采购项必须选择账号规格")
		}
	} else if planType != nil {
		return nil, nil, costLedgerValidationError("非账号类采购项不能设置账号规格")
	}
	out.PlanType = planType

	if out.Category != "account" && (len(out.AccountIDs) > 0 || out.AccountIDStart != nil || out.AccountIDEnd != nil) {
		return nil, nil, costLedgerValidationError("只有账号类采购项可以绑定账号")
	}
	if len(out.AccountIDs) > 0 && (out.AccountIDStart != nil || out.AccountIDEnd != nil) {
		return nil, nil, costLedgerValidationError("账号 ID 列表和账号 ID 区间不能同时填写")
	}
	if (out.AccountIDStart == nil) != (out.AccountIDEnd == nil) {
		return nil, nil, costLedgerValidationError("起始账号 ID 和结束账号 ID 必须同时填写")
	}
	if out.AccountIDStart != nil && out.AccountIDEnd != nil {
		start, end := *out.AccountIDStart, *out.AccountIDEnd
		if start <= 0 || end <= 0 || start > end {
			return nil, nil, costLedgerValidationError("起始账号 ID 必须小于等于结束账号 ID")
		}
		if end-start > 10000 {
			return nil, nil, costLedgerValidationError("账号 ID 区间不能超过 10001 个 ID")
		}
	}
	for _, id := range out.AccountIDs {
		if id <= 0 {
			return nil, nil, costLedgerValidationError("账号 ID 必须大于 0")
		}
	}

	var purchasedAt *time.Time
	if out.PurchasedAt != nil {
		v := strings.TrimSpace(*out.PurchasedAt)
		if v != "" {
			t, err := parseCostLedgerTime(v)
			if err != nil {
				return nil, nil, costLedgerValidationError("采购日期格式无效，应为 YYYY-MM-DD 或 RFC3339")
			}
			purchasedAt = &t
		}
	}
	return &out, purchasedAt, nil
}

func parseCostLedgerTime(value string) (time.Time, error) {
	layouts := []string{time.RFC3339Nano, time.RFC3339, "2006-01-02 15:04:05"}
	for _, layout := range layouts {
		if t, err := time.Parse(layout, value); err == nil {
			return t, nil
		}
	}
	return time.ParseInLocation("2006-01-02", value, timezone.Location())
}

func resolveCostLedgerAccountIDs(ctx context.Context, q costLedgerQuerier, input *CostLedgerItemInput, strict bool) ([]int64, error) {
	if len(input.AccountIDs) > 0 {
		ids := uniqueSortedInt64(input.AccountIDs)
		rows, err := q.QueryContext(ctx, `
			SELECT id FROM accounts
			WHERE id = ANY($1) AND deleted_at IS NULL
			ORDER BY id`, pq.Array(ids))
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		found := make([]int64, 0, len(ids))
		foundSet := make(map[int64]bool, len(ids))
		for rows.Next() {
			var id int64
			if err := rows.Scan(&id); err != nil {
				return nil, err
			}
			found = append(found, id)
			foundSet[id] = true
		}
		if err := rows.Err(); err != nil {
			return nil, err
		}
		if strict && len(found) != len(ids) {
			missing := make([]string, 0, len(ids)-len(found))
			for _, id := range ids {
				if !foundSet[id] {
					missing = append(missing, fmt.Sprintf("%d", id))
				}
			}
			return nil, costLedgerValidationError("账号 ID 不存在或已删除：%s", strings.Join(missing, ", "))
		}
		return found, nil
	}
	if input.AccountIDStart != nil && input.AccountIDEnd != nil {
		rows, err := q.QueryContext(ctx, `
			SELECT id FROM accounts
			WHERE id BETWEEN $1 AND $2 AND deleted_at IS NULL
			ORDER BY id`, *input.AccountIDStart, *input.AccountIDEnd)
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		ids := make([]int64, 0)
		for rows.Next() {
			var id int64
			if err := rows.Scan(&id); err != nil {
				return nil, err
			}
			ids = append(ids, id)
		}
		if err := rows.Err(); err != nil {
			return nil, err
		}
		if strict && len(ids) == 0 {
			return nil, costLedgerValidationError("账号范围内没有可用账号")
		}
		return ids, nil
	}
	return []int64{}, nil
}

func validateCostLedgerAccountQuantity(input *CostLedgerItemInput, accountIDs []int64) error {
	if input.Category != "account" || len(accountIDs) == 0 || len(accountIDs) == input.Quantity {
		return nil
	}
	return costLedgerValidationError(
		"绑定账号数量（%d）与采购数量（%d）不一致",
		len(accountIDs),
		input.Quantity,
	)
}

func insertCostLedgerItem(ctx context.Context, tx *sql.Tx, input *CostLedgerItemInput, purchasedAt time.Time, accountIDs []int64, actorUserID *int64) (int64, error) {
	var id int64
	err := tx.QueryRowContext(ctx, `
		INSERT INTO cost_ledger_items
			(legacy_id, category, name, detail, amount_cny, quantity, cycle_days,
			 purchased_at, plan_type, created_by_user_id, updated_by_user_id)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $10)
		RETURNING id`,
		nullableStringArg(input.LegacyID),
		input.Category,
		input.Name,
		input.Detail,
		input.AmountCny,
		input.Quantity,
		input.CycleDays,
		purchasedAt,
		nullableStringArg(input.PlanType),
		nullableInt64Arg(actorUserID),
	).Scan(&id)
	if err != nil {
		return 0, err
	}
	if err := replaceCostLedgerItemAccounts(ctx, tx, id, accountIDs); err != nil {
		return 0, err
	}
	return id, nil
}

func replaceCostLedgerItemAccounts(ctx context.Context, tx *sql.Tx, itemID int64, accountIDs []int64) error {
	if _, err := tx.ExecContext(ctx, `DELETE FROM cost_ledger_item_accounts WHERE item_id = $1`, itemID); err != nil {
		return err
	}
	for _, accountID := range accountIDs {
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO cost_ledger_item_accounts (item_id, account_id)
			VALUES ($1, $2)`, itemID, accountID); err != nil {
			return err
		}
	}
	return nil
}

func getCostLedgerSettings(ctx context.Context, q costLedgerQuerier) (CostLedgerSettings, error) {
	var fx float64
	var runtime sql.NullFloat64
	err := q.QueryRowContext(ctx, `
		SELECT fx_cny_per_usd, runtime_hours_override
		FROM cost_ledger_settings
		WHERE id = 1`).Scan(&fx, &runtime)
	if errors.Is(err, sql.ErrNoRows) {
		return CostLedgerSettings{FxCnyPerUsd: defaultCostLedgerFxCnyPerUsd}, nil
	}
	if err != nil {
		return CostLedgerSettings{}, err
	}
	settings := CostLedgerSettings{FxCnyPerUsd: fx}
	if runtime.Valid {
		v := runtime.Float64
		settings.RuntimeHoursOverride = &v
	}
	return settings, nil
}

func getCostLedgerItemByID(ctx context.Context, q costLedgerQuerier, id int64) (*CostLedgerItem, error) {
	row := q.QueryRowContext(ctx, `
		SELECT id, legacy_id, category, name, detail, amount_cny, quantity, cycle_days,
		       purchased_at, plan_type, created_at, updated_at
		FROM cost_ledger_items
		WHERE id = $1`, id)
	item, err := scanCostLedgerItem(row)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, &CostLedgerError{Kind: ErrCostLedgerNotFound, Message: "采购项不存在"}
	}
	if err != nil {
		return nil, err
	}
	item.AccountIDs = []int64{}
	rows, err := q.QueryContext(ctx, `
		SELECT account_id FROM cost_ledger_item_accounts
		WHERE item_id = $1
		ORDER BY account_id`, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var accountID int64
		if err := rows.Scan(&accountID); err != nil {
			return nil, err
		}
		item.AccountIDs = append(item.AccountIDs, accountID)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return &item, nil
}

type costLedgerItemScanner interface {
	Scan(dest ...any) error
}

func scanCostLedgerItem(scanner costLedgerItemScanner) (CostLedgerItem, error) {
	var item CostLedgerItem
	var legacyID sql.NullString
	var planType sql.NullString
	err := scanner.Scan(
		&item.ID,
		&legacyID,
		&item.Category,
		&item.Name,
		&item.Detail,
		&item.AmountCny,
		&item.Quantity,
		&item.CycleDays,
		&item.PurchasedAt,
		&planType,
		&item.CreatedAt,
		&item.UpdatedAt,
	)
	if err != nil {
		return item, err
	}
	if legacyID.Valid {
		v := legacyID.String
		item.LegacyID = &v
	}
	if planType.Valid {
		v := planType.String
		item.PlanType = &v
	}
	if item.Quantity > 0 {
		item.UnitPriceCny = math.Round((item.AmountCny/float64(item.Quantity))*10000) / 10000
	}
	return item, nil
}

func costLedgerLegacyIDExists(ctx context.Context, q costLedgerQuerier, legacyID string, excludeID int64) (bool, error) {
	var exists bool
	err := q.QueryRowContext(ctx, `
		SELECT EXISTS(
			SELECT 1 FROM cost_ledger_items
			WHERE legacy_id = $1 AND ($2 = 0 OR id <> $2)
		)`, legacyID, excludeID).Scan(&exists)
	return exists, err
}

func uniqueSortedInt64(values []int64) []int64 {
	seen := make(map[int64]bool, len(values))
	result := make([]int64, 0, len(values))
	for _, v := range values {
		if !seen[v] {
			seen[v] = true
			result = append(result, v)
		}
	}
	sort.Slice(result, func(i, j int) bool { return result[i] < result[j] })
	return result
}

func nullableStringArg(v *string) any {
	if v == nil {
		return nil
	}
	return *v
}

func nullableInt64Arg(v *int64) any {
	if v == nil {
		return nil
	}
	return *v
}
