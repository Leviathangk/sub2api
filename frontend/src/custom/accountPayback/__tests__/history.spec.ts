import i18n, { initI18n } from '@/i18n'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { AccountCostEntry, AccountPaybackRow } from '@/api/admin/accountPayback'
import { attachHistory, calendarDay, expiryLabel } from '../history'
import { faultLabel, handlingLabel, handlingState, recoveryLabel } from '../lifecycle'
import AccountPaybackView from '../AccountPaybackView.vue'

const api = vi.hoisted(() => ({
  changeLifecycle: vi.fn(), getAccountPayback: vi.fn(), updateAccountCost: vi.fn(), createAccountCost: vi.fn(),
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
  beforeAll(initI18n)
  const life = { account_id: 7, revision: 0, error_401_count: 3, refresh_502_count: 2, cyber_count: 0, recovery_count: 1 }
  const mountPage = () => mount(AccountPaybackView, { global: { plugins: [i18n], stubs: {
    AppLayout: { template: '<slot />' }, teleport: true, TotpStepUpDialog: true,
  } } })
  const version = 'a'.repeat(32)
  const makeRow = (id: number, handling: string, changes = {}) => ({ ...account,
    account_email: `${id}@test.example`, account_status: 'error', schedulable: false,
    lifecycle: { ...life, binding_version: version, handling, account_id: id, fault_code: 'revoked',
      group_ids: [2], proxy_id: id, proxy_used: 4, proxy_label: '出口 #1', ...changes },
  })
  it('下架原因固定为网关标签，按出口汇总；冲突和缓存待核验不重复下架', async () => {
    api.changeLifecycle.mockReset().mockResolvedValueOnce({ cache_pending: false, released: 1 })
      .mockRejectedValueOnce({ status: 409 }).mockResolvedValueOnce({ cache_pending: true })
      .mockResolvedValueOnce({ cache_pending: false, released: 0 })
    const accounts = [makeRow(7, 'pending'), makeRow(8, 'pending'), makeRow(9, 'pending'),
      makeRow(10, 'pending', { cache_pending: true }), makeRow(11, 'pending', { proxy_id: null }),
      makeRow(12, 'retry'), makeRow(13, 'recovering'), makeRow(14, 'manual', { cache_pending: true }),
      { ...makeRow(15, 'manual'), account_status: 'active' }, { ...makeRow(16, 'manual'), schedulable: true }]
    api.getAccountPayback.mockResolvedValue({ accounts, entries: [] })
    const view = mountPage()
    await flushPromises()
    const btn = (label: string) => view.findAll('button').find(b => b.text() === label)!
    expect(view.findAll('.account-row input[type=checkbox]')).toHaveLength(4)
    const all = view.get<HTMLInputElement>('input[aria-label="全选当前可下架账号"]')
    await view.get('.account-row input[type=checkbox]').setValue(true)
    expect(all.element.indeterminate).toBe(true)
    await all.setValue(true)
    expect(all.element.indeterminate).toBe(false)
    expect(all.element.checked).toBe(true)
    await btn('批量下架').trigger('click')
    expect(view.get('[role=dialog]').text()).toContain('下架原因：Token revoked (401)')
    expect(view.find('button[aria-label="下架原因"]').exists()).toBe(false)
    expect(api.changeLifecycle).not.toHaveBeenCalled()
    expect(view.get('[role=dialog] tbody').findAll('tr')).toHaveLength(2)
    expect(view.get('[role=dialog] tbody tr').text()).toContain('3 个')
    await btn('确认下架并解绑').trigger('click')
    await flushPromises()
    expect(api.changeLifecycle.mock.calls.map(args => args[0])).toEqual([7, 8, 9, 11])
    expect(api.changeLifecycle.mock.calls.every(([, data]) => data.action === 'invalidate' && data.reason === 'revoked')).toBe(true)
    expect(api.changeLifecycle).toHaveBeenCalledWith(7, { action: 'invalidate', reason: 'revoked', revision: 0,
      email: '7@test.example', status: 'error', schedulable: false, binding_version: version })
    expect(view.text()).toContain('成功 2 · 未确认 1 · 未提交 0 · 缓存待核验 1')
    expect(btn('已结束，请核对结果').attributes('disabled')).toBeDefined()
    view.unmount()
  })
  it('待下架可单号直接预览，取消不写入，勾选其他行不影响单号', async () => {
    api.changeLifecycle.mockReset().mockResolvedValue({ cache_pending: false, released: 1 })
    api.getAccountPayback.mockResolvedValue({ accounts: [makeRow(7, 'pending'), makeRow(8, 'pending')], entries: [] })
    const view = mountPage()
    await flushPromises()
    const btn = (label: string) => view.findAll('button').find(b => b.text() === label)!
    await view.get('input[aria-label="选择账号 8@test.example"]').setValue(true)
    await btn('下架').trigger('click')
    expect(view.get('[role=dialog]').text()).not.toContain('8@test.example')
    await btn('暂不处理').trigger('click')
    expect(api.changeLifecycle).not.toHaveBeenCalled()
    await btn('下架').trigger('click')
    await btn('确认下架并解绑').trigger('click')
    await flushPromises()
    expect(api.changeLifecycle).toHaveBeenCalledTimes(1)
    expect(api.changeLifecycle).toHaveBeenCalledWith(7, expect.objectContaining({ action: 'invalidate', reason: 'revoked' }))
    view.unmount()
  })
  it('邮箱旁只留单个状态，详情与流水互相切换，收起不改勾选', async () => {
    const row = makeRow(7, 'pending', { round_502_count: 1, outcome: 'unknown', last_error_at: '2026-12-23T02:00:00Z' })
    api.getAccountPayback.mockResolvedValue({ accounts: [row], entries: [{ ...entry, account_email: row.account_email }] })
    const view = mountPage()
    await flushPromises()
    const btn = (label: string) => view.findAll('button').find(b => b.text() === label)!
    expect(view.get('.account-identity').text()).toBe('7@test.example待下架（Token revoked）')
    expect(view.findAll('.account-badge')).toHaveLength(1)
    expect(view.find('.details-row').exists()).toBe(false)
    const checkbox = view.get<HTMLInputElement>('.account-row input[type=checkbox]')
    await checkbox.setValue(true)
    await btn('详情').trigger('click')
    const details = view.get('[aria-label="账号详情"]').text()
    for (const value of ['#7', '不可调度', '401 · Token revoked', '刷新 502 ×1 · 原因待核', '刷新 502 ×2', '最近异常', '代理 #7', '占用 4 个名额']) expect(details).toContain(value)
    await btn('流水 1').trigger('click')
    expect(view.find('.details-row').exists()).toBe(false)
    expect(view.get('[aria-label="账号成本流水"]').text()).toContain('首购')
    await btn('详情').trigger('click')
    expect(view.find('[aria-label="账号成本流水"]').exists()).toBe(false)
    await btn('收起详情').trigger('click')
    expect(checkbox.element.checked).toBe(true)
    view.unmount()
  })
  it('旧版本、预览、已删除、同邮箱多号和关联影子号禁止写入', async () => {
    for (const mode of ['legacy', 'preview', 'deleted', 'ambiguous', 'has_shadows']) {
      api.getAccountPayback.mockResolvedValue({ accounts: [mode === 'legacy' ? { ...account, lifecycle: life } : makeRow(7, 'pending', { [mode]: true })],
        entries: [entry], preview: mode === 'preview' })
      const view = mountPage()
      await flushPromises()
      expect(view.findAll('button').some(b => ['无效化', '提请下架', '下架', '重新恢复'].includes(b.text()))).toBe(false)
      expect(view.findAll('.account-row input[type=checkbox]')).toHaveLength(0)
      view.unmount()
    }
  })
  it('从飞书只筛选待办，手动切换到异常，不自动写入', async () => {
    api.changeLifecycle.mockReset()
    window.history.replaceState({}, '', '?handling=manual')
    api.getAccountPayback.mockResolvedValue({ accounts: [makeRow(7, 'pending'), makeRow(8, 'retry', { fault_code: '401' }), makeRow(9, 'pending')], entries: [] })
    const view = mountPage()
    await flushPromises()
    expect(view.findAll('.account-row')).toHaveLength(2)
    expect(window.location.search).toBe('?handling=pending')
    expect(view.get('button[aria-label="处理状态筛选"]').text()).toContain('待下架 (2)')
    expect(view.get('.account-row').text()).toContain('7@test.example')
    await view.get('input[aria-label="全选当前可下架账号"]').setValue(true)
    expect(view.text()).toContain('已选 2 个账号')
    await view.get('button[aria-label="处理状态筛选"]').trigger('click')
    expect(view.text()).not.toContain('待人工恢复')
    await view.findAll('[role=option]').find(o => o.text().startsWith('异常'))!.trigger('click')
    expect(view.get('.account-row').text()).toContain('8@test.example')
    expect(view.text()).not.toContain('批量下架')
    expect(view.find('.select-cell').exists()).toBe(false)
    expect(view.findAll('.account-row')).toHaveLength(1)
    expect(api.changeLifecycle).not.toHaveBeenCalled()
    view.unmount()
    window.history.replaceState({}, '', '/')
  })
  it('已下架旧号只能先补解绑，未绑定可撤销并保持停调', async () => {
    api.changeLifecycle.mockReset().mockResolvedValue({ cache_pending: false })
    const invalid = { invalidated_at: '2026-12-23T01:00:00Z', invalid_reason: 'retired' }
    api.getAccountPayback.mockResolvedValue({ accounts: [makeRow(7, 'offboarded', invalid),
      makeRow(8, 'offboarded', { ...invalid, proxy_id: null })], entries: [] })
    const view = mountPage()
    await flushPromises()
    const btn = (label: string) => view.findAll('button').find(b => b.text() === label)!
    expect(view.findAll('button').filter(b => b.text() === '撤销无效')).toHaveLength(1)
    expect(btn('旧号解绑')).toBeDefined()
    await btn('撤销无效').trigger('click')
    await btn('撤销无效，进入重新上架').trigger('click')
    await flushPromises()
    expect(api.changeLifecycle).toHaveBeenCalledWith(8, expect.objectContaining({ action: 'undo', schedulable: false, binding_version: version }))
    view.unmount()
  })

  it('普通 401、仅刷新失败、旧提请和旧人工标记不允许下架，撤销待办不允许重试', async () => {
    const accounts = ['unknown', 'needs_auth', 'missing_login', 'exhausted', 'retired'].map((outcome, i) =>
      makeRow(20 + i, 'pending', { outcome, fault_code: '401', round_502_count: 40 }))
    accounts.push(makeRow(30, 'manual'), makeRow(31, 'pending', { outcome: 'transient' }))
    api.getAccountPayback.mockResolvedValue({ accounts, entries: [] })
    const view = mountPage()
    await flushPromises()
    expect(view.findAll('.account-row input[type=checkbox]')).toHaveLength(1)
    expect(view.get('.account-row input[type=checkbox]').attributes('aria-label')).toContain('31@test.example')
    expect(view.findAll('.account-badge').map(b => b.text())).toEqual([...Array(6).fill('异常'), '待下架（Token revoked）'])
    expect(view.text()).not.toContain('提请下架')
    expect(view.text()).not.toContain('重新恢复')
    view.unmount()
  })

  it('新版生命周期同时展示故障、恢复结果和处理状态', () => {
    const row = { ...account, account_status: 'error', schedulable: false, lifecycle: {
      account_id: 7, revision: 2, ambiguous: false, deleted: false, expired: false,
      error_401_count: 2, refresh_502_count: 3, cyber_count: 0, recovery_count: 1,
      last_error_at: null, invalidated_at: null, invalid_reason: '', fault_code: 'revoked' as const,
      handling: 'pending' as const, round_502_count: 2, outcome: 'exhausted',
    } }
    expect(faultLabel(row.lifecycle)).toBe('401 · Token revoked')
    expect(recoveryLabel(row.lifecycle)).toBe('刷新 502 ×2 · 无法自动恢复')
    expect(faultLabel({ ...row.lifecycle, fault_code: '', handling: 'active' })).toBe('无本轮授权故障')
    expect(handlingLabel(row.lifecycle.handling)).toBe('待下架')
    expect(handlingState(row)).toBe('pending')
  })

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

  it('买入和续费含首尾，范围外成本不计，清除恢复全历史', async () => {
    const accounts = ['early', 'start', 'end', 'unknown'].map((name, index) => ({
      ...account, account_email: `${name}@example.test`, actual_cny: 10 + index,
      cost_cny: index + 1, payback_status: 'profitable', cost_complete: true,
    }))
    const purchase = (index: number, purchased_at: string, id: number) => ({
      ...entry, account_email: accounts[index].account_email, purchased_at, id, purchase_price_cny: id,
    })
    api.getAccountPayback.mockResolvedValue({ accounts, entries: [
      purchase(0, '2026-12-14', 1), purchase(0, '2026-12-16', 2),
      purchase(1, '2026-12-14T16:00:00Z', 3), purchase(1, '2027-01-15', 4),
      purchase(2, '2026-12-17T15:59:59Z', 5),
    ] })
    const view = mount(AccountPaybackView, { global: { plugins: [i18n], stubs: { AppLayout: { template: '<slot />' } } } })
    await flushPromises()
    const totals = () => view.findAll('.inv-kpi-card-val').map(card => card.text())
    const apply = async (start: string, end: string) => {
      await view.get('.date-picker-trigger').trigger('click')
      const fields = view.findAll('.date-picker-input')
      await fields[0].setValue(start)
      await fields[1].setValue(end)
      await view.get('.date-picker-apply').trigger('click')
    }
    expect(totals()[0]).toBe('4')
    await apply('2026-12-15', '2026-12-17')
    expect(totals()).toEqual(['3', '¥10.00', '¥33.00', '3'])
    expect(view.findAll('.account-row').map(row => row.get('td span.font-medium').text())).toEqual(['early@example.test', 'start@example.test', 'end@example.test'])
    await apply('2026-12-17', '2026-12-15')
    expect(view.get('[role=alert]').text()).toContain('当前筛选未变')
    expect(totals()[0]).toBe('3')
    await apply('2026-12-15', '')
    expect(totals()[0]).toBe('3')
    await apply('2026-12-16', '2026-12-16')
    await view.get('header button').trigger('click')
    await flushPromises()
    expect(totals()).toEqual(['1', '¥2.00', '¥10.00', '1'])
    expect(view.get('.account-row').text()).toContain('2026-12-16')
    expect(view.get('.account-row').text()).toContain('¥8.00')
    expect(view.get('.account-row').text()).toContain('5.00x')
    await apply('2026-12-18', '2026-12-20')
    expect(totals()[0]).toBe('0')
    await view.get('[aria-label="清除购入日期范围"]').trigger('click')
    expect(totals()).toEqual(['4', '¥10.00', '¥46.00', '4'])
    view.unmount()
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
    const totals = () => view.findAll('.inv-kpi-card-val').map(card => card.text())
    expect(totals()[0]).toBe('3')
    await view.get('.date-picker-trigger').trigger('click')
    const fields = view.findAll('.date-picker-input')
    await fields[0].setValue('2026-12-21')
    await fields[1].setValue('2026-12-21')
    await view.get('.date-picker-apply').trigger('click')
    expect(view.findAll('.account-row')).toHaveLength(3)
    expect(totals()[0]).toBe('3')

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
    await view.get('input[placeholder="筛选邮箱或首购来源"]').setValue('second')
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

  it('按全历史最小流水号展示、筛选及继承首购来源，日期范围内只展示本笔来源', async () => {
    api.createAccountCost.mockClear()
    api.updateAccountCost.mockClear()
    const first = { ...entry, account_email: ' TEST@example.test ', purchased_at: '', purchase_source: 'Shop甲' }
    const renewal = { ...entry, id: 2, purchase_source: '乙店' }
    api.getAccountPayback.mockResolvedValue({ accounts: [account], entries: [renewal, first] })
    const view = mountPage()
    await flushPromises()
    const click = (label: string) => view.findAll('button').find(b => b.text() === label)!.trigger('click')
    expect(view.get('.identity-cell').text()).toContain('首购来源：Shop甲')
    await view.get('.date-picker-trigger').trigger('click')
    for (const field of view.findAll('.date-picker-input')) await field.setValue(entry.purchased_at)
    await view.get('.date-picker-apply').trigger('click')
    const search = view.get('input[placeholder="筛选邮箱或首购来源"]')
    await search.setValue('乙店')
    expect(view.find('.account-row').exists()).toBe(false)
    await search.setValue(' shop甲 ')
    expect(view.get('.identity-cell').text()).toContain('首购来源：Shop甲')
    await click('流水 1')
    expect(view.get('[aria-label="账号成本流水"]').text()).toContain('购买来源：乙店')
    await click('续费')
    const source = view.get<HTMLInputElement>('input[name=purchase_source]')
    expect(source.element.value).toBe('Shop甲')
    await source.setValue('  丙店  ')
    await view.get('form').trigger('submit')
    await flushPromises()
    expect(api.createAccountCost).toHaveBeenCalledWith(expect.objectContaining({ purchase_source: '丙店' }))
    expect(api.updateAccountCost).not.toHaveBeenCalled()
    expect(first.purchase_source).toBe('Shop甲')
    await click('+ 录入账号成本')
    expect(view.get<HTMLInputElement>('input[name=purchase_source]').element.value).toBe('')
    view.unmount()
  })

  it.each([undefined, ''])('预览兼容首购来源为 %s，不回退到续费来源，逐笔编辑可清空', async purchase_source => {
    api.updateAccountCost.mockClear()
    api.getAccountPayback.mockResolvedValue({ preview: true, accounts: [account], entries: [
      { ...entry, id: 3, purchase_source: '续费店' }, { ...entry, id: 2, purchase_source },
    ] })
    const view = mountPage()
    await flushPromises()
    const click = (label: string) => view.findAll('button').find(b => b.text() === label)!.trigger('click')
    const source = () => view.get<HTMLInputElement>('input[name=purchase_source]')
    expect(view.get('.identity-cell').text()).toContain('首购来源：—')
    await click('续费')
    expect(source().element.value).toBe('')
    await click('取消')
    await click('流水 2')
    expect(view.get('[aria-label="账号成本流水"]').text()).toContain('购买来源：—')
    await click('编辑')
    expect(source().element.value).toBe('续费店')
    await source().setValue('   ')
    await view.get('form').trigger('submit')
    await flushPromises()
    expect(api.updateAccountCost).toHaveBeenCalledWith(3, expect.objectContaining({ purchase_source: '' }))
    view.unmount()
  })

  it('新增来源按去空格后的 Unicode 码点限制 100 字符，超限不提交', async () => {
    api.createAccountCost.mockClear()
    api.getAccountPayback.mockResolvedValue({ accounts: [], entries: [] })
    const view = mountPage()
    await flushPromises()
    await view.findAll('button').find(b => b.text().includes('录入账号成本'))!.trigger('click')
    await view.get('input[type=email]').setValue('new@example.test')
    await view.get('button[aria-label="购入时分组"]').trigger('click')
    await view.findAll('[role=option]').find(o => o.text() === 'A · 0.300x')!.trigger('click')
    const source = view.get('input[name=purchase_source]')
    const limit = '🏪'.repeat(100)
    await source.setValue(limit + '店')
    await view.get('form').trigger('submit')
    expect(view.get('form [role=alert]').text()).toContain('100')
    expect(api.createAccountCost).not.toHaveBeenCalled()
    await source.setValue(` ${limit} `)
    await view.get('form').trigger('submit')
    await flushPromises()
    expect(api.createAccountCost).toHaveBeenCalledWith(expect.objectContaining({ purchase_source: limit }))
    view.unmount()
  })
})
