import i18n from '@/i18n'
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import UsageStatsCards from '../adminUsage/UsageStatsCards.vue'
import AdminUsageView from '../adminUsage/AdminUsageView.vue'
import CostTrendChartCard from '../shared/CostTrendChartCard.vue'
import ChartFullscreenButton from '../shared/ChartFullscreenButton.vue'
import ChartFullscreenHost from '../shared/ChartFullscreenHost.vue'
import { closeChartFullscreen } from '../shared/useChartFullscreen'

vi.mock('../shared/costLedgerApi', () => ({
  fetchCostLedger: vi.fn().mockResolvedValue({ fxCnyPerUsd: 6.735, runtimeHoursOverride: null, items: [] }),
}))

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

describe('Inverge 行业标准术语口径、官方 Coding Plan 基准趋势图及放大能力', () => {
  it('管理端明确区分官方原价、计费金额、摊销成本与已用窗口配额，并双单位展示 Token 与缓存命中率', async () => {
    const wrapper = mount(UsageStatsCards, {
      props: { stats: sampleStats as any, showAccountCost: true },
      global: { stubs: { RouterLink: { template: '<a><slot /></a>' } } },
    })
    await flushPromises()

    const text = wrapper.text().replace(/\s+/g, ' ')
    expect(text).toContain('5.88 亿')
    expect(text).toContain('(588.13M)')
    expect(text).toContain('新输入 17.04M + 输出 2.39M + 缓存 568.71M')
    expect(text).toContain('(缓存命中率 97.1%)')
    expect(text).toContain('计费金额 & 摊销成本')
    expect(text).toContain('¥68.8598')
    expect(text).toContain('官方原价 $229.5327')
    expect(text).toContain('已用窗口配额 $176.24')
    expect(text).toContain('摊销成本 ≈ ¥')
    wrapper.unmount()
  })

  it('客户侧仅展示计费金额与计费倍率节省，不暴露已用窗口配额或摊销成本', async () => {
    const wrapper = mount(UsageStatsCards, {
      props: { stats: sampleStats as any, showAccountCost: false, strikeStandardCost: true },
      global: { stubs: { RouterLink: { template: '<a><slot /></a>' } } },
    })
    await flushPromises()

    const text = wrapper.text()
    expect(text).toContain('计费金额')
    expect(text).toContain('¥68.8598')
    expect(text).toContain('相比站内 1x 计费节省 ¥160.6729')
    expect(text).not.toContain('已用窗口配额')
    expect(text).not.toContain('摊销成本')
    wrapper.unmount()
  })

  it('管理端用量页自动挂载成本与官方 Coding Plan 基准趋势图、统一标准表头并支持折叠全部图表', async () => {
    const wrapper = mount(AdminUsageView, {
      global: { plugins: [i18n], stubs: { RouterLink: { template: '<a><slot /></a>' } } },
    })
    await flushPromises()

    expect(wrapper.find('.inv-usage-cost-slot').exists()).toBe(true)
    expect(wrapper.text()).toContain('成本与官方 Coding Plan 基准对比趋势')

    const headers = wrapper.findAll('th').map((h) => h.text().trim())
    expect(headers).toEqual(['计费金额', '已用窗口配额', '官方原价', '计费金额 / 窗口配额'])
    expect(wrapper.get('td .text-orange-500').text()).toBe('窗口配额 $0.054000')
    expect(wrapper.classes()).not.toContain('logs-only')

    const collapseBtn = wrapper
      .findAll('.inv-segmented-btn')
      .find((b) => b.text().includes('收起图表'))
    await collapseBtn!.trigger('click')
    expect(wrapper.classes()).toContain('logs-only')
    wrapper.unmount()
  })

  it('成本趋势图支持全系官方 Coding Plan 选择及分时成本对比、累计成本对比、单位成本与缓存命中率切换', async () => {
    const wrapper = mount(CostTrendChartCard, {
      global: { plugins: [i18n], stubs: { teleport: true } },
      props: {
        trendData: sampleTrend,
        periodTotals: sampleStats,
      },
    })
    await flushPromises()

    const textSplit = wrapper.text().replace(/\s+/g, ' ')
    expect(textSplit).toContain('官方原价 $120.03')
    expect(textSplit).toContain('计费金额 ¥36.01')
    expect(textSplit).toContain('摊销成本')
    await wrapper.get('.inv-plan-select .select-trigger').trigger('click')
    const plans = wrapper.findAll('.inv-plan-select [role=option]')
    expect(plans).toHaveLength(8)
    await plans[0].trigger('click')
    expect(wrapper.get('.inv-plan-select .select-trigger').text()).toBe('官方最优匹配')

    const btns = wrapper.findAll('.inv-segmented-btn')
    await btns[1].trigger('click')
    expect(wrapper.text().replace(/\s+/g, ' ')).toContain('累计计费金额 ¥68.86')

    await btns[2].trigger('click')
    expect(wrapper.text().replace(/\s+/g, ' ')).toContain('当期单位成本')
    expect(wrapper.text().replace(/\s+/g, ' ')).toContain('缓存命中率')
    wrapper.unmount()
  })

  it('图表放大按钮与全局宿主支持一键放大并通过 Esc 键或双击退出', async () => {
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
    expect(btn.text()).toContain('放大')

    await btn.trigger('click')
    expect(card.classes()).toContain('inv-chart-card--fullscreen')
    expect(document.documentElement.classList.contains('inv-has-chart-fs')).toBe(true)
    expect(btn.text()).toContain('退出放大')

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()
    expect(card.classes()).not.toContain('inv-chart-card--fullscreen')
    expect(document.documentElement.classList.contains('inv-has-chart-fs')).toBe(false)

    wrapper.unmount()
  })
})
