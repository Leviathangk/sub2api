import { describe, expect, it } from 'vitest'
import catalog from '../data/modelCatalog.json'
import { adaptPlazaResponse, firstOfficialTier, firstTier, normalizeIntervals } from '../lib/adapter'
import { formatRate, formatTokenCount, officialPerUnit, paidPerUnit } from '../lib/format'

const samplePayload = {
  description: '',
  groups: [
    {
      id: 2,
      name: 'Codex-Pro',
      description: 'Codex Plus 账号池，0.3x 分组倍率',
      platform: 'openai',
      subscription_type: 'standard',
      rate_multiplier: 0.3,
      long_context_pricing_enabled: true,
      models: [
        {
          name: 'gpt-6-luna',
          platform: 'openai',
          pricing: {
            billing_mode: 'token',
            input_price: 1e-7,
            output_price: 5e-7,
            cache_write_price: 1.25e-7,
            cache_write_12h_price: 2.5e-7,
            cache_read_price: 1e-8,
            intervals: [
              {
                min_tokens: 0,
                max_tokens: 272000,
                tier_label: '≤272K',
                input_price: 1e-7,
                output_price: 5e-7,
                cache_read_price: 1e-8,
                cache_write_price: 1.25e-7,
                cache_write_12h_price: 2.5e-7
              },
              {
                min_tokens: 272000,
                max_tokens: null,
                tier_label: '>272K',
                input_price: 2e-7,
                output_price: 7.5e-7,
                cache_read_price: 2e-8,
                cache_write_price: 2.5e-7,
                cache_write_12h_price: 5e-7
              }
            ]
          },
          official_pricing: {
            input_price: 1e-7,
            output_price: 5e-7,
            cache_read_price: 1e-8,
            cache_write_price: 1.25e-7,
            cache_write_12h_price: 2.5e-7,
            intervals: [
              {
                min_tokens: 0,
                max_tokens: 272000,
                tier_label: '≤272K',
                input_price: 1e-7,
                output_price: 5e-7,
                cache_read_price: 1e-8,
                cache_write_price: 1.25e-7,
                cache_write_12h_price: 2.5e-7
              }
            ]
          },
          long_context_basis: 'whole_request',
          service_tiers: {
            fast_supported: true,
            fast_multiplier: 2,
            ultrafast_supported: false,
            ultrafast_fallback: 'priority',
            flex_supported: true,
            flex_multiplier: 0.5
          }
        },
        {
          name: 'codex-auto-review',
          platform: 'openai',
          pricing: {
            billing_mode: 'token',
            input_price: 2e-6,
            output_price: 2e-6,
            cache_read_price: 2e-6,
            intervals: []
          },
          official_pricing: null
        }
      ]
    }
  ]
} as any

describe('模型广场适配层', () => {
  it('适配模型、分组倍率和模型卡信息', () => {
    const result = adaptPlazaResponse(samplePayload, catalog as any)
    expect(result.models).toHaveLength(2)
    const luna = result.models[0]
    expect(luna.name).toBe('gpt-6-luna')
    expect(luna.displayName).toBe('GPT-6 Luna')
    expect(luna.vendor.name).toBe('OpenAI')
    expect(luna.rate).toBe(0.3)
    expect(luna.contextLength).toBe(1050000)
    expect(luna.maxOutput).toBe(128000)
    expect(luna.capabilities).toContain('reasoning')
    expect(luna.tags).toContain('272K 阶梯')
    expect(luna.tags).toContain('1M 上下文')
    expect(luna.intervals).toHaveLength(2)
    expect(firstTier(luna).inputPrice).toBe(1e-7)
    expect(firstOfficialTier(luna).inputPrice).toBe(1e-7)
    expect(luna.serviceTiers?.fast_multiplier).toBe(2)
    expect(luna.serviceTiers?.ultrafast_fallback).toBe('priority')
    expect(luna.serviceTiers?.flex_multiplier).toBe(0.5)
  })

  it('新增图片模型使用静态目录说明', () => {
    for (const name of [
      'gpt-image-2.5-flare',
      'gpt-image-2.5-sunburst',
      'gpt-image-2.6-flare',
      'gpt-image-2.6-sunburst'
    ]) {
      const meta = (catalog as Record<string, { description?: string }>)[name]
      expect(meta?.description, name).toBeTruthy()
      expect(meta?.description, name).not.toMatch(/暂无公开模型说明/)
    }
  })

  it('没有 models.dev 目录的模型正常降级', () => {
    const result = adaptPlazaResponse(samplePayload, catalog as any)
    const fallback = result.models[1]
    expect(fallback.displayName).toBe('codex-auto-review')
    expect(fallback.description).toMatch(/暂无公开模型说明/)
    expect(fallback.description).toContain('来自网关实时配置')
    expect(fallback.description).not.toMatch(/sub2api/i)
    expect(fallback.contextLength).toBe(0)
    expect(fallback.intervals).toHaveLength(1)
    expect(fallback.intervals[0].tierLabel).toBe('标准')
  })

  it('价格换算与格式化', () => {
    expect(paidPerUnit(1e-7, 0.3, 'M')).toBe('$0.03')
    expect(paidPerUnit(1e-7, 0.3, 'K')).toBe('$0.00003')
    expect(officialPerUnit(1e-7, 'M')).toBe('$0.10')
    expect(paidPerUnit(1e-9, 0.3, 'K')).toBe('$0.0000003')
    expect(formatRate(0.3)).toBe('0.3x')
    expect(formatRate(1)).toBe('1x')
    expect(formatTokenCount(1050000)).toBe('1.05M')
    expect(formatTokenCount(272000)).toBe('272K')
  })

  it('缺省 intervals 时按基础价生成单档', () => {
    const intervals = normalizeIntervals({
      input_price: 2e-6,
      output_price: 3e-6
    })
    expect(intervals).toHaveLength(1)
    expect(intervals[0].inputPrice).toBe(2e-6)
    expect(intervals[0].maxTokens).toBeNull()
  })
})
