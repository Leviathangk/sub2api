import i18n from '@/i18n'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const mocks = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('@/api/client', () => ({ apiClient: { get: mocks.get } }))
vi.mock('@/components/layout/AppLayout.vue', () => ({
  default: { name: 'AppLayout', template: '<div><slot /></div>' },
}))

import WeeklyUsageView from '../WeeklyUsageView.vue'
import { weeklyUsageRoute } from '../route'

describe('周实际用量页面', () => {
  beforeEach(() => {
    mocks.get.mockReset()
    mocks.get.mockResolvedValue({
      data: [
        {
          account_id: 12, platform: 'openai', plan_type: 'prolite', account_name: 'boy@example.com',
          week_start: '2026-12-09T13:40:36Z', week_end: '2026-12-16T13:40:36Z',
          usage_amount: 1124.42, requests: 3738, source: 'codex_7d_reset_at', created_at: '2026-12-16T13:41:00Z',
        },
        {
          account_id: 6, platform: 'openai', plan_type: 'plus', account_name: 'plus@example.com',
          week_start: '2026-12-18T15:04:41Z', week_end: '2026-12-25T15:04:41Z',
          usage_amount: 66.68, requests: 1966, source: 'codex_7d_reset_at', created_at: '2026-12-25T15:05:00Z',
        },
      ],
    })
  })

  it('路由仅管理员可见', () => {
    expect(weeklyUsageRoute.path).toBe('/admin/weekly-usage')
    expect(weeklyUsageRoute.meta?.requiresAuth).toBe(true)
    expect(weeklyUsageRoute.meta?.requiresAdmin).toBe(true)
  })

  it('展示账号类型、套餐类型、账号名称与周实际跑出额度', async () => {
    const wrapper = mount(WeeklyUsageView, { global: { plugins: [i18n] } })
    await flushPromises()
    const text = wrapper.text()
    expect(text).toContain('周用量台账（2 条）')
    expect(text).toContain('OpenAI')
    expect(text).toContain('Pro 100')
    expect(text).toContain('Plus')
    expect(text).toContain('1,124.42')
    expect(text).toContain('66.68')
    wrapper.unmount()
  })
})
