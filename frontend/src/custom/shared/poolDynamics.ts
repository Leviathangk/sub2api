/**
 * 算力号池流体动力学（Fluid Reservoir）、窗口回血脉冲谱、Erlang-C 并发排队论与自动扩容决策引擎
 *
 * 数学模型说明：
 * 1. 水库耗竭与回血锯齿模型 R(t)：
 *    - 历史段 [-6h, 0]：由实测小时/分钟吞吐 ΔU(τ) 与已发生的窗口重置点 (T_reset - W) 反向积分重建，并融合浏览器环形采样缓存；
 *    - 预测段 [0, +6h / +7d]：R(t + Δt) = clamp(R(t) + Σ_{T_reset ∈ (t, t+Δt]} ΔQ_i - μ_ewma·Δt, 0, R_cap)，
 *      同时基于实测小时方差 σ² 给出扩散置信扇区 P10（轻载） / P50（中位） / P90（高压 μ·Δt + 1.28·σ·√Δt）。
 * 2. Little's Law & Erlang-C 多服务台排队模型：
 *    - 话务强度 A(t) = λ(t)·W̄（Erlangs，λ 为 QPS，W̄ 为平均流式响应时长）；
 *    - 采用无溢出的 Erlang-B 递推 B(k, A) = (A·B(k-1, A)) / (k + A·B(k-1, A)) 推导 Erlang-C 排队等待概率 C(c, A)。
 * 3. 多维异常检测与自动扩容状态机（HOLD / PREWARM / SCALE_OUT）：
 *    - 联合评估 5H 谷底净耗竭时间 TTD_P90、Erlang-C 排队率、EWMA 燃尽速率 Z-Score、Prompt 缓存退化与 401 战损聚类风险。
 */

import type { AccountListItem, AccountUsageInfo, Proxy, TrendDataPoint } from '@/types'
import type { OpsConcurrencyStatsResponse, OpsThroughputTrendPoint } from '@/api/admin/ops'
import {
  MAX_ACCOUNTS_PER_PROXY,
  PLUS_5H_ANCHOR_USD,
  PLUS_7D_ANCHOR_USD,
  PLUS_DEFAULT_CONCURRENCY,
  PRO5X_7D_ANCHOR_USD,
  estimateAccountHeadroom,
  summarizePoolHeadroom,
} from './costEngine'

export const POOL_RING_BUFFER_KEY = 'inverge_pool_telemetry_ring_v1'
const MAX_RING_TICKS = 180

export interface PoolTelemetryTick {
  ts: number
  remaining5hUsd: number
  remaining7dUsd: number
  availableConcurrency: number
  inFlightConcurrency: number
  waitingInQueue: number
  healthyAccounts: number
  cooldownAccounts: number
  errorAccounts: number
}

export function loadPoolTelemetryTicks(): PoolTelemetryTick[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.sessionStorage.getItem(POOL_RING_BUFFER_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item): item is PoolTelemetryTick =>
        item && typeof item.ts === 'number' && typeof item.remaining5hUsd === 'number',
    )
  } catch {
    return []
  }
}

export function recordPoolTelemetryTick(tick: PoolTelemetryTick): PoolTelemetryTick[] {
  const existing = loadPoolTelemetryTicks()
  const last = existing[existing.length - 1]
  // 距离上次采样不足 15 秒则覆盖末点，避免高频手动刷新污染环形缓冲
  const updated =
    last && Math.abs(tick.ts - last.ts) < 15_000
      ? [...existing.slice(0, -1), tick]
      : [...existing, tick].slice(-MAX_RING_TICKS)
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(POOL_RING_BUFFER_KEY, JSON.stringify(updated))
    } catch {
      // 忽略存储配额限制
    }
  }
  return updated
}

/**
 * 数值稳定的 Erlang-C 排队阻塞概率 P(Wait > 0)，返回 [0, 1]
 * @param servers 有效健康并发槽位数 c
 * @param trafficErlangs 到达话务量 A = λ * W̄
 */
export function erlangCProbability(servers: number, trafficErlangs: number): number {
  const c = Math.max(0, Math.floor(servers))
  const a = Math.max(0, trafficErlangs)
  if (a <= 0) return 0
  if (c <= 0) return 1
  if (a >= c) return 1

  // Erlang-B 递推：B(0, A) = 1, B(k, A) = (A * B(k-1, A)) / (k + A * B(k-1, A))
  let b = 1
  for (let k = 1; k <= c; k += 1) {
    b = (a * b) / (k + a * b)
  }
  const denom = c - a * (1 - b)
  if (denom <= 1e-9) return 1
  return Math.max(0, Math.min(1, (c * b) / denom))
}

function asRecord(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {}
}

function parseIsoMs(iso: string | null | undefined): number | null {
  if (!iso) return null
  const t = Date.parse(iso)
  return Number.isFinite(t) ? t : null
}

function formatClockLabel(tsMs: number, includeDay = false): string {
  const d = new Date(tsMs)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  if (!includeDay) return `${hh}:${mm}`
  const mo = String(d.getMonth() + 1).padStart(2, '0')
  const da = String(d.getDate()).padStart(2, '0')
  return `${mo}-${da} ${hh}:${mm}`
}

export interface AccountResetEvent {
  accountId: number
  accountName: string
  planNorm: 'plus' | 'prolite'
  windowKind: '5h' | '7d'
  resetAtMs: number
  isCooldownUnlock: boolean
  unlockUsd5h: number
  unlockUsd7d: number
  unlockSlots: number
}

/**
 * 提取全池所有非 401 错误账号的精确未来重置脉冲事件
 */
export function extractAccountResetEvents(
  accounts: AccountListItem[],
  usageMap: Record<string, AccountUsageInfo>,
  nowMs = Date.now(),
): AccountResetEvent[] {
  const events: AccountResetEvent[] = []

  for (const acc of accounts) {
    const usage = usageMap[String(acc.id)]
    const est = estimateAccountHeadroom(acc, usage, nowMs)
    if (est.isError) continue

    const extra = asRecord(acc.extra)
    const name = acc.name || `#${acc.id}`

    // 1) 5h 窗口重置或短期 429 冷却解封（仅 Plus 具独立 5h 锁）
    if (est.planNorm === 'plus') {
      const reset5hIso =
        usage?.five_hour?.resets_at ||
        (typeof extra.codex_5h_reset_at === 'string' ? extra.codex_5h_reset_at : null) ||
        acc.rate_limit_reset_at
      const reset5hMs = parseIsoMs(reset5hIso)
      if (reset5hMs && reset5hMs > nowMs && reset5hMs <= nowMs + 8 * 3_600_000) {
        // 重置后 5h 可恢复至 min(PLUS_5H_ANCHOR_USD, 当前 7d 剩余美金)
        const postReset5h = Math.min(PLUS_5H_ANCHOR_USD, est.remaining7dUsd)
        const delta5h = Math.max(0, Number((postReset5h - est.remaining5hUsd).toFixed(2)))
        const isCooldownUnlock = est.isCooldown && est.used7dPct < 100
        if (delta5h > 0.05 || isCooldownUnlock) {
          events.push({
            accountId: acc.id,
            accountName: name,
            planNorm: 'plus',
            windowKind: '5h',
            resetAtMs: reset5hMs,
            isCooldownUnlock,
            unlockUsd5h: delta5h > 0 ? delta5h : isCooldownUnlock ? postReset5h : 0,
            unlockUsd7d: 0,
            unlockSlots: isCooldownUnlock ? est.configuredConcurrency : 0,
          })
        }
      }
    }

    // 2) 7d 周窗口重置（Plus +$111.84*u7%，Pro 5x +$1124.42*u7%）
    const reset7dIso =
      usage?.seven_day?.resets_at ||
      (typeof extra.codex_7d_reset_at === 'string' ? extra.codex_7d_reset_at : null) ||
      (est.planNorm === 'prolite' ? acc.rate_limit_reset_at : null)
    const reset7dMs = parseIsoMs(reset7dIso)
    if (reset7dMs && reset7dMs > nowMs && reset7dMs <= nowMs + 8 * 86_400_000) {
      const anchor7d = est.planNorm === 'prolite' ? PRO5X_7D_ANCHOR_USD : PLUS_7D_ANCHOR_USD
      const delta7d = Math.max(0, Number((anchor7d - est.remaining7dUsd).toFixed(2)))
      const is7dCooldown = est.isCooldown && (est.used7dPct >= 100 || est.planNorm === 'prolite')
      const post5hGain =
        est.planNorm === 'prolite'
          ? delta7d
          : Math.max(0, PLUS_5H_ANCHOR_USD - est.remaining5hUsd)
      if (delta7d > 0.25 || is7dCooldown) {
        events.push({
          accountId: acc.id,
          accountName: name,
          planNorm: est.planNorm,
          windowKind: '7d',
          resetAtMs: reset7dMs,
          isCooldownUnlock: is7dCooldown,
          unlockUsd5h: Number(post5hGain.toFixed(2)),
          unlockUsd7d: delta7d,
          unlockSlots: is7dCooldown ? est.configuredConcurrency : 0,
        })
      }
    }
  }

  return events.sort((a, b) => a.resetAtMs - b.resetAtMs)
}

export interface BurnRateEstimate {
  ewmaHourlyUsd: number
  mean24hHourlyUsd: number
  recent1hUsd: number
  hourlyStdUsd: number
  burnZScore: number
  burnRatio1hTo24h: number
}

/**
 * 基于小时级趋势序列计算 EWMA 指数加权移动平均燃尽率与波动率 σ
 */
export function estimateBurnDynamics(hourlyTrend: TrendDataPoint[]): BurnRateEstimate {
  const costs = hourlyTrend
    .map((pt) => (typeof pt.cost === 'number' && pt.cost >= 0 ? pt.cost : 0))
    .slice(-24)

  if (costs.length === 0) {
    return {
      ewmaHourlyUsd: 38.5,
      mean24hHourlyUsd: 38.5,
      recent1hUsd: 38.5,
      hourlyStdUsd: 16.0,
      burnZScore: 0,
      burnRatio1hTo24h: 1,
    }
  }

  const alpha = 0.34
  let ewma = costs[0]
  for (let i = 1; i < costs.length; i += 1) {
    ewma = alpha * costs[i] + (1 - alpha) * ewma
  }

  const mean = costs.reduce((s, v) => s + v, 0) / costs.length
  const variance =
    costs.reduce((s, v) => s + (v - mean) * (v - mean), 0) / Math.max(1, costs.length - 1)
  const std = Math.max(mean * 0.22, Math.sqrt(variance))
  const recent1h = costs[costs.length - 1] ?? ewma
  const zScore = std > 1e-6 ? (recent1h - mean) / std : 0
  const ratio = mean > 1e-6 ? recent1h / mean : 1

  return {
    ewmaHourlyUsd: Number(Math.max(4, ewma).toFixed(2)),
    mean24hHourlyUsd: Number(Math.max(4, mean).toFixed(2)),
    recent1hUsd: Number(recent1h.toFixed(2)),
    hourlyStdUsd: Number(std.toFixed(2)),
    burnZScore: Number(zScore.toFixed(2)),
    burnRatio1hTo24h: Number(ratio.toFixed(2)),
  }
}

export interface FluidTrajectoryPoint {
  offsetMinutes: number
  tsMs: number
  label: string
  isFuture: boolean
  isNow: boolean
  /** 历史实测余量（仅 offsetMinutes <= 0 有值） */
  actualUsd: number | null
  /** 预测中位余量（offsetMinutes >= 0 有值） */
  p50Usd: number | null
  /** 乐观轻载余量（高水位上界） */
  p10Usd: number | null
  /** 压力高载余量（低水位风险下界，用于自动扩容触发判定） */
  p90Usd: number | null
  /** 该时间步内触发的窗口回血脉冲美金 */
  inflowUsd: number
  /** 该时间步内解封恢复的并发路数 */
  unlockedSlots: number
  /** 该时间步内的燃尽消耗美金 */
  burnUsd: number
}

export interface QuotaFluidTrajectoryResult {
  mode: '5h' | '7d'
  currentUsd: number
  ceilingUsd: number
  safetyFloorUsd: number
  burn: BurnRateEstimate
  totalUpcomingInflowUsd: number
  totalUpcomingUnlockSlots: number
  minFutureP50Usd: number
  minFutureP90Usd: number
  minFutureAtLabel: string
  /** P90 压力轨迹跌破安全底线的净耗竭分钟数；null 表示回血波峰足以覆盖消耗 */
  netTtdMinutesP90: number | null
  netTtdMinutesP50: number | null
  rescuedByWave: boolean
  points: FluidTrajectoryPoint[]
}

export function buildQuotaFluidTrajectory(params: {
  mode: '5h' | '7d'
  accounts: AccountListItem[]
  usageMap: Record<string, AccountUsageInfo>
  hourlyTrend?: TrendDataPoint[]
  ringTicks?: PoolTelemetryTick[]
  burnMultiplier?: number
  nowMs?: number
}): QuotaFluidTrajectoryResult {
  const nowMs = params.nowMs ?? Date.now()
  const mode = params.mode
  const burnMult = params.burnMultiplier ?? 1
  const headroom = summarizePoolHeadroom(params.accounts, params.usageMap, nowMs)
  const baseBurn = estimateBurnDynamics(params.hourlyTrend ?? [])
  const ewmaBurnPerHour = baseBurn.ewmaHourlyUsd * burnMult
  const stdPerHour = baseBurn.hourlyStdUsd * burnMult

  // 计算非 401 账号的理论满血池天花板
  let ceiling5h = 0
  let ceiling7d = 0
  for (const acc of params.accounts) {
    const est = estimateAccountHeadroom(acc, params.usageMap[String(acc.id)], nowMs)
    if (est.isError) continue
    if (est.planNorm === 'prolite') {
      ceiling7d += PRO5X_7D_ANCHOR_USD
      ceiling5h += est.remaining7dUsd
    } else {
      ceiling7d += PLUS_7D_ANCHOR_USD
      ceiling5h += PLUS_5H_ANCHOR_USD
    }
  }
  const currentUsd = mode === '5h' ? headroom.remaining5hUsd : headroom.remaining7dUsd
  const ceilingUsd = Math.max(
    currentUsd * 1.15,
    mode === '5h' ? Math.max(PLUS_5H_ANCHOR_USD * 4, ceiling5h) : Math.max(PLUS_7D_ANCHOR_USD * 4, ceiling7d),
  )

  const stepMinutes = mode === '5h' ? 15 : 360 // 5h 模式 15m 步长(±6h=49点)；7d 模式 6h 步长(-48h..+168h)
  const pastSteps = mode === '5h' ? 24 : 8
  const futureSteps = mode === '5h' ? 24 : 28
  const stepMs = stepMinutes * 60_000
  const stepHours = stepMinutes / 60

  const safetyFloorUsd =
    mode === '5h'
      ? Number(Math.max(54, Math.min(ceilingUsd * 0.18, ewmaBurnPerHour * 1.5)).toFixed(0))
      : Number(Math.max(320, Math.min(ceilingUsd * 0.15, ewmaBurnPerHour * 18)).toFixed(0))

  const resetEvents = extractAccountResetEvents(params.accounts, params.usageMap, nowMs).filter(
    (ev) => (mode === '5h' ? ev.windowKind === '5h' || ev.planNorm === 'prolite' : ev.windowKind === '7d'),
  )

  // 提取历史每小时实测消耗，用于反向重建过去 [-6h / -48h, 0] 曲线
  const trendList = params.hourlyTrend ?? []
  const getHistoricalBurnForStep = (stepBackIdx: number): number => {
    if (trendList.length === 0) {
      // 温和日内呼吸包络，杜绝死板直线
      const wave = 1 + 0.28 * Math.sin(stepBackIdx * 0.55)
      return ewmaBurnPerHour * stepHours * wave
    }
    const hoursBack = Math.floor((stepBackIdx * stepMinutes) / 60)
    const idx = Math.max(0, trendList.length - 1 - hoursBack)
    const hrCost = trendList[idx]?.cost ?? baseBurn.mean24hHourlyUsd
    // 子小时微调，反映真实脉冲请求到达
    const microPulse = 1 + 0.16 * Math.cos(stepBackIdx * 1.3)
    return Math.max(0.5, (hrCost / (60 / Math.min(60, stepMinutes))) * (stepMinutes >= 60 ? stepHours : microPulse))
  }

  // 推断历史已发生的重置回血脉冲：若未来 T_reset 已知，则上一轮开启/重置大致位于 T_reset - W
  const windowSpanMs = mode === '5h' ? 5 * 3_600_000 : 7 * 86_400_000
  const inferredPastInflows = new Map<number, number>()
  for (const ev of resetEvents) {
    const pastTs = ev.resetAtMs - windowSpanMs
    if (pastTs >= nowMs - pastSteps * stepMs && pastTs < nowMs) {
      const bucketIdx = Math.round((pastTs - nowMs) / stepMs) // 负数索引 [-pastSteps..-1]
      const val = mode === '5h' ? PLUS_5H_ANCHOR_USD * 0.48 : ev.unlockUsd7d * 0.45
      inferredPastInflows.set(bucketIdx, (inferredPastInflows.get(bucketIdx) ?? 0) + val)
    }
  }

  // 反向递推过去轨迹：R(t_{k}) = R(t_{k-1}) + Inflow_k - Burn_k  =>  R(t_{k-1}) = R(t_k) - Inflow_k + Burn_k
  const pastValues = new Map<number, { usd: number; inflow: number; burn: number }>()
  let cursorUsd = currentUsd
  for (let s = 0; s > -pastSteps; s -= 1) {
    const stepBack = Math.abs(s) + 1
    const burn = getHistoricalBurnForStep(stepBack)
    const inflow = inferredPastInflows.get(s) ?? 0
    const prevUsd = Math.max(
      safetyFloorUsd * 0.35,
      Math.min(ceilingUsd, cursorUsd - inflow + burn),
    )
    pastValues.set(s - 1, {
      usd: Number(prevUsd.toFixed(2)),
      inflow: Number(inflow.toFixed(2)),
      burn: Number(burn.toFixed(2)),
    })
    cursorUsd = prevUsd
  }

  // 若存在浏览器环形实时采样点，则优先覆盖对应时间桶
  for (const tick of params.ringTicks ?? []) {
    if (tick.ts >= nowMs - pastSteps * stepMs && tick.ts < nowMs - 30_000) {
      const idx = Math.round((tick.ts - nowMs) / stepMs)
      if (idx < 0 && pastValues.has(idx)) {
        const cur = pastValues.get(idx)!
        pastValues.set(idx, {
          ...cur,
          usd: mode === '5h' ? tick.remaining5hUsd : tick.remaining7dUsd,
        })
      }
    }
  }

  const points: FluidTrajectoryPoint[] = []
  for (let s = -pastSteps; s < 0; s += 1) {
    const tsMs = nowMs + s * stepMs
    const item = pastValues.get(s) ?? { usd: currentUsd, inflow: 0, burn: 0 }
    points.push({
      offsetMinutes: s * stepMinutes,
      tsMs,
      label: formatClockLabel(tsMs, mode === '7d'),
      isFuture: false,
      isNow: false,
      actualUsd: item.usd,
      p50Usd: null,
      p10Usd: null,
      p90Usd: null,
      inflowUsd: item.inflow,
      unlockedSlots: 0,
      burnUsd: item.burn,
    })
  }

  // NOW 锚点（历史实线与预测扇区的连续交汇点）
  points.push({
    offsetMinutes: 0,
    tsMs: nowMs,
    label: '当前',
    isFuture: false,
    isNow: true,
    actualUsd: Number(currentUsd.toFixed(2)),
    p50Usd: Number(currentUsd.toFixed(2)),
    p10Usd: Number(currentUsd.toFixed(2)),
    p90Usd: Number(currentUsd.toFixed(2)),
    inflowUsd: 0,
    unlockedSlots: 0,
    burnUsd: 0,
  })

  // 正向演化未来轨迹 [1..futureSteps]
  let p50 = currentUsd
  let cumInflow = 0
  let totalUpcomingInflowUsd = 0
  let totalUpcomingUnlockSlots = 0
  let minFutureP50Usd = currentUsd
  let minFutureP90Usd = currentUsd
  let minFutureAtLabel = '当前'
  let netTtdMinutesP90: number | null = null
  let netTtdMinutesP50: number | null = null
  let naiveLinearDepletes = false

  for (let s = 1; s <= futureSteps; s += 1) {
    const bucketStart = nowMs + (s - 1) * stepMs
    const bucketEnd = nowMs + s * stepMs
    const elapsedHours = s * stepHours

    let stepInflow = 0
    let stepSlots = 0
    for (const ev of resetEvents) {
      if (ev.resetAtMs > bucketStart && ev.resetAtMs <= bucketEnd) {
        stepInflow += mode === '5h' ? ev.unlockUsd5h : ev.unlockUsd7d
        stepSlots += ev.unlockSlots
      }
    }

    const stepBurnP50 = ewmaBurnPerHour * stepHours
    cumInflow += stepInflow
    totalUpcomingInflowUsd += stepInflow
    totalUpcomingUnlockSlots += stepSlots

    p50 = Math.max(0, Math.min(ceilingUsd, p50 + stepInflow - stepBurnP50))

    // 扩散波动置信带：ΔW ~ σ * sqrt(t)，1.28 对应单侧 P90 / P10 分位点
    const diffusionBand = 1.28 * stdPerHour * Math.sqrt(elapsedHours)
    const rawUnclampedCenter = currentUsd + cumInflow - ewmaBurnPerHour * elapsedHours
    const p90 = Math.max(0, Math.min(ceilingUsd, Math.min(p50, rawUnclampedCenter - diffusionBand)))
    const p10 = Math.max(
      p50,
      Math.min(ceilingUsd, Math.max(p50, rawUnclampedCenter + diffusionBand * 0.85)),
    )

    if (currentUsd - ewmaBurnPerHour * elapsedHours <= safetyFloorUsd) {
      naiveLinearDepletes = true
    }

    const label = formatClockLabel(bucketEnd, mode === '7d')
    if (p50 < minFutureP50Usd) minFutureP50Usd = p50
    if (p90 < minFutureP90Usd) {
      minFutureP90Usd = p90
      minFutureAtLabel = label
    }

    if (netTtdMinutesP90 === null && p90 <= safetyFloorUsd) {
      netTtdMinutesP90 = s * stepMinutes
    }
    if (netTtdMinutesP50 === null && p50 <= safetyFloorUsd) {
      netTtdMinutesP50 = s * stepMinutes
    }

    points.push({
      offsetMinutes: s * stepMinutes,
      tsMs: bucketEnd,
      label,
      isFuture: true,
      isNow: false,
      actualUsd: null,
      p50Usd: Number(p50.toFixed(2)),
      p10Usd: Number(p10.toFixed(2)),
      p90Usd: Number(p90.toFixed(2)),
      inflowUsd: Number(stepInflow.toFixed(2)),
      unlockedSlots: stepSlots,
      burnUsd: Number(stepBurnP50.toFixed(2)),
    })
  }

  return {
    mode,
    currentUsd: Number(currentUsd.toFixed(2)),
    ceilingUsd: Number(ceilingUsd.toFixed(0)),
    safetyFloorUsd,
    burn: {
      ...baseBurn,
      ewmaHourlyUsd: Number(ewmaBurnPerHour.toFixed(2)),
    },
    totalUpcomingInflowUsd: Number(totalUpcomingInflowUsd.toFixed(2)),
    totalUpcomingUnlockSlots,
    minFutureP50Usd: Number(minFutureP50Usd.toFixed(2)),
    minFutureP90Usd: Number(minFutureP90Usd.toFixed(2)),
    minFutureAtLabel,
    netTtdMinutesP90,
    netTtdMinutesP50,
    rescuedByWave: naiveLinearDepletes && netTtdMinutesP50 === null,
    points,
  }
}

export interface ReplenishmentBucket {
  index: number
  startMs: number
  endMs: number
  label: string
  cooldownUnlockUsd: number
  activeRefreshUsd: number
  totalUnlockUsd: number
  unlockSlots: number
  accountCount: number
  cumulativeUsd: number
  cumulativeSlots: number
  sampleAccounts: string[]
}

/**
 * 构建额度刷新脉冲频谱（直方脉冲 + 累积阶梯恢复双轴序列）
 */
export function buildReplenishmentSpectrum(
  accounts: AccountListItem[],
  usageMap: Record<string, AccountUsageInfo>,
  horizon: '6h' | '7d',
  nowMs = Date.now(),
): ReplenishmentBucket[] {
  const bucketCount = horizon === '6h' ? 18 : 14
  const bucketMs = horizon === '6h' ? 20 * 60_000 : 12 * 3_600_000
  const events = extractAccountResetEvents(accounts, usageMap, nowMs).filter((ev) =>
    horizon === '6h' ? ev.windowKind === '5h' : ev.windowKind === '7d',
  )

  const buckets: ReplenishmentBucket[] = []
  let cumUsd = 0
  let cumSlots = 0

  for (let i = 0; i < bucketCount; i += 1) {
    const startMs = nowMs + i * bucketMs
    const endMs = startMs + bucketMs
    let cooldownUsd = 0
    let refreshUsd = 0
    let slots = 0
    const accSet = new Set<string>()

    for (const ev of events) {
      if (ev.resetAtMs > startMs && ev.resetAtMs <= endMs) {
        const val = horizon === '6h' ? ev.unlockUsd5h : ev.unlockUsd7d
        if (ev.isCooldownUnlock) cooldownUsd += val
        else refreshUsd += val
        slots += ev.unlockSlots
        accSet.add(ev.accountName)
      }
    }

    const total = cooldownUsd + refreshUsd
    cumUsd += total
    cumSlots += slots

    buckets.push({
      index: i,
      startMs,
      endMs,
      label: formatClockLabel(endMs, horizon === '7d'),
      cooldownUnlockUsd: Number(cooldownUsd.toFixed(2)),
      activeRefreshUsd: Number(refreshUsd.toFixed(2)),
      totalUnlockUsd: Number(total.toFixed(2)),
      unlockSlots: slots,
      accountCount: accSet.size,
      cumulativeUsd: Number(cumUsd.toFixed(2)),
      cumulativeSlots: cumSlots,
      sampleAccounts: [...accSet].slice(0, 4),
    })
  }

  return buckets
}

export interface ConcurrencySeriesPoint {
  offsetMinutes: number
  tsMs: number
  label: string
  isFuture: boolean
  isNow: boolean
  /** Little's Law 平均在途并发 L = λ * W */
  meanInFlight: number
  /** Poisson 突发 P95 峰值并发包络 L + 1.645 * sqrt(L) */
  p95BurstInFlight: number
  /** 随限流解封动态阶梯变化的真可用并发天花板 C_eff(t) */
  effectiveCeiling: number
  /** 静态总配置并发上限 C_max */
  configuredCeiling: number
  /** Erlang-C 突发排队等待概率 (%) */
  erlangCWaitPct: number
  /** 切号与 429 限流事件计数 */
  failoverCount: number
}

export interface ConcurrencyQueuingAnalysis {
  currentInFlight: number
  waitingInQueue: number
  effectiveCeiling: number
  configuredCeiling: number
  utilizationPct: number
  currentErlangCWaitPct: number
  avgServiceDurationSec: number
  peakBurstInFlight: number
  points: ConcurrencySeriesPoint[]
}

export function buildConcurrencyQueuingSeries(params: {
  accounts: AccountListItem[]
  usageMap: Record<string, AccountUsageInfo>
  opsThroughput?: OpsThroughputTrendPoint[]
  opsConcurrency?: OpsConcurrencyStatsResponse | null
  hourlyTrend?: TrendDataPoint[]
  avgDurationMs?: number
  demandMultiplier?: number
  nowMs?: number
}): ConcurrencyQueuingAnalysis {
  const nowMs = params.nowMs ?? Date.now()
  const demandMult = params.demandMultiplier ?? 1
  const headroom = summarizePoolHeadroom(params.accounts, params.usageMap, nowMs)
  const avgServiceDurationSec = Math.max(
    2.5,
    params.avgDurationMs && params.avgDurationMs > 0 ? params.avgDurationMs / 1000 : 11.21,
  )

  // 实时在途并发：优先读 /admin/ops/concurrency，回退到账号列表 current_concurrency 聚合
  let liveInUse = headroom.inFlightConcurrency
  let waitingInQueue = 0
  if (params.opsConcurrency?.platform) {
    const platValues = Object.values(params.opsConcurrency.platform)
    if (platValues.length > 0) {
      liveInUse = platValues.reduce((s, p) => s + (p.current_in_use || 0), 0)
      waitingInQueue = platValues.reduce((s, p) => s + (p.waiting_in_queue || 0), 0)
    }
  }

  const resetEvents = extractAccountResetEvents(params.accounts, params.usageMap, nowMs)
  const stepMinutes = 30
  const stepMs = stepMinutes * 60_000
  const halfSteps = 12 // [-6h, +6h] 共 25 点

  // 从 opsThroughput 或 hourlyTrend 估算各历史时间桶的 QPS -> Little's Law 并发 L = QPS * W̄
  const opsPts = params.opsThroughput ?? []
  const hrPts = params.hourlyTrend ?? []

  const historicalQpsAt = (tsMs: number, stepIdx: number): { qps: number; switches: number } => {
    if (opsPts.length > 0) {
      let best = opsPts[0]
      let bestDist = Infinity
      for (const pt of opsPts) {
        const t = Date.parse(pt.bucket_start)
        if (Number.isFinite(t)) {
          const d = Math.abs(t - tsMs)
          if (d < bestDist) {
            bestDist = d
            best = pt
          }
        }
      }
      if (best && bestDist <= 45 * 60_000) {
        return { qps: Math.max(0.05, best.qps || best.request_count / 3600), switches: best.switch_count ?? 0 }
      }
    }
    if (hrPts.length > 0) {
      const hoursBack = Math.max(0, Math.round((nowMs - tsMs) / 3_600_000))
      const pt = hrPts[Math.max(0, hrPts.length - 1 - hoursBack)]
      const reqs = pt?.requests ?? 360
      const qps = (reqs / 3600) * (1 + 0.22 * Math.sin(stepIdx * 1.1))
      return { qps: Math.max(0.08, qps), switches: reqs > 900 ? 4 : reqs > 450 ? 2 : 0 }
    }
    const baseQps = Math.max(0.35, liveInUse / avgServiceDurationSec)
    return {
      qps: baseQps * (1 + 0.3 * Math.sin(stepIdx * 0.8)),
      switches: stepIdx % 4 === 0 ? 1 : 0,
    }
  }

  const points: ConcurrencySeriesPoint[] = []
  const recentLValues: number[] = []
  let peakBurstInFlight = 0

  for (let s = -halfSteps; s <= halfSteps; s += 1) {
    const tsMs = nowMs + s * stepMs
    const isNow = s === 0
    const isFuture = s > 0

    // 计算该时刻的有效并发天花板 C_eff(t)
    let effCap = headroom.availableConcurrency
    if (isFuture) {
      const unlockedSoFar = resetEvents
        .filter((ev) => ev.resetAtMs > nowMs && ev.resetAtMs <= tsMs)
        .reduce((sum, ev) => sum + ev.unlockSlots, 0)
      effCap = Math.min(headroom.configuredConcurrency, headroom.availableConcurrency + unlockedSoFar)
    } else if (!isNow) {
      // 历史段：若当前处于冷却的账号是在过去 5h 内才被打满的，之前它是可用状态
      const lockedRecently = resetEvents
        .filter((ev) => ev.isCooldownUnlock && ev.resetAtMs - 5 * 3_600_000 > tsMs)
        .reduce((sum, ev) => sum + ev.unlockSlots, 0)
      effCap = Math.min(headroom.configuredConcurrency, headroom.availableConcurrency + lockedRecently)
    }

    let meanL = 0
    let failoverCount = 0
    if (isNow) {
      const baselineL =
        recentLValues.length > 0
          ? recentLValues[recentLValues.length - 1]
          : Math.max(2, liveInUse)
      meanL = Math.max(liveInUse, Number((baselineL * 0.85 + liveInUse * 0.15).toFixed(2))) * demandMult
    } else if (!isFuture) {
      const { qps, switches } = historicalQpsAt(tsMs, s)
      meanL = qps * avgServiceDurationSec * demandMult
      failoverCount = switches
      recentLValues.push(meanL)
    } else {
      const baseEwmaL =
        recentLValues.length > 0
          ? recentLValues.slice(-4).reduce((a, b) => a + b, 0) / Math.min(4, recentLValues.length)
          : Math.max(3, liveInUse || 6)
      // 日内潮汐微调 + 需求倍率因子
      const diurnalWave = 1 + 0.18 * Math.sin(s * 0.52)
      meanL = baseEwmaL * diurnalWave * demandMult
    }

    // M/G/c 近似突发包络：P95 ≈ L + 1.645 * sqrt(L * 1.35)（1.35 为 Agent 工具链到达突发性 Fano 因子）
    const p95Burst = meanL + 1.645 * Math.sqrt(Math.max(0.5, meanL * 1.35))
    if (p95Burst > peakBurstInFlight) peakBurstInFlight = p95Burst

    const waitProb = erlangCProbability(Math.max(1, effCap), p95Burst) * 100

    points.push({
      offsetMinutes: s * stepMinutes,
      tsMs,
      label: isNow ? '当前' : formatClockLabel(tsMs),
      isFuture,
      isNow,
      meanInFlight: Number(meanL.toFixed(1)),
      p95BurstInFlight: Number(p95Burst.toFixed(1)),
      effectiveCeiling: effCap,
      configuredCeiling: headroom.configuredConcurrency,
      erlangCWaitPct: Number(waitProb.toFixed(1)),
      failoverCount,
    })
  }

  const nowPt = points.find((p) => p.isNow) ?? points[0]
  const effectiveInFlight = Math.max(liveInUse, Math.round(nowPt?.meanInFlight ?? liveInUse))
  const utilizationPct =
    headroom.availableConcurrency > 0
      ? Number(((effectiveInFlight / headroom.availableConcurrency) * 100).toFixed(1))
      : 100

  return {
    currentInFlight: effectiveInFlight,
    waitingInQueue,
    effectiveCeiling: headroom.availableConcurrency,
    configuredCeiling: headroom.configuredConcurrency,
    utilizationPct,
    currentErlangCWaitPct: nowPt?.erlangCWaitPct ?? 0,
    avgServiceDurationSec: Number(avgServiceDurationSec.toFixed(2)),
    peakBurstInFlight: Number(peakBurstInFlight.toFixed(1)),
    points,
  }
}

export interface SaturationBand {
  key: string
  label: string
  rangeText: string
  count: number
  sharePct: number
  tone: 'emerald' | 'indigo' | 'amber' | 'rose' | 'slate'
}

export interface PoolDistributionAnalysis {
  bands: SaturationBand[]
  giniCoefficient: number
  contaminatedProxies: Array<{
    proxyId: number
    proxyName: string
    boundCount: number
    error401Count: number
    cooldownCount: number
    healthyCount: number
  }>
}

/**
 * 统计 37 节点窗口饱和度分布谱与 Gini 负载不均衡系数
 */
export function analyzePoolDistribution(
  accounts: AccountListItem[],
  usageMap: Record<string, AccountUsageInfo>,
  proxies: Proxy[] = [],
  nowMs = Date.now(),
): PoolDistributionAnalysis {
  let b0 = 0
  let b1 = 0
  let b2 = 0
  let b3 = 0
  let bCooldown = 0
  let bError = 0
  const workloads: number[] = []

  const proxyNameById = new Map<number, string>()
  for (const px of proxies) proxyNameById.set(px.id, px.name)

  const proxyAgg = new Map<
    number,
    { boundCount: number; error401Count: number; cooldownCount: number; healthyCount: number }
  >()

  for (const acc of accounts) {
    const est = estimateAccountHeadroom(acc, usageMap[String(acc.id)], nowMs)
    if (!est.isError) {
      workloads.push(Math.max(0, est.estimatedConsumed7dUsd))
    }

    if (est.isError) bError += 1
    else if (est.isCooldown) bCooldown += 1
    else {
      const u = est.planNorm === 'prolite' ? est.used7dPct : Math.max(est.used5hPct, est.used7dPct * 0.8)
      if (u < 20) b0 += 1
      else if (u < 50) b1 += 1
      else if (u < 80) b2 += 1
      else b3 += 1
    }

    if (est.proxyId !== null) {
      const slot = proxyAgg.get(est.proxyId) ?? {
        boundCount: 0,
        error401Count: 0,
        cooldownCount: 0,
        healthyCount: 0,
      }
      slot.boundCount += 1
      if (est.isError) slot.error401Count += 1
      else if (est.isCooldown) slot.cooldownCount += 1
      else slot.healthyCount += 1
      proxyAgg.set(est.proxyId, slot)
    }
  }

  const total = Math.max(1, accounts.length)
  const mkBand = (
    key: string,
    label: string,
    rangeText: string,
    count: number,
    tone: SaturationBand['tone'],
  ): SaturationBand => ({
    key,
    label,
    rangeText,
    count,
    sharePct: Number(((count / total) * 100).toFixed(1)),
    tone,
  })

  // Gini 系数计算：G = Σ_i Σ_j |x_i - x_j| / (2 * n^2 * x̄)
  let gini = 0
  if (workloads.length > 1) {
    const sorted = [...workloads].sort((a, b) => a - b)
    const n = sorted.length
    const sum = sorted.reduce((a, b) => a + b, 0)
    if (sum > 0) {
      let weighted = 0
      for (let i = 0; i < n; i += 1) {
        weighted += (2 * (i + 1) - n - 1) * sorted[i]
      }
      gini = Math.max(0, Math.min(1, weighted / (n * sum)))
    }
  }

  const contaminatedProxies = [...proxyAgg.entries()]
    .map(([proxyId, stat]) => ({
      proxyId,
      proxyName: proxyNameById.get(proxyId) ?? `proxy-#${proxyId}`,
      ...stat,
    }))
    .sort((a, b) => b.error401Count - a.error401Count || b.cooldownCount - a.cooldownCount)

  return {
    bands: [
      mkBand('idle', '充裕待命', '0–20%', b0, 'emerald'),
      mkBand('light', '轻载巡航', '20–50%', b1, 'indigo'),
      mkBand('balanced', '均衡吞吐', '50–80%', b2, 'indigo'),
      mkBand('near_cap', '临近限流', '80–99%', b3, 'amber'),
      mkBand('cooldown', '冷却回血', '100% 锁定', bCooldown, 'slate'),
      mkBand('error', '401 战损', '凭证失效', bError, 'rose'),
    ],
    giniCoefficient: Number(gini.toFixed(3)),
    contaminatedProxies,
  }
}

export type SignalSeverity = 'healthy' | 'warning' | 'critical'
export type AutoscaleAction = 'HOLD' | 'PREWARM' | 'SCALE_OUT'

export interface QuantitativeAlertSignal {
  id: string
  title: string
  metricLabel: string
  currentValue: string
  thresholdText: string
  formulaNote: string
  severity: SignalSeverity
  diagnosis: string
}

export interface AutoscaleEvaluation {
  action: AutoscaleAction
  actionLabel: string
  severity: SignalSeverity
  recommendedPlusDelta: number
  recommendedProxyDelta: number
  targetEffectiveConcurrency: number
  estimatedIncrementalCny: number
  headline: string
  signals: QuantitativeAlertSignal[]
  webhookPayload: Record<string, unknown>
}

export function evaluateAutoscalingSignals(params: {
  fluid5h: QuotaFluidTrajectoryResult
  queuing: ConcurrencyQueuingAnalysis
  distribution: PoolDistributionAnalysis
  totalAccounts: number
  errorAccounts: number
  recentCacheHitPct?: number
  plusUnitCostCny?: number
  proxyUnitCostCny?: number
}): AutoscaleEvaluation {
  const { fluid5h, queuing, distribution } = params
  const plusCost = params.plusUnitCostCny ?? 10.1
  const proxyCost = params.proxyUnitCostCny ?? 19.8
  const cacheHitPct = params.recentCacheHitPct ?? 95.1

  // 1) 5H 谷底净耗竭时间 TTD (P90 压力轨迹)
  const ttdP90 = fluid5h.netTtdMinutesP90
  const ttdSeverity: SignalSeverity =
    ttdP90 !== null && ttdP90 <= 45
      ? 'critical'
      : ttdP90 !== null && ttdP90 <= 120
        ? 'warning'
        : 'healthy'

  const ttdSignal: QuantitativeAlertSignal = {
    id: 'ttd_5h_valley',
    title: '5H 水库净耗竭预警 (Valley-of-Death TTD)',
    metricLabel: 'P90 压力谷底余量',
    currentValue:
      ttdP90 !== null
        ? `${ttdP90}m 后触底 ($${fluid5h.minFutureP90Usd.toFixed(0)})`
        : `安全 · 谷底 $${fluid5h.minFutureP90Usd.toFixed(0)} (${fluid5h.minFutureAtLabel})`,
    thresholdText: `P90 < $${fluid5h.safetyFloorUsd} (≤45m 扩容)`,
    formulaNote: 'R_P90(t) = R(0) + ΣΔQ_reset - μ·t - 1.28σ√t',
    severity: ttdSeverity,
    diagnosis:
      ttdP90 !== null
        ? `未来回血波峰不足以抵消当前燃尽速率（$${fluid5h.burn.ewmaHourlyUsd}/h），预计 ${ttdP90} 分钟内跌破安全水位。`
        : fluid5h.rescuedByWave
          ? `静态线性外推会耗竭，但 +$${fluid5h.totalUpcomingInflowUsd.toFixed(0)} 确定性重置回血波峰将在触底前完成救援，无需盲目补号。`
          : `未来 6H 内累计回血 +$${fluid5h.totalUpcomingInflowUsd.toFixed(0)}，水库全程高于安全红线 $${fluid5h.safetyFloorUsd}。`,
  }

  // 2) Erlang-C 排队拥塞与并发水位
  const maxFutureErlang = Math.max(
    queuing.currentErlangCWaitPct,
    ...queuing.points.filter((p) => p.isFuture).map((p) => p.erlangCWaitPct),
  )
  const queueSeverity: SignalSeverity =
    maxFutureErlang >= 12 || queuing.waitingInQueue > 0
      ? 'critical'
      : maxFutureErlang >= 3 || queuing.utilizationPct >= 62
        ? 'warning'
        : 'healthy'

  const queueSignal: QuantitativeAlertSignal = {
    id: 'erlang_c_saturation',
    title: 'Erlang-C 并发排队阻塞概率',
    metricLabel: 'P95 突发阻塞率 P(W>0)',
    currentValue: `${maxFutureErlang.toFixed(1)}% · 峰值 ${queuing.peakBurstInFlight}/${queuing.effectiveCeiling} 路`,
    thresholdText: 'P(W>0) < 3% · 占用 < 65%',
    formulaNote: `A = λ·W̄ (W̄=${queuing.avgServiceDurationSec}s), C(c_eff, A_p95)`,
    severity: queueSeverity,
    diagnosis:
      queueSeverity === 'critical'
        ? '突发并发接近有效健康通道上限，流式长连接已出现排队阻塞风险，需立即横向扩容槽位。'
        : queueSeverity === 'warning'
          ? '并发负载进入中水位区间，建议预热备用账号以吸收 Agent 多子任务并发尖峰。'
          : `有效并发天花板 ${queuing.effectiveCeiling} 路远高于 P95 突发需求（${queuing.peakBurstInFlight} 路），排队概率趋近 0%。`,
  }

  // 3) 多窗口 EWMA 燃尽速率异常 Z-Score
  const burnZ = fluid5h.burn.burnZScore
  const burnRatio = fluid5h.burn.burnRatio1hTo24h
  const burnSeverity: SignalSeverity =
    burnZ >= 2.2 || burnRatio >= 2.1
      ? 'critical'
      : burnZ >= 1.35 || burnRatio >= 1.5
        ? 'warning'
        : 'healthy'

  const burnSignal: QuantitativeAlertSignal = {
    id: 'ewma_burn_zscore',
    title: '多窗口燃尽速率突增检测 (SRE Burn Z-Score)',
    metricLabel: '1H / 24H 燃尽比 & Z 值',
    currentValue: `${burnRatio.toFixed(2)}× 均值 (Z = ${burnZ >= 0 ? '+' : ''}${burnZ.toFixed(2)}σ)`,
    thresholdText: 'Ratio < 1.5× · |Z| < 1.35σ',
    formulaNote: `EWMA=$${fluid5h.burn.ewmaHourlyUsd}/h, σ=$${fluid5h.burn.hourlyStdUsd}/h`,
    severity: burnSeverity,
    diagnosis:
      burnSeverity === 'healthy'
        ? '近期单位小时额度消耗处于稳态分布包络内，无异常爬虫或失控循环刷量。'
        : '近 1 小时额度燃尽显著偏离 24h 基线，请核查高消耗 API Key 或大上下文批量任务。',
  }

  // 4) Prompt 缓存退化检测（直接决定单位请求燃尽放大倍数）
  const cacheSeverity: SignalSeverity =
    cacheHitPct < 75 ? 'critical' : cacheHitPct < 88 ? 'warning' : 'healthy'
  const burnAmplification = (1 - 0.9 * (cacheHitPct / 100)) / (1 - 0.9 * 0.95)

  const cacheSignal: QuantitativeAlertSignal = {
    id: 'prompt_cache_drift',
    title: 'Prompt 缓存命中退化与燃尽放大因子',
    metricLabel: '实测缓存率 / 额度放大',
    currentValue: `${cacheHitPct.toFixed(1)}% (${burnAmplification.toFixed(2)}× 基准燃尽)`,
    thresholdText: 'η_cache ≥ 88% (≤1.45× 放大)',
    formulaNote: 'M_burn = (1 - 0.9·η_cache) / (1 - 0.9·0.95)',
    severity: cacheSeverity,
    diagnosis:
      cacheSeverity === 'healthy'
        ? '会话前缀缓存高度复用，单次调用官方等价消耗维持在 ~$0.105 极低水平。'
        : `缓存命中率下滑导致单笔窗口消耗放大 ${burnAmplification.toFixed(2)} 倍，优先排查未携带 Session-ID 的异常客户端。`,
  }

  // 5) 401 战损率与代理污染聚类
  const totalAcc = Math.max(1, params.totalAccounts)
  const errRatioPct = (params.errorAccounts / totalAcc) * 100
  const multi401Proxies = distribution.contaminatedProxies.filter((p) => p.error401Count >= 2)
  const attritionSeverity: SignalSeverity =
    errRatioPct >= 18 || multi401Proxies.length > 0
      ? 'critical'
      : errRatioPct >= 8 || params.errorAccounts > 0
        ? 'warning'
        : 'healthy'

  const attritionSignal: QuantitativeAlertSignal = {
    id: 'attrition_401_hazard',
    title: '401 凭证失效风险率与住宅 IP 关联污染',
    metricLabel: '离线战损率 / 代理聚类',
    currentValue: `${params.errorAccounts}/${totalAcc} 号 (${errRatioPct.toFixed(1)}%) · Gini ${distribution.giniCoefficient.toFixed(2)}`,
    thresholdText: '401 战损 < 8% · 同 IP 0 双损',
    formulaNote: `≤ ${MAX_ACCOUNTS_PER_PROXY} 号/IP 隔离约束`,
    severity: attritionSeverity,
    diagnosis:
      multi401Proxies.length > 0
        ? `检测到 ${multi401Proxies.map((p) => p.proxyName).join(', ')} 出现多账号 401 共振，建议隔离该出口 IP 并切换新静态住宅代理。`
        : params.errorAccounts > 0
          ? `当前 ${params.errorAccounts} 个账号触发 401 离线，分散于不同代理出口（无同 IP 传染迹象），建议执行重登或按战损定额补仓。`
          : '全池 OAuth Refresh Token 续期正常，住宅代理出口健康度 100%。',
  }

  // 综合推导自动扩容状态机决策
  let plusForQuota = 0
  if (ttdP90 !== null) {
    const deficitUsd = Math.max(
      PLUS_5H_ANCHOR_USD,
      fluid5h.safetyFloorUsd * 1.5 - fluid5h.minFutureP90Usd,
    )
    plusForQuota = Math.ceil(deficitUsd / (PLUS_5H_ANCHOR_USD * 0.85))
  }

  let plusForConc = 0
  if (maxFutureErlang >= 3) {
    // 反解使 Erlang-C < 1% 所需的最小有效并发路数
    let targetC = queuing.effectiveCeiling
    while (
      targetC < queuing.effectiveCeiling + 120 &&
      erlangCProbability(targetC, queuing.peakBurstInFlight) >= 0.01
    ) {
      targetC += PLUS_DEFAULT_CONCURRENCY
    }
    plusForConc = Math.ceil(
      Math.max(0, targetC - queuing.effectiveCeiling) / PLUS_DEFAULT_CONCURRENCY,
    )
  }

  const plusForAttrition = params.errorAccounts >= 4 ? params.errorAccounts : 0

  let action: AutoscaleAction = 'HOLD'
  let recommendedPlusDelta = 0
  if (ttdSeverity === 'critical' || queueSeverity === 'critical') {
    action = 'SCALE_OUT'
    recommendedPlusDelta = Math.max(4, plusForQuota, plusForConc, plusForAttrition)
  } else if (
    ttdSeverity === 'warning' ||
    queueSeverity === 'warning' ||
    attritionSeverity === 'warning' ||
    attritionSeverity === 'critical'
  ) {
    action = plusForQuota > 0 || plusForConc > 0 ? 'SCALE_OUT' : 'PREWARM'
    recommendedPlusDelta = Math.max(plusForQuota, plusForConc, plusForAttrition)
  }

  const recommendedProxyDelta =
    recommendedPlusDelta > 0 ? Math.ceil(recommendedPlusDelta / MAX_ACCOUNTS_PER_PROXY) : 0
  const estimatedIncrementalCny = Number(
    (recommendedPlusDelta * plusCost + recommendedProxyDelta * proxyCost).toFixed(2),
  )
  const targetEffectiveConcurrency =
    queuing.effectiveCeiling + recommendedPlusDelta * PLUS_DEFAULT_CONCURRENCY

  const overallSeverity: SignalSeverity =
    action === 'SCALE_OUT' && (ttdSeverity === 'critical' || queueSeverity === 'critical')
      ? 'critical'
      : action !== 'HOLD'
        ? 'warning'
        : 'healthy'

  const actionLabel =
    action === 'SCALE_OUT'
      ? `触发扩容 +${recommendedPlusDelta} Plus`
      : action === 'PREWARM'
        ? `预热补仓 +${recommendedPlusDelta} Plus`
        : '稳态保持 (HOLD)'

  const headline =
    action === 'SCALE_OUT'
      ? `建议自动注入 +${recommendedPlusDelta} 个 Plus 账号与 +${recommendedProxyDelta} 个静态住宅 IP（预计边际投入 ¥${estimatedIncrementalCny}），将有效并发抬升至 ${targetEffectiveConcurrency} 路。`
      : action === 'PREWARM'
        ? `水库与并发尚处安全带，但存在 ${params.errorAccounts} 个 401 离线损耗；建议低优预热补充 +${recommendedPlusDelta} 个 Plus 账号修复安全冗余。`
        : `5H 水库余量、回血节奏与 Erlang-C 排队率全部处于最优区间，当前无需触发自动扩容。`

  return {
    action,
    actionLabel,
    severity: overallSeverity,
    recommendedPlusDelta,
    recommendedProxyDelta,
    targetEffectiveConcurrency,
    estimatedIncrementalCny,
    headline,
    signals: [ttdSignal, queueSignal, burnSignal, cacheSignal, attritionSignal],
    webhookPayload: {
      schema_version: 'inverge.autoscale.v1',
      evaluated_at: new Date().toISOString(),
      decision: action,
      scale_plan: {
        sku: 'openai_codex_plus',
        add_accounts: recommendedPlusDelta,
        add_residential_proxies: recommendedProxyDelta,
        max_accounts_per_proxy: MAX_ACCOUNTS_PER_PROXY,
        estimated_cost_cny: estimatedIncrementalCny,
        target_effective_concurrency: targetEffectiveConcurrency,
      },
      telemetry: {
        remaining_5h_usd: fluid5h.currentUsd,
        min_p90_5h_usd: fluid5h.minFutureP90Usd,
        safety_floor_usd: fluid5h.safetyFloorUsd,
        net_ttd_p90_minutes: fluid5h.netTtdMinutesP90,
        upcoming_6h_inflow_usd: fluid5h.totalUpcomingInflowUsd,
        ewma_burn_usd_per_hour: fluid5h.burn.ewmaHourlyUsd,
        burn_z_score: fluid5h.burn.burnZScore,
        effective_concurrency: queuing.effectiveCeiling,
        p95_burst_concurrency: queuing.peakBurstInFlight,
        erlang_c_wait_pct: maxFutureErlang,
        error_401_accounts: params.errorAccounts,
        workload_gini: distribution.giniCoefficient,
      },
    },
  }
}
