import type { AccountCostEntry, AccountPaybackRow } from '@/api/admin/accountPayback'
import { calendarDay } from '@/custom/shared/accountHistory'

export const reasons = [
  { value: 'revoked', label: '授权无法恢复' },
  { value: 'blocked', label: '确认封禁' },
  { value: 'retired', label: '主动停用' },
  { value: 'other', label: '其他原因' },
]
export const reasonLabel = (code: string) => reasons.find(r => r.value === code)?.label ?? '未记录'
export const lifecycleOptions = ['正常', '异常', '暂停', '已无效', '已到期', '已删除', '未匹配', '同邮箱多号']
  .map(value => ({ value, label: value }))
lifecycleOptions.unshift({ value: '', label: '全部生命周期' })

export function lifecycleState(row: AccountPaybackRow, latest?: AccountCostEntry, today = calendarDay(new Date().toISOString())) {
  const life = row.lifecycle
  if (life?.ambiguous) return '同邮箱多号'
  if (life?.deleted) return '已删除'
  if (life?.invalidated_at) return '已无效'
  if (row.account_status === 'not_found') return '未匹配'
  if (life?.expired || row.account_status === 'expired' || (latest?.expires_at && calendarDay(latest.expires_at) < today)) return '已到期'
  if (row.account_status === 'error') return '异常'
  return row.account_status === 'active' && row.schedulable ? '正常' : '暂停'
}

export function survivalDays(firstDay: string, end?: string | null) {
  if (!firstDay || !end) return null
  const days = 1 + (Date.parse(calendarDay(end)) - Date.parse(firstDay)) / 86400000
  return days > 0 ? days : null
}

export function localTime(value: string) {
  return new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
}
