import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import UsageStatsCards from '../adminUsage/UsageStatsCards.vue'
import AdminUsageView from '../adminUsage/AdminUsageView.vue'
import CostTrendChartCard from '../shared/CostTrendChartCard.vue'
import ChartFullscreenButton from '../shared/ChartFullscreenButton.vue'
import ChartFullscreenHost from '../shared/ChartFullscreenHost.vue'
import { closeChartFullscreen } from '../shared/useChartFullscreen'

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
        <div class="card p-4">时间范围工具栏</div>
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

const sampleTrend = [
  {
    date: '2026-12-18',
    requests: 2100,
    input_tokens: 8_200_000,
    output_tokens: 1_100_000,
    cache_creation_tokens: 0,
    cache_read_tokens: 270_000_000,
    total_tokens: 279_300_000,
    cost: 109.5,
    actual_cost: 32.85,
  },
  {
    date: '2026-12-19',
    requests: 2180,
    input_tokens: 8_840_000,
    output_tokens: 1_290_000,
    cache_creation_tokens: 0,
    cache_read_tokens: 298_710_000,
    total_tokens: 308_830_000,
    cost: 120.0327,
    actual_cost: 36.0098,
  },
]

describe('Inverge 用量与配额口径消歧、多口径成本图表及全屏能力', () => {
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

  it('管理端用量页自动挂载多口径成本趋势图、修正混淆表头并支持折叠全部图表', async () => {
    const wrapper = mount(AdminUsageView, {
      global: { stubs: { RouterLink: { template: '<a><slot /></a>' } } },
    })
    await flushPromises()

    expect(wrapper.find('.inv-usage-cost-slot').exists()).toBe(true)
    expect(wrapper.text()).toContain('多口径成本与采购真钱变化趋势')

    const headers = wrapper.findAll('th').map((h) => h.text().trim())
    expect(headers).toEqual(['客户实扣', '号池窗口消耗', '折前标准价', '客户实扣 / 号池消耗'])
    expect(wrapper.get('td .text-orange-500').text()).toBe('号池消耗 $0.054000')
    expect(wrapper.classes()).not.toContain('logs-only')

    const collapseBtn = wrapper
      .findAll('.inv-segmented-btn')
      .find((b) => b.text().includes('收起图表'))
    await collapseBtn!.trigger('click')
    expect(wrapper.classes()).toContain('logs-only')
    wrapper.unmount()
  })

  it('多口径成本趋势图支持四口径分时对比、累计成本剪刀差与单位成本缓存联动三种模式切换', async () => {
    const wrapper = mount(CostTrendChartCard, {
      props: {
        trendData: sampleTrend,
        periodTotals: sampleStats,
      },
    })
    await flushPromises()

    const textSplit = wrapper.text().replace(/\s+/g, ' ')
    expect(textSplit).toContain('客户实扣 $36.01')
    expect(textSplit).toContain('折前标准 $120.03')
    expect(textSplit).toContain('号池窗口消耗')
    expect(textSplit).toContain('采购真钱摊销')

    const btns = wrapper.findAll('.inv-segmented-btn')
    await btns[1].trigger('click')
    expect(wrapper.text().replace(/\s+/g, ' ')).toContain('累计实扣 $68.86')

    await btns[2].trigger('click')
    expect(wrapper.text().replace(/\s+/g, ' ')).toContain('当期每 $1 真实成本')
    expect(wrapper.text().replace(/\s+/g, ' ')).toContain('缓存命中率')
    wrapper.unmount()
  })

  it('图表全屏按钮与全局宿主支持一键进入全屏并通过 Esc 键退出', async () => {
    closeChartFullscreen()
    const wrapper = mount({
      components: { ChartFullscreenButton, ChartFullscreenHost },
      template: `<div>
        <ChartFullscreenHost />
        <div class="inv-bento-card" data-testid="chart-card">
          <div class="inv-bento-head"><ChartFullscreenButton /></div>
          <svg class="w-full" viewBox="0 0 400 160"></svg>
        </div>
      </div>`,
    }, { attachTo: document.body })

    const card = wrapper.get('[data-testid="chart-card"]')
    const btn = wrapper.get('button.inv-fs-btn')
    expect(card.classes()).not.toContain('inv-chart-card--fullscreen')

    await btn.trigger('click')
    expect(card.classes()).toContain('inv-chart-card--fullscreen')
    expect(document.documentElement.classList.contains('inv-has-chart-fs')).toBe(true)
    expect(btn.text()).toContain('退出全屏')

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()
    expect(card.classes()).not.toContain('inv-chart-card--fullscreen')
    expect(document.documentElement.classList.contains('inv-has-chart-fs')).toBe(false)

    wrapper.unmount()
  })
})
