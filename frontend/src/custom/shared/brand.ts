/**
 * Inverge AI（转反智能）统一品牌常量配置
 */

export const INVERGE_BRAND = {
  nameEn: 'Inverge AI',
  namePrefix: 'Inverge',
  nameAccent: 'AI',
  nameZh: '转反智能',
  tagline: '企业级统一大模型 API 网关',
  defaultEndpoint: 'https://api.zhuanfan.top/v1',
  cfEndpoint: 'https://apicf.zhuanfan.top/v1',
  defaultMultiplier: 0.3,
} as const

/**
 * 判断后台返回的 siteName 是否仍是未改名的默认占位词；
 * 若是，则统一展示升级后的 Inverge AI 品牌名。
 */
export function resolveBrandDisplayName(rawSiteName?: string | null): string {
  const trimmed = (rawSiteName || '').trim()
  if (!trimmed) return INVERGE_BRAND.nameEn
  const lower = trimmed.toLowerCase()
  if (
    lower === 'zhuanfan' ||
    lower === 'zhuanfan api' ||
    trimmed.includes('转番')
  ) {
    return INVERGE_BRAND.nameEn
  }
  return brandText(trimmed)
}

export function brandText(text: string): string {
  return text.replace(/sub2api/gi, INVERGE_BRAND.nameEn)
}

export function apiEndpoint(configured?: string | null): string {
  const origin = typeof window === 'undefined' ? INVERGE_BRAND.defaultEndpoint : window.location.origin
  const base = (configured?.trim() || origin).replace(/\/+$/, '')
  return base.endsWith('/v1') ? base : `${base}/v1`
}
