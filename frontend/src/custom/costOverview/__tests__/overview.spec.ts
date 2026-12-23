import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountPaybackSnapshot } from '@/api/admin/accountPayback'
import { ADMIN_DOMAIN_GROUPS, findActiveDomainSubTabs } from '@/custom/shared/domainNav'
import type { CostLedgerItem } from '@/custom/shared/costEngine'
import i18n from '@/i18n'
import { costOverviewRoute } from '../route'
import { buildOverview, purchaseDay } from '../summary'
import CostOverviewView from '../CostOverviewView.vue'

const api = vi.hoisted(() => ({
  getAccountPayback: vi.fn(), getAllWithCount: vi.fn(), fetchCostLedger: vi.fn(),
  createCostLedgerItem: vi.fn(), updateCostLedgerItem: vi.fn(), deleteCostLedgerItem: vi.fn(),
}))
vi.mock('@/api/admin', () => ({ adminAPI: { accountPayback: api, proxies: api } }))
vi.mock('@/custom/shared/costLedgerApi', () => api)

function snapshot(prices: Array<number | null>, actual = 2264.316478575): AccountPaybackSnapshot {
  return {
    preview: true, entries: prices.map(purchase_price_cny => ({ purchase_price_cny })),
    accounts: [{ actual_cny: actual, official_usd: 9999, cost_complete: prices.length > 0 && prices.every(Boolean) }],
  } as AccountPaybackSnapshot
}
function item(category: CostLedgerItem['category'], amountCny: number, quantity = 1): CostLedgerItem {
  return {
    category, name: '采购', quantity, amountCny, id: '5', dbId: 5, cycleDays: 30,
    purchasedAt: '2026-12-13T19:00:00Z', detail: '备注',
  }
}
const costs = [item('account', 957.40, 36), item('proxy', 198.01, 10), item('server', 103), item('domain', 14)]

describe('成本总览', () => {
  it('保留旧版和账号回本，第三页仅管理员可访问', () => {
    expect(costOverviewRoute.meta).toMatchObject({ requiresAuth: true, requiresAdmin: true })
    expect(findActiveDomainSubTabs(costOverviewRoute.path, ADMIN_DOMAIN_GROUPS).map(tab => tab.path))
      .toEqual(['/admin/cost-analytics', '/admin/account-payback', '/admin/cost-overview', '/admin/rate-simulator'])
  })
  it('仅计首购、续费和非账号支出；人民币计费不再换汇', () => {
    const result = buildOverview(snapshot([957.40, 5, 407.88]), costs, 20)
    expect(result).toMatchObject({ accountCost: 1370.28, extra: 315.01, total: 1685.29, billed: 2264.32, balance: 579.03 })
    expect(result.coverage).toBeCloseTo(1.3436, 3)
    expect(result.expenses).toHaveLength(3)
    expect(result.warnings[0]).toContain('已绑定 20 个活跃代理，累计登记 10 个')
  })
  it('保留已知成本，零价和空续费提示待补；合计后才取分', () => {
    const result = buildOverview(snapshot([4.3473, 4.3473, 0, null], 3.2), [], null)
    expect(result).toMatchObject({ total: 8.69, balance: -5.49 })
    expect(result.warnings.join()).toContain('1 个账号待补价')
    expect(result.warnings.join()).toContain('快照不含绑定信息')
  })
  it('无成本不宣称回本或盈利，上海日期正确', () => {
    expect(buildOverview(snapshot([]), [costs[0]], 0)).toMatchObject({ total: 0, coverage: null, balance: null })
    expect(purchaseDay(costs[0].purchasedAt)).toBe('2026-12-14')
  })
})

describe('非账号支出联动', () => {
  let view: VueWrapper
  async function render() {
    view = mount(CostOverviewView, { global: {
      plugins: [i18n],
      stubs: { AppLayout: { template: '<main><slot /></main>' }, RouterLink: true, teleport: true },
    } })
    await flushPromises()
  }
  beforeEach(() => {
    vi.resetAllMocks()
    api.getAccountPayback.mockResolvedValue(snapshot([1370.28]))
    api.fetchCostLedger.mockResolvedValue({ items: costs.slice(0, 2) })
  })
  afterEach(() => view.unmount())
  it('预览不请求代理，新增后两表重读，不提供账号选项', async () => {
    await render()
    expect(api.getAllWithCount).not.toHaveBeenCalled()
    expect(view.findAll('tbody tr')).toHaveLength(1)
    await view.get('button.inv-btn-primary').trigger('click')
    await view.get('#expense-category').trigger('click')
    expect(view.findAll('.select-option').map(option => option.text())).toEqual(['代理', '服务器', '域名', '其他'])
    await view.findAll('.select-option')[2].trigger('click')
    await view.get('input[maxlength]').setValue('域名 × 2')
    const numbers = view.findAll('input[type=number]')
    await numbers[0].setValue(2)
    await numbers[1].setValue(14)
    expect(view.text()).toContain('¥7.0000')
    api.fetchCostLedger.mockResolvedValue({ items: costs })
    await view.get('form').trigger('submit')
    await flushPromises()
    expect(api.createCostLedgerItem).toHaveBeenCalledWith(expect.objectContaining({
      category: 'domain', cycle_days: 365, name: '域名', quantity: 2, amount_cny: 14,
    }))
    expect(api.getAccountPayback).toHaveBeenCalledTimes(2)
    expect(view.get('.formula').text()).toContain('¥579.03')
  })
  it('编辑保留原始采购时刻；取消删除不写，确认才删', async () => {
    await render()
    await view.get('tbody button.link').trigger('click')
    await view.findAll('input[type=number]')[1].setValue(88)
    await view.get('form').trigger('submit')
    await flushPromises()
    expect(api.updateCostLedgerItem).toHaveBeenCalledWith(5, expect.objectContaining({
      amount_cny: 88, purchased_at: costs[1].purchasedAt, category: 'proxy', detail: '备注',
    }))
    await view.get('tbody button.loss').trigger('click')
    await view.get('.modal-footer button').trigger('click')
    expect(api.deleteCostLedgerItem).not.toHaveBeenCalled()
    await view.get('tbody button.loss').trigger('click')
    api.fetchCostLedger.mockResolvedValue({ items: [] })
    await view.get('form').trigger('submit')
    await flushPromises()
    expect(api.deleteCostLedgerItem).toHaveBeenCalledWith(5)
    expect(view.get('.formula').text()).toContain('¥894.04')
  })
  it('正式环境只读汇总数；台账失败不显示不完整结余', async () => {
    api.getAccountPayback.mockResolvedValue({ ...snapshot([1370.28]), preview: false, bound_proxy_count: 20 })
    await render()
    expect(view.text()).toContain('已绑定 20 个活跃代理')
    expect(api.getAllWithCount).not.toHaveBeenCalled()
    api.fetchCostLedger.mockRejectedValue(new Error('unavailable'))
    await view.get('header button').trigger('click')
    await flushPromises()
    expect(view.find('.formula').exists()).toBe(false)
    expect(view.text()).toContain('未能完整读取')
  })
})
