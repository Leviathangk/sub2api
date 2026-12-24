import type { AccountCostEntry, AccountPaybackRow } from '@/api/admin/accountPayback'
import { calendarDay } from '@/custom/shared/accountHistory'

export { calendarDay }

export function expiryLabel(entry?: AccountCostEntry): string {
  if (entry?.expires_at) return calendarDay(entry.expires_at)
  if (!entry?.purchased_at) return '—'
  // 只计算展示值，不把预计日期带入编辑表单或持久化。
  const date = new Date(`${calendarDay(entry.purchased_at)}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + 30)
  return `预计 ${date.toISOString().slice(0, 10)}`
}

export function attachHistory(accounts: AccountPaybackRow[], entries: AccountCostEntry[]) {
  const normalize = (email: string) => email.trim().toLowerCase()
  const histories = new Map<string, AccountCostEntry[]>()
  for (const entry of entries) {
    const history = histories.get(normalize(entry.account_email)) ?? []
    history.push(entry)
    histories.set(normalize(entry.account_email), history)
  }
  return accounts.map(account => {
    const history = histories.get(normalize(account.account_email)) ?? []
    // 最近一期在前；同日按流水号倒序，未填日期的记录排最后。
    history.sort((a, b) => calendarDay(b.purchased_at).localeCompare(calendarDay(a.purchased_at)) || b.id - a.id)
    const dated = history.filter(entry => entry.purchased_at)
    const latest = history[0]
    // 首购按录入顺序取，日期可补录，来源为空也不向后取续费来源。
    const firstPurchase = history.reduce<AccountCostEntry | undefined>((first, entry) =>
      !first || entry.id < first.id ? entry : first, undefined)
    return {
      ...account,
      history,
      firstPurchase,
      latest,
      pending: history.find(entry => !entry.purchase_price_cny),
      firstDay: calendarDay(dated[dated.length - 1]?.purchased_at),
      expiry: expiryLabel(latest),
    }
  })
}
