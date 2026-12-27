import type { AccountListItem, AccountUsageInfo, AdminGroup, UsageProgress } from '@/types'
import { normalizePlanType, openAIPlanTypeLabel } from '@/utils/planType'
import { platformLabel } from '@/utils/platformColors'

export type PoolStatusKind =
  | 'active'
  | 'rate_limited'
  | 'temporarily_unavailable'
  | 'paused'
  | 'error'

export type PoolFilterOption = {
  value: string
  label: string
}

export type PoolStatusOption = PoolFilterOption & {
  value: PoolStatusKind | typeof ALL_FILTER_VALUE | typeof IN_SERVICE_FILTER_VALUE
}

export interface PoolGroupInfo {
  id: number
  name: string
  rateMultiplier: number | null
  order: number
}

export interface PoolUsageWindow {
  utilization: number | null
  utilizationUnknown: boolean
  resetsAt: string | null
}

export interface PoolConcurrency {
  current: number
  max: number
  percent: number
}

export interface PoolRow {
  account: AccountListItem
  id: number
  displayName: string
  secondaryLabel: string
  planRaw: string | null
  planLabel: string
  platformLabel: string
  typeLabel: string
  statusKind: PoolStatusKind
  statusLabel: string
  groups: PoolGroupInfo[]
  accountRateMultiplier: number | null
  concurrency: PoolConcurrency
  fiveHour: PoolUsageWindow
  sevenDay: PoolUsageWindow
  lastUsedAt: string | null
}

export interface PoolFilterState {
  search: string
  planLabel: string
  status: string
  groupId: string
}

export interface PoolGroupStat {
  key: string
  groupId: number | null
  name: string
  rateMultiplier: number | null
  order: number
  total: number
  available: number
  currentConcurrency: number
  maxConcurrency: number
  concurrencyPercent: number
}

export const ALL_FILTER_VALUE = 'all'
export const IN_SERVICE_FILTER_VALUE = 'in_service'
export const UNGROUPED_FILTER_VALUE = 'ungrouped'
export const ALL_ACCOUNT_TYPES_LABEL = '全部账号类型'
export const ALL_GROUPS_LABEL = '全部分组'

// 在役：仍在调度池、未停用/未下架（可用 + 限流中 + 临时不可用）。
export function isInServiceStatus(kind: PoolStatusKind): boolean {
  return kind === 'active' || kind === 'rate_limited' || kind === 'temporarily_unavailable'
}

export const POOL_STATUS_OPTIONS: PoolStatusOption[] = [
  { value: ALL_FILTER_VALUE, label: '全部状态' },
  { value: IN_SERVICE_FILTER_VALUE, label: '在役' },
  { value: 'active', label: '可用' },
  { value: 'rate_limited', label: '限流中' },
  { value: 'temporarily_unavailable', label: '临时不可用' },
  { value: 'paused', label: '已暂停' },
  { value: 'error', label: '错误' },
]

export const POOL_STATUS_LABELS: Record<PoolStatusKind, string> = {
  active: '可用',
  rate_limited: '限流中',
  temporarily_unavailable: '临时不可用',
  paused: '已暂停',
  error: '错误',
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function firstNonEmptyString(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value !== 'string') continue
    const trimmed = value.trim()
    if (trimmed) return trimmed
  }
  return null
}

function normalizePercent(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const numeric = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(numeric)) return null
  return numeric
}

function isFutureTime(value: string | null | undefined, now: number): boolean {
  if (!value) return false
  const timestamp = Date.parse(value)
  return Number.isFinite(timestamp) && timestamp > now
}

function typeLabel(type: string): string {
  const normalized = (type || '').trim().toLowerCase()
  switch (normalized) {
    case 'oauth':
      return 'OAuth'
    case 'apikey':
    case 'api_key':
      return 'API Key'
    case 'setup-token':
    case 'setup_token':
      return 'Token'
    case 'service_account':
      return 'Service Account'
    default:
      return type || '—'
  }
}

/**
 * 把 sub2api 的运行态字段归一为透明号池展示状态。
 * 优先级：错误 > 限流 / 临时不可用 > 暂停调度 > 可用。
 */
export function resolvePoolStatus(account: AccountListItem, now = Date.now()): PoolStatusKind {
  if (account.status === 'error') return 'error'
  if (account.status === 'inactive') return 'paused'
  if (isFutureTime(account.rate_limit_reset_at, now)) return 'rate_limited'
  if (
    isFutureTime(account.temp_unschedulable_until, now) ||
    isFutureTime(account.overload_until, now)
  ) {
    return 'temporarily_unavailable'
  }
  if (account.schedulable === false) return 'paused'
  return 'active'
}

export function getAccountPlanRaw(
  account: AccountListItem,
  usage?: AccountUsageInfo | null,
): string | null {
  const credentials = asRecord(account.credentials)
  const extra = asRecord(account.extra)
  const accountRecord = theAccountRecord(account)
  return firstNonEmptyString(
    credentials.plan_type,
    extra.plan_type,
    accountRecord.parent_plan_type,
    usage?.subscription_tier,
    usage?.subscription_tier_raw,
    credentials.subscription_tier,
    extra.subscription_tier,
  )
}

function theAccountRecord(account: AccountListItem): Record<string, unknown> {
  return account as unknown as Record<string, unknown>
}

export function getAccountPlanLabel(
  account: AccountListItem,
  usage?: AccountUsageInfo | null,
): string {
  const raw = getAccountPlanRaw(account, usage)
  if (!raw) return '未知类型'
  if (account.platform === 'openai') {
    const label = openAIPlanTypeLabel(raw)
    if (label) return label
  }
  return normalizePlanType(raw) ? raw : '未知类型'
}

function buildUsageWindowFromProgress(progress: UsageProgress | null | undefined): PoolUsageWindow {
  if (!progress) {
    return { utilization: null, utilizationUnknown: true, resetsAt: null }
  }
  const utilization = normalizePercent(progress.utilization)
  return {
    utilization,
    utilizationUnknown: progress.utilization_unknown === true || utilization === null,
    resetsAt: progress.resets_at || null,
  }
}

function buildFallbackWindow(
  extra: Record<string, unknown>,
  percentKey: string,
  resetKey: string,
): PoolUsageWindow {
  const utilization = normalizePercent(extra[percentKey])
  const resetsAt = firstNonEmptyString(extra[resetKey])
  return {
    utilization,
    utilizationUnknown: utilization === null,
    resetsAt,
  }
}

/**
 * 优先使用批量用量接口的 5h/7d 数据；接口暂无数据时回落到账号 extra 中的最近快照，
 * 避免页面首次加载时用量列整列空白。
 */
export function resolveUsageWindows(
  account: AccountListItem,
  usage?: AccountUsageInfo | null,
): { fiveHour: PoolUsageWindow; sevenDay: PoolUsageWindow } {
  const extra = asRecord(account.extra)
  const fiveHour = usage?.five_hour
    ? buildUsageWindowFromProgress(usage.five_hour)
    : buildFallbackWindow(extra, 'codex_5h_used_percent', 'codex_5h_reset_at')
  const sevenDay = usage?.seven_day
    ? buildUsageWindowFromProgress(usage.seven_day)
    : buildFallbackWindow(extra, 'codex_7d_used_percent', 'codex_7d_reset_at')
  return { fiveHour, sevenDay }
}

export function buildPoolGroupMap(groups: AdminGroup[]): Map<number, PoolGroupInfo> {
  const map = new Map<number, PoolGroupInfo>()
  groups.forEach((group, index) => {
    map.set(group.id, {
      id: group.id,
      name: group.name || `分组 #${group.id}`,
      rateMultiplier:
        typeof group.rate_multiplier === 'number' ? group.rate_multiplier : null,
      order: index,
    })
  })
  return map
}

export function buildPoolRow(
  account: AccountListItem,
  groupMap: Map<number, PoolGroupInfo>,
  usage?: AccountUsageInfo | null,
): PoolRow {
  const extra = asRecord(account.extra)
  const credentials = asRecord(account.credentials)
  const id = account.id
  const accountName = (account.name || '').trim()
  const email = firstNonEmptyString(
    extra.email_address,
    extra.email,
    credentials.email,
  )
  const displayName = email || accountName || `账号 #${id}`
  const secondaryParts: string[] = []
  if (accountName && accountName !== displayName) secondaryParts.push(accountName)
  secondaryParts.push(`#${id}`)

  const planRaw = getAccountPlanRaw(account, usage)
  const planLabel = getAccountPlanLabel(account, usage)

  const groupIds = Array.from(new Set(account.group_ids ?? []))
  const groups = groupIds.map((groupId) => {
    return (
      groupMap.get(groupId) ?? {
        id: groupId,
        name: `分组 #${groupId}`,
        rateMultiplier: null,
        order: Number.MAX_SAFE_INTEGER,
      }
    )
  })

  const maxRaw = Number(account.concurrency)
  const max = Number.isFinite(maxRaw) && maxRaw > 0 ? maxRaw : 0
  const currentRaw = Number(account.current_concurrency ?? 0)
  const current = Number.isFinite(currentRaw) && currentRaw > 0 ? currentRaw : 0
  const percent = max > 0 ? Math.min(100, Math.round((current / max) * 100)) : 0

  const statusKind = resolvePoolStatus(account)
  const { fiveHour, sevenDay } = resolveUsageWindows(account, usage)

  return {
    account,
    id,
    displayName,
    secondaryLabel: secondaryParts.join(' · '),
    planRaw,
    planLabel,
    platformLabel: platformLabel(account.platform),
    typeLabel: typeLabel(account.type),
    statusKind,
    statusLabel: POOL_STATUS_LABELS[statusKind],
    groups,
    accountRateMultiplier:
      typeof account.rate_multiplier === 'number' ? account.rate_multiplier : null,
    concurrency: { current, max, percent },
    fiveHour,
    sevenDay,
    lastUsedAt: account.last_used_at || null,
  }
}

export function buildPlanFilterOptions(rows: PoolRow[]): PoolFilterOption[] {
  const labels = Array.from(new Set(rows.map((row) => row.planLabel))).sort((left, right) =>
    left.localeCompare(right, 'zh-CN'),
  )
  return [
    { value: ALL_FILTER_VALUE, label: ALL_ACCOUNT_TYPES_LABEL },
    ...labels.map((label) => ({ value: label, label })),
  ]
}

export function buildGroupFilterOptions(rows: PoolRow[]): PoolFilterOption[] {
  const groups = new Map<string, { label: string; order: number }>()
  for (const row of rows) {
    for (const group of row.groups) {
      const key = String(group.id)
      if (!groups.has(key)) {
        groups.set(key, { label: group.name, order: group.order })
      }
    }
  }
  const sorted = Array.from(groups.entries()).sort((left, right) => {
    if (left[1].order !== right[1].order) return left[1].order - right[1].order
    return left[1].label.localeCompare(right[1].label, 'zh-CN')
  })
  const options: PoolFilterOption[] = [
    { value: ALL_FILTER_VALUE, label: ALL_GROUPS_LABEL },
    ...sorted.map(([value, meta]) => ({ value, label: meta.label })),
  ]
  if (rows.some((row) => row.groups.length === 0)) {
    options.push({ value: UNGROUPED_FILTER_VALUE, label: '未分组' })
  }
  return options
}

export function filterPoolRows(rows: PoolRow[], filters: PoolFilterState): PoolRow[] {
  const query = filters.search.trim().toLowerCase()
  return rows.filter((row) => {
    if (filters.planLabel !== ALL_FILTER_VALUE && row.planLabel !== filters.planLabel) {
      return false
    }
    if (filters.status !== ALL_FILTER_VALUE) {
      if (filters.status === IN_SERVICE_FILTER_VALUE) {
        if (!isInServiceStatus(row.statusKind)) return false
      } else if (row.statusKind !== filters.status) {
        return false
      }
    }
    if (filters.groupId !== ALL_FILTER_VALUE) {
      if (filters.groupId === UNGROUPED_FILTER_VALUE) {
        if (row.groups.length > 0) return false
      } else if (!row.groups.some((group) => String(group.id) === filters.groupId)) {
        return false
      }
    }
    if (query) {
      const haystack = [
        row.displayName,
        row.secondaryLabel,
        row.account.name,
        `#${row.id}`,
        String(row.id),
        row.planLabel,
        row.platformLabel,
        row.typeLabel,
        ...row.groups.map((group) => group.name),
      ]
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(query)) return false
    }
    return true
  })
}

export function buildPoolGroupStats(
  rows: PoolRow[],
  groupMap: Map<number, PoolGroupInfo>,
  status: string = ALL_FILTER_VALUE,
): PoolGroupStat[] {
  const stats = new Map<string, PoolGroupStat>()
  const ungroupedInfo: PoolGroupInfo = {
    id: 0,
    name: '未分组',
    rateMultiplier: null,
    order: Number.MAX_SAFE_INTEGER,
  }

  for (const row of rows) {
    const targets = row.groups.length > 0 ? row.groups : [ungroupedInfo]
    for (const group of targets) {
      const key = group.id > 0 ? String(group.id) : UNGROUPED_FILTER_VALUE
      const knownGroup = group.id > 0 ? groupMap.get(group.id) : undefined
      let stat = stats.get(key)
      if (!stat) {
        stat = {
          key,
          groupId: group.id > 0 ? group.id : null,
          name: knownGroup?.name ?? group.name,
          rateMultiplier:
            knownGroup?.rateMultiplier ?? group.rateMultiplier ?? null,
          order: knownGroup?.order ?? group.order,
          total: 0,
          available: 0,
          currentConcurrency: 0,
          maxConcurrency: 0,
          concurrencyPercent: 0,
        }
        stats.set(key, stat)
      }
      stat.total += 1
      if (status === IN_SERVICE_FILTER_VALUE || status === ALL_FILTER_VALUE) {
        if (isInServiceStatus(row.statusKind)) stat.available += 1
      } else if (row.statusKind === status) {
        stat.available += 1
      }
      stat.currentConcurrency += row.concurrency.current
      stat.maxConcurrency += row.concurrency.max
    }
  }

  return Array.from(stats.values())
    .map((stat) => ({
      ...stat,
      concurrencyPercent:
        stat.maxConcurrency > 0
          ? Math.min(100, Math.round((stat.currentConcurrency / stat.maxConcurrency) * 100))
          : 0,
    }))
    .sort((left, right) => {
      if (left.order !== right.order) return left.order - right.order
      return left.name.localeCompare(right.name, 'zh-CN')
    })
}

export function formatMultiplier(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
  return `${Number(value.toFixed(4))}x`
}

export function getRowRateInfo(row: PoolRow): { text: string; title: string } {
  const rates = Array.from(
    new Set(
      row.groups
        .map((group) => group.rateMultiplier)
        .filter((value): value is number => typeof value === 'number'),
    ),
  )
  if (rates.length > 0) {
    return {
      text: rates.map(formatMultiplier).join(' / '),
      title: row.groups
        .map((group) => `${group.name}：${formatMultiplier(group.rateMultiplier)}`)
        .join('；'),
    }
  }
  if (row.accountRateMultiplier !== null) {
    return {
      text: formatMultiplier(row.accountRateMultiplier),
      title: `账号倍率：${formatMultiplier(row.accountRateMultiplier)}`,
    }
  }
  return { text: '—', title: '未配置分组倍率' }
}

export type UsageTone = 'ok' | 'warn' | 'danger' | 'empty'

export function getUsageTone(utilization: number | null | undefined): UsageTone {
  if (typeof utilization !== 'number' || !Number.isFinite(utilization)) return 'empty'
  if (utilization >= 90) return 'danger'
  if (utilization >= 70) return 'warn'
  return 'ok'
}

export function formatUsagePercent(window: PoolUsageWindow): string {
  if (window.utilizationUnknown || window.utilization === null) return '—'
  return `${Math.round(window.utilization)}%`
}

function padTwo(value: number): string {
  return String(value).padStart(2, '0')
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return '—'
  const date = value instanceof Date ? value : new Date(value)
  const timestamp = date.getTime()
  if (!Number.isFinite(timestamp)) return '—'
  return `${date.getFullYear()}-${padTwo(date.getMonth() + 1)}-${padTwo(date.getDate())} ${padTwo(
    date.getHours(),
  )}:${padTwo(date.getMinutes())}:${padTwo(date.getSeconds())}`
}

export function formatShortDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  const timestamp = date.getTime()
  if (!Number.isFinite(timestamp)) return '—'
  return `${padTwo(date.getMonth() + 1)}-${padTwo(date.getDate())} ${padTwo(
    date.getHours(),
  )}:${padTwo(date.getMinutes())}`
}

export function formatRelativeTime(
  value: string | null | undefined,
  now = Date.now(),
): string {
  if (!value) return '从未使用'
  const timestamp = Date.parse(value)
  if (!Number.isFinite(timestamp)) return '—'
  const diffSeconds = Math.max(0, Math.floor((now - timestamp) / 1000))
  if (diffSeconds < 60) return '刚刚'
  const diffMinutes = Math.floor(diffSeconds / 60)
  if (diffMinutes < 60) return `${diffMinutes} 分钟前`
  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return `${diffHours} 小时前`
  const diffDays = Math.floor(diffHours / 24)
  if (diffDays < 7) return `${diffDays} 天前`
  return formatDateTime(new Date(timestamp))
}
