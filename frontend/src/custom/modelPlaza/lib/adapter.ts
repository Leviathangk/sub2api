/**
 * 把 sub2api /api/v1/model-plaza 的响应适配成页面模型列表。
 * 价格永远来自接口实时数据；静态目录只补描述、上下文、模态等元数据。
 */
import type {
  ModelPlazaGroup,
  ModelPlazaResponse,
  PlazaModel,
  PlazaServiceTierPolicy
} from '@/api/modelPlaza'
import { CAPABILITY_LABELS, formatTokenCount, modalityLabel } from './format'

export interface CatalogEntry {
  name?: string
  description?: string
  family?: string
  context?: number
  max_input?: number
  max_output?: number
  knowledge?: string
  release_date?: string
  reasoning_levels?: string[]
  input_modalities?: string[]
  output_modalities?: string[]
  reasoning?: boolean
  tool_call?: boolean
  structured_output?: boolean
  attachment?: boolean
}

export type Catalog = Record<string, CatalogEntry>

export interface Vendor {
  id: string
  name: string
  icon: string
}

export interface PricingTier {
  tierLabel: string
  minTokens: number
  maxTokens: number | null
  inputPrice: number | null
  outputPrice: number | null
  cacheReadPrice: number | null
  cacheWritePrice: number | null
  cacheWrite1hPrice: number | null
  cacheWrite12hPrice: number | null
  perRequestPrice: number | null
}

export interface AdaptedModel {
  key: string
  name: string
  displayName: string
  platform: string
  vendor: Vendor
  groupId: number
  groupName: string
  groupDescription: string
  group: ModelPlazaGroup
  rate: number
  baseRate: number
  userRate: number | null
  longContextPricingEnabled: boolean
  longContextBasis: string | null
  timePricing: PlazaModel['time_pricing'] | null
  serviceTiers: PlazaServiceTierPolicy | null
  billingMode: string
  pricing: Record<string, any>
  officialPricing: Record<string, any>
  intervals: PricingTier[]
  officialIntervals: PricingTier[]
  meta: CatalogEntry | null
  description: string
  contextLength: number
  maxInput: number
  maxOutput: number
  knowledge: string
  releaseDate: string
  family: string
  reasoningLevels: string[]
  inputModalities: string[]
  outputModalities: string[]
  capabilities: string[]
  capabilityLabels: string[]
  modalityLabels: {
    input: string[]
    output: string[]
  }
  tags: string[]
  searchText: string
}

export const VENDOR_BY_PLATFORM: Record<string, Vendor> = {
  openai: { id: 'openai', name: 'OpenAI', icon: 'OpenAI' },
  anthropic: { id: 'anthropic', name: 'Anthropic', icon: 'Claude' },
  claude: { id: 'anthropic', name: 'Anthropic', icon: 'Claude' },
  google: { id: 'google', name: 'Google', icon: 'Gemini' },
  gemini: { id: 'google', name: 'Google', icon: 'Gemini' },
  xai: { id: 'xai', name: 'xAI', icon: 'Grok' },
  deepseek: { id: 'deepseek', name: 'DeepSeek', icon: 'DeepSeek' }
}

export function resolveVendor(modelName: string, platform?: string | null): Vendor {
  const p = String(platform || '').toLowerCase()
  if (VENDOR_BY_PLATFORM[p]) return VENDOR_BY_PLATFORM[p]
  const lower = String(modelName || '').toLowerCase()
  if (
    lower.startsWith('gpt') ||
    lower.startsWith('o1') ||
    lower.startsWith('o3') ||
    lower.startsWith('codex')
  ) {
    return VENDOR_BY_PLATFORM.openai
  }
  if (lower.includes('claude')) return VENDOR_BY_PLATFORM.anthropic
  if (lower.includes('gemini')) return VENDOR_BY_PLATFORM.google
  if (lower.includes('grok')) return VENDOR_BY_PLATFORM.xai
  return { id: p || 'unknown', name: platform || 'Unknown', icon: '' }
}

function firstFinite(...values: unknown[]): number | null {
  for (const value of values) {
    if (value != null && Number.isFinite(Number(value))) return Number(value)
  }
  return null
}

function normalizeInterval(
  raw: Record<string, any> | null | undefined,
  fallback: Record<string, any>,
  index: number
): PricingTier {
  const source = raw || {}
  const min = firstFinite(source.min_tokens, index === 0 ? 0 : null) ?? 0
  const max = source.max_tokens == null ? null : Number(source.max_tokens)
  const label =
    source.tier_label ||
    (max == null ? `>${formatTokenCount(min)}` : `≤${formatTokenCount(max)}`)
  return {
    tierLabel: label,
    minTokens: min,
    maxTokens: max,
    inputPrice: firstFinite(source.input_price, fallback.input_price),
    outputPrice: firstFinite(source.output_price, fallback.output_price),
    cacheReadPrice: firstFinite(source.cache_read_price, fallback.cache_read_price),
    cacheWritePrice: firstFinite(source.cache_write_price, fallback.cache_write_price),
    cacheWrite1hPrice: firstFinite(
      source.cache_write_1h_price,
      fallback.cache_write_1h_price
    ),
    cacheWrite12hPrice: firstFinite(
      source.cache_write_12h_price,
      fallback.cache_write_12h_price
    ),
    perRequestPrice: firstFinite(
      source.per_request_price,
      fallback.per_request_price
    )
  }
}

export function normalizeIntervals(
  pricing: Record<string, any> | null | undefined,
  fallback: Record<string, any> = {}
): PricingTier[] {
  const base = pricing || fallback || {}
  const rawIntervals = Array.isArray(base.intervals) ? base.intervals : []
  if (rawIntervals.length > 0) {
    return [...rawIntervals]
      .sort(
        (a: Record<string, any>, b: Record<string, any>) =>
          Number(a.min_tokens || 0) - Number(b.min_tokens || 0)
      )
      .map((iv: Record<string, any>, idx: number) => normalizeInterval(iv, base, idx))
  }
  if (
    base.input_price != null ||
    base.output_price != null ||
    base.per_request_price != null
  ) {
    return [normalizeInterval({ min_tokens: 0, max_tokens: null, tier_label: '标准' }, base, 0)]
  }
  return []
}

/** 能力/标签：由 models.dev 字段推导，供卡片、筛选和详情复用。 */
export function deriveCapabilities(
  meta: CatalogEntry | null,
  model: { pricing?: Record<string, any>; intervals?: PricingTier[] }
): string[] {
  const caps: string[] = []
  if (meta?.reasoning) caps.push('reasoning')
  if (meta?.tool_call) caps.push('tool_call')
  if (meta?.structured_output) caps.push('structured_output')
  if (meta?.attachment) caps.push('attachment')
  const inputs = meta?.input_modalities || []
  if (inputs.includes('image')) caps.push('vision')
  if (inputs.includes('pdf')) caps.push('pdf')
  if (inputs.includes('audio')) caps.push('audio')
  if (Array.isArray(model?.intervals) && model.intervals.length > 1) {
    caps.push('long_context')
  }
  const hasCache =
    model?.pricing?.cache_read_price != null ||
    model?.pricing?.cache_write_price != null ||
    model?.pricing?.cache_write_12h_price != null
  if (hasCache) caps.push('caching')
  return caps
}

function buildTags(
  capabilities: string[],
  meta: CatalogEntry | null,
  model: { pricing?: Record<string, any>; intervals?: PricingTier[] }
): string[] {
  const tags: string[] = []
  for (const cap of capabilities) {
    if (cap === 'attachment') continue
    tags.push(CAPABILITY_LABELS[cap] || cap)
  }
  if ((meta?.context || 0) >= 1_000_000) tags.push('1M 上下文')
  if (Array.isArray(model?.intervals) && model.intervals.length > 1) {
    const firstMax = model.intervals[0]?.maxTokens
    if (firstMax) tags.push(`${formatTokenCount(firstMax)} 阶梯`)
  }
  return [...new Set(tags)]
}

function fallbackDescription(name: string): string {
  return `${name}（当前目录暂无公开模型说明，以下价格与分组信息来自网关实时配置。）`
}

export function adaptModel(
  model: PlazaModel,
  group: ModelPlazaGroup,
  catalog: Catalog
): AdaptedModel {
  const meta = catalog?.[model.name] || null
  const pricing = (model.pricing || {}) as Record<string, any>
  const official = (model.official_pricing || {}) as Record<string, any>
  const intervals = normalizeIntervals(pricing)
  const officialIntervals = normalizeIntervals(official)
  const vendor = resolveVendor(model.name, model.platform)
  const capabilities = deriveCapabilities(meta, { pricing, intervals })
  const tags = buildTags(capabilities, meta, { pricing, intervals })
  const billingMode = pricing.billing_mode || 'token'
  let rate = group.user_rate_multiplier ?? group.rate_multiplier ?? 1
  if (billingMode === 'image' && group.image_rate_independent) rate = group.image_rate_multiplier ?? 1
  if (billingMode === 'video' && group.video_rate_independent) rate = group.video_rate_multiplier ?? 1

  return {
    key: `${group.id}:${model.platform}:${model.name}`,
    name: model.name,
    displayName: meta?.name || model.name,
    platform: model.platform,
    vendor,
    groupId: group.id,
    groupName: group.name,
    groupDescription: group.description || '',
    group,
    rate,
    baseRate: group.rate_multiplier ?? 1,
    userRate: group.user_rate_multiplier ?? null,
    longContextPricingEnabled: Boolean(group.long_context_pricing_enabled),
    longContextBasis: model.long_context_basis || null,
    timePricing: model.time_pricing || null,
    serviceTiers: model.service_tiers || null,
    billingMode,
    pricing,
    officialPricing: official,
    intervals,
    officialIntervals,
    meta,
    description: meta?.description || fallbackDescription(model.name),
    contextLength: meta?.context || 0,
    maxInput: meta?.max_input || 0,
    maxOutput: meta?.max_output || 0,
    knowledge: meta?.knowledge || '',
    releaseDate: meta?.release_date || '',
    family: meta?.family || '',
    reasoningLevels: meta?.reasoning_levels || [],
    inputModalities: meta?.input_modalities || [],
    outputModalities: meta?.output_modalities || [],
    capabilities,
    capabilityLabels: capabilities.map((cap) => CAPABILITY_LABELS[cap] || cap),
    modalityLabels: {
      input: (meta?.input_modalities || []).map(modalityLabel),
      output: (meta?.output_modalities || []).map(modalityLabel)
    },
    tags,
    searchText: [
      model.name,
      meta?.name,
      meta?.description,
      vendor.name,
      group.name,
      ...tags
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
  }
}

export function adaptPlazaResponse(
  payload: ModelPlazaResponse | null | undefined,
  catalog: Catalog = {}
): { description: string; groups: ModelPlazaGroup[]; models: AdaptedModel[] } {
  const groups = Array.isArray(payload?.groups) ? payload.groups : []
  const models: AdaptedModel[] = []
  for (const group of groups) {
    for (const model of group.models || []) {
      models.push(adaptModel(model, group, catalog))
    }
  }
  return {
    description: payload?.description || '',
    groups,
    models
  }
}

/** 列表页展示用的短上下文基础价（第一档）。 */
export function firstTier(model: AdaptedModel): PricingTier {
  if (model.intervals.length > 0) return model.intervals[0]
  return {
    tierLabel: '标准',
    minTokens: 0,
    maxTokens: null,
    inputPrice: model.pricing?.input_price ?? null,
    outputPrice: model.pricing?.output_price ?? null,
    cacheReadPrice: model.pricing?.cache_read_price ?? null,
    cacheWritePrice: model.pricing?.cache_write_price ?? null,
    cacheWrite1hPrice: model.pricing?.cache_write_1h_price ?? null,
    cacheWrite12hPrice: model.pricing?.cache_write_12h_price ?? null,
    perRequestPrice: model.pricing?.per_request_price ?? null
  }
}

/** 官方参考价取法：优先 official_pricing 阶梯，否则回退顶层字段。 */
export function firstOfficialTier(model: AdaptedModel): PricingTier {
  if (model.officialIntervals.length > 0) return model.officialIntervals[0]
  return {
    tierLabel: '标准',
    minTokens: 0,
    maxTokens: null,
    inputPrice: model.officialPricing?.input_price ?? null,
    outputPrice: model.officialPricing?.output_price ?? null,
    cacheReadPrice: model.officialPricing?.cache_read_price ?? null,
    cacheWritePrice: model.officialPricing?.cache_write_price ?? null,
    cacheWrite1hPrice: model.officialPricing?.cache_write_1h_price ?? null,
    cacheWrite12hPrice: model.officialPricing?.cache_write_12h_price ?? null,
    perRequestPrice: null
  }
}
