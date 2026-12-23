import i18n from '@/i18n'
import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { AccountCostEntry, AccountPaybackRow } from '@/api/admin/accountPayback'
import { attachHistory, calendarDay, expiryLabel } from '../history'
import AccountPaybackView from '../AccountPaybackView.vue'

const api = vi.hoisted(() => ({
  getAccountPayback: vi.fn(), updateAccountCost: vi.fn(), createAccountCost: vi.fn(),
}))
vi.mock('@/api/admin', () => ({ adminAPI: {
  accountPayback: api,
  groups: { getAll: async () => [{ name: 'A', platform: 'openai', status: 'active', rate_multiplier: 0.3 }] },
} }))

const account: AccountPaybackRow = {
  account_email: 'test@example.test', plan_type: 'plus', account_status: 'active', schedulable: true,
  cost_cny: 0, cost_entry_count: 1, priced_entry_count: 0, cost_complete: false,
  official_usd: 70, actual_cny: 21, requests: 4, profit_cny: null, payback_multiple: null,
  payback_status: 'missing_cost', group_breakdown: [
    { group_id: 2, group_name: 'A', rate_multiplier: 0.3, requests: 4, official_usd: 70, actual_cny: 21 },
  ],
}
const entry: AccountCostEntry = {
  id: 1, account_email: account.account_email, account_type: 'openai', plan_type: 'plus',
  purchased_at: '2026-12-21', expires_at: null, purchase_price_cny: 0, notes: '首购',
  group_name_snapshot: 'A', rate_multiplier_snapshot: 0.2,
}

describe('账号回本', () => {
  it('用上海自然日，真实到期优先，预计日期不写回', () => {
    expect(calendarDay('2026-12-20T16:00:00Z')).toBe('2026-12-21')
    expect(expiryLabel(entry)).toBe('预计 2027-01-20')
    expect(entry.expires_at).toBeNull()
    expect(expiryLabel({ ...entry, purchased_at: '' })).toBe('—')
    expect(expiryLabel({ ...entry, expires_at: '2027-01-15T20:30:00Z' })).toBe('2027-01-16')
    expect(expiryLabel({ ...entry, purchased_at: '2028-01-31' })).toBe('预计 2028-03-01')
  })

  it('首次购入和最近续费分开取，日期相同取新流水，不重复计费', () => {
    const renewal = { ...entry, purchased_at: '2027-01-20', purchase_price_cny: 12 }
    const [row] = attachHistory([account], [
      { ...entry, expires_at: '2027-01-20' }, { ...renewal, id: 3 }, { ...renewal, id: 2 },
      { ...entry, id: 4, purchased_at: '', purchase_price_cny: 8 },
      { ...entry, id: 5, account_email: 'another@example.test' },
    ])
    expect(row.firstDay).toBe(entry.purchased_at)
    expect(row.history.map(e => e.id)).toEqual([3, 2, 1, 4])
    expect(row.pending?.id).toBe(1)
    expect(row.expiry).toBe('预计 2027-02-19')
    expect(row.actual_cny).toBe(21)
    expect(attachHistory([account], [])[0].expiry).toBe('—')
  })

  it('类型按平台分组，跨平台同名套餐不混算，筛选与统计联动', async () => {
    const other = { ...account, account_email: 'second@example.test', actual_cny: 42 }
    const pro = { ...account, account_email: 'pro@example.test', plan_type: 'prolite', actual_cny: 63 }
    api.getAccountPayback.mockResolvedValue({
      accounts: [account, other, pro],
      entries: [entry, { ...entry, id: 2, account_email: other.account_email, account_type: 'other' },
        { ...entry, id: 3, account_email: pro.account_email, plan_type: 'plus' }],
    })
    const view = mount(AccountPaybackView, { global: { plugins: [i18n], stubs: { AppLayout: { template: '<slot />' }, teleport: true } } })
    await flushPromises()
    const dateSelect = view.get('button[aria-label="购入日期筛选"]')
    expect(view.findAll('.inv-kpi-card-val')[0].text()).toBe('3')
    await dateSelect.trigger('click')
    const dateMenu = view.findAll('[role="listbox"]').find(menu => menu.text().includes('全部购入日期'))!
    expect(dateMenu.text()).toContain('2026-12-21')
    await dateMenu.findAll('[role="option"]').find(option => option.text() === '2026-12-21')!.trigger('click')
    expect(view.findAll('.account-row')).toHaveLength(3)
    expect(view.findAll('.inv-kpi-card-val')[0].text()).toBe('3')

    const select = view.get('button[aria-label="账号类型筛选"]')
    await select.trigger('click')
    const headers = view.findAll('.select-option-group')
    expect(headers.map(g => g.text())).toEqual(['OpenAI', 'OTHER'])
    expect(headers.every(g => g.attributes('aria-disabled') === 'true')).toBe(true)
    await headers[0].trigger('click')
    expect(select.attributes('aria-expanded')).toBe('true')
    const choose = (label: string) => view.findAll('[role="option"]').find(o => o.text() === label)!.trigger('click')
    await choose('OpenAI · Plus (1)')
    expect(view.findAll('.account-row')).toHaveLength(1)
    expect(view.get('.account-row').text()).toContain(account.account_email)
    expect(view.findAll('.inv-kpi-card-val')[2].text()).toBe('¥21.00')
    await select.trigger('click')
    await choose('OpenAI · Pro 100 (1)')
    expect(view.get('.account-row').findAll('td')[1].text()).toContain('Pro 100')
    expect(view.findAll('.inv-kpi-card-val')[2].text()).toBe('¥63.00')
    await view.get('input[placeholder="筛选邮箱"]').setValue('second')
    expect(view.findAll('.account-row')).toHaveLength(0)
    expect(view.get('tbody td').attributes('colspan')).toBe('9')
    await select.trigger('click')
    await choose('全部账号类型')
    expect(view.get('.account-row').text()).toContain(other.account_email)
    view.unmount()
  })

  it('新购必须选分组，选中后读取倍率，重复选同平台不清空表单', async () => {
    api.getAccountPayback.mockResolvedValue({ accounts: [], entries: [] })
    const view = mount(AccountPaybackView, { global: { plugins: [i18n], stubs: { AppLayout: { template: '<slot />' }, teleport: true } } })
    await flushPromises()
    await view.findAll('button').find(b => b.text().includes('录入账号成本'))!.trigger('click')
    await view.get('input[type=email]').setValue('new@example.test')
    await view.get('form').trigger('submit')
    expect(api.createAccountCost).not.toHaveBeenCalled()
    expect(view.get('[role=alert]').text()).toBe('请选择购入时分组')
    await view.get('button[aria-label="购入时分组"]').trigger('click')
    await view.findAll('[role=option]').find(o => o.text() === 'A · 0.300x')!.trigger('click')
    await view.get('button[aria-label="账号平台"]').trigger('click')
    await view.get('[role=option]').trigger('click')
    expect(view.get('form').text()).toContain('分组倍率：0.300x')
    view.unmount()
  })

  it('行内展开历史、补价更新原笔，续费使用当前倍率另记一笔', async () => {
    api.getAccountPayback.mockResolvedValue({ accounts: [account], entries: [entry] })
    const view = mount(AccountPaybackView, { global: { plugins: [i18n], stubs: { AppLayout: { template: '<slot />' }, teleport: true } } })
    await flushPromises()
    const click = async (label: string) => view.findAll('button').find(b => b.text() === label)!.trigger('click')
    expect(view.findAll('table')).toHaveLength(1)
    expect(view.get('.account-row').text()).toContain('0.300x · ¥21.00')
    expect(view.get('.account-row').text()).toContain('$70.00')
    expect(view.get('.account-row').text()).not.toContain('$21.00')
    expect(view.text()).not.toContain('汇率')
    await click('流水 1')
    expect(view.get('ul').text()).toContain('首购')
    await click('补价')
    await view.get('input[type=number]').setValue('10')
    await view.get('form').trigger('submit')
    await flushPromises()
    expect(api.updateAccountCost).toHaveBeenCalledWith(1, expect.objectContaining({
      purchase_price_cny: 10, expires_at: null, rate_multiplier_snapshot: 0.2,
    }))
    await click('续费')
    await click('取消')
    expect(api.createAccountCost).not.toHaveBeenCalled()
    await click('续费')
    await view.get('input[type=number]').setValue('11')
    api.getAccountPayback.mockResolvedValueOnce({
      accounts: [{ ...account, cost_cny: 21 }],
      entries: [{ ...entry, purchase_price_cny: 10 }, { ...entry, id: 2, purchase_price_cny: 11 }],
    })
    await view.get('form').trigger('submit')
    await flushPromises()
    expect(api.createAccountCost).toHaveBeenCalledWith(expect.objectContaining({
      account_email: account.account_email, purchase_price_cny: 11, expires_at: null, rate_multiplier_snapshot: 0.3, notes: '',
    }))
    expect(view.findAll('.account-row')).toHaveLength(1)
    expect(view.get('.account-row').findAll('td')[4].text()).toBe('¥21.00')
    expect(view.findAll('ul li')).toHaveLength(2)
    view.unmount()
  })
})
