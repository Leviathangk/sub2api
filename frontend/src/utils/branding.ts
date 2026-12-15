import { sanitizeUrl } from '@/utils/url'

/** 站点未在后台配置 site_logo 时使用的默认品牌 logo（打包在 public/ 下）。 */
export const DEFAULT_SITE_LOGO = '/brand-logo.png'

function detectIconMimeType(logoUrl: string): string {
  const path = logoUrl.split(/[?#]/)[0].toLowerCase()
  if (path.endsWith('.svg')) return 'image/svg+xml'
  if (path.endsWith('.png')) return 'image/png'
  if (path.endsWith('.ico')) return 'image/x-icon'
  if (path.endsWith('.webp')) return 'image/webp'
  if (path.endsWith('.jpg') || path.endsWith('.jpeg')) return 'image/jpeg'
  return 'image/x-icon'
}

export function updateFavicon(logoUrl: string): void {
  const sanitizedLogoUrl = sanitizeUrl(logoUrl, {
    allowRelative: true,
    allowDataUrl: true,
  })
  if (!sanitizedLogoUrl) {
    return
  }

  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (!link) {
    link = document.createElement('link')
    link.rel = 'icon'
    document.head.appendChild(link)
  }

  link.type = detectIconMimeType(sanitizedLogoUrl)
  link.href = sanitizedLogoUrl
}
