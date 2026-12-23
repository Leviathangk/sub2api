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
  count: number
  rate: number
  extra: number
  target: number
  asOf: string
}

// 最低可用倍率向上取四位小数，避免四舍五入后仍亏损。
function required(cost: number, standard: number) {
  return standard > 0 ? Math.ceil(cost / standard * 10000 - 1e-10) / 10000 : null
}

function percentile(sorted: number[], q: number) {
  const index = (sorted.length - 1) * q
  const lo = Math.floor(index)
  return sorted[lo] + (sorted[Math.ceil(index)] - sorted[lo]) * (index - lo)
}

function observedDays(sample: Sample, asOf: string) {
  const end = sample.expires && sample.expires < asOf ? sample.expires : asOf
  return 1 + (Date.parse(end) - Date.parse(sample.day)) / 86400000
}

export function simulate(samples: Sample[], input: Inputs) {
  const { price, count, rate, extra, target, asOf } = input
  if (!samples.length || ![price, count, rate, extra, target].every(Number.isFinite) ||
      !Number.isSafeInteger(count) || count < 1 || price <= 0 || rate <= 0 || extra < 0 || target < 0) return null
  const cost = price + extra / count
  const values = samples.map(row => row.standard).sort((a, b) => a - b)
  const n = samples.length
  const sum = values.reduce((total, value) => total + value, 0)
  const mean = sum / n
  const days = asOf ? samples.map(row => observedDays(row, asOf)) : []
  const exposure = days.length && days.every(day => day > 0) ? days.reduce((total, day) => total + day, 0) : 0
  const daily = exposure ? sum / exposure : 0
  function evaluate(multiplier: number) {
    const billed = mean * multiplier
    const paid = values.filter(value => value * multiplier + 1e-10 >= cost).length
    return {
      multiplier, paid, share: paid / n, billed, profit: billed - cost, total: (billed - cost) * count,
      days: daily > 0 ? cost / (daily * multiplier) : null,
    }
  }
  const breakEven = required(cost, mean)
  const targetRate = required(cost + target, mean)
  const rates = new Set([0.15, 0.2, 0.25, 0.3, 0.35, 0.4, rate])
  if (breakEven) rates.add(breakEven)
  if (targetRate) rates.add(targetRate)
  return {
    cost, mean, breakEven, targetRate, current: evaluate(rate), count: n, exposure,
    zero: values.filter(value => value === 0).length,
    rows: [...rates].sort((a, b) => a - b).map(evaluate),
    scenarios: ['保守', '常规', '乐观'].map((label, index) => {
      const point = (index + 1) * 25
      const standard = percentile(values, point / 100)
      const profit = standard * rate - cost
      return { label, point, standard, profit, total: profit * count, rate: required(cost, standard) }
    }),
  }
}
