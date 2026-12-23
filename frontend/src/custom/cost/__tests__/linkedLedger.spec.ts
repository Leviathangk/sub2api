import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { AccountCostEntry, AccountPaybackRow, AccountPaybackSnapshot } from '@/api/admin/accountPayback'
import type { CostLedgerItem, CostLedgerStoreData } from '@/custom/shared/costEngine'
import { linkedReport } from '../linkedLedger'
import CostAnalyticsView from '../CostAnalyticsView.vue'

const api = vi.hoisted(() => ({ payback: vi.fn(), ledger: vi.fn(), trend: vi.fn() }))
vi.mock('@/api/admin/accountPayback', () => ({ getAccountPayback: api.payback }))
vi.mock('@/custom/shared/costLedgerApi', () => ({ fetchCostLedger: api.ledger }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ isAdmin: true }) }))
vi.mock('@/api/admin', () => ({ adminAPI: { dashboard: { getUsageTrend: api.trend } } }))
vi.mock('vue-router', () => ({ useRouter: () => ({ replace: vi.fn() }) }))

function purchase(id: number, price: number | null, changes: Partial<AccountCostEntry> = {}): AccountCostEntry {
  return {
    id, account_email: `${id}@example.test`, account_type: 'openai', plan_type: 'plus', purchase_price_cny: price,
    purchased_at: '2026-12-15', expires_at: '2027-01-14', notes: '', rate_multiplier_snapshot: null,
    group_name_snapshot: '', ...changes,
  }
}
function snapshot(entries: AccountCostEntry[]): AccountPaybackSnapshot {
  const accounts = Array.from(new Set(entries.map(e => e.account_email))).map(account_email => ({
    account_email, account_status: 'active', schedulable: true, actual_cny: 7, official_usd: 20,
  } as AccountPaybackRow))
  return { accounts, entries, preview: true, snapshot_day: '2026-12-23', first_purchase_supported: false }
}
function item(id: string, category: CostLedgerItem['category'], amountCny: number): CostLedgerItem {
  return { id, category, amountCny, quantity: 1, name: '支出', cycleDays: 30, purchasedAt: '2026-12-14', detail: '' }
}
const ledger: CostLedgerStoreData = {
  fxCnyPerUsd: 6.735, runtimeHoursOverride: null,
  items: [item('1', 'account', 957.4), item('2', 'proxy', 20), item('3', 'proxy', 30)],
}

describe('成本核算只读台账', () => {
  it('同批次无效号结清剩余成本，临时异常继续正常摊销，历史收益不清零', () => {
    const data = snapshot([purchase(1, 30), purchase(2, 30)])
    data.accounts[0].lifecycle = { invalidated_at: '2026-12-17' } as AccountPaybackRow['lifecycle']
    data.accounts[1].account_status = 'error'
    const report = linkedReport(data, ledger)
    const row = report.rows.find(r => r.details.length)!
    expect(row).toMatchObject({ accruedCny: 39, dailyHoldingCny: 1, billed: 14, errorCount: 2, aliveCount: 0 })
    expect(report.totalBilledCny).toBe(14)
    data.accounts[1].lifecycle = data.accounts[0].lifecycle
    expect(linkedReport(data, ledger).rows.find(r => r.details.length)).toMatchObject({ accruedCny: 60, dailyHoldingCny: 0 })
  })
  it('按上海自然日、平台、套餐合并；相同日期同名支出逐行保留，旧账号项不计', () => {
    const entries = [purchase(1, 4.3473), purchase(2, 4.3472, { purchased_at: '2026-12-14T16:00:00Z' }),
      purchase(3, 10, { account_type: 'other' }), purchase(4, 100, { plan_type: 'prolite' }),
      purchase(5, 20, { purchased_at: '2026-12-15T16:00:00Z' })]
    const result = linkedReport(snapshot(entries), ledger)
    expect(result.rows).toHaveLength(6)
    expect(result.rows[0].day).toBe('2026-12-16')
    const grouped = result.rows.find(row => row.details.length === 2)!
    expect(grouped.item).toMatchObject({ name: 'Plus', quantity: 2, amountCny: 8.6945 })
    expect(grouped).toMatchObject({ billed: 14, estimatedProducedUsd: 40, matchedTotal: 2 })
    expect(result).toMatchObject({ totalCashCny: 188.69, accountCashCny: 138.69, infraCashCny: 50, totalBilledCny: 35 })
    expect(result.rows.filter(row => row.item.category === 'proxy')).toHaveLength(2)
    expect(ledger.items[0].amountCny).toBe(957.4)
  })
  it('续费每笔计成本，产出只给最新流水，同日用流水号决定归属', () => {
    const entries = [purchase(3, 15, { plan_type: 'prolite', account_email: '1@example.test' }),
      purchase(1, 12, { purchased_at: '2026-12-14' }), purchase(2, 10, { account_email: '1@example.test' })]
    const result = linkedReport(snapshot(entries), ledger)
    expect(result.accountCashCny).toBe(37)
    expect(result.rows.reduce((sum, r) => sum + r.billed, 0)).toBe(7)
    expect(result.rows.filter(r => r.estimatedProducedUsd > 0).map(r => r.item.planType)).toEqual(['prolite'])
    expect(result.rows.find(r => r.item.planType === 'prolite')?.roiMultiple).toBeCloseTo(7 / 15)
  })
  it('同批不同到期日分别摊销，未知购入日不合并，缺价时不计算批次回本', () => {
    const result = linkedReport(snapshot([purchase(1, 30), purchase(2, 20, { expires_at: '2027-01-04' }),
      purchase(3, null), purchase(4, 10, { purchased_at: '' }), purchase(5, 10, { purchased_at: '' })]), ledger)
    expect(result.rows).toHaveLength(5)
    expect(result.rows[0]).toMatchObject({ accruedCny: 18, pending: true, roiMultiple: null, unitCashCnyPerUsd: null })
    expect(result.rows[0].item.cycleDays).toBe(25)
    expect(result.rows.filter(row => !row.day)).toHaveLength(2)
  })
  it('无账号成本的计费仍计入全站，不能分摊给其他批次', () => {
    const s = snapshot([purchase(1, 10), purchase(2, 15)])
    s.entries.pop()
    const result = linkedReport(s, ledger)
    expect(result.totalBilledCny).toBe(14)
    expect(result.rows[0].billed).toBe(7)
    expect(result.cashPaybackMultiple).toBe(0.23)
  })
  it('展示、展开、刷新联动；任一接口失败隐藏整份报告，重试不回退旧批次', async () => {
    api.payback.mockResolvedValue(snapshot([purchase(1, 10), purchase(2, 20)]))
    api.ledger.mockResolvedValue(ledger)
    const view = mount(CostAnalyticsView, { global: { stubs: {
      AppLayout: { template: '<main><slot /></main>' }, ChartHelpPopover: true, ChartFullscreenButton: true,
      CostTrendChartCard: true, RouterLink: true,
    } } })
    await flushPromises()
    expect(view.findAll('.purchase-row')).toHaveLength(3)
    expect(view.get('.inv-kpi-strip').text()).toContain('¥80.00')
    expect(view.text()).not.toMatch(/录入采购|导入本机|编辑|删除/)
    expect(api.trend).not.toHaveBeenCalled()
    await view.get('.batch').trigger('click')
    expect(view.findAll('.member')).toHaveLength(2)
    api.payback.mockResolvedValue(snapshot([purchase(1, 40)]))
    api.ledger.mockResolvedValue({ ...ledger, items: [item('4', 'domain', 8)] })
    const refresh = () => view.findAll('button').find(b => b.text() === '刷新台账')!.trigger('click')
    await refresh()
    await flushPromises()
    expect(view.get('.inv-kpi-strip').text()).toContain('¥48.00')
    expect(view.findAll('.purchase-row')).toHaveLength(2)
    api.ledger.mockRejectedValueOnce(new Error('offline'))
    await refresh()
    await flushPromises()
    expect(view.get('[role=alert]').text()).toContain('未能完整读取')
    expect(view.find('.inv-kpi-strip').exists()).toBe(false)
    api.payback.mockResolvedValue({ ...snapshot([]), preview: false })
    await view.get('[role=alert] button').trigger('click')
    await flushPromises()
    expect(view.findAll('.purchase-row')).toHaveLength(1)
    expect(view.get('.inv-kpi-strip').text()).toContain('¥8.00')
    expect(api.trend).toHaveBeenCalledOnce()
    view.unmount()
  })
})
