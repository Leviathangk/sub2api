import { beforeAll, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import i18n, { initI18n } from '@/i18n'
import { getAccountPayback, type AccountPaybackSnapshot } from '@/api/admin/accountPayback'
import { collectSamples, referencePrice, simulate, type Sample } from '../simulation'
import RateSimulatorView from '../RateSimulatorView.vue'
import { rateSimulatorRoute } from '../route'

vi.mock('@/api/admin/accountPayback', () => ({ default: {}, getAccountPayback: vi.fn() }))

function sample(standard: number): Sample {
  return { day: '2026-12-10', key: 'openai:plus', label: 'Plus', standard, price: 10, expires: '2027-01-10' }
}
const form = { count: 100, price: 10, extra: 0, target: 5, rate: 0.3, asOf: '' }
function snapshot() {
  const accounts = [0, 100, 300, 600, 400].map((official_usd, index) => ({
    account_email: `${index}@example.test`, plan_type: 'plus', official_usd, actual_cny: 15,
    account_status: index === 0 ? 'error' : 'active', schedulable: index !== 0,
  }))
  const entries = accounts.map(({ account_email }, index) => ({
    account_email, purchased_at: '2026-12-09T16:00:00Z', purchase_price_cny: 10,
    account_type: index === 2 ? 'other' : 'openai', plan_type: index === 3 ? 'pro' : 'plus',
  }))
  return { preview: true, accounts, entries: [...entries, entries[4]] } as AccountPaybackSnapshot
}

describe('倍率试算', () => {
  beforeAll(initI18n)
  it('按平台和套餐隔离样本，保留零用量失效账号，排除多期及套餐变更', () => {
    const { samples, excluded } = collectSamples(snapshot())
    expect(excluded).toBe(2)
    expect(samples.map(s => s.key)).toEqual(['openai:plus', 'openai:plus', 'other:plus'])
    expect(samples[0]).toMatchObject({ standard: 0, day: '2026-12-10' })
    expect(referencePrice(samples)).toBe(10)
    expect(referencePrice([{ ...samples[1], price: 0 }])).toBeNull()
  })
  it('整批其他成本只分摊一次，样本比例与采购数分开，保本与目标向上取整', () => {
    const result = simulate([sample(0), sample(60)], { ...form, extra: 20, price: 10.001 })!
    expect(result.cost).toBeCloseTo(10.201)
    expect(result.breakEven).toBe(0.3401)
    expect(result.targetRate).toBe(0.5067)
    expect(result.current).toMatchObject({ paid: 1, share: 0.5, billed: 9, days: null })
    expect(result.current.total).toBeCloseTo(-120.1)
    expect(result.rows.find(r => r.multiplier === result.breakEven)!.total).toBeGreaterThanOrEqual(0)
    expect(result.rows.filter(r => r.multiplier === 0.3)).toHaveLength(1)
  })
  it('分位数用逐号产出，零用量不伪造保本倍率', () => {
    const result = simulate([30, 0, 20, 40, 10].map(sample), form)!
    expect(result.scenarios.map(s => s.standard)).toEqual([10, 20, 30])
    expect(result.scenarios.map(s => s.profit)).toEqual([-7, -4, -1])
    const zero = simulate([sample(0)], { ...form, asOf: '2026-12-15' })!
    expect(zero).toMatchObject({ breakEven: null, targetRate: null, current: { total: -1000, days: null } })
  })
  it('观察天数含首尾、最晚到套餐结束，未填或过早的截止日不估算', () => {
    const batch = [{ ...sample(40), expires: '2026-12-11' }, { ...sample(60), day: '2026-12-12' }]
    expect(simulate(batch, { ...form, asOf: '2026-12-14' })?.current.days).toBeCloseTo(10 / 6)
    expect(simulate(batch, { ...form, asOf: '2026-12-11' })?.current.days).toBeNull()
    expect(simulate(batch, form)?.current.days).toBeNull()
  })
  it('拒绝空批次和非法输入', () => {
    expect(simulate([], form)).toBeNull()
    for (const change of [{ price: 0 }, { count: 1.2 }, { rate: NaN }, { extra: -1 }, { target: -5 }]) {
      expect(simulate([sample(10)], { ...form, ...change })).toBeNull()
    }
  })
  it('页面默认首购均价和数量，改价与点击倍率只重算，不重新取数', async () => {
    expect(rateSimulatorRoute.meta).toMatchObject({ requiresAuth: true, requiresAdmin: true })
    vi.mocked(getAccountPayback).mockResolvedValue(snapshot())
    const view = mount(RateSimulatorView, { global: {
      plugins: [i18n], stubs: { AppLayout: { template: '<slot />' } },
    } })
    await flushPromises()
    const cards = () => view.findAll('.inv-kpi-card-val').map(el => el.text())
    expect(cards()).toEqual(['0.2x', '+¥5.00', '+¥10.00', '0.3x'])
    await view.get('[name=count]').setValue(100)
    await view.get('[name=price]').setValue(9)
    expect(cards()[2]).toBe('+¥600.00')
    await view.findAll('tbody button').find(el => el.text() === '0.2x')!.trigger('click')
    expect(cards()[2]).toBe('+¥100.00')
    await view.get('[name=rate]').setValue('')
    expect(view.get('[role=alert]').text()).toContain('正数')
    expect(view.find('.inv-kpi-strip').exists()).toBe(false)
    expect(getAccountPayback).toHaveBeenCalledTimes(1)
    view.unmount()
  })
})
