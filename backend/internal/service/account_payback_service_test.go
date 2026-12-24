package service

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/stretchr/testify/require"
)

func accountCostRows(source string) *sqlmock.Rows {
	return sqlmock.NewRows([]string{"id", "account_email", "purchase_price_cny", "purchased_at", "expires_at", "plan_type", "account_type", "group_name_snapshot", "rate_multiplier_snapshot", "notes", "purchase_source"}).
		AddRow(7, "a@example.test", 12.5, nil, nil, "plus", "openai", "", nil, "备注", source)
}

func TestAccountCostPurchaseSourceLength(t *testing.T) {
	limit := strings.Repeat("店🛒", 50)
	source := "　" + limit + "\n"
	input := &AccountCostEntryInput{AccountEmail: "a@example.test", PurchaseSource: &source}
	out, _, _, err := normalizeAccountCostInput(input)
	require.NoError(t, err)
	require.Equal(t, limit, *out.PurchaseSource)
	source = limit + "店"
	_, _, _, err = normalizeAccountCostInput(input)
	require.ErrorIs(t, err, ErrAccountCostLedgerValidation)
}

func TestAccountCostPurchaseSourceWrites(t *testing.T) {
	for _, tc := range []struct {
		name, payload string
		arg           any
		want          string
		create        bool
	}{
		{"default", `{}`, nil, "", true},
		{"create", `{"purchase_source":" 店 A "}`, "店 A", "店 A", true},
		{"legacy", `{}`, nil, "原来源", false},
		{"clear", `{"purchase_source":""}`, "", "", false},
		{"edit", `{"purchase_source":" 店 B "}`, "店 B", "店 B", false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			db, mock, err := sqlmock.New()
			require.NoError(t, err)
			defer db.Close()
			price := 12.5
			input := AccountCostEntryInput{AccountEmail: "a@example.test", PurchasePriceCNY: &price, Notes: "备注"}
			require.NoError(t, json.Unmarshal([]byte(tc.payload), &input))
			if tc.create {
				mock.ExpectBegin()
				mock.ExpectExec("SELECT pg_advisory_xact_lock").WillReturnResult(sqlmock.NewResult(0, 1))
				mock.ExpectQuery(`INSERT INTO account_cost_ledger .*notes, purchase_source\).*COALESCE\(\$10, ''\)`).
					WithArgs(input.AccountEmail, price, nil, nil, "", "", "", nil, input.Notes, tc.arg).
					WillReturnRows(sqlmock.NewRows([]string{"id"}).AddRow(7))
				mock.ExpectCommit()
			} else {
				mock.ExpectExec(`UPDATE account_cost_ledger .*purchase_source = COALESCE\(\$11, purchase_source\)`).
					WithArgs(7, input.AccountEmail, price, nil, nil, "", "", "", nil, input.Notes, tc.arg).
					WillReturnResult(sqlmock.NewResult(0, 1))
			}
			mock.ExpectQuery(`SELECT id, account_email.*purchase_source FROM account_cost_ledger WHERE id = \$1`).WithArgs(7).WillReturnRows(accountCostRows(tc.want))
			var entry *AccountCostEntry
			if tc.create {
				entry, err = CreateAccountCostEntry(context.Background(), db, &input)
			} else {
				entry, err = UpdateAccountCostEntry(context.Background(), db, 7, &input)
			}
			require.NoError(t, err)
			require.Equal(t, tc.want, entry.PurchaseSource)
			require.Equal(t, input.Notes, entry.Notes)
			require.NoError(t, mock.ExpectationsWereMet())
		})
	}
}

func TestAccountCostFillPurchaseSourceOnly(t *testing.T) {
	ctx := context.Background()
	var input AccountCostEntryInput
	require.NoError(t, json.Unmarshal([]byte(`{"fill_purchase_source_only":true,"account_email":" A@Example.test ","purchase_source":" 店 A "}`), &input))
	_, err := CreateAccountCostEntry(ctx, nil, &input)
	require.ErrorIs(t, err, ErrAccountCostLedgerValidation)
	blank := "　 "
	for _, invalid := range []AccountCostEntryInput{
		{FillPurchaseSourceOnly: true, AccountEmail: input.AccountEmail},
		{FillPurchaseSourceOnly: true, AccountEmail: input.AccountEmail, PurchaseSource: &blank},
		{FillPurchaseSourceOnly: true, AccountEmail: " ", PurchaseSource: input.PurchaseSource},
	} {
		_, err = UpdateAccountCostEntry(ctx, nil, 7, &invalid)
		require.ErrorIs(t, err, ErrAccountCostLedgerValidation)
	}
	if paybackPreview {
		_, err = UpdateAccountCostEntry(ctx, nil, 7, &input)
		require.ErrorIs(t, err, ErrAccountCostLedgerValidation)
		return
	}
	db, mock, err := sqlmock.New()
	require.NoError(t, err)
	defer db.Close()
	const fill = `^UPDATE account_cost_ledger SET purchase_source = \$3, updated_at = NOW\(\) WHERE id = \$1 AND LOWER\(BTRIM\(account_email\)\) = \$2 AND purchase_source = '' RETURNING id, account_email, .*purchase_source$`
	mock.ExpectQuery(fill).WithArgs(7, "a@example.test", "店 A").WillReturnRows(accountCostRows("店 A"))
	entry, err := UpdateAccountCostEntry(ctx, db, 7, &input)
	require.NoError(t, err)
	require.Equal(t, "店 A", entry.PurchaseSource)
	require.Equal(t, "备注", entry.Notes)
	require.Equal(t, 12.5, *entry.PurchasePriceCNY)
	// 已填、邮箱不符或流水不存在都会返回零行，不能回退到普通编辑。
	mock.ExpectQuery(fill).WithArgs(7, "a@example.test", "店 A").WillReturnRows(sqlmock.NewRows([]string{"id"}))
	_, err = UpdateAccountCostEntry(ctx, db, 7, &input)
	require.ErrorIs(t, err, ErrAccountCostLedgerValidation)
	require.NoError(t, mock.ExpectationsWereMet())
}

func TestAccountPaybackBoundProxyCount(t *testing.T) {
	db, mock, err := sqlmock.New()
	require.NoError(t, err)
	defer db.Close()
	mock.ExpectQuery(`SELECT id, account_email.*purchase_source FROM account_cost_ledger`).WillReturnRows(accountCostRows("店 A"))
	mock.ExpectQuery("WITH activity AS").WillReturnRows(sqlmock.NewRows([]string{"email"}))
	if paybackPreview {
		mock.ExpectQuery(`SELECT CASE WHEN min\(snapshot_at\)`).
			WillReturnRows(sqlmock.NewRows([]string{"day"}).AddRow("2026-12-23"))
	} else {
		mock.ExpectQuery(`SELECT count\(DISTINCT a.proxy_id\)`).WithArgs(StatusActive).
			WillReturnRows(sqlmock.NewRows([]string{"count"}).AddRow(20))
	}
	snapshot, err := NewAccountPaybackSnapshot(context.Background(), db)
	require.NoError(t, err)
	require.Len(t, snapshot.Entries, 1)
	encoded, err := json.Marshal(snapshot.Entries[0])
	require.NoError(t, err)
	require.Contains(t, string(encoded), `"purchase_source":"店 A"`)
	require.Equal(t, "备注", snapshot.Entries[0].Notes)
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
