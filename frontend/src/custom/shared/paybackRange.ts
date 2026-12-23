import type { AccountPaybackRow, AccountPaybackSnapshot } from '@/api/admin/accountPayback'
import { calendarDay } from './accountHistory'

export interface ExpenseRange { startDate: string; endDate: string }

export function inExpenseRange(value: string | null | undefined, range?: ExpenseRange) {
  if (!range?.startDate) return true
  const day = calendarDay(value)
  return day >= range.startDate && day <= range.endDate
}

function status(row: AccountPaybackRow, profit: number | null): AccountPaybackRow['payback_status'] {
  if (profit == null) return 'missing_cost'
  if (profit > 0) return 'profitable'
  if (profit === 0) return 'paid_back'
  return !row.schedulable || row.account_status === 'error' || row.account_status === 'disabled'
    ? 'failed_unpaid' : 'unpaid'
}

// 日期只筛支出流水。回本接口按邮箱返回累计计费，每个入选邮箱仅保留一次。
export function selectPayback(snapshot: AccountPaybackSnapshot, range?: ExpenseRange): AccountPaybackSnapshot {
  if (!range?.startDate) return snapshot
  const entries = snapshot.entries.filter(e => inExpenseRange(e.purchased_at, range))
  const costs = new Map<string, { units: number; count: number; priced: number }>()
  for (const entry of entries) {
    const key = entry.account_email.trim().toLowerCase()
    const cost = costs.get(key) ?? { units: 0, count: 0, priced: 0 }
    const price = entry.purchase_price_cny ?? 0
    cost.units += Math.round(price * 10000)
    cost.count++
    if (price > 0) cost.priced++
    costs.set(key, cost)
  }
  const accounts: AccountPaybackRow[] = []
  for (const row of snapshot.accounts) {
    const key = row.account_email.trim().toLowerCase()
    const cost = costs.get(key)
    if (!cost) continue
    costs.delete(key)
    const amount = cost.units / 10000
    const complete = cost.priced === cost.count && amount > 0
    const diff = row.actual_cny - amount
    const profit = complete ? Math.sign(diff) * Math.round(Math.abs(diff) * 100) / 100 : null
    accounts.push({
      ...row, cost_cny: amount, cost_entry_count: cost.count, priced_entry_count: cost.priced,
      cost_complete: complete, profit_cny: profit, payback_multiple: complete ? row.actual_cny / amount : null,
      payback_status: status(row, profit),
    })
  }
  return { ...snapshot, accounts, entries }
}
