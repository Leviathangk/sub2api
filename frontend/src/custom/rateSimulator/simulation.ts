import type { AccountCostEntry, AccountPaybackSnapshot } from '@/api/admin/accountPayback'
import { calendarDay } from '@/custom/shared/accountHistory'

export interface Sample {
  day: string
  key: string
  label: string
  price: number | null
  standard: number
  expires: string
  invalidated?: string
}

const plans: Record<string, string> = { plus: 'Plus', prolite: 'Pro 100', pro: 'Pro' }
const platforms: Record<string, string> = { openai: 'OpenAI', anthropic: 'Anthropic', gemini: 'Gemini' }

// 回本接口按邮箱累计，没有分期用量；不把跨期产出当作一次采购的收益。
export function collectSamples(snapshot: AccountPaybackSnapshot) {
  const histories = new Map<string, AccountCostEntry[]>()
  for (const entry of snapshot.entries) {
    const history = histories.get(entry.account_email) ?? []
    history.push(entry)
    histories.set(entry.account_email, history)
  }
  const samples: Sample[] = []
  for (const row of snapshot.accounts) {
    const history = histories.get(row.account_email)
    if (history?.length !== 1) continue
    const [entry] = history
    const platform = entry.account_type?.trim().toLowerCase()
    const plan = (entry.plan_type || row.plan_type)?.trim().toLowerCase()
    const day = calendarDay(entry.purchased_at)
    if (!platform || !plan || !day || !Number.isFinite(row.official_usd) || row.official_usd < 0) continue
    if (row.plan_type && row.plan_type.trim().toLowerCase() !== plan) continue
    samples.push({
      day, key: `${platform}:${plan}`, label: `${platforms[platform] ?? platform} · ${plans[plan] ?? plan}`,
      invalidated: row.lifecycle?.ambiguous ? '' : calendarDay(row.lifecycle?.invalidated_at),
      price: entry.purchase_price_cny, standard: row.official_usd, expires: calendarDay(entry.expires_at),
    })
  }
  samples.sort((a, b) => b.day.localeCompare(a.day))
  return { samples, excluded: snapshot.accounts.length - samples.length }
}

export function referencePrice(samples: Sample[]) {
  if (!samples.length || samples.some(row => !row.price || row.price <= 0)) return null
  const sum = samples.reduce((total, row) => total + Math.round((row.price ?? 0) * 10000), 0)
  return Math.round(sum / samples.length) / 10000
}

export interface Inputs {
  price: number
  rate: number
  weeks: number
}

// 最低可用倍率向上取四位小数，避免四舍五入后仍亏损。
function required(cost: number, standard: number) {
  return standard > 0 ? Math.ceil(cost / standard * 10000 - 1e-10) / 10000 : null
}

// 先逐个账号折成一周，再求均值，避免老账号仅因观察时间长而获得更大权重。
export function weeklySample(samples: Sample[], asOf: string) {
  if (!asOf) return null
  const observed = samples.map(row => {
    const expiry = row.expires && row.expires < asOf ? row.expires : asOf
    const closed = row.invalidated && row.invalidated <= asOf ? row.invalidated : ''
    const end = closed && closed < expiry ? closed : expiry
    const days = 1 + (Date.parse(end) - Date.parse(row.day)) / 86400000
    return { days, standard: row.standard, closed }
  }).filter(row => row.days > 0)
  if (!observed.length) return null
  const mature = observed.filter(row => row.days >= 7)
  const usable = mature.length ? observed.filter(row => row.days >= 7 || row.closed) : observed
  const values = usable.map(row => row.standard * 7 / row.days)
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length
  return {
    values, mean, count: values.length, short: !mature.length,
    ceilings: usable.map(row => row.closed ? row.standard : Infinity),
    shortest: Math.min(...usable.map(row => row.days)), longest: Math.max(...usable.map(row => row.days)),
  }
}

// TokenPool docs/accounts/codex/codex_quota.md：样本请求结构下的官方价等值，不是固定美元上限。
export const fullWeekEstimates = new Map([
  ['openai:plus', { label: 'OpenAI · Plus', weekly: 318 }],
  ['openai:prolite', { label: 'OpenAI · Pro 100', weekly: 1127 }],
])

function project(weekly: number, { price, weeks }: Inputs, multiplier: number) {
  const standard = weekly * weeks
  const billed = standard * multiplier
  return {
    weekly, standard, billed, profit: billed - price, multiple: billed / price,
    days: billed > 0 ? price * 7 / (weekly * multiplier) : null,
    breakEven: required(price, standard),
  }
}

// 逐个失效日扣除停产样本的速度，累计产出无法覆盖买价时不显示回本日。
function cappedPaybackDays(values: number[], ceilings: number[], target: number) {
  const rates = values.map((weekly, i) => ({ daily: weekly / 7, cap: ceilings[i] }))
    .filter(row => row.daily > 0).sort((a, b) => a.cap / a.daily - b.cap / b.daily)
  let remaining = target * values.length
  let speed = rates.reduce((sum, r) => sum + r.daily, 0)
  for (const { daily, cap } of rates) {
    if (remaining / speed <= cap / daily + 1e-10) return remaining / speed
    remaining -= cap
    speed -= daily
  }
  return null
}

export function simulate(
  sample: ReturnType<typeof weeklySample>, input: Inputs, typeKey: string,
  weeklyQuota: number | '' | undefined = fullWeekEstimates.get(typeKey)?.weekly,
) {
  const { price, rate, weeks } = input
  const quota = typeof weeklyQuota === 'number' && Number.isFinite(weeklyQuota) && weeklyQuota > 0 ? weeklyQuota : null
  if ((!sample && !quota) || ![price, rate, weeks].every(Number.isFinite) || price <= 0 || rate <= 0 ||
      !Number.isSafeInteger(weeks) || weeks < 1) return null
  // 无效样本只贡献截至无效日的实绩，不能用早期速度外推整个周期。
  const projected = sample?.values.map((value, i) => Math.min(value * weeks, sample.ceilings[i]))
  const historicalWeekly = projected && projected.reduce((sum, v) => sum + v, 0) / projected.length / weeks
  function evaluate(multiplier: number) {
    const historical = historicalWeekly == null ? null : project(historicalWeekly, input, multiplier)
    if (historical && sample && sample.ceilings.some(Number.isFinite)) {
      historical.days = cappedPaybackDays(sample.values, sample.ceilings, price / multiplier)
    }
    const full = quota ? project(quota, input, multiplier) : null
    const paid = projected?.filter(value => value * multiplier + 1e-10 >= price).length
    return { multiplier, historical, full, paid }
  }
  const current = evaluate(rate)
  const rates = new Set([0.02, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, rate])
  for (const scenario of [current.historical, current.full]) {
    if (scenario?.breakEven) rates.add(scenario.breakEven)
  }
  return { current, rows: [...rates].sort((a, b) => a - b).map(evaluate) }
}
