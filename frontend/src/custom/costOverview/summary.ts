import type { AccountPaybackSnapshot } from '@/api/admin/accountPayback'
import type { CostLedgerItem } from '@/custom/shared/costEngine'

export const categories = { proxy: '代理', server: '服务器', domain: '域名', other: '其他' }
export type ExpenseCategory = keyof typeof categories
export type Expense = CostLedgerItem & { category: ExpenseCategory }
export const categoryOptions = Object.entries(categories).map(([value, label]) => ({ value, label }))

export function purchaseDay(value?: string | null) {
  if (!value) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date(value))
}

export function buildOverview(snapshot: AccountPaybackSnapshot, items: CostLedgerItem[], bound: number | null) {
  const expenses = items.filter((item): item is Expense => Object.prototype.hasOwnProperty.call(categories, item.category))
    .sort((a, b) => (b.purchasedAt ?? '').localeCompare(a.purchasedAt ?? ''))
  // 首购/续费保留万分位，合计后再取到分；未补价的续费不抹掉已知成本。
  const units = snapshot.entries.reduce((sum, entry) => sum + Math.round((entry.purchase_price_cny ?? 0) * 10000), 0)
  const accountCents = Math.round(units / 100)
  const parts = categoryOptions.map(({ value, label }) => {
    const rows = expenses.filter(item => item.category === value)
    return {
      label, key: value,
      quantity: rows.reduce((sum, item) => sum + item.quantity, 0),
      cents: rows.reduce((sum, item) => sum + Math.round(item.amountCny * 100), 0),
    }
  })
  const extraCents = parts.reduce((sum, part) => sum + part.cents, 0)
  const total = accountCents + extraCents
  const billed = Math.round(snapshot.accounts.reduce((sum, row) => sum + row.actual_cny, 0) * 100)
  const missing = snapshot.accounts.filter(row => !row.cost_complete).length
  const proxyCount = parts.find(part => part.key === 'proxy')!.quantity
  const warnings: string[] = []
  if (missing) warnings.push(`${missing} 个账号待补价，未计入缺失金额。`)
  if (bound === null) {
    warnings.push(`代理累计登记 ${proxyCount} 个，${snapshot.preview ? '快照不含绑定信息' : '未能读取绑定数量'}，请核对是否漏记。`)
  } else if (bound > proxyCount) {
    warnings.push(`已绑定 ${bound} 个活跃代理，累计登记 ${proxyCount} 个，请核对至少 ${bound - proxyCount} 个代理的费用。`)
  }
  return {
    expenses, warnings, accountCount: snapshot.accounts.length, entryCount: snapshot.entries.length,
    paid: snapshot.accounts.filter(row => ['paid_back', 'profitable'].includes(row.payback_status)).length,
    breakdown: [{ key: 'account', label: '账号', cents: accountCents, quantity: snapshot.accounts.length }, ...parts]
      .filter(part => part.key === 'account' || part.quantity > 0)
      .map(part => ({ ...part, amount: part.cents / 100, pct: total ? part.cents / total * 100 : 0 })),
    total: total / 100, billed: billed / 100, extra: extraCents / 100, accountCost: accountCents / 100,
    balance: total ? (billed - total) / 100 : null, coverage: total ? billed / total : null,
  }
}
