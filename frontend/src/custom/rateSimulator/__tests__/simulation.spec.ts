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
const estimate = (weekly: ReturnType<typeof weeklySample>, inputs: typeof form) => simulate(weekly, inputs, 'other:plus')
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
  it('早期无效保留样本并封顶实绩，不改变手填满额估算', () => {
    const closed = { ...sample(20), invalidated: '2026-12-11' }
    const weekly = weeklySample([sample(70), closed], '2026-12-16')
    const result = simulate(weekly, form, 'openai:plus')!
    expect(weekly?.count).toBe(2)
    expect(result.current).toMatchObject({ historical: { standard: 150, billed: 45 }, paid: 1, full: { weekly: 318 } })
    expect(result.current.historical?.days).toBeCloseTo(14 / 3)
    const only = weeklySample([closed], '2026-12-16')
    expect(estimate(only, form)!.current.historical).toMatchObject({ standard: 20, days: null })
    expect(estimate(only, { ...form, weeks: 8 })!.current.historical!.standard).toBe(20)
  })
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
    const result = estimate(weekly, form)!
    expect(result.current.historical!.standard).toBe(280)
    expect(result.current).toMatchObject({ historical: { billed: 84, profit: 74, multiple: 8.4 }, paid: 2 })
    expect(result.current.historical!.breakEven).toBe(0.0358)
  })
  it('周数翻倍时，计费翻倍、买价只扣一次、回本所需天数不变', () => {
    const weekly = weeklySample([sample(0), sample(60)], '2026-12-16')
    const one = estimate(weekly, { ...form, weeks: 1 })!
    const two = estimate(weekly, { ...form, weeks: 2 })!
    expect(one.current).toMatchObject({ historical: { profit: -1 }, paid: 1 })
    expect(two.current.historical!.profit).toBe(8)
    expect(two.current.historical!.days).toBe(one.current.historical!.days)
    expect(one.rows.filter(r => r.multiplier === form.rate)).toHaveLength(1)
    expect(one.rows.find(r => r.multiplier === one.current.historical!.breakEven)!.historical!.profit).toBeGreaterThanOrEqual(0)
  })
  it('不足七天标注短样本，观察到到期日为止；零产出不伪造保本倍率', () => {
    const weekly = weeklySample([{ ...sample(20), expires: '2026-12-11' }], '2026-12-20')
    expect(weekly).toMatchObject({ short: true, mean: 70 })
    expect(estimate(weeklySample([sample(0)], '2026-12-15'), form)).toMatchObject({
      current: { historical: { breakEven: null, profit: -10, days: null } },
    })
  })
  it('没有有效日期、无样本或输入非法时不推算', () => {
    expect(weeklySample([sample(100)], '')).toBeNull()
    expect(weeklySample([sample(100)], '2026-12-09')).toBeNull()
    expect(estimate(null, form)).toBeNull()
    for (const change of [{ price: 0 }, { weeks: 1.2 }, { rate: NaN }, { weeks: 0 }]) {
      expect(estimate(weeklySample([sample(10)], '2026-12-17'), { ...form, ...change })).toBeNull()
    }
  })
  it('历史和满额共用买价倍率和周数，满额不改变样本达标数', () => {
    const weekly = weeklySample([sample(0), sample(100)], '2026-12-16')
    const result = simulate(weekly, form, 'openai:plus')!
    expect(result.current).toMatchObject({ paid: 1, historical: { profit: 50, breakEven: 0.05 }, full: { weekly: 318, standard: 1272, breakEven: 0.0079 } })
    expect(result.current.full!.profit).toBeCloseTo(371.6)
    expect(result.rows.map(row => row.multiplier)).toEqual(expect.arrayContaining([0.0079, 0.05, 0.3]))
    const same = simulate(weeklySample([sample(318)], '2026-12-16'), form, 'openai:plus')!
    expect(same.rows.filter(row => row.multiplier === 0.0079)).toHaveLength(1)
  })
  it('无历史可独立试算 Pro 100 满额，不把额度借给其他平台或其他 Pro', () => {
    const result = simulate(null, { ...form, weeks: 1 }, 'openai:prolite')!
    expect(result.current.historical).toBeNull()
    expect(result.current.full!.billed).toBeCloseTo(338.1)
    expect(result.current.paid).toBeUndefined()
    const weekly = weeklySample([sample(20)], '2026-12-16')
    expect(simulate(weekly, form, 'other:plus')!.current.full).toBeNull()
    expect(simulate(weekly, form, 'openai:pro')!.current.full).toBeNull()
  })
  it('允许未知套餐手填周额度，无效值不沿用旧估值，不影响历史', () => {
    const weekly = weeklySample([sample(70)], '2026-12-16')
    expect(simulate(null, form, 'other:plan', 250)!.current.full!.profit).toBe(290)
    for (const value of ['', -1, 0, Infinity, NaN] as const) {
      const result = simulate(weekly, form, 'openai:plus', value)!
      expect(result.current.full).toBeNull()
      expect(result.current.historical!.billed).toBe(84)
    }
  })
  it('额度默认跟随套餐，手填后只联动满额卡片和倍率表，支持恢复', async () => {
    expect(rateSimulatorRoute.meta).toMatchObject({ requiresAuth: true, requiresAdmin: true })
    vi.mocked(getAccountPayback).mockResolvedValue(snapshot())
    const view = mount(RateSimulatorView, { global: {
      plugins: [i18n], stubs: { AppLayout: { template: '<slot />' } },
    } })
    await flushPromises()
    const cards = (mode = 'historical') => view.findAll(`.${mode} .metrics strong`).map(el => el.text())
    expect(view.findAll('.controls input').map(input => input.attributes('name'))).toEqual(['price', 'rate', 'weeks', 'weeklyQuota'])
    expect(view.get('[aria-label="账号类型"]').text()).toContain('Plus')
    expect(view.get('.inputs').text()).toContain('28 天')
    expect(cards()).toEqual(['+¥50.00', '¥60.00', '0.05x', '4.7 天'])
    expect(cards('full')).toEqual(['+¥371.60', '¥381.60', '0.0079x', '0.7 天'])
    const quota = view.get<HTMLInputElement>('[name=weeklyQuota]')
    expect(quota.element.value).toBe('318')
    await quota.setValue(250)
    expect(cards('full')).toEqual(['+¥290.00', '¥300.00', '0.01x', '0.9 天'])
    expect(cards()[0]).toBe('+¥50.00')
    expect(view.get('.chosen').text()).toContain('+¥290.00')
    await quota.setValue('')
    expect(cards('full')).toHaveLength(0)
    expect(cards()[0]).toBe('+¥50.00')
    await view.get('.quota-input button').trigger('click')
    expect(quota.element.value).toBe('318')
    expect(cards('full')[0]).toBe('+¥371.60')
    await view.get('[name=weeks]').setValue(1)
    await view.get('[name=price]').setValue(9)
    expect(cards()[0]).toBe('+¥6.00')
    await view.findAll('tbody button').find(el => el.text() === '0.2x')!.trigger('click')
    expect(cards()[0]).toBe('+¥1.00')
    expect(cards('full')[0]).toBe('+¥54.60')
    expect(view.get('.chosen').text()).toContain('+¥54.60')
    await view.get('[name=rate]').setValue('')
    expect(view.get('[role=alert]').text()).toContain('正数')
    expect(view.find('.comparison').exists()).toBe(false)
    expect(getAccountPayback).toHaveBeenCalledTimes(1)
    view.unmount()
  })
})
