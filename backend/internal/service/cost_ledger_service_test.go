//go:build unit

package service

import (
	"testing"

	"github.com/stretchr/testify/require"
)

func TestNormalizeCostLedgerItemInput(t *testing.T) {
	plus := "plus"
	start := int64(38)
	end := int64(77)
	input := &CostLedgerItemInput{
		Category:       " account ",
		Name:           "  Plus 批次  ",
		AmountCny:      404.004,
		Quantity:       40,
		CycleDays:      30,
		PurchasedAt:    costLedgerTestStrPtr("2026-12-22"),
		PlanType:       &plus,
		AccountIDStart: &start,
		AccountIDEnd:   &end,
	}

	normalized, purchasedAt, err := normalizeCostLedgerItemInput(input)
	require.NoError(t, err)
	require.NotNil(t, normalized)
	require.Equal(t, "account", normalized.Category)
	require.Equal(t, "Plus 批次", normalized.Name)
	require.InDelta(t, 404.0, normalized.AmountCny, 0.0001)
	require.Equal(t, "plus", *normalized.PlanType)
	require.NotNil(t, purchasedAt)
	require.Equal(t, 2026, purchasedAt.Year())
}

func TestNormalizeCostLedgerItemInputRejectsInvalidCases(t *testing.T) {
	plan := "plus"
	start := int64(38)
	end := int64(77)
	ids := []int64{38, 39}

	cases := []struct {
		name  string
		input CostLedgerItemInput
	}{
		{
			name:  "account missing plan",
			input: CostLedgerItemInput{Category: "account", Name: "Plus", AmountCny: 10, Quantity: 1, CycleDays: 30},
		},
		{
			name:  "non-account with plan",
			input: CostLedgerItemInput{Category: "proxy", Name: "IP", AmountCny: 10, Quantity: 1, CycleDays: 30, PlanType: &plan},
		},
		{
			name:  "zero amount",
			input: CostLedgerItemInput{Category: "proxy", Name: "IP", AmountCny: 0, Quantity: 1, CycleDays: 30},
		},
		{
			name:  "zero quantity",
			input: CostLedgerItemInput{Category: "proxy", Name: "IP", AmountCny: 10, Quantity: 0, CycleDays: 30},
		},
		{
			name:  "both ids and range",
			input: CostLedgerItemInput{Category: "account", Name: "Plus", AmountCny: 10, Quantity: 1, CycleDays: 30, PlanType: &plan, AccountIDs: ids, AccountIDStart: &start, AccountIDEnd: &end},
		},
		{
			name:  "reversed range",
			input: CostLedgerItemInput{Category: "account", Name: "Plus", AmountCny: 10, Quantity: 1, CycleDays: 30, PlanType: &plan, AccountIDStart: &end, AccountIDEnd: &start},
		},
		{
			name:  "bad date",
			input: CostLedgerItemInput{Category: "proxy", Name: "IP", AmountCny: 10, Quantity: 1, CycleDays: 30, PurchasedAt: costLedgerTestStrPtr("not-a-date")},
		},
		{
			name:  "only start",
			input: CostLedgerItemInput{Category: "account", Name: "Plus", AmountCny: 10, Quantity: 1, CycleDays: 30, PlanType: &plan, AccountIDStart: &start},
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, _, err := normalizeCostLedgerItemInput(&tc.input)
			require.Error(t, err)
			require.ErrorIs(t, err, ErrCostLedgerValidation)
		})
	}
}

func costLedgerTestStrPtr(v string) *string { return &v }

func TestValidateCostLedgerAccountQuantity(t *testing.T) {
	input := &CostLedgerItemInput{Category: "account", Quantity: 11}
	require.NoError(t, validateCostLedgerAccountQuantity(input, nil))
	require.NoError(t, validateCostLedgerAccountQuantity(input, []int64{1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11}))
	err := validateCostLedgerAccountQuantity(input, []int64{1, 2, 3})
	require.ErrorIs(t, err, ErrCostLedgerValidation)
	require.Contains(t, err.Error(), "绑定账号数量（3）与采购数量（11）不一致")
}
