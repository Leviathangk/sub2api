/**
 * 生产日志实测校准的成本核算、窗口美金余量与 ToB 扩容仿真引擎（前端共享纯函数模块）
 */

import type { AccountListItem, AccountUsageInfo } from '@/types'
import { normalizePlanType } from '@/utils/planType'

export const PLUS_5H_ANCHOR_USD = 18.0
export const PLUS_7D_ANCHOR_USD = 111.84
export const PRO5X_7D_ANCHOR_USD = 1124.42

export const PLUS_DEFAULT_CONCURRENCY = 3
export const PRO5X_DEFAULT_CONCURRENCY = 20
export const MAX_ACCOUNTS_PER_PROXY = 4

export const DEFAULT_FX_CNY_PER_USD = 6.735
export const DEFAULT_SELL_MULTIPLIER = 0.3
export const BASE_COST_PER_REQ_AT_95_CACHE_USD = 0.105

export const COST_LEDGER_STORAGE_KEY = 'inverge_cost_ledger_v1'
export const COST_ANALYTICS_PATH = '/admin/cost-analytics'
/** 生产账号池首批上线基准时刻（防止容器重启导致 stats.uptime 归零而低估摊销时长） */
export const POOL_GENESIS_MS = Date.parse('2026-12-15T11:27:00Z')

export type LedgerCategory = 'account' | 'proxy' | 'server' | 'domain' | 'other'
export type CostAccountingMode = 'accrued' | 'cash'

export interface CostLedgerItem {
  id: string
  /** 服务端采购项 ID；旧 localStorage / 默认台账没有此字段 */
  dbId?: number
  legacyId?: string | null
  category: LedgerCategory
  name: string
  detail: string
  amountCny: number
  quantity: number
  cycleDays: number
  /** 采购/续费发生时间；旧台账可能为空，此时沿用全局运行时长 */
  purchasedAt?: string | null
  planType?: 'plus' | 'prolite' | ''
  /** 服务端精确绑定账号列表；旧台账仍兼容 accountIdStart/End 区间 */
  accountIds?: number[]
  accountIdStart?: number | null
  accountIdEnd?: number | null
}

export interface CostLedgerStoreData {
  fxCnyPerUsd: number
  runtimeHoursOverride: number | null
  items: CostLedgerItem[]
}

export function createDefaultCostLedger(): CostLedgerStoreData {
  return {
    fxCnyPerUsd: DEFAULT_FX_CNY_PER_USD,
    runtimeHoursOverride: null,
    items: [
      {
        id: 'batch-plus-trial-11',
        category: 'account',
        name: 'Plus 试用订阅号 × 11',
        detail: '¥39.06 + 接码 ¥8.76',
        amountCny: 47.82,
        quantity: 11,
        cycleDays: 30,
        planType: 'plus',
        accountIdStart: 1,
        accountIdEnd: 11,
      },
      {
        id: 'batch-pro5x-1',
        category: 'account',
        name: 'Pro 100 ($100 档) 成品号 × 1',
        detail: '¥627.08 + 开票费 ¥40',
        amountCny: 667.08,
        quantity: 1,
        cycleDays: 30,
        planType: 'prolite',
        accountIdStart: 12,
        accountIdEnd: 12,
      },
      {
        id: 'batch-plus-single-1',
        category: 'account',
        name: 'Plus 成品号批次 A × 1',
        detail: '单号补仓',
        amountCny: 10.1,
        quantity: 1,
        cycleDays: 30,
        planType: 'plus',
        accountIdStart: 13,
        accountIdEnd: 13,
      },
      {
        id: 'batch-plus-bulk-23',
        category: 'account',
        name: 'Plus 成品号批次 B × 23',
        detail: '主力扩容批次',
        amountCny: 232.4,
        quantity: 23,
        cycleDays: 30,
        planType: 'plus',
        accountIdStart: 14,
        accountIdEnd: 36,
      },
      {
        id: 'infra-proxy-iproyal-10',
        category: 'proxy',
        name: 'IPRoyal 静态住宅 IP × 10',
        detail: '$29.40/月 = ¥198.01',
        amountCny: 198.01,
        quantity: 10,
        cycleDays: 30,
      },
      {
        id: 'infra-server-lisahost',
        category: 'server',
        name: 'LisaHost 双 ISP 服务器',
        detail: '¥100 + 手续费 ¥3',
        amountCny: 103.0,
        quantity: 1,
        cycleDays: 30,
      },
      {
        id: 'infra-domain-top',
        category: 'domain',
        name: '网关域名 (.top)',
        detail: '年度域名注册分摊',
        amountCny: 14.0,
        quantity: 1,
        cycleDays: 365,
      },
    ],
  }
}

export function readLegacyCostLedgerFromStorage(): CostLedgerStoreData | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(COST_LEDGER_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<CostLedgerStoreData>
    if (!Array.isArray(parsed.items) || parsed.items.length === 0) return null
    return {
      fxCnyPerUsd:
        typeof parsed.fxCnyPerUsd === 'number' && parsed.fxCnyPerUsd > 0
          ? parsed.fxCnyPerUsd
          : DEFAULT_FX_CNY_PER_USD,
      runtimeHoursOverride:
        typeof parsed.runtimeHoursOverride === 'number' && parsed.runtimeHoursOverride > 0
          ? parsed.runtimeHoursOverride
          : null,
      items: parsed.items,
    }
  } catch {
    return null
  }
}

export function loadCostLedgerFromStorage(): CostLedgerStoreData {
  return readLegacyCostLedgerFromStorage() || createDefaultCostLedger()
}

export function saveCostLedgerToStorage(data: CostLedgerStoreData): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(COST_LEDGER_STORAGE_KEY, JSON.stringify(data))
  } catch {
    // 忽略隐私模式或配额异常
  }
}

export function getLedgerItemAccountIds(item: CostLedgerItem): number[] {
  if (Array.isArray(item.accountIds)) {
    return item.accountIds.filter((id) => Number.isFinite(id) && id > 0)
  }
  if (typeof item.accountIdStart === 'number' && typeof item.accountIdEnd === 'number') {
    const ids: number[] = []
    for (let id = item.accountIdStart; id <= item.accountIdEnd; id += 1) ids.push(id)
    return ids
  }
  return []
}

export function getLedgerItemUnitPriceCny(item: CostLedgerItem): number {
  const quantity = Math.max(0, Number(item.quantity) || 0)
  return quantity > 0 ? item.amountCny / quantity : 0
}

export function normalizeCostLedgerBaseName(name: string): string {
  const normalized = String(name || '')
    .replace(/\s*[×xX]\s*\d+\s*$/u, '')
    .trim()
  return normalized || String(name || '').trim()
}

export function composeCostLedgerItemName(
  item: Pick<CostLedgerItem, 'name' | 'quantity'>,
): string {
  const baseName = normalizeCostLedgerBaseName(item.name)
  const quantity = Math.max(0, Math.floor(Number(item.quantity) || 0))
  return `${baseName} × ${quantity}`
}

export interface AccountHeadroomEstimate {
  accountId: number
  planNorm: 'plus' | 'prolite'
  healthy: boolean
  isError: boolean
  isCooldown: boolean
  configuredConcurrency: number
  availableConcurrency: number
  used5hPct: number
  used7dPct: number
  remaining5hUsd: number
  remaining7dUsd: number
  estimatedConsumed7dUsd: number
  resetAt: string | null
  proxyId: number | null
}

function asObj(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {}
}

function toNum(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null
  const n = typeof val === 'number' ? val : Number(val)
  return Number.isFinite(n) ? n : null
}

function isFutureIso(iso: string | null | undefined, nowMs: number): boolean {
  if (!iso) return false
  const t = Date.parse(iso)
  return Number.isFinite(t) && t > nowMs
}

export function estimateAccountHeadroom(
  account: AccountListItem,
  usage?: AccountUsageInfo | null,
  nowMs = Date.now(),
): AccountHeadroomEstimate {
  const creds = asObj(account.credentials)
  const extra = asObj(account.extra)
  const rawPlan = String(
    creds.plan_type ||
      extra.plan_type ||
      usage?.subscription_tier ||
      usage?.subscription_tier_raw ||
      'plus',
  )
  const norm = normalizePlanType(rawPlan)
  const isPro5x = norm === 'prolite' || norm === 'pro'

  const u5 = Math.max(
    0,
    Math.min(
      100,
      toNum(usage?.five_hour?.utilization) ?? toNum(extra.codex_5h_used_percent) ?? 0,
    ),
  )
  const u7 = Math.max(
    0,
    Math.min(
      100,
      toNum(usage?.seven_day?.utilization) ?? toNum(extra.codex_7d_used_percent) ?? 0,
    ),
  )

  const isError = account.status === 'error'
  const isRateLimited =
    isFutureIso(account.rate_limit_reset_at, nowMs) ||
    isFutureIso(account.temp_unschedulable_until, nowMs) ||
    isFutureIso(account.overload_until, nowMs) ||
    u7 >= 100 ||
    (!isPro5x && u5 >= 100)

  const healthy =
    account.status === 'active' && account.schedulable !== false && !isRateLimited

  const defaultConc = isPro5x ? PRO5X_DEFAULT_CONCURRENCY : PLUS_DEFAULT_CONCURRENCY
  const configuredConcurrency =
    typeof account.concurrency === 'number' && account.concurrency > 0
      ? account.concurrency
      : defaultConc

  const anchor7d = isPro5x ? PRO5X_7D_ANCHOR_USD : PLUS_7D_ANCHOR_USD
  const remaining7dUsd = isError ? 0 : Number((anchor7d * (1 - u7 / 100)).toFixed(2))
  const remaining5hUsd = !healthy
    ? 0
    : isPro5x
      ? remaining7dUsd
      : Number(Math.min(remaining7dUsd, PLUS_5H_ANCHOR_USD * (1 - u5 / 100)).toFixed(2))

  const estimatedConsumed7dUsd = Number((anchor7d * (u7 / 100)).toFixed(2))
  const resetAt =
    account.rate_limit_reset_at ||
    usage?.five_hour?.resets_at ||
    (typeof extra.codex_5h_reset_at === 'string' ? extra.codex_5h_reset_at : null) ||
    usage?.seven_day?.resets_at ||
    (typeof extra.codex_7d_reset_at === 'string' ? extra.codex_7d_reset_at : null)

  return {
    accountId: account.id,
    planNorm: isPro5x ? 'prolite' : 'plus',
    healthy,
    isError,
    isCooldown: !isError && isRateLimited,
    configuredConcurrency,
    availableConcurrency: healthy ? configuredConcurrency : 0,
    used5hPct: u5,
    used7dPct: u7,
    remaining5hUsd,
    remaining7dUsd,
    estimatedConsumed7dUsd,
    resetAt: isFutureIso(resetAt, nowMs) ? resetAt : null,
    proxyId: typeof account.proxy_id === 'number' ? account.proxy_id : null,
  }
}

export interface PoolHeadroomSummary {
  totalAccounts: number
  healthyAccounts: number
  cooldownAccounts: number
  errorAccounts: number
  configuredConcurrency: number
  availableConcurrency: number
  inFlightConcurrency: number
  remaining5hUsd: number
  remaining7dUsd: number
  upcomingRecoveries: Array<{
    accountId: number
    name: string
    planNorm: 'plus' | 'prolite'
    slots: number
    resetAt: string
    unlockUsd: number
  }>
}

export function summarizePoolHeadroom(
  accounts: AccountListItem[],
  usageMap: Record<string, AccountUsageInfo>,
  nowMs = Date.now(),
): PoolHeadroomSummary {
  let healthyAccounts = 0
  let cooldownAccounts = 0
  let errorAccounts = 0
  let configuredConcurrency = 0
  let availableConcurrency = 0
  let inFlightConcurrency = 0
  let remaining5hUsd = 0
  let remaining7dUsd = 0
  const upcomingRecoveries: PoolHeadroomSummary['upcomingRecoveries'] = []

  for (const acc of accounts) {
    const est = estimateAccountHeadroom(acc, usageMap[String(acc.id)], nowMs)
    configuredConcurrency += est.configuredConcurrency
    availableConcurrency += est.availableConcurrency
    inFlightConcurrency +=
      typeof acc.current_concurrency === 'number' && acc.current_concurrency > 0
        ? acc.current_concurrency
        : 0
    remaining5hUsd += est.remaining5hUsd
    remaining7dUsd += est.remaining7dUsd

    if (est.isError) errorAccounts += 1
    else if (est.isCooldown) {
      cooldownAccounts += 1
      if (est.resetAt) {
        upcomingRecoveries.push({
          accountId: acc.id,
          name: acc.name || `#${acc.id}`,
          planNorm: est.planNorm,
          slots: est.configuredConcurrency,
          resetAt: est.resetAt,
          unlockUsd: est.planNorm === 'prolite' ? PRO5X_7D_ANCHOR_USD : PLUS_5H_ANCHOR_USD,
        })
      }
    } else if (est.healthy) {
      healthyAccounts += 1
    }
  }

  upcomingRecoveries.sort((a, b) => Date.parse(a.resetAt) - Date.parse(b.resetAt))

  return {
    totalAccounts: accounts.length,
    healthyAccounts,
    cooldownAccounts,
    errorAccounts,
    configuredConcurrency,
    availableConcurrency,
    inFlightConcurrency,
    remaining5hUsd: Number(remaining5hUsd.toFixed(2)),
    remaining7dUsd: Number(remaining7dUsd.toFixed(2)),
    upcomingRecoveries: upcomingRecoveries.slice(0, 5),
  }
}

export interface EvaluatedBatchRow {
  /** 联动台账按逐号剩余摊销计算；0 表示已全部结清。 */
  dailyHoldingCny?: number
  item: CostLedgerItem
  accruedCny: number
  estimatedProducedUsd: number
  unitCashCnyPerUsd: number | null
  roiMultiple: number | null
  matchedTotal: number
  aliveCount: number
  cooldownCount: number
  errorCount: number
}

export interface EvaluatedLedgerReport {
  fxCnyPerUsd: number
  runtimeHours: number
  totalCashCny: number
  accountCashCny: number
  infraCashCny: number
  accruedCostCny: number
  totalOfficialUsd: number
  totalBilledCny: number
  cashUnitCnyPerUsd: number
  accruedUnitCnyPerUsd: number
  cashEffectiveMultiplier: number
  accruedEffectiveMultiplier: number
  cashPaybackMultiple: number
  accruedGrossMarginPct: number
  rows: EvaluatedBatchRow[]
}

export function evaluateLedgerWithTelemetry(
  ledger: CostLedgerStoreData,
  params: {
    totalOfficialUsd: number
    /** 汇总实际扣费，人民币，已包含请求生效倍率。 */
    totalBilledCny: number
    uptimeSeconds?: number
    accounts?: AccountListItem[]
    usageMap?: Record<string, AccountUsageInfo>
  },
): EvaluatedLedgerReport {
  const fx = ledger.fxCnyPerUsd || DEFAULT_FX_CNY_PER_USD
  const firstAccountCreatedMs = (params.accounts || [])
    .map((a) => Date.parse(a.created_at))
    .filter((t) => Number.isFinite(t))
    .sort((a, b) => a - b)[0]

  const genesisHours = Math.max(12, (Date.now() - POOL_GENESIS_MS) / 3_600_000)
  const detectedHours = firstAccountCreatedMs
    ? Math.max(12, (Date.now() - firstAccountCreatedMs) / 3_600_000)
    : params.uptimeSeconds !== undefined
      ? Math.max(12, (params.uptimeSeconds || 0) / 3600, genesisHours)
      : 59

  const runtimeHours = ledger.runtimeHoursOverride || Number(detectedHours.toFixed(1))
  const nowMs = Date.now()

  const estById = new Map<number, AccountHeadroomEstimate>()
  for (const acc of params.accounts || []) {
    estById.set(acc.id, estimateAccountHeadroom(acc, params.usageMap?.[String(acc.id)]))
  }

  let totalCashCny = 0
  let accountCashCny = 0
  let accruedCostCny = 0

  // 同一账号存在多笔采购/续费时，实时产出只归属最近一条采购项，避免重复计算
  const productionOwnerByAccount = new Map<number, string>()
  const accountItems = ledger.items
    .map((item, index) => {
      const purchasedMs = item.purchasedAt ? Date.parse(item.purchasedAt) : 0
      return {
        item,
        purchasedMs: Number.isFinite(purchasedMs) ? purchasedMs : 0,
        seq: typeof item.dbId === 'number' ? item.dbId : index + 1,
      }
    })
    .filter((entry) => entry.item.category === 'account')
    .sort((a, b) => b.purchasedMs - a.purchasedMs || b.seq - a.seq)
  for (const { item } of accountItems) {
    for (const accountId of getLedgerItemAccountIds(item)) {
      if (!productionOwnerByAccount.has(accountId)) {
        productionOwnerByAccount.set(accountId, item.id)
      }
    }
  }

  // 先按窗口消耗估算各批次相对产出权重，再与全局真实 totalOfficialUsd 对齐
  const rawEstimatedByBatch = new Map<string, number>()
  let sumBatchRawUsd = 0

  for (const item of ledger.items) {
    totalCashCny += item.amountCny
    if (item.category === 'account') accountCashCny += item.amountCny
    if (item.category === 'account') {
      let batchEst = 0
      for (const accountId of getLedgerItemAccountIds(item)) {
        if (productionOwnerByAccount.get(accountId) !== item.id) continue
        const est = estById.get(accountId)
        if (est) batchEst += est.estimatedConsumed7dUsd
      }
      rawEstimatedByBatch.set(item.id, batchEst)
      sumBatchRawUsd += batchEst
    }
  }

  const totalOfficialUsd = Math.max(0, params.totalOfficialUsd)
  const totalBilledCny = Math.max(0, params.totalBilledCny)
  const scaleToActual =
    sumBatchRawUsd > 0 && totalOfficialUsd > 0 ? totalOfficialUsd / sumBatchRawUsd : 1

  const rows: EvaluatedBatchRow[] = ledger.items.map((item) => {
    const cycleHours = Math.max(24, (item.cycleDays || 30) * 24)
    const purchasedMs = item.purchasedAt ? Date.parse(item.purchasedAt) : NaN
    const itemRuntimeHours =
      !item.legacyId && Number.isFinite(purchasedMs)
        ? Math.max(0, (nowMs - purchasedMs) / 3_600_000)
        : runtimeHours
    const timeRatio = Math.min(1, itemRuntimeHours / cycleHours)

    let matchedTotal = 0
    let aliveCount = 0
    let cooldownCount = 0
    let errorCount = 0

    for (const accountId of getLedgerItemAccountIds(item)) {
      const est = estById.get(accountId)
      if (!est) continue
      matchedTotal += 1
      if (est.isError) errorCount += 1
      else if (est.isCooldown) {
        cooldownCount += 1
        aliveCount += 1
      } else {
        aliveCount += 1
      }
    }

    const rawUsd = rawEstimatedByBatch.get(item.id) || 0
    const estimatedProducedUsd =
      item.category === 'account' ? Number((rawUsd * scaleToActual).toFixed(2)) : 0

    const monthlyTheoryUsd =
      item.category === 'account'
        ? (item.planType === 'prolite' ? PRO5X_7D_ANCHOR_USD : PLUS_7D_ANCHOR_USD) *
          (30 / 7) *
          Math.max(1, item.quantity)
        : 0
    const quotaRatio =
      monthlyTheoryUsd > 0 ? Math.min(1, estimatedProducedUsd / monthlyTheoryUsd) : 0

    const effectiveRatio =
      item.category === 'account' ? Math.max(timeRatio, quotaRatio) : timeRatio
    const itemAccrued = Number((item.amountCny * effectiveRatio).toFixed(2))
    accruedCostCny += itemAccrued

    const unitCashCnyPerUsd =
      estimatedProducedUsd > 0
        ? Number((item.amountCny / estimatedProducedUsd).toFixed(3))
        : null
    // 批次只按产出权重分摊全站已记账金额，不用当前分组倍率重算历史收入。
    const batchBilledCny = sumBatchRawUsd > 0 ? totalBilledCny * rawUsd / sumBatchRawUsd : 0
    const roiMultiple =
      item.category === 'account' && item.amountCny > 0 && batchBilledCny > 0
        ? Number((batchBilledCny / item.amountCny).toFixed(1))
        : null

    return {
      item,
      accruedCny: itemAccrued,
      estimatedProducedUsd,
      unitCashCnyPerUsd,
      roiMultiple,
      matchedTotal,
      aliveCount,
      cooldownCount,
      errorCount,
    }
  })

  return summarizeLedger(rows, { fx, runtimeHours, totalCashCny, accountCashCny, accruedCostCny, totalOfficialUsd, totalBilledCny })
}

/** 复用汇总公式；已有逐号实际用量的页面不再经过窗口权重分摊。 */
export function summarizeLedger<T extends EvaluatedBatchRow>(rows: T[], totals: {
  fx: number
  runtimeHours: number
  totalCashCny: number
  accountCashCny: number
  accruedCostCny: number
  totalOfficialUsd: number
  totalBilledCny: number
}): Omit<EvaluatedLedgerReport, 'rows'> & { rows: T[] } {
  const { fx, runtimeHours, totalCashCny, accountCashCny, accruedCostCny, totalOfficialUsd, totalBilledCny } = totals
  const infraCashCny = Number((totalCashCny - accountCashCny).toFixed(2))
  const cashUnitCnyPerUsd =
    totalOfficialUsd > 0 ? Number((totalCashCny / totalOfficialUsd).toFixed(3)) : 0
  const accruedUnitCnyPerUsd =
    totalOfficialUsd > 0 ? Number((accruedCostCny / totalOfficialUsd).toFixed(3)) : 0

  return {
    fxCnyPerUsd: fx,
    runtimeHours,
    totalCashCny: Number(totalCashCny.toFixed(2)),
    accountCashCny: Number(accountCashCny.toFixed(2)),
    infraCashCny,
    accruedCostCny: Number(accruedCostCny.toFixed(2)),
    totalOfficialUsd: Number(totalOfficialUsd.toFixed(2)),
    totalBilledCny,
    cashUnitCnyPerUsd,
    accruedUnitCnyPerUsd,
    cashEffectiveMultiplier: Number((cashUnitCnyPerUsd / fx).toFixed(3)),
    accruedEffectiveMultiplier: Number((accruedUnitCnyPerUsd / fx).toFixed(3)),
    cashPaybackMultiple:
      totalCashCny > 0 ? Number((totalBilledCny / totalCashCny).toFixed(2)) : 0,
    accruedGrossMarginPct:
      totalBilledCny > 0
        ? Number(((1 - accruedCostCny / totalBilledCny) * 100).toFixed(1))
        : 0,
    rows,
  }
}

export interface PodSimulationInput {
  seats: number
  dailyReqsPerSeat: number
  cacheHitPct: number
  longContextPct: number
  attritionPct: number
  sellMultiplier: number
  plusUnitCostCny: number
  proxyUnitCostCny: number
  serverMonthlyCny: number
  fxCnyPerUsd: number
}

export interface PodSimulationResult {
  costPerReqUsd: number
  dailyOfficialUsd: number
  monthlyOfficialUsd: number
  activePlusNeeded: number
  recommendedPlusAccounts: number
  recommendedResidentialIps: number
  concurrencySlots: number
  peak5hCapacityUsd: number
  weekly7dCapacityUsd: number
  accountsMonthlyCny: number
  proxiesMonthlyCny: number
  totalMonthlyCostCny: number
  monthlyRevenueCny: number
  monthlySeatEquivalentCny: number
  monthlyProfitCny: number
  grossMarginPct: number
  breakevenMultiplier: number
}

export function simulatePodSizing(input: PodSimulationInput): PodSimulationResult {
  const seats = Math.max(1, Math.round(input.seats))
  const cacheRatio = Math.max(0, Math.min(0.99, input.cacheHitPct / 100))
  const longCtxRatio = Math.max(0, Math.min(1, input.longContextPct / 100))
  const attritionRate = Math.max(0, Math.min(0.75, input.attritionPct / 100))

  const refWeight = 1 - 0.9 * 0.95
  const curWeight = 1 - 0.9 * cacheRatio
  const refLc = 1 + 0.096 * 0.95
  const curLc = 1 + longCtxRatio * 0.95

  const costPerReqUsd =
    BASE_COST_PER_REQ_AT_95_CACHE_USD * (curWeight / refWeight) * (curLc / refLc)
  const dailyOfficialUsd = seats * input.dailyReqsPerSeat * costPerReqUsd
  const weeklyOfficialUsd = dailyOfficialUsd * 7
  const monthlyOfficialUsd = dailyOfficialUsd * 30

  const needBy7d = weeklyOfficialUsd / PLUS_7D_ANCHOR_USD
  const needBy5h = (dailyOfficialUsd * 0.42 * 1.25) / PLUS_5H_ANCHOR_USD
  const needByConc = Math.max(3, Math.ceil(seats * 0.45)) / PLUS_DEFAULT_CONCURRENCY

  const activePlusNeeded = Math.max(1, Math.ceil(Math.max(needBy7d, needBy5h, needByConc)))
  const recommendedPlusAccounts = Math.ceil(activePlusNeeded / (1 - attritionRate))
  const recommendedResidentialIps = Math.ceil(
    recommendedPlusAccounts / MAX_ACCOUNTS_PER_PROXY,
  )

  const accountsMonthlyCny = Number(
    (recommendedPlusAccounts * input.plusUnitCostCny).toFixed(2),
  )
  const proxiesMonthlyCny = Number(
    (recommendedResidentialIps * input.proxyUnitCostCny).toFixed(2),
  )
  const totalMonthlyCostCny = Number(
    (accountsMonthlyCny + proxiesMonthlyCny + input.serverMonthlyCny).toFixed(2),
  )

  const monthlyRevenueCny = Number(
    (monthlyOfficialUsd * input.sellMultiplier).toFixed(2),
  )
  const monthlyProfitCny = Number((monthlyRevenueCny - totalMonthlyCostCny).toFixed(2))
  const grossMarginPct =
    monthlyRevenueCny > 0
      ? Number(((monthlyProfitCny / monthlyRevenueCny) * 100).toFixed(1))
      : 0
  const breakevenMultiplier =
    monthlyOfficialUsd > 0
      ? Number((totalMonthlyCostCny / monthlyOfficialUsd).toFixed(4))
      : 0

  return {
    costPerReqUsd: Number(costPerReqUsd.toFixed(3)),
    dailyOfficialUsd: Number(dailyOfficialUsd.toFixed(2)),
    monthlyOfficialUsd: Number(monthlyOfficialUsd.toFixed(2)),
    activePlusNeeded,
    recommendedPlusAccounts,
    recommendedResidentialIps,
    concurrencySlots: activePlusNeeded * PLUS_DEFAULT_CONCURRENCY,
    peak5hCapacityUsd: Number((activePlusNeeded * PLUS_5H_ANCHOR_USD).toFixed(0)),
    weekly7dCapacityUsd: Number((activePlusNeeded * PLUS_7D_ANCHOR_USD).toFixed(0)),
    accountsMonthlyCny,
    proxiesMonthlyCny,
    totalMonthlyCostCny,
    monthlyRevenueCny,
    monthlySeatEquivalentCny: Math.round(monthlyRevenueCny / seats),
    monthlyProfitCny,
    grossMarginPct,
    breakevenMultiplier,
  }
}
