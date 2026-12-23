import type { AccountCostEntry, AccountPaybackRow, AccountPaybackSnapshot } from '@/api/admin/accountPayback'
import type { CostLedgerItem } from './costEngine'
import { calendarDay } from './accountHistory'

const plans: Record<string, string> = { plus: 'Plus', prolite: 'Pro 100', pro: 'Pro' }
const platforms: Record<string, string> = { openai: 'OpenAI', anthropic: 'Anthropic', gemini: 'Gemini' }
const normalizeEmail = (email: string) => email.trim().toLowerCase()

interface PurchaseGroup {
  item: CostLedgerItem & { category: 'account' }
  day: string
  details: { entry: AccountCostEntry; account?: AccountPaybackRow; ownsUsage: boolean }[]
  pending: boolean
  units: number
}

// 成本核算和总览共用同一批次与金额。每笔计成本，累计用量只归属最新流水。
export function groupPurchases(snapshot: AccountPaybackSnapshot) {
  const accounts = new Map(snapshot.accounts.map(a => [normalizeEmail(a.account_email), a]))
  const entries = snapshot.entries.map(entry => ({ entry, day: calendarDay(entry.purchased_at) }))
    .sort((a, b) => b.day.localeCompare(a.day) || b.entry.id - a.entry.id)
  const groups = new Map<string, PurchaseGroup>()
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
      row = {
        item: {
          id, category: 'account', name: plans[plan] || plan || '未登记套餐',
          detail: platforms[platform] || platform || '未登记平台', quantity: 0, amountCny: 0,
          cycleDays: 30, purchasedAt: day || null,
          planType: platform === 'openai' && (plan === 'plus' || plan === 'prolite') ? plan : '',
        },
        day, details: [], pending: false, units: 0,
      }
      groups.set(id, row)
    }
    row.details.push({ entry, account, ownsUsage: !seen.has(email) })
    seen.add(email)
    row.item.quantity++
    row.units += Math.round((entry.purchase_price_cny ?? 0) * 10000)
    if (!entry.purchase_price_cny) row.pending = true
  }
  const purchases = [...groups.values()]
  for (const row of purchases) row.item.amountCny = row.units / 10000
  return purchases
}
