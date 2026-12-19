/**
 * 价格、Token 数量、倍率等展示格式化工具。
 * 价格单位约定：sub2api API 返回的是 USD / token，页面按 /1M 或 /1K 展示。
 */

export const PER_MILLION = 1_000_000
export const PER_THOUSAND = 1_000

/** 保留最少 2 位小数，有效小数最多 6 位；$0.125 不被截成 $0.13。 */
export function formatUsd(
  value: unknown,
  { minDecimals = 2, maxDecimals = 6 }: { minDecimals?: number; maxDecimals?: number } = {}
): string {
  if (value == null || !Number.isFinite(Number(value))) return '-'
  const num = Number(value)
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: maxDecimals
  }).format(num)
  return `$${formatted}`
}

/** 实付价 = 基础单价 × 生效倍率，再换算到 /1M 或 /1K。 */
export function paidPerUnit(basePricePerToken: unknown, rate = 1, tokenUnit = 'M'): string {
  if (basePricePerToken == null || !Number.isFinite(Number(basePricePerToken))) return '-'
  const scale = tokenUnit === 'K' ? PER_THOUSAND : PER_MILLION
  return formatUsd(Number(basePricePerToken) * Number(rate) * scale, { maxDecimals: tokenUnit === 'K' ? 9 : 6 })
}

/** 官方参考价不乘分组倍率。 */
export function officialPerUnit(basePricePerToken: unknown, tokenUnit = 'M'): string {
  if (basePricePerToken == null || !Number.isFinite(Number(basePricePerToken))) return '-'
  const scale = tokenUnit === 'K' ? PER_THOUSAND : PER_MILLION
  return formatUsd(Number(basePricePerToken) * scale, { maxDecimals: tokenUnit === 'K' ? 9 : 6 })
}

/** 按次价格（图片/按次计费模型）。 */
export function formatRequestPrice(value: unknown, rate = 1): string {
  if (value == null || !Number.isFinite(Number(value))) return '-'
  return formatUsd(Number(value) * Number(rate))
}

export function formatRate(rate: unknown): string {
  if (rate == null || !Number.isFinite(Number(rate))) return '-'
  const n = Number(rate)
  return `${Number.isInteger(n) ? n : n.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')}x`
}

export function formatNumber(value: unknown): string {
  if (value == null || !Number.isFinite(Number(value))) return '-'
  return new Intl.NumberFormat('en-US').format(Number(value))
}

/** 1050000 -> 1.05M，272000 -> 272K，128000 -> 128K。 */
export function formatTokenCount(value: unknown): string {
  if (value == null || !Number.isFinite(Number(value))) return '-'
  const n = Number(value)
  if (n >= 1_000_000) {
    return `${String(Math.round((n / 1_000_000) * 100) / 100)}M`
  }
  if (n >= 1_000) {
    return `${String(Math.round((n / 1_000) * 100) / 100)}K`
  }
  return String(n)
}

export function formatTokenUnit(tokenUnit: string): string {
  return tokenUnit === 'K' ? '1K' : '1M'
}

export function formatDate(value: unknown): string {
  if (!value) return '-'
  return String(value).slice(0, 10)
}

export const MODALITY_LABELS: Record<string, string> = {
  text: '文本',
  image: '图片',
  pdf: 'PDF',
  audio: '音频',
  video: '视频',
  file: '文件'
}

export function modalityLabel(modality: string): string {
  return MODALITY_LABELS[modality] || modality
}

export const CAPABILITY_LABELS: Record<string, string> = {
  reasoning: '推理',
  tool_call: '工具调用',
  structured_output: '结构化输出',
  attachment: '附件输入',
  vision: '视觉',
  pdf: 'PDF',
  audio: '音频',
  caching: '缓存计费',
  long_context: '长上下文阶梯',
  web_search: '联网搜索'
}

export function capabilityLabel(key: string): string {
  return CAPABILITY_LABELS[key] || key
}

/** 复制文本，优先 Clipboard API，失败时回退到临时 textarea。 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* fall through */
  }
  try {
    const el = document.createElement('textarea')
    el.value = text
    el.setAttribute('readonly', '')
    el.style.position = 'fixed'
    el.style.opacity = '0'
    document.body.appendChild(el)
    el.select()
    try {
      return document.execCommand('copy')
    } finally {
      el.remove()
    }
  } catch {
    return false
  }
}
