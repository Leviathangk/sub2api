package service

// openAIModelSupportsFlex 判断模型是否支持 OpenAI Flex 档位。
// 以官方 pricing.md 的 Flex pricing data 为准：GPT-6.3 Astra、GPT-6.2 Astra、
// GPT-6.2 Sol 不提供 Flex，旧模型中只列出下列支持 Flex 的型号；其余模型
// （含未知/内部模型）不按 Flex 0.5x 结算。
func openAIModelSupportsFlex(model string) bool {
	normalized := normalizeKnownOpenAICodexModel(model)
	switch normalized {
	case "gpt-6-astra",
		"gpt-6.1-sol",
		"gpt-6.1-terra",
		"gpt-6-luna",
		"gpt-6-sol",
		"gpt-5.6-sol",
		"gpt-5.6-terra",
		"gpt-5.6-luna",
		"gpt-5.5",
		"gpt-5.5-pro",
		"gpt-5.4",
		"gpt-5.4-pro",
		"gpt-5.4-mini",
		"gpt-5.2":
		return true
	default:
		return false
	}
}

// normalizeOpenAIServiceTierForModel 把模型不支持的 service_tier 归一到可结算档位：
//   - 不支持的 ultrafast → 支持 Fast 的模型降级为 priority（Fast），否则按 Standard；
//   - 不支持的 flex → 去掉 service_tier，按 Standard 结算。
//
// 请求转发与计费都走这里，保证模型不会被按未开放的档位计费。
func normalizeOpenAIServiceTierForModel(model, tier string) string {
	normalizedTier := normalizedOpenAIServiceTierValue(tier)
	if normalizedTier == "" {
		return ""
	}
	switch normalizedTier {
	case OpenAIFastTierUltrafast:
		if openAIModelSupportsUltrafast(model) {
			return normalizedTier
		}
		if openAIModelFastPricingRatio(normalizeKnownOpenAICodexModel(model)) > 0 {
			return OpenAIFastTierPriority
		}
		return ""
	case OpenAIFastTierFlex:
		if !openAIModelSupportsFlex(model) {
			return ""
		}
		return normalizedTier
	default:
		return normalizedTier
	}
}
