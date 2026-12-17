/**
 * Inverge AI（转反智能）统一品牌常量配置
 */

export const INVERGE_BRAND = {
  nameEn: 'Inverge AI',
  namePrefix: 'Inverge',
  nameAccent: 'AI',
  nameZh: '转反智能',
  tagline: '企业级 GPT & Codex 算力调度网关',
  defaultEndpoint: 'https://api.zhuanfan.top/v1',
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
    lower === 'sub2api' ||
    lower === 'zhuanfan' ||
    lower === 'zhuanfan api' ||
    trimmed.includes('转番')
  ) {
    return INVERGE_BRAND.nameEn
  }
  return trimmed
}
