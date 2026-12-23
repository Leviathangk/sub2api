import type { AccountCostEntry, AccountPaybackSnapshot } from '@/api/admin/accountPayback'
import { calendarDay } from '@/custom/shared/accountHistory'

export interface Sample {
  day: string
  key: string
  label: string
  price: number | null
  standard: number
  expires: string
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
    const end = row.expires && row.expires < asOf ? row.expires : asOf
    const days = 1 + (Date.parse(end) - Date.parse(row.day)) / 86400000
    return { days, standard: row.standard }
  }).filter(row => row.days > 0)
  if (!observed.length) return null
  const mature = observed.filter(row => row.days >= 7)
  const usable = mature.length ? mature : observed
  const values = usable.map(row => row.standard * 7 / row.days)
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length
  return {
    values, mean, count: values.length, short: !mature.length,
    shortest: Math.min(...usable.map(row => row.days)), longest: Math.max(...usable.map(row => row.days)),
  }
}

export function simulate(sample: ReturnType<typeof weeklySample>, { price, rate, weeks }: Inputs) {
  if (!sample || ![price, rate, weeks].every(Number.isFinite) || price <= 0 || rate <= 0 ||
      !Number.isSafeInteger(weeks) || weeks < 1) return null
  const { mean, values, count } = sample
  const standard = mean * weeks
  const breakEven = required(price, standard)
  function evaluate(multiplier: number) {
    const billed = standard * multiplier
    const paid = values.filter(value => value * weeks * multiplier + 1e-10 >= price).length
    return {
      multiplier, paid, share: paid / count, billed, profit: billed - price, multiple: billed / price,
      days: billed > 0 ? price * weeks * 7 / billed : null,
    }
  }
  const rates = new Set([0.02, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, rate])
  if (breakEven) rates.add(breakEven)
  return { standard, breakEven, current: evaluate(rate), rows: [...rates].sort((a, b) => a - b).map(evaluate) }
}
