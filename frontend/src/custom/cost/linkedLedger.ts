import { groupPurchases } from '@/custom/shared/accountPurchases'
import type { AccountCostEntry, AccountPaybackRow, AccountPaybackSnapshot } from '@/api/admin/accountPayback'
import { calendarDay } from '@/custom/shared/accountHistory'
import {
  DEFAULT_FX_CNY_PER_USD, PLUS_7D_ANCHOR_USD, PRO5X_7D_ANCHOR_USD, summarizeLedger,
  type CostLedgerItem, type CostLedgerStoreData, type EvaluatedBatchRow,
} from '@/custom/shared/costEngine'

const dayMs = 86400000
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

function evaluatePurchase(group: ReturnType<typeof groupPurchases>[number], asOf: string) {
  const { item, day } = group
  const row = emptyRow(item)
  row.pending = group.pending
  const weekly = item.planType === 'prolite' ? PRO5X_7D_ANCHOR_USD : item.planType === 'plus' ? PLUS_7D_ANCHOR_USD : 0
  let dailyCost = 0
  row.dailyHoldingCny = 0
  let accrued = 0
  for (const { entry, account, ownsUsage } of group.details) {
    const expiry = calendarDay(entry.expires_at)
    const cycleDays = day && expiry > day ? (Date.parse(expiry) - Date.parse(day)) / dayMs : 30
    row.details.push({ entry, account, ownsUsage, cycleDays })
    const price = entry.purchase_price_cny ?? 0
    dailyCost += price / cycleDays
    const quota = ownsUsage && account && weekly ? account.official_usd / (weekly * cycleDays / 7) : 0
    const time = elapsed(row.day, asOf) / cycleDays
    const invalid = !!account?.lifecycle?.invalidated_at && !account.lifecycle.ambiguous
    const fraction = invalid ? 1 : Math.min(1, Math.max(time, quota))
    accrued += price * fraction
    if (fraction < 1) row.dailyHoldingCny += price / cycleDays
    if (!account) continue
    row.matchedTotal++
    if (!invalid && account.account_status === 'active') {
      row.aliveCount++
      if (!account.schedulable) row.cooldownCount++
    } else row.errorCount++
    if (ownsUsage) {
      row.estimatedProducedUsd += account.official_usd
      row.billed += account.actual_cny
    }
  }
  // 同日批次到期日可能不同，等效周期保证趋势图日均成本等于逐笔摊销之和。
  if (dailyCost) item.cycleDays = item.amountCny / dailyCost
  row.accruedCny = Number(accrued.toFixed(2))
  if (!row.pending && row.estimatedProducedUsd > 0) row.unitCashCnyPerUsd = item.amountCny / row.estimatedProducedUsd
  if (!row.pending && item.amountCny && row.details.some(d => d.ownsUsage && d.account)) row.roiMultiple = row.billed / item.amountCny
  return row
}

export function linkedReport(snapshot: AccountPaybackSnapshot, ledger: CostLedgerStoreData, today = calendarDay(new Date().toISOString())) {
  const asOf = snapshot.preview ? snapshot.snapshot_day || '' : today
  const purchases = groupPurchases(snapshot).map(group => evaluatePurchase(group, asOf))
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
