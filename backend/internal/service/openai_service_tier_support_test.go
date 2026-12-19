//go:build unit

package service

import (
	"context"
	"testing"
	"time"

	"github.com/Wei-Shaw/sub2api/internal/pkg/ctxkey"
	"github.com/stretchr/testify/require"
	"github.com/tidwall/gjson"
)

func TestNormalizeOpenAIServiceTierForModel(t *testing.T) {
	tests := []struct {
		model string
		tier  string
		want  string
	}{
		// 支持 Ultrafast 的四个模型保留原档位。
		{"gpt-6.2-sol", "ultrafast", "ultrafast"},
		{"gpt-6.2-astra", "ultrafast", "ultrafast"},
		{"gpt-6-astra", "ultrafast", "ultrafast"},
		{"gpt-6.1-sol", "ultrafast", "ultrafast"},
		// 不支持 Ultrafast 但支持 Fast 的模型降级到 Fast。
		{"gpt-6.3-astra", "ultrafast", "priority"},
		{"gpt-5.6-sol", "ultrafast", "priority"},
		{"gpt-5.5", "ultrafast", "priority"},
		{"gpt-5.4-mini", "ultrafast", "priority"},
		// 既不支持 Ultrafast 也没有公开 Fast 价的模型回落到 Standard。
		{"codex-auto-review", "ultrafast", ""},
		{"unknown-model", "ultrafast", ""},
		// Flex 支持官方列出的模型。
		{"gpt-5.6-sol", "flex", "flex"},
		{"gpt-5.4-mini", "flex", "flex"},
		{"gpt-5.5-pro", "flex", "flex"},
		// Flex 不支持的模型去掉 service_tier，按 Standard 结算。
		{"gpt-6.3-astra", "flex", ""},
		{"gpt-6.2-astra", "flex", ""},
		{"gpt-6.2-sol", "flex", ""},
		{"gpt-5.4-nano", "flex", ""},
		{"codex-auto-review", "flex", ""},
		// 其他档位保持原有归一化。
		{"gpt-5.6-sol", "fast", "priority"},
		{"gpt-5.6-sol", "", ""},
	}
	for _, tt := range tests {
		require.Equal(t, tt.want, normalizeOpenAIServiceTierForModel(tt.model, tt.tier), tt.model+" "+tt.tier)
	}
}

func TestBillingNormalizesUnsupportedServiceTierForModel(t *testing.T) {
	svc := newTestBillingService()
	tokens := UsageTokens{InputTokens: 1000, OutputTokens: 200}
	at := time.Date(2026, 12, 19, 0, 0, 0, 0, time.UTC)

	calculate := func(model, tier string) *CostBreakdown {
		enabled := true
		cost, err := svc.CalculateCostUnified(CostInput{
			Model:                     model,
			Tokens:                    tokens,
			RateMultiplier:            1,
			ServiceTier:               tier,
			PricingAt:                 at,
			LongContextBillingEnabled: &enabled,
		})
		require.NoError(t, err, model+" "+tier)
		return cost
	}

	// 不支持 Ultrafast 的 gpt-5.5 按 Fast 2.5x 结算，而不是通用 2x。
	base55 := calculate("gpt-5.5", "")
	fast55 := calculate("gpt-5.5", "priority")
	ultra55 := calculate("gpt-5.5", "ultrafast")
	require.InDelta(t, fast55.TotalCost, ultra55.TotalCost, 1e-12)
	require.InDelta(t, base55.TotalCost*2.5, ultra55.TotalCost, 1e-12)

	// Flex 不支持的模型按 Standard 结算。
	for _, model := range []string{"gpt-6.3-astra", "gpt-6.2-astra", "gpt-6.2-sol"} {
		base := calculate(model, "")
		flex := calculate(model, "flex")
		require.InDelta(t, base.TotalCost, flex.TotalCost, 1e-12, model)
	}
	// Flex 支持的模型仍按 0.5x 结算。
	base56 := calculate("gpt-5.6-sol", "")
	flex56 := calculate("gpt-5.6-sol", "flex")
	require.InDelta(t, base56.TotalCost*0.5, flex56.TotalCost, 1e-12)

	// 支持的 Ultrafast 模型仍按专属倍率结算。
	base62 := calculate("gpt-6.2-sol", "")
	ultra62 := calculate("gpt-6.2-sol", "ultrafast")
	require.InDelta(t, base62.TotalCost*3, ultra62.TotalCost, 1e-12)
}

func TestApplyOpenAIFastPolicyToBody_ModelUnsupportedTierFallback(t *testing.T) {
	svc := newOpenAIGatewayServiceWithSettings(t, DefaultOpenAIFastPolicySettings())
	account := &Account{Platform: PlatformOpenAI, Type: AccountTypeOAuth}

	t.Run("unsupported ultrafast downgrades to fast", func(t *testing.T) {
		updated, err := svc.applyOpenAIFastPolicyToBody(context.Background(), account, "gpt-5.6-sol",
			[]byte(`{"model":"gpt-5.6-sol","service_tier":"ultrafast"}`))
		require.NoError(t, err)
		require.Equal(t, OpenAIFastTierPriority, gjson.GetBytes(updated, "service_tier").String())
	})

	t.Run("unsupported ultrafast without fast strips tier", func(t *testing.T) {
		updated, err := svc.applyOpenAIFastPolicyToBody(context.Background(), account, "codex-auto-review",
			[]byte(`{"model":"codex-auto-review","service_tier":"ultrafast"}`))
		require.NoError(t, err)
		require.False(t, gjson.GetBytes(updated, "service_tier").Exists())
	})

	t.Run("unsupported flex strips tier", func(t *testing.T) {
		for _, model := range []string{"gpt-6.3-astra", "gpt-6.2-astra", "gpt-6.2-sol"} {
			updated, err := svc.applyOpenAIFastPolicyToBody(context.Background(), account, model,
				[]byte(`{"model":"`+model+`","service_tier":"flex"}`))
			require.NoError(t, err, model)
			require.False(t, gjson.GetBytes(updated, "service_tier").Exists(), model)
		}
	})

	t.Run("supported ultrafast and flex stay", func(t *testing.T) {
		updated, err := svc.applyOpenAIFastPolicyToBody(context.Background(), account, "gpt-6.2-sol",
			[]byte(`{"model":"gpt-6.2-sol","service_tier":"ultrafast"}`))
		require.NoError(t, err)
		require.Equal(t, OpenAIFastTierUltrafast, gjson.GetBytes(updated, "service_tier").String())

		updated, err = svc.applyOpenAIFastPolicyToBody(context.Background(), account, "gpt-5.6-sol",
			[]byte(`{"model":"gpt-5.6-sol","service_tier":"flex"}`))
		require.NoError(t, err)
		require.Equal(t, OpenAIFastTierFlex, gjson.GetBytes(updated, "service_tier").String())
	})
}

func TestApplyOpenAIFastPolicyToWSResponseCreate_ModelUnsupportedTierFallback(t *testing.T) {
	svc := newOpenAIGatewayServiceWithSettings(t, DefaultOpenAIFastPolicySettings())
	account := &Account{Platform: PlatformOpenAI, Type: AccountTypeOAuth}
	ctx := context.WithValue(context.Background(), ctxkey.Group, &Group{
		ID: 7, Platform: PlatformOpenAI, Status: StatusActive, Hydrated: true,
	})

	updated, blocked, err := svc.applyOpenAIFastPolicyToWSResponseCreate(ctx, account, "gpt-6.2-sol",
		[]byte(`{"type":"response.create","model":"gpt-6.2-sol","service_tier":"flex"}`))
	require.NoError(t, err)
	require.Nil(t, blocked)
	require.False(t, gjson.GetBytes(updated, "service_tier").Exists())

	updated, blocked, err = svc.applyOpenAIFastPolicyToWSResponseCreate(ctx, account, "gpt-5.6-sol",
		[]byte(`{"type":"response.create","model":"gpt-5.6-sol","service_tier":"ultrafast"}`))
	require.NoError(t, err)
	require.Nil(t, blocked)
	require.Equal(t, OpenAIFastTierPriority, gjson.GetBytes(updated, "service_tier").String())
}
