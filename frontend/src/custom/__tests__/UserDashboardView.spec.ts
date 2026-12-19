import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import UserDashboardView from '../userDashboard/UserDashboardView.vue'

const api = vi.hoisted(() => ({
  getDashboardStats: vi.fn().mockResolvedValue({ total_cost: 0 }),
  getDashboardTrend: vi.fn().mockResolvedValue({ trend: [
    { date: '2026-12-01', actual_cost: 2 }, { date: '2026-12-02', actual_cost: 1 },
  ] }),
  getByDateRange: vi.fn().mockResolvedValue({ items: [] }),
}))
vi.mock('@/api/usage', () => ({ usageAPI: api }))
vi.mock('@/api/keys', () => ({ list: vi.fn().mockResolvedValue({ items: [] }) }))
vi.mock('@/api/redeem', () => ({ redeemAPI: {} }))
vi.mock('@/stores', () => ({
  useAuthStore: () => ({ user: { concurrency: 2 }, refreshUser: vi.fn() }),
  useAppStore: () => ({}),
}))
vi.mock('@/components/layout/AppLayout.vue', () => ({ default: { template: '<main><slot /></main>' } }))

describe('dashboard trend', () => {
  it('uses measured pixels for the SVG and refreshes when changing the range', async () => {
    const measure = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 1380, height: 320,
    } as DOMRect)
    const view = mount(UserDashboardView, { global: { stubs: { RouterLink: true } } })
    try {
      await flushPromises()
      const svg = view.get('svg[role="img"]')
      expect(svg.attributes('viewBox')).toBe('0 0 1380 320')
      expect(svg.get('text').attributes('font-size')).toBe('11')
      expect(svg.get('line').attributes('x2')).toBe('1368')
      expect(view.text()).toContain('网关已连接')
      await view.findAll('.inv-segmented-btn')[1].trigger('click')
      expect(api.getDashboardTrend).toHaveBeenCalledTimes(2)
    } finally {
      view.unmount()
      measure.mockRestore()
    }
  })
})
