import type { AccountCostEntry, AccountPaybackRow } from '@/api/admin/accountPayback'

const shanghai = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
})

export function calendarDay(value?: string | null): string {
  if (!value) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  return shanghai.format(new Date(value))
}

export function expiryLabel(entry?: AccountCostEntry): string {
  if (entry?.expires_at) return calendarDay(entry.expires_at)
  if (!entry?.purchased_at) return '—'
  // 只计算展示值，不把预计日期带入编辑表单或持久化。
  const date = new Date(`${calendarDay(entry.purchased_at)}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + 30)
  return `预计 ${date.toISOString().slice(0, 10)}`
}

export function attachHistory(accounts: AccountPaybackRow[], entries: AccountCostEntry[]) {
  const histories = new Map<string, AccountCostEntry[]>()
  for (const entry of entries) {
    const history = histories.get(entry.account_email) ?? []
    history.push(entry)
    histories.set(entry.account_email, history)
  }
  return accounts.map(account => {
    const history = histories.get(account.account_email) ?? []
    // 最近一期在前；同日按流水号倒序，未填日期的记录排最后。
    history.sort((a, b) => calendarDay(b.purchased_at).localeCompare(calendarDay(a.purchased_at)) || b.id - a.id)
    const dated = history.filter(entry => entry.purchased_at)
    const latest = history[0]
    return {
      ...account,
      history,
      latest,
      pending: history.find(entry => !entry.purchase_price_cny),
      firstDay: calendarDay(dated[dated.length - 1]?.purchased_at),
      expiry: expiryLabel(latest),
    }
  })
}
