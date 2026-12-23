import type { AccountCostEntry, AccountPaybackRow, AccountPaybackSnapshot } from '@/api/admin/accountPayback'
import { calendarDay } from '@/custom/shared/accountHistory'
import {
  DEFAULT_FX_CNY_PER_USD, PLUS_7D_ANCHOR_USD, PRO5X_7D_ANCHOR_USD, summarizeLedger,
  type CostLedgerItem, type CostLedgerStoreData, type EvaluatedBatchRow,
} from '@/custom/shared/costEngine'

const dayMs = 86400000
const plans: Record<string, string> = { plus: 'Plus', prolite: 'Pro 100', pro: 'Pro' }
const platforms: Record<string, string> = { openai: 'OpenAI', anthropic: 'Anthropic', gemini: 'Gemini' }
const normalizeEmail = (email: string) => email.trim().toLowerCase()

interface Detail {
  entry: AccountCostEntry
  account?: AccountPaybackRow
  ownsUsage: boolean
  cycleDays: number
}

export interface LinkedRow extends EvaluatedBatchRow {
  details: Detail[]
  billed: number
  pending: boolean
  day: string
}

function emptyRow(item: CostLedgerItem): LinkedRow {
  return {
    item, day: calendarDay(item.purchasedAt), details: [], billed: 0, pending: false,
    accruedCny: 0, estimatedProducedUsd: 0, unitCashCnyPerUsd: null, roiMultiple: null,
    matchedTotal: 0, aliveCount: 0, errorCount: 0, cooldownCount: 0,
  }
}

function elapsed(day: string, asOf: string) {
  return day && asOf ? Math.max(0, (Date.parse(asOf) - Date.parse(day)) / dayMs + 1) : 0
}

function groupPurchases(snapshot: AccountPaybackSnapshot) {
  const accounts = new Map(snapshot.accounts.map(a => [normalizeEmail(a.account_email), a]))
  const entries = snapshot.entries.map(entry => ({ entry, day: calendarDay(entry.purchased_at) }))
    .sort((a, b) => b.day.localeCompare(a.day) || b.entry.id - a.entry.id)
  const groups = new Map<string, LinkedRow>()
  const seen = new Set<string>()
  for (const { entry, day } of entries) {
    const email = normalizeEmail(entry.account_email)
    const account = accounts.get(email)
    const platform = entry.account_type?.trim().toLowerCase() || ''
    const plan = (entry.plan_type?.trim() || account?.plan_type?.trim() || '').toLowerCase()
    // 未知日期不是同一天，保留为单独的流水。
    const id = JSON.stringify([day || entry.id, platform, plan])
    let row = groups.get(id)
    if (!row) {
      row = emptyRow({
        id, category: 'account', name: plans[plan] || plan || '未登记套餐',
        detail: platforms[platform] || platform || '未登记平台', quantity: 0, amountCny: 0,
        cycleDays: 30, purchasedAt: day || null,
        planType: platform === 'openai' && (plan === 'plus' || plan === 'prolite') ? plan : '',
      })
      groups.set(id, row)
    }
    const expiry = calendarDay(entry.expires_at)
    const cycleDays = day && expiry > day ? (Date.parse(expiry) - Date.parse(day)) / dayMs : 30
    const ownsUsage = !seen.has(email)
    seen.add(email)
    row.details.push({ entry, account, ownsUsage, cycleDays })
    row.item.quantity++
    if (!entry.purchase_price_cny) row.pending = true
    if (!account) continue
    row.matchedTotal++
    if (account.account_status === 'active') {
      row.aliveCount++
      if (!account.schedulable) row.cooldownCount++
    } else row.errorCount++
    if (ownsUsage) {
      row.estimatedProducedUsd += account.official_usd
      row.billed += account.actual_cny
    }
  }
  return [...groups.values()]
}

function evaluatePurchase(row: LinkedRow, asOf: string) {
  const { item } = row
  const weekly = item.planType === 'prolite' ? PRO5X_7D_ANCHOR_USD : item.planType === 'plus' ? PLUS_7D_ANCHOR_USD : 0
  let units = 0
  let dailyCost = 0
  let accrued = 0
  for (const { entry, account, ownsUsage, cycleDays } of row.details) {
    const price = entry.purchase_price_cny ?? 0
    units += Math.round(price * 10000)
    dailyCost += price / cycleDays
    const quota = ownsUsage && account && weekly ? account.official_usd / (weekly * cycleDays / 7) : 0
    const time = elapsed(row.day, asOf) / cycleDays
    accrued += price * Math.min(1, Math.max(time, quota))
  }
  item.amountCny = units / 10000
  // 同日批次到期日可能不同，等效周期保证趋势图日均成本等于逐笔摊销之和。
  if (dailyCost) item.cycleDays = item.amountCny / dailyCost
  row.accruedCny = Number(accrued.toFixed(2))
  if (!row.pending && row.estimatedProducedUsd > 0) row.unitCashCnyPerUsd = item.amountCny / row.estimatedProducedUsd
  if (!row.pending && item.amountCny && row.details.some(d => d.ownsUsage && d.account)) row.roiMultiple = row.billed / item.amountCny
}

export function linkedReport(snapshot: AccountPaybackSnapshot, ledger: CostLedgerStoreData, today = calendarDay(new Date().toISOString())) {
  const asOf = snapshot.preview ? snapshot.snapshot_day || '' : today
  const purchases = groupPurchases(snapshot)
  for (const row of purchases) evaluatePurchase(row, asOf)
  const expenses = ledger.items.filter(item => item.category !== 'account').map(item => {
    const row = emptyRow(item)
    row.accruedCny = Number((item.amountCny * Math.min(1, elapsed(row.day, asOf) / Math.max(1, item.cycleDays))).toFixed(2))
    return row
  })
  const rows = [...purchases, ...expenses].sort((a, b) => b.day.localeCompare(a.day))
  const units = purchases.reduce((sum, row) => sum + Math.round(row.item.amountCny * 10000), 0)
  const cents = expenses.reduce((sum, row) => sum + Math.round(row.item.amountCny * 100), 0)
  return summarizeLedger(rows, {
    fx: ledger.fxCnyPerUsd || DEFAULT_FX_CNY_PER_USD,
    runtimeHours: ledger.runtimeHoursOverride ?? Math.max(0, ...rows.map(row => elapsed(row.day, asOf))) * 24,
    totalCashCny: (Math.round(units / 100) + cents) / 100,
    accountCashCny: Math.round(units / 100) / 100,
    accruedCostCny: rows.reduce((sum, row) => sum + row.accruedCny, 0),
    totalOfficialUsd: snapshot.accounts.reduce((sum, row) => sum + row.official_usd, 0),
    totalBilledCny: snapshot.accounts.reduce((sum, row) => sum + row.actual_cny, 0),
  })
}
