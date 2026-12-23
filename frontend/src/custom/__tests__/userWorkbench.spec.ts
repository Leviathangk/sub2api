import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import UserProfileView from '../user/UserProfileView.vue'
import UserRedeemView from '../user/UserRedeemView.vue'
import UserKeysView from '../user/UserKeysView.vue'
import UserUsageView from '../user/UserUsageView.vue'

const mocks = vi.hoisted(() => ({
  redeem: vi.fn(), getHistory: vi.fn(), refreshUser: vi.fn(), fetchActiveSubscriptions: vi.fn(),
  showSuccess: vi.fn(), showWarning: vi.fn(), showError: vi.fn(), fetchPublicSettings: vi.fn(),
}))
vi.mock('@/stores/app', () => ({ useAppStore: () => mocks }))
vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({ user: { email: 'dev@example.com', balance: 1, concurrency: 2 }, refreshUser: mocks.refreshUser }),
}))
vi.mock('@/api', () => ({ redeemAPI: mocks }))
vi.mock('@/stores/subscriptions', () => ({ useSubscriptionStore: () => mocks }))
vi.mock('@/api/auth', () => ({ isWeChatWebOAuthEnabled: () => false }))
vi.mock('@/components/layout/AppLayout.vue', () => ({ default: { template: '<main><slot /></main>' } }))
vi.mock('../../views/user/KeysView.vue', () => ({ default: { template: '<main class="keys" />' } }))
vi.mock('../../views/user/UsageView.vue', () => ({ default: { template: '<main class="logs" />' } }))
vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key }),
}))

beforeEach(() => {
  vi.clearAllMocks()
  mocks.fetchPublicSettings.mockResolvedValue({
    contact_info: 'support@example.com', balance_low_notify_enabled: true, passkey_enabled: true,
  })
  mocks.refreshUser.mockResolvedValue({})
  mocks.getHistory.mockResolvedValue({ items: [], total: 0 })
})

describe('Inverge workbench', () => {
  it('keeps profile controls, contact and notification preferences in the responsive shell', async () => {
    const wrapper = mount(UserProfileView, { global: { stubs: {
      ProfileInfoCard: true, ProfilePasswordForm: true, ProfileBalanceNotifyCard: true,
      ProfileTotpCard: true, ProfilePasskeyCard: true, Icon: true,
    } } })
    await flushPromises()
    expect(wrapper.findAll('.stat-card')).toHaveLength(0)
    const shell = wrapper.get('[data-testid="profile-shell"]')
    expect(shell.text()).toContain('support@example.com')
    for (const tag of ['info-card', 'password-form', 'totp-card', 'passkey-card', 'balance-notify-card']) {
      expect(shell.find(`profile-${tag}-stub`).exists()).toBe(true)
    }
    expect(mocks.refreshUser).toHaveBeenCalledOnce()
    wrapper.unmount()
  })

  it('updates the ledger on subscription redemption even if the user refresh fails', async () => {
    mocks.redeem.mockResolvedValue({ type: 'subscription', message: '已兑换', value: 1, group_name: 'Pro' })
    mocks.refreshUser.mockRejectedValueOnce(new Error('unavailable'))
    mocks.fetchActiveSubscriptions.mockResolvedValue([])
    const view = mount(UserRedeemView)
    await flushPromises()
    expect(view.findAll('.inv-kpi-card')).toHaveLength(3)
    expect(view.text()).toContain('support@example.com')
    expect(mocks.getHistory).toHaveBeenCalledWith(1, 20)
    mocks.getHistory.mockResolvedValue({ total: 1, items: [{
      id: 2, type: 'subscription', value: 1, code: 'CODE-00012345', used_at: '2026-03-08T00:00:00Z',
    }] })
    await view.get('#code').setValue(' CODE-00012345 ')
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    await view.get('form').trigger('submit')
    await flushPromises()
    log.mockRestore()
    expect(mocks.redeem).toHaveBeenCalledWith('CODE-00012345')
    expect(mocks.showWarning).toHaveBeenCalledWith('redeem.userRefreshFailed')
    expect(mocks.fetchActiveSubscriptions).toHaveBeenCalledWith(true)
    expect(mocks.showSuccess).toHaveBeenCalledOnce()
    expect(view.get('tbody').text()).toContain('CODE-000…')
    expect(view.text()).not.toContain('CODE-00012345')
    expect((view.get('#code').element as HTMLInputElement).value).toBe('')
    view.unmount()
  })

  it('preserves the code on failure and supports server-side history pagination', async () => {
    mocks.getHistory.mockResolvedValue({ items: [], total: 90 })
    mocks.redeem.mockRejectedValue({ response: { data: { detail: '兑换码无效' } } })
    const view = mount(UserRedeemView, { global: { stubs: { teleport: true } } })
    await flushPromises()
    await view.get('button[aria-label="每页条数"]').trigger('click')
    await view.findAll('[role=option]').find(o => o.text() === '50')!.trigger('click')
    await flushPromises()
    expect(mocks.getHistory).toHaveBeenLastCalledWith(1, 50)
    await view.findAll('footer button').find(b => b.text() === 'pagination.next')!.trigger('click')
    await flushPromises()
    expect(mocks.getHistory).toHaveBeenLastCalledWith(2, 50)
    await view.get('#code').setValue('INVALID')
    await view.get('form').trigger('submit')
    await flushPromises()
    expect(view.get('[role="alert"]').text()).toBe('兑换码无效')
    expect((view.get('#code').element as HTMLInputElement).value).toBe('INVALID')
    expect(mocks.refreshUser).not.toHaveBeenCalled()
    view.unmount()
  })

  it('falls back to inline mastheads and keeps only the CF endpoint on the keys page', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    const keys = mount(UserKeysView, { global: { stubs: { RouterLink: true } } })
    expect(keys.get('h1').text()).toBe('API 密钥')
    expect(keys.findAll('main')).toHaveLength(1)
    const endpoints = keys.findAll('.inv-endpoint-chip')
    expect(endpoints).toHaveLength(1)
    expect(endpoints[0].text()).toContain('CF 优化线路')
    expect(endpoints[0].text()).toContain('https://apicf.zhuanfan.top/v1')
    expect(endpoints[0].text()).not.toContain('https://api.zhuanfan.top/v1')
    expect(keys.find('.inv-endpoint-speed').exists()).toBe(false)
    const copyButton = keys.get('.inv-endpoint-action')
    await copyButton.trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith('https://apicf.zhuanfan.top/v1')
    expect(copyButton.classes()).toContain('inv-endpoint-action--done')
    keys.unmount()
    const usage = mount(UserUsageView)
    const logs = usage.get('.logs').element
    expect(usage.classes()).toContain('logs-only')
    await usage.get('button.inv-status').trigger('click')
    expect(usage.classes()).not.toContain('logs-only')
    expect(usage.get('.logs').element).toBe(logs)
    usage.unmount()
  })
})
