/**
 * 格式化辅助函数（大字号等宽数字、Token 紧凑单位与时间差展示）
 */

export function formatCompactTokens(tokens: number | null | undefined): string {
  const n = Number(tokens || 0)
  if (!Number.isFinite(n) || n <= 0) return '0'
  if (n >= 1e8) return `${(n / 1e8).toFixed(2)} 亿`
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`
  return String(Math.round(n))
}

export function formatUsd(amount: number | null | undefined, digits = 2): string {
  const n = Number(amount || 0)
  if (!Number.isFinite(n)) return '$0.00'
  return `$${n.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`
}

export function formatCny(amount: number | null | undefined, digits = 2): string {
  const n = Number(amount || 0)
  if (!Number.isFinite(n)) return '¥0.00'
  return `¥${n.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`
}

export function computeCacheHitPct(
  cacheReadTokens: number | null | undefined,
  uncachedInputTokens: number | null | undefined,
): number {
  const cached = Math.max(0, Number(cacheReadTokens || 0))
  const uncached = Math.max(0, Number(uncachedInputTokens || 0))
  const denom = cached + uncached
  if (denom <= 0) return 0
  return Number(((cached / denom) * 100).toFixed(1))
}

export function formatRelativeFuture(iso: string | null | undefined, nowMs = Date.now()): string {
  if (!iso) return '—'
  const target = Date.parse(iso)
  if (!Number.isFinite(target)) return '—'
  const diffSec = Math.max(0, Math.round((target - nowMs) / 1000))
  if (diffSec < 60) return `${diffSec}s 后`
  const diffMin = Math.round(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m 后`
  const diffHours = diffMin / 60
  if (diffHours < 36) return `${diffHours.toFixed(1)}h 后`
  const dt = new Date(target)
  const m = String(dt.getMonth() + 1).padStart(2, '0')
  const d = String(dt.getDate()).padStart(2, '0')
  const hh = String(dt.getHours()).padStart(2, '0')
  const mm = String(dt.getMinutes()).padStart(2, '0')
  return `${m}-${d} ${hh}:${mm}`
}
