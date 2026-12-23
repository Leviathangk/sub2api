package service

import (
	"github.com/stretchr/testify/require"
	"testing"
)

func TestAccountPaybackPendingPrices(t *testing.T) {
	input, purchase, expiry, err := normalizeAccountCostInput(&AccountCostEntryInput{AccountEmail: " A@Example.test "})
	require.NoError(t, err)
	require.Equal(t, "a@example.test", input.AccountEmail)
	require.Nil(t, purchase)
	require.Nil(t, expiry)
	require.Equal(t, 0.0, *input.PurchasePriceCNY)
	for _, n := range []int{0, 1, 2} {
		r := AccountPaybackRow{CostEntryCount: n, ActualUSD: 20}
		if n > 0 {
			r.CostCNY = input.PurchasePriceCNY
		}
		if n == 2 {
			cost := 10.0
			r.CostCNY = &cost
			r.PricedEntryCount = 1
		}
		finishAccountPayback(&r, 5)
		require.Equal(t, 100.0, r.ActualCNY)
		require.Equal(t, "missing_cost", r.PaybackStatus)
		require.False(t, r.CostComplete)
		require.Nil(t, r.ProfitCNY)
		require.Nil(t, r.PaybackMultiple)
	}
}

func TestAccountPaybackPriced(t *testing.T) {
	cost := 10.0
	r := AccountPaybackRow{CostCNY: &cost, CostEntryCount: 1, PricedEntryCount: 1, Schedulable: true, ActualUSD: 20}
	finishAccountPayback(&r, 5)
	require.Equal(t, "profitable", r.PaybackStatus)
	require.Equal(t, 90.0, *r.ProfitCNY)
	require.Equal(t, 10.0, *r.PaybackMultiple)
	r.ActualUSD = 2
	finishAccountPayback(&r, 5)
	require.Equal(t, "paid_back", r.PaybackStatus)
	r.ActualUSD = 1
	finishAccountPayback(&r, 5)
	require.Equal(t, "unpaid", r.PaybackStatus)
}
