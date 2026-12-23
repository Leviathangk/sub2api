package service

import (
	"testing"

	"github.com/stretchr/testify/require"
)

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
