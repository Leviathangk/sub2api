import type { PublicSettings } from '@/types'

/**
 * 本地开发调试时默认屏蔽验证码展示，避免 localhost 无法通过 Cloudflare Turnstile 域名校验。
 * 该逻辑只在 Vite 开发模式生效，生产构建中 import.meta.env.DEV 为 false，不会打包进运行时逻辑。
 */
export function isDevCaptchaBypassEnabled(): boolean {
  return (
    import.meta.env.DEV &&
    import.meta.env.MODE !== 'test' &&
    import.meta.env.VITE_DEV_KEEP_CAPTCHA !== 'true'
  )
}

/**
 * 去掉本地开发环境公开设置中的验证码开关和密钥。
 * 需要本地调试真实验证码时设置 VITE_DEV_KEEP_CAPTCHA=true。
 */
export function applyDevCaptchaBypass(settings: PublicSettings): PublicSettings {
  if (!isDevCaptchaBypassEnabled()) {
    return settings
  }
  return {
    ...settings,
    turnstile_enabled: false,
    turnstile_site_key: '',
    tencent_captcha_enabled: false,
    aliyun_captcha_enabled: false,
  }
}
