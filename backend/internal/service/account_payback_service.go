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

	"github.com/Wei-Shaw/sub2api/internal/pkg/adminaccess"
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
	PurchaseSource         string   `json:"purchase_source"`
}

type AccountCostEntryInput struct {
	FirstPurchaseOnly      bool     `json:"first_purchase_only,omitempty"`
	FillPurchaseSourceOnly bool     `json:"fill_purchase_source_only,omitempty"`
	AccountEmail           string   `json:"account_email"`
	PurchasePriceCNY       *float64 `json:"purchase_price_cny"`
	PurchasedAt            string   `json:"purchased_at"`
	ExpiresAt              *string  `json:"expires_at"`
	PlanType               string   `json:"plan_type"`
	AccountType            string   `json:"account_type"`
	GroupNameSnapshot      string   `json:"group_name_snapshot"`
	RateMultiplierSnapshot *float64 `json:"rate_multiplier_snapshot"`
	Notes                  string   `json:"notes"`
	PurchaseSource         *string  `json:"purchase_source,omitempty"` // 编辑时 nil 保留原值，空串清空。
}

type AccountPaybackGroup struct {
	GroupID        *int64  `json:"group_id"`
	GroupName      string  `json:"group_name"`
	RateMultiplier float64 `json:"rate_multiplier"`
	Requests       int64   `json:"requests"`
	OfficialUSD    float64 `json:"official_usd"`
	ActualCNY      float64 `json:"actual_cny"`
}

type AccountPaybackRow struct {
	Lifecycle        *AccountLifecycle     `json:"lifecycle,omitempty"`
	AccountEmail     string                `json:"account_email"`
	PlanType         string                `json:"plan_type"`
	AccountStatus    string                `json:"account_status"`
	Schedulable      bool                  `json:"schedulable"`
	CostCNY          *float64              `json:"cost_cny"`
	CostEntryCount   int                   `json:"cost_entry_count"`
	PricedEntryCount int                   `json:"priced_entry_count"`
	CostComplete     bool                  `json:"cost_complete"`
	OfficialUSD      float64               `json:"official_usd"`
	ActualCNY        float64               `json:"actual_cny"`
	Requests         int64                 `json:"requests"`
	ProfitCNY        *float64              `json:"profit_cny"`
	PaybackMultiple  *float64              `json:"payback_multiple"`
	PaybackStatus    string                `json:"payback_status"`
	GroupBreakdown   []AccountPaybackGroup `json:"group_breakdown"`
}

type AccountPaybackSnapshot struct {
	RelistProxies          []RelistProxy       `json:"relist_proxies,omitempty"`
	FirstPurchaseSupported bool                `json:"first_purchase_supported"`
	Preview                bool                `json:"preview"`
	SnapshotDay            string              `json:"snapshot_day,omitempty"`
	BoundProxyCount        *int                `json:"bound_proxy_count,omitempty"`
	Entries                []AccountCostEntry  `json:"entries"`
	Accounts               []AccountPaybackRow `json:"accounts"`
}

func NewAccountPaybackSnapshot(ctx context.Context, db *sql.DB) (*AccountPaybackSnapshot, error) {
	entries, err := listAccountCostEntries(ctx, db)
	if err != nil {
		return nil, err
	}
	accounts, err := listAccountPaybackRows(ctx, db)
	if err != nil {
		return nil, err
	}
	snapshot := &AccountPaybackSnapshot{FirstPurchaseSupported: !paybackPreview, Preview: paybackPreview, Entries: entries, Accounts: accounts}
	if paybackPreview {
		// 预览库是静态快照。没有统一截止日时宁可不估算，也不用服务器当前时间。
		var day sql.NullString
		if err := db.QueryRowContext(ctx, `SELECT CASE WHEN min(snapshot_at) = max(snapshot_at)
			AND count(snapshot_at) = count(*) THEN to_char(max(snapshot_at) AT TIME ZONE 'Asia/Shanghai', 'YYYY-MM-DD') END
			FROM payback_preview.activity`).Scan(&day); err == nil && day.Valid {
			snapshot.SnapshotDay = day.String
		}
	} else {
		if err := loadLifecycles(ctx, db, accounts); err != nil {
			return nil, err
		}
		// 只提供费用核对所需的计数，不传代理明细。
		var count int
		err := db.QueryRowContext(ctx, `SELECT count(DISTINCT a.proxy_id)
			FROM accounts a JOIN proxies p ON p.id = a.proxy_id
			WHERE a.deleted_at IS NULL AND p.deleted_at IS NULL AND p.status = $1
			AND (p.expires_at IS NULL OR p.expires_at > now())`, StatusActive).Scan(&count)
		if err == nil {
			snapshot.BoundProxyCount = &count
		}
	}
	return snapshot, nil
}

func CreateAccountCostEntry(ctx context.Context, db *sql.DB, input *AccountCostEntryInput) (*AccountCostEntry, error) {
	if input != nil && input.FillPurchaseSourceOnly {
		return nil, &AccountCostLedgerError{Kind: ErrAccountCostLedgerValidation, Message: "只能为已有成本流水补录购买来源"}
	}
	normalized, purchasedAt, expiresAt, err := normalizeAccountCostInput(input)
	if err != nil {
		return nil, err
	}
	// 对同一邮箱串行化新增流水。锁与查重分两条语句，等待后可见已提交的首购。
	tx, err := db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	if _, err = tx.ExecContext(ctx, `SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`, "account-cost:"+normalized.AccountEmail); err != nil {
		return nil, err
	}
	if normalized.FirstPurchaseOnly {
		var exists bool
		if err = tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM account_cost_ledger WHERE account_email=$1)`, normalized.AccountEmail).Scan(&exists); err != nil {
			return nil, err
		}
		if exists {
			return nil, &AccountCostLedgerError{Kind: ErrAccountCostLedgerValidation, Message: "已有成本流水，不得重复首购"}
		}
	}
	var id int64
	err = tx.QueryRowContext(ctx, `
		INSERT INTO account_cost_ledger
			(account_email, purchase_price_cny, purchased_at, expires_at, plan_type, account_type,
			 group_name_snapshot, rate_multiplier_snapshot, notes, purchase_source)
		VALUES ($1, $2, $3, $4, NULLIF($5, ''), NULLIF($6, ''), NULLIF($7, ''), $8, NULLIF($9, ''), COALESCE($10, ''))
		RETURNING id`,
		normalized.AccountEmail, normalized.PurchasePriceCNY, purchasedAt, expiresAt,
		normalized.PlanType, normalized.AccountType, normalized.GroupNameSnapshot,
		normalized.RateMultiplierSnapshot, normalized.Notes, normalized.PurchaseSource,
	).Scan(&id)
	if err != nil {
		return nil, err
	}
	if err = tx.Commit(); err != nil {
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
	if normalized.FillPurchaseSourceOnly {
		if paybackPreview || normalized.PurchaseSource == nil || *normalized.PurchaseSource == "" {
			return nil, &AccountCostLedgerError{Kind: ErrAccountCostLedgerValidation, Message: "仅非预览环境可补录，购买来源不能为空"}
		}
		// 仅在同一条语句内核对身份、判空和回读，避免覆盖并发录入的来源。
		row := db.QueryRowContext(ctx, `
			UPDATE account_cost_ledger SET purchase_source = $3, updated_at = NOW()
			WHERE id = $1 AND LOWER(BTRIM(account_email)) = $2 AND purchase_source = ''
			RETURNING `+accountCostEntryColumns, id, normalized.AccountEmail, *normalized.PurchaseSource)
		entry, err := scanAccountCostEntry(row)
		if errors.Is(err, sql.ErrNoRows) {
			return nil, &AccountCostLedgerError{Kind: ErrAccountCostLedgerValidation, Message: "流水与邮箱不匹配或购买来源已填写"}
		}
		if err != nil {
			return nil, err
		}
		return &entry, nil
	}
	result, err := db.ExecContext(ctx, `
		UPDATE account_cost_ledger
		SET account_email = $2, purchase_price_cny = $3, purchased_at = $4, expires_at = $5,
		    plan_type = NULLIF($6, ''), account_type = NULLIF($7, ''),
		    group_name_snapshot = NULLIF($8, ''), rate_multiplier_snapshot = $9,
		    notes = NULLIF($10, ''), purchase_source = COALESCE($11, purchase_source), updated_at = NOW()
		WHERE id = $1`, id, normalized.AccountEmail, normalized.PurchasePriceCNY, purchasedAt, expiresAt,
		normalized.PlanType, normalized.AccountType, normalized.GroupNameSnapshot,
		normalized.RateMultiplierSnapshot, normalized.Notes, normalized.PurchaseSource)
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

func normalizeAccountCostInput(input *AccountCostEntryInput) (*AccountCostEntryInput, *time.Time, *time.Time, error) {
	if input == nil {
		return nil, nil, nil, &AccountCostLedgerError{Kind: ErrAccountCostLedgerValidation, Message: "账号成本参数不能为空"}
	}
	out := *input
	out.AccountEmail = strings.ToLower(strings.TrimSpace(out.AccountEmail))
	if out.AccountEmail == "" || !strings.Contains(out.AccountEmail, "@") {
		return nil, nil, nil, &AccountCostLedgerError{Kind: ErrAccountCostLedgerValidation, Message: "账号邮箱格式无效"}
	}
	if out.PurchaseSource != nil {
		source := strings.TrimSpace(*out.PurchaseSource)
		if utf8.RuneCountInString(source) > 100 {
			return nil, nil, nil, &AccountCostLedgerError{Kind: ErrAccountCostLedgerValidation, Message: "购买来源不能超过 100 个字符"}
		}
		out.PurchaseSource = &source
	}
	if out.PurchasePriceCNY == nil {
		zero := 0.0
		out.PurchasePriceCNY = &zero
	}
	if *out.PurchasePriceCNY < 0 {
		return nil, nil, nil, &AccountCostLedgerError{Kind: ErrAccountCostLedgerValidation, Message: "买入价格不能小于 0"}
	}
	if out.RateMultiplierSnapshot != nil && *out.RateMultiplierSnapshot <= 0 {
		return nil, nil, nil, &AccountCostLedgerError{Kind: ErrAccountCostLedgerValidation, Message: "分组倍率必须大于 0"}
	}
	var purchasedAt *time.Time
	if strings.TrimSpace(out.PurchasedAt) != "" {
		t, err := parseAccountCostTime(out.PurchasedAt)
		if err != nil {
			return nil, nil, nil, &AccountCostLedgerError{Kind: ErrAccountCostLedgerValidation, Message: "购入日期格式无效"}
		}
		purchasedAt = &t
	}
	var expiresAt *time.Time
	if out.ExpiresAt != nil && strings.TrimSpace(*out.ExpiresAt) != "" {
		t, err := parseAccountCostTime(*out.ExpiresAt)
		if err != nil {
			return nil, nil, nil, &AccountCostLedgerError{Kind: ErrAccountCostLedgerValidation, Message: "到期日期格式无效，应为 YYYY-MM-DD 或 RFC3339"}
		}
		expiresAt = &t
	}
	if out.FirstPurchaseOnly && (purchasedAt == nil || expiresAt == nil || expiresAt.Before(*purchasedAt) || out.GroupNameSnapshot == "" || out.RateMultiplierSnapshot == nil) {
		return nil, nil, nil, &AccountCostLedgerError{Kind: ErrAccountCostLedgerValidation, Message: "首购需要购入日、真实到期日及分组倍率快照"}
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

const accountCostEntryColumns = `id, account_email, purchase_price_cny, purchased_at, expires_at, COALESCE(plan_type, ''),
	COALESCE(account_type, ''), COALESCE(group_name_snapshot, ''), rate_multiplier_snapshot,
	COALESCE(notes, ''), purchase_source`

func listAccountCostEntries(ctx context.Context, db *sql.DB) ([]AccountCostEntry, error) {
	rows, err := db.QueryContext(ctx, `
		SELECT `+accountCostEntryColumns+`
		FROM account_cost_ledger
		ORDER BY purchased_at DESC NULLS LAST, id DESC`)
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
		SELECT `+accountCostEntryColumns+`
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
	var purchasedAt sql.NullTime
	var expiresAt sql.NullTime
	if err := scanner.Scan(&entry.ID, &entry.AccountEmail, &price, &purchasedAt, &expiresAt, &entry.PlanType,
		&entry.AccountType, &entry.GroupNameSnapshot, &rate, &entry.Notes, &entry.PurchaseSource); err != nil {
		return entry, err
	}
	if price.Valid {
		entry.PurchasePriceCNY = &price.Float64
	}
	if rate.Valid {
		entry.RateMultiplierSnapshot = &rate.Float64
	}
	if purchasedAt.Valid {
		entry.PurchasedAt = purchasedAt.Time.Format(time.RFC3339)
	}
	if expiresAt.Valid {
		value := expiresAt.Time.Format(time.RFC3339)
		entry.ExpiresAt = &value
	}
	return entry, nil
}

// 成本与用量各自聚合后再关联，避免续费或多分组导致收入重复。
func listAccountPaybackRows(ctx context.Context, db *sql.DB) ([]AccountPaybackRow, error) {
	rows, err := db.QueryContext(ctx, `WITH activity AS (`+paybackActivitySQL+`),
 costs AS (
  SELECT account_email, sum(coalesce(purchase_price_cny,0)) AS amount, count(*) AS entries,
         count(*) FILTER (WHERE purchase_price_cny > 0) AS priced,
         (array_agg(plan_type ORDER BY purchased_at DESC NULLS LAST,id DESC))[1] AS plan
  FROM account_cost_ledger GROUP BY account_email
 )
 SELECT coalesce(a.email,c.account_email),coalesce(nullif(a.plan,''),c.plan,''),
        coalesce(a.status,'not_found'),coalesce(a.schedulable,false),
        c.amount,coalesce(c.entries,0),coalesce(c.priced,0),
        coalesce(a.group_name,'未分组'),coalesce(a.multiplier,0),coalesce(a.requests,0),
        coalesce(a.standard,0),coalesce(a.billed,0),a.group_id
 FROM activity a FULL JOIN costs c ON c.account_email=a.email
 ORDER BY 1, 12 DESC, 8`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := make([]AccountPaybackRow, 0)
	for rows.Next() {
		var r AccountPaybackRow
		var g AccountPaybackGroup
		if err := rows.Scan(&r.AccountEmail, &r.PlanType, &r.AccountStatus, &r.Schedulable, &r.CostCNY,
			&r.CostEntryCount, &r.PricedEntryCount, &g.GroupName, &g.RateMultiplier, &g.Requests, &g.OfficialUSD, &g.ActualCNY, &g.GroupID); err != nil {
			return nil, err
		}
		if len(result) == 0 || result[len(result)-1].AccountEmail != r.AccountEmail {
			r.GroupBreakdown = []AccountPaybackGroup{}
			result = append(result, r)
		}
		row := &result[len(result)-1]
		if g.Requests > 0 {
			row.GroupBreakdown = append(row.GroupBreakdown, g)
			row.Requests += g.Requests
			row.OfficialUSD += g.OfficialUSD
			// 本站 1 余额单位 = ¥1，actual_cost 已包含请求倍率。
			row.ActualCNY += g.ActualCNY
		}
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	for i := range result {
		finishAccountPayback(&result[i])
	}
	sort.SliceStable(result, func(i, j int) bool { return result[i].ActualCNY > result[j].ActualCNY })
	return result, nil
}

func finishAccountPayback(row *AccountPaybackRow) {
	row.CostComplete = row.CostEntryCount > 0 && row.CostEntryCount == row.PricedEntryCount && row.CostCNY != nil && *row.CostCNY > 0
	row.ProfitCNY = nil
	row.PaybackMultiple = nil
	if row.CostComplete {
		profit := math.Round((row.ActualCNY-*row.CostCNY)*100) / 100
		multiple := row.ActualCNY / *row.CostCNY
		row.ProfitCNY = &profit
		row.PaybackMultiple = &multiple
	}
	row.PaybackStatus = accountPaybackStatus(*row)
}

func (s *CostLedgerService) GetAccountPayback(ctx context.Context) (*AccountPaybackSnapshot, error) {
	snapshot, err := NewAccountPaybackSnapshot(ctx, s.db)
	if err != nil || paybackPreview {
		return snapshot, err
	}
	// 财务只读 Key 仍可读取原账目，但不返回代理选择、分组或操作快照；全功能管理 Key 放行生命周期。
	if adminaccess.RestrictedFromContext(ctx) != nil {
		for i := range snapshot.Accounts {
			if l := snapshot.Accounts[i].Lifecycle; l != nil {
				l.Workflow = nil
			}
		}
		return snapshot, nil
	}
	proxies, choices, err := s.lifecycleProxies(ctx, s.db)
	if err != nil {
		return nil, err
	}
	for i := range snapshot.Accounts {
		l := snapshot.Accounts[i].Lifecycle
		if l == nil || l.Workflow == nil {
			continue
		}
		if l.ProxyID != nil {
			if p, ok := proxies[*l.ProxyID]; ok {
				l.ProxyLabel = p.Label
				l.ProxyUsed = p.Used
			}
		}
		if l.Handling == "relisting" || l.Handling == "offboarded" {
			snapshot.RelistProxies = choices
		}
	}
	return snapshot, nil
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
	if row.ProfitCNY != nil && *row.ProfitCNY == 0 {
		return "paid_back"
	}
	if row.AccountStatus == "error" || row.AccountStatus == "disabled" || !row.Schedulable {
		return "failed_unpaid"
	}
	return "unpaid"
}
