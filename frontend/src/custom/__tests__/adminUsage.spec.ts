import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import UsageStatsCards from '../adminUsage/UsageStatsCards.vue'
import AdminUsageView from '../adminUsage/AdminUsageView.vue'

vi.mock('@/api/admin', () => ({
  adminAPI: {
    dashboard: {
      getStats: vi.fn().mockResolvedValue({
        total_cost: 3000,
        total_actual_cost: 900,
        uptime: 72 * 3600,
      }),
    },
  },
}))

vi.mock('../../views/admin/UsageView.vue', () => ({
  default: {
    template: `<div class="space-y-6">
      <div class="space-y-4">
        <div class="grid"><table><thead><tr><th>实际</th><th>成本</th><th>标准</th></tr></thead></table></div>
      </div>
      <table>
        <thead><tr><th>费用</th></tr></thead>
        <tbody><tr><td><div class="text-orange-500">A $0.054000</div></td></tr></tbody>
      </table>
    </div>`,
  },
}))

const sampleStats = {
  total_requests: 4280,
  total_input_tokens: 17_040_000,
  total_output_tokens: 2_390_000,
  total_cache_tokens: 568_710_000,
  total_cache_creation_tokens: 0,
  total_cache_read_tokens: 568_710_000,
  total_tokens: 588_130_000,
  total_cost: 229.5327,
  total_actual_cost: 68.8598,
  total_account_cost: 176.238,
  average_duration_ms: 4820,
}

describe('Inverge 用量与配额口径消歧', () => {
  it('管理端明确区分客户实扣、折前标准、号池窗口消耗与采购真钱摊销，并双单位展示 Token', async () => {
    const wrapper = mount(UsageStatsCards, {
      props: { stats: sampleStats as any, showAccountCost: true },
      global: { stubs: { RouterLink: { template: '<a><slot /></a>' } } },
    })
    await flushPromises()

    const text = wrapper.text().replace(/\s+/g, ' ')
    expect(text).toContain('5.88 亿')
    expect(text).toContain('(588.13M)')
    expect(text).toContain('新输入 17.04M + 输出 2.39M + 缓存 568.71M')
    expect(text).toContain('(97.1%)')
    expect(text).toContain('客户实扣与号池消耗')
    expect(text).toContain('$68.8598')
    expect(text).toContain('折前标准 $229.5327')
    expect(text).toContain('号池窗口消耗 $176.24')
    expect(text).toContain('采购真钱摊销 ≈ ¥')
    wrapper.unmount()
  })

  it('客户侧仅展示区间实扣余额与折扣节省，不暴露号池窗口消耗或采购成本', async () => {
    const wrapper = mount(UsageStatsCards, {
      props: { stats: sampleStats as any, showAccountCost: false, strikeStandardCost: true },
      global: { stubs: { RouterLink: { template: '<a><slot /></a>' } } },
    })
    await flushPromises()

    const text = wrapper.text()
    expect(text).toContain('区间实扣余额')
    expect(text).toContain('$68.8598')
    expect(text).toContain('分组折扣已为您节省 $160.6729')
    expect(text).not.toContain('号池窗口消耗')
    expect(text).not.toContain('采购真钱摊销')
    wrapper.unmount()
  })

  it('管理端用量页自动修正混淆表头与行内 A $ 标签，并支持折叠分布图', async () => {
    const wrapper = mount(AdminUsageView, {
      global: { stubs: { RouterLink: { template: '<a><slot /></a>' } } },
    })
    await flushPromises()

    const headers = wrapper.findAll('th').map((h) => h.text().trim())
    expect(headers).toEqual(['客户实扣', '号池窗口消耗', '折前标准价', '客户实扣 / 号池消耗'])
    expect(wrapper.get('td .text-orange-500').text()).toBe('号池消耗 $0.054000')
    expect(wrapper.classes()).not.toContain('logs-only')

    await wrapper.findAll('.inv-segmented-btn')[1].trigger('click')
    expect(wrapper.classes()).toContain('logs-only')
    wrapper.unmount()
  })
})
