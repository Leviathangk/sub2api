import { beforeAll, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import i18n, { initI18n } from '@/i18n'
import { getAccountPayback, type AccountPaybackSnapshot } from '@/api/admin/accountPayback'
import { collectSamples, referencePrice, simulate, weeklySample, type Sample } from '../simulation'
import RateSimulatorView from '../RateSimulatorView.vue'
import { rateSimulatorRoute } from '../route'

vi.mock('@/api/admin/accountPayback', () => ({ default: {}, getAccountPayback: vi.fn() }))

function sample(standard: number): Sample {
  return { day: '2026-12-10', key: 'openai:plus', label: 'Plus', standard, price: 10, expires: '2027-01-10' }
}
const form = { price: 10, rate: 0.3, weeks: 4 }
function snapshot() {
  const accounts = [0, 100, 300, 600, 400].map((official_usd, index) => ({
    account_email: `${index}@example.test`, plan_type: 'plus', official_usd, actual_cny: 15,
    account_status: index === 0 ? 'error' : 'active', schedulable: index !== 0,
  }))
  const entries = accounts.map(({ account_email }, index) => ({
    account_email, purchased_at: '2026-12-09T16:00:00Z', purchase_price_cny: 10,
    account_type: index === 2 ? 'other' : 'openai', plan_type: index === 3 ? 'pro' : 'plus',
  }))
  return { preview: true, snapshot_day: '2026-12-16', accounts, entries: [...entries, entries[4]] } as AccountPaybackSnapshot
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
  it('先按每个账号的观察期折算周用量，满七个自然日的优先', () => {
    const batch = [sample(90), { ...sample(140), day: '2026-12-05' }, { ...sample(100), day: '2026-12-17' }]
    const weekly = weeklySample(batch, '2026-12-18')!
    expect(weekly).toMatchObject({ count: 2, mean: 70, shortest: 9, longest: 14, short: false })
    const result = simulate(weekly, form)!
    expect(result.standard).toBe(280)
    expect(result.current).toMatchObject({ billed: 84, profit: 74, multiple: 8.4, paid: 2 })
    expect(result.breakEven).toBe(0.0358)
  })
  it('周数翻倍时，计费翻倍、买价只扣一次、回本所需天数不变', () => {
    const weekly = weeklySample([sample(0), sample(60)], '2026-12-16')
    const one = simulate(weekly, { ...form, weeks: 1 })!
    const two = simulate(weekly, { ...form, weeks: 2 })!
    expect(one.current).toMatchObject({ profit: -1, paid: 1, share: 0.5 })
    expect(two.current.profit).toBe(8)
    expect(two.current.days).toBe(one.current.days)
    expect(one.rows.filter(r => r.multiplier === form.rate)).toHaveLength(1)
    expect(one.rows.find(r => r.multiplier === one.breakEven)!.profit).toBeGreaterThanOrEqual(0)
  })
  it('不足七天标注短样本，观察到到期日为止；零产出不伪造保本倍率', () => {
    const weekly = weeklySample([{ ...sample(20), expires: '2026-12-11' }], '2026-12-20')
    expect(weekly).toMatchObject({ short: true, mean: 70 })
    expect(simulate(weeklySample([sample(0)], '2026-12-15'), form)).toMatchObject({
      breakEven: null, current: { profit: -10, days: null },
    })
  })
  it('没有有效日期、无样本或输入非法时不推算', () => {
    expect(weeklySample([sample(100)], '')).toBeNull()
    expect(weeklySample([sample(100)], '2026-12-09')).toBeNull()
    expect(simulate(null, form)).toBeNull()
    for (const change of [{ price: 0 }, { weeks: 1.2 }, { rate: NaN }, { weeks: 0 }]) {
      expect(simulate(weeklySample([sample(10)], '2026-12-17'), { ...form, ...change })).toBeNull()
    }
  })
  it('只有账号类型、买价、倍率和周数，默认四周，修改输入不请求后端', async () => {
    expect(rateSimulatorRoute.meta).toMatchObject({ requiresAuth: true, requiresAdmin: true })
    vi.mocked(getAccountPayback).mockResolvedValue(snapshot())
    const view = mount(RateSimulatorView, { global: {
      plugins: [i18n], stubs: { AppLayout: { template: '<slot />' } },
    } })
    await flushPromises()
    const cards = () => view.findAll('.inv-kpi-card-val').map(el => el.text())
    expect(view.findAll('.controls input').map(input => input.attributes('name'))).toEqual(['price', 'rate', 'weeks'])
    expect(view.get('[aria-label="账号类型"]').text()).toContain('Plus')
    expect(view.get('.inputs').text()).toContain('28 天')
    expect(cards()).toEqual(['0.05x', '¥60.00', '+¥50.00', '4.7 天'])
    await view.get('[name=weeks]').setValue(1)
    await view.get('[name=price]').setValue(9)
    expect(cards()[2]).toBe('+¥6.00')
    await view.findAll('tbody button').find(el => el.text() === '0.2x')!.trigger('click')
    expect(cards()[2]).toBe('+¥1.00')
    await view.get('[name=rate]').setValue('')
    expect(view.get('[role=alert]').text()).toContain('正数')
    expect(view.find('.inv-kpi-strip').exists()).toBe(false)
    expect(getAccountPayback).toHaveBeenCalledTimes(1)
    view.unmount()
  })
})
