import type { AccountCostEntry, AccountLifecycle, AccountPaybackRow, LifecycleHandling } from '@/api/admin/accountPayback'
import { calendarDay } from '@/custom/shared/accountHistory'

export { calendarDay }

export const reasons = [
  { value: 'revoked', label: '授权撤销' },
  { value: 'blocked', label: '确认封禁' },
  { value: 'retired', label: '主动停用' },
  { value: 'other', label: '其他原因' },
]
export const reasonLabel = (code: string) => reasons.find(r => r.value === code)?.label ?? '未记录'

export const handlingLabels: Record<LifecycleHandling, string> = {
  pending: '待下架',
  recovering: '恢复中',
  retry: '等待重试',
  offboarded: '已下架',
  active: '正常运营',
  paused: '已暂停',
  relisting: '重新上架中',
}

export const handlingOptions: Array<{ value: string; label: string }> = [
  { value: '', label: '全部处理状态' },
  ...Object.entries(handlingLabels).map(([value, label]) => ({ value, label })),
]

export const lifecycleOptions = ['正常', '异常', '暂停', '已无效', '已到期', '已删除', '未匹配', '同邮箱多号']
  .map(value => ({ value, label: value }))
lifecycleOptions.unshift({ value: '', label: '全部生命周期' })

export function accountBadge(row: AccountPaybackRow, state: string) {
  const life = row.lifecycle
  if (!life?.handling || life.ambiguous || life.deleted) return state
  if (life.cache_pending) return '缓存待核验'
  if (life.handling === 'active' || (life.handling === 'paused' && state === '已到期')) return state
  return handlingLabel(life.handling)
}

export function handlingState(row: AccountPaybackRow): LifecycleHandling | '' {
  if (row.lifecycle?.handling) return row.lifecycle.handling
  return ''
}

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

export function faultLabel(life?: AccountLifecycle) {
  if (!life) return '暂无故障记录'
  if (life.fault_code === 'revoked') return '401 · Token revoked'
  if (life.fault_code === '401') return '401 · 原因待核'
  return '无本轮授权故障'
}

// 仅依据本轮工作流判断，不用历史 502 次数推断封号。
export function recoveryAdvice(life: AccountLifecycle) {
  switch (life.outcome) {
    case 'retired': return { label: '主动提请', detail: '管理员主动提请，不代表授权已失效。' }
    case 'exhausted': return { label: '恢复困难', detail: '上游明确停用，无法自动恢复。请先核实上游是否已解除限制。' }
    case 'missing_login': return { label: '缺登录资料', detail: '补齐登录资料或提供新授权后，仍可尝试恢复。' }
    case 'needs_auth': return { label: '需重新授权', detail: '当前授权失效，取得新授权后仍可能恢复。' }
    default:
      return life.fault_code === 'revoked'
        ? { label: '需重新授权', detail: '当前授权已撤销，不代表封号。取得新授权后仍可能恢复。' }
        : { label: '恢复性未知', detail: '失败原因不明，不能据此判定封号。请先核实授权和上游状态。' }
  }
}

export function recoveryLabel(life?: AccountLifecycle) {
  if (!life) return '暂无刷新记录'
  const labels: Record<string, string> = {
    missing_login: '缺少登录资料', needs_auth: '待补授权', unknown: '原因待核', transient: '临时故障',
    exhausted: '无法自动恢复', retired: '人工提请', retry_requested: '已请求重试', relisting: '重新核验中',
  }
  const attempts = (life.round_502_count ?? 0) > 0 ? `刷新 502 ×${life.round_502_count}` : '暂无刷新记录'
  const result = labels[life.outcome || '']
  return result ? `${attempts} · ${result}` : attempts
}

export function handlingLabel(value?: string) {
  return value ? handlingLabels[value as LifecycleHandling] || value : '旧版状态'
}

export function survivalDays(firstDay: string, end?: string | null) {
  if (!firstDay || !end) return null
  const days = 1 + (Date.parse(calendarDay(end)) - Date.parse(firstDay)) / 86400000
  return days > 0 ? days : null
}

export function localTime(value: string) {
  return new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
}
