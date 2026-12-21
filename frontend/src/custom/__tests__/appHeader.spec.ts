import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AppHeader from '../layout/AppHeader.vue'

const mocks = vi.hoisted(() => ({
  appStore: {
    cachedPublicSettings: { api_base_url: 'https://api.zhuanfan.top' },
    docUrl: '',
    toggleMobileSidebar: vi.fn(),
  },
  authStore: {
    user: { email: 'dev@local.test', username: 'dev', balance: 0, frozen_balance: 0 },
    isAdmin: false,
    logout: vi.fn(),
  },
}))

vi.mock('@/stores', () => ({
  useAppStore: () => mocks.appStore,
  useAuthStore: () => mocks.authStore,
}))
vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/dashboard', meta: {} }),
  useRouter: () => ({ push: vi.fn() }),
}))
vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key }),
}))
vi.mock('@/components/icons/Icon.vue', () => ({ default: { template: '<i />' } }))
vi.mock('../layout/AnnouncementBell.vue', () => ({ default: { template: '<span />' } }))
vi.mock('@/components/common/LocaleSwitcher.vue', () => ({ default: { template: '<span />' } }))
vi.mock('@/components/common/SubscriptionProgressMini.vue', () => ({ default: { template: '<span />' } }))
vi.mock('@/utils/featureFlags', () => ({
  FeatureFlags: { modelPlaza: 'modelPlaza', subscription: 'subscription' },
  isFeatureFlagEnabled: () => false,
}))

afterEach(() => {
  vi.clearAllMocks()
})

describe('Inverge top bar endpoint', () => {
  it('shows the default API endpoint prefix with copy and speed test', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    const wrapper = mount(AppHeader, { global: { stubs: { RouterLink: true } } })
    await flushPromises()

    const chip = wrapper.get('.inv-endpoint-chip')
    expect(chip.text()).toContain('API 端点')
    expect(chip.text()).toContain('默认')
    expect(chip.text()).toContain('https://api.zhuanfan.top/v1')
    expect(chip.find('.inv-dot--emerald').exists()).toBe(true)
    expect(chip.find('.inv-endpoint-speed').exists()).toBe(false)
    await chip.get('.inv-endpoint-action').trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith('https://api.zhuanfan.top/v1')
    wrapper.unmount()
  })

  it('shows the docs entry in the header next to announcements', () => {
    const RouterLinkStub = {
      props: ['to'],
      template: '<a :data-to="to"><slot /></a>',
    }
    const wrapper = mount(AppHeader, { global: { stubs: { RouterLink: RouterLinkStub } } })
    const docLink = wrapper.get('.inv-header-doc')
    expect(docLink.attributes('data-to')).toBe('/docs')
    expect(docLink.text()).toContain('nav.docs')
    wrapper.unmount()
  })
})
