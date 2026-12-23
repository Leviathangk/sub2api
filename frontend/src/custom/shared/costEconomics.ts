/**
 * 单元经济学（Unit Economics）、阶梯资本开支盈亏平衡轨迹（J-Curve）、瀑布归因、龙卷风弹性与二维毛利相图引擎
 */

import type { AccountListItem, TrendDataPoint } from '@/types'
import {
  BASE_COST_PER_REQ_AT_95_CACHE_USD,
  DEFAULT_FX_CNY_PER_USD,
  DEFAULT_SELL_MULTIPLIER,
  MAX_ACCOUNTS_PER_PROXY,
  PLUS_7D_ANCHOR_USD,
  composeCostLedgerItemName,
  getLedgerItemAccountIds,
  type CostAccountingMode,
  type CostLedgerStoreData,
  type EvaluatedLedgerReport,
  type PodSimulationInput,
  simulatePodSizing,
} from './costEngine'

export interface BreakEvenTrajectoryPoint {
  index: number
  elapsedHours: number
  label: string
  isForecast: boolean
  isNow: boolean
  /** 阶梯累计现金投入 CapEx (¥) */
  cumulativeCashCostCny: number
  /** 连续权责发生累计摊销成本 OpEx (¥) */
  cumulativeAccruedCostCny: number
  /** 累计实扣营收 (¥) */
  cumulativeRevenueCny: number
  /** 乐观/悲观营收预测带 (仅 isForecast 段有差值) */
  revenueUpperCny: number
  revenueLowerCny: number
  /** 现金口径累计净利 = 累计营收 - 累计现金投入 (¥) */
  netCashProfitCny: number
  /** 累计官方等价吞吐 ($) */
  cumulativeOfficialUsd: number
}

export interface CostStepMarker {
  elapsedHours: number
  label: string
  deltaCny: number
  totalAfterCny: number
}

export interface BreakEvenAnalysis {
  sellMultiplier: number
  fxCnyPerUsd: number
  totalCashCostCny: number
  currentRevenueCny: number
  currentNetCashProfitCny: number
  currentNetAccruedProfitCny: number
  /** 达成全额现金回本所需的官方等价美金阈值 $^* */
  breakEvenOfficialUsd: number
  /** 实测（或外推）达成全额现金回本的小时数 t^* */
  breakEvenHoursCash: number | null
  breakEvenIsProjected: boolean
  /** 日均营收流速 (¥/天) */
  dailyRevenueRunRateCny: number
  /** 日均权责摊销成本流速 (¥/天) */
  dailyAccruedCostRunRateCny: number
  /** 预计 30 天累计净毛利 (¥) */
  projected30dNetProfitCny: number
  costSteps: CostStepMarker[]
  points: BreakEvenTrajectoryPoint[]
}

function parseTs(raw: string | null | undefined): number | null {
  if (!raw) return null
  const normalized = raw.includes('T') ? raw : raw.replace(' ', 'T')
  const t = Date.parse(normalized)
  return Number.isFinite(t) ? t : null
}

/**
 * 构建投入成本阶梯 vs 累计实扣营收与动态盈亏拐点曲线（含过去实测轨迹 + 未来 7 天外推带）
 */
export function buildBreakEvenTrajectory(params: {
  ledger: CostLedgerStoreData
  report: EvaluatedLedgerReport
  hourlyTrend?: TrendDataPoint[]
  accounts?: AccountListItem[]
  sellMultiplier?: number
}): BreakEvenAnalysis {
  const fx = params.ledger.fxCnyPerUsd || DEFAULT_FX_CNY_PER_USD
  const mult = params.sellMultiplier ?? DEFAULT_SELL_MULTIPLIER
  const totalCash = params.report.totalCashCny
  const runtimeHours = Math.max(12, params.report.runtimeHours || 59)

  // 1) 识别各采购批次的投入时刻（相对 T0 的小时偏移），真实还原阶梯式扩仓投入曲线
  const accountsById = new Map<number, AccountListItem>()
  let earliestAccMs = Infinity
  for (const acc of params.accounts ?? []) {
    accountsById.set(acc.id, acc)
    const ms = parseTs(acc.created_at)
    if (ms !== null && ms < earliestAccMs) earliestAccMs = ms
  }

  const rawSteps: Array<{ hour: number; name: string; amountCny: number }> = []
  for (const item of params.ledger.items) {
    let offsetHour = 0
    const purchasedMs = item.purchasedAt ? parseTs(item.purchasedAt) : null
    const itemAccountIds = getLedgerItemAccountIds(item)
    if (purchasedMs !== null && Number.isFinite(earliestAccMs)) {
      offsetHour = Math.max(
        0,
        Math.min(runtimeHours - 1, (purchasedMs - earliestAccMs) / 3_600_000),
      )
    } else if (
      item.category === 'account' &&
      itemAccountIds.length > 0 &&
      Number.isFinite(earliestAccMs)
    ) {
      const firstBatchAcc = accountsById.get(itemAccountIds[0])
      const ms = parseTs(firstBatchAcc?.created_at)
      if (ms !== null) {
        offsetHour = Math.max(0, Math.min(runtimeHours - 1, (ms - earliestAccMs) / 3_600_000))
      }
    } else if (item.category === 'account' && item.id.includes('pro5x')) {
      offsetHour = Math.min(runtimeHours * 0.2, 11.3)
    } else if (
      item.category === 'account' &&
      (item.id.includes('bulk') || item.id.includes('single'))
    ) {
      offsetHour = Math.min(runtimeHours * 0.44, 25.7)
    }
    rawSteps.push({
      hour: Number(offsetHour.toFixed(1)),
      name: composeCostLedgerItemName(item),
      amountCny: item.amountCny,
    })
  }

  // 合并相近小时（≤2h）的采购动作为同一阶梯事件
  rawSteps.sort((a, b) => a.hour - b.hour)
  const costSteps: CostStepMarker[] = []
  let runningStepTotal = 0
  for (const st of rawSteps) {
    runningStepTotal += st.amountCny
    const prev = costSteps[costSteps.length - 1]
    if (prev && Math.abs(st.hour - prev.elapsedHours) <= 2.0) {
      prev.deltaCny = Number((prev.deltaCny + st.amountCny).toFixed(2))
      prev.totalAfterCny = Number(runningStepTotal.toFixed(2))
      if (!prev.label.includes('等')) prev.label = `${prev.label} 等`
    } else {
      costSteps.push({
        elapsedHours: st.hour,
        label: st.name,
        deltaCny: Number(st.amountCny.toFixed(2)),
        totalAfterCny: Number(runningStepTotal.toFixed(2)),
      })
    }
  }

  const cashCostAtHour = (h: number): number => {
    let sum = 0
    for (const st of rawSteps) {
      if (st.hour <= h + 1e-6) sum += st.amountCny
    }
    return Number(Math.max(rawSteps[0]?.amountCny ?? 0, sum).toFixed(2))
  }

  // 每小时权责发生摊销速率 (¥/h)
  const hourlyAccruedRateCny = params.ledger.items.reduce((acc, item) => {
    const cycleH = Math.max(24, (item.cycleDays || 30) * 24)
    return acc + item.amountCny / cycleH
  }, 0)

  // 2) 构建历史实测序列（采样 16 个等距时间节点 [0 .. runtimeHours]）
  const trend = params.hourlyTrend ?? []
  const histNodes = 16
  const totalOfficialActual = Math.max(0, params.report.totalOfficialUsd)

  // 若 trend 自带可解析时间戳，则按真实发生时刻对齐到 [0, runtimeHours]，避免截断序列扭曲前期爬坡
  const timedTrend = trend
    .map((p) => ({ ts: parseTs(p.date), cost: Math.max(0, p.cost || 0) }))
    .filter((p): p is { ts: number; cost: number } => p.ts !== null)
    .sort((a, b) => a.ts - b.ts)

  const originMs = Number.isFinite(earliestAccMs)
    ? earliestAccMs
    : timedTrend.length > 0
      ? timedTrend[0].ts
      : null

  const rawWeights: number[] = []
  for (let i = 0; i <= histNodes; i += 1) {
    if (i === 0) {
      rawWeights.push(0)
      continue
    }
    const h = (i / histNodes) * runtimeHours
    if (originMs !== null && timedTrend.length >= 6 && timedTrend[0].ts <= originMs + 8 * 3_600_000) {
      const cutoffMs = originMs + h * 3_600_000
      const partial = timedTrend
        .filter((pt) => pt.ts <= cutoffMs)
        .reduce((s, pt) => s + pt.cost, 0)
      rawWeights.push(partial)
    } else if (trend.length >= 4) {
      const upto = Math.max(1, Math.round((i / histNodes) * trend.length))
      const partial = trend.slice(0, upto).reduce((s, p) => s + Math.max(0, p.cost || 0), 0)
      rawWeights.push(partial)
    } else {
      const ratio = i / histNodes
      rawWeights.push(Math.pow(ratio, 1.32))
    }
  }
  const maxWeight = rawWeights[rawWeights.length - 1] || 1

  const points: BreakEvenTrajectoryPoint[] = []
  for (let i = 0; i <= histNodes; i += 1) {
    const h = Number(((i / histNodes) * runtimeHours).toFixed(1))
    const cumOfficial = Number(((rawWeights[i] / maxWeight) * totalOfficialActual).toFixed(2))
    const cumRev = Number((cumOfficial * mult * fx).toFixed(2))
    const cashCapEx = i === histNodes ? totalCash : cashCostAtHour(h)
    const accrued = Number(
      Math.min(
        params.report.accruedCostCny,
        (i / histNodes) * params.report.accruedCostCny * 0.65 + h * hourlyAccruedRateCny * 0.35,
      ).toFixed(2),
    )
    const isNow = i === histNodes
    points.push({
      index: points.length,
      elapsedHours: h,
      label: isNow ? `当前 (${Math.round(h)}h)` : `T+${Math.round(h)}h`,
      isForecast: false,
      isNow,
      cumulativeCashCostCny: cashCapEx,
      cumulativeAccruedCostCny: isNow ? params.report.accruedCostCny : accrued,
      cumulativeRevenueCny: cumRev,
      revenueUpperCny: cumRev,
      revenueLowerCny: cumRev,
      netCashProfitCny: Number((cumRev - cashCapEx).toFixed(2)),
      cumulativeOfficialUsd: cumOfficial,
    })
  }

  // 3) 外推未来 48 小时（+2d，8 个 6h 步长）营收置信带，兼顾前期阶梯回本细节与短期趋势外推清晰度
  const hourlyOfficialRate = totalOfficialActual / runtimeHours
  const hourlyRevRateCny = hourlyOfficialRate * mult * fx
  const forecastHorizonHours = 48
  const forecastSteps = 8

  for (let k = 1; k <= forecastSteps; k += 1) {
    const dtH = (k / forecastSteps) * forecastHorizonHours
    const h = Number((runtimeHours + dtH).toFixed(1))
    const projOfficial = totalOfficialActual + hourlyOfficialRate * dtH
    const projRev = Number((projOfficial * mult * fx).toFixed(2))
    const spread = hourlyRevRateCny * Math.sqrt(dtH) * 1.9
    const projAccrued = Number(
      (params.report.accruedCostCny + hourlyAccruedRateCny * dtH).toFixed(2),
    )
    const dayLabel = `+${Math.round(dtH)}h`

    points.push({
      index: points.length,
      elapsedHours: h,
      label: dayLabel,
      isForecast: true,
      isNow: false,
      cumulativeCashCostCny: totalCash,
      cumulativeAccruedCostCny: projAccrued,
      cumulativeRevenueCny: projRev,
      revenueUpperCny: Number((projRev + spread).toFixed(2)),
      revenueLowerCny: Number(Math.max(totalOfficialActual * mult * fx, projRev - spread).toFixed(2)),
      netCashProfitCny: Number((projRev - totalCash).toFixed(2)),
      cumulativeOfficialUsd: Number(projOfficial.toFixed(2)),
    })
  }

  // 4) 精确线性插值求最终持续站在总现金成本之上的盈亏平衡时刻 t^*
  let breakEvenHoursCash: number | null = null
  let breakEvenIsProjected = false

  // 找到最后一个 netCashProfitCny < 0 的点，在其与后一点之间求零点（反映最终全量扩仓后的永久回本点）
  let lastNegativeIdx = -1
  for (let i = 0; i < points.length; i += 1) {
    if (points[i].netCashProfitCny < 0) lastNegativeIdx = i
  }

  if (lastNegativeIdx >= 0 && lastNegativeIdx + 1 < points.length) {
    const p0 = points[lastNegativeIdx]
    const p1 = points[lastNegativeIdx + 1]
    const dy = p1.netCashProfitCny - p0.netCashProfitCny
    const frac = dy > 1e-6 ? Math.max(0, Math.min(1, -p0.netCashProfitCny / dy)) : 0
    breakEvenHoursCash = Number(
      (p0.elapsedHours + frac * (p1.elapsedHours - p0.elapsedHours)).toFixed(1),
    )
    breakEvenIsProjected = p1.isForecast && p0.netCashProfitCny < 0 && p0.elapsedHours >= runtimeHours
  } else if (lastNegativeIdx === points.length - 1 && hourlyRevRateCny > 0) {
    // 尚未在 +7d 内回本，解析外推
    const currentRev = totalOfficialActual * mult * fx
    const remainingToRecover = Math.max(0, totalCash - currentRev)
    breakEvenHoursCash = Number((runtimeHours + remainingToRecover / hourlyRevRateCny).toFixed(1))
    breakEvenIsProjected = true
  } else if (points[0] && points[0].netCashProfitCny >= 0) {
    breakEvenHoursCash = 0
  }

  const breakEvenOfficialUsd =
    mult * fx > 0 ? Number((totalCash / (mult * fx)).toFixed(2)) : 0
  const currentRevenueCny = Number((totalOfficialActual * mult * fx).toFixed(2))
  const dailyRevenueRunRateCny = Number((hourlyRevRateCny * 24).toFixed(2))
  const dailyAccruedCostRunRateCny = Number((hourlyAccruedRateCny * 24).toFixed(2))
  const monthlyFixedAndVarCostCny = Math.max(totalCash, dailyAccruedCostRunRateCny * 30)
  const projected30dNetProfitCny = Number(
    (dailyRevenueRunRateCny * 30 - monthlyFixedAndVarCostCny).toFixed(0),
  )

  return {
    sellMultiplier: mult,
    fxCnyPerUsd: fx,
    totalCashCostCny: totalCash,
    currentRevenueCny,
    currentNetCashProfitCny: Number((currentRevenueCny - totalCash).toFixed(2)),
    currentNetAccruedProfitCny: Number(
      (currentRevenueCny - params.report.accruedCostCny).toFixed(2),
    ),
    breakEvenOfficialUsd,
    breakEvenHoursCash,
    breakEvenIsProjected,
    dailyRevenueRunRateCny,
    dailyAccruedCostRunRateCny,
    projected30dNetProfitCny,
    costSteps,
    points,
  }
}

export interface WaterfallStep {
  key: string
  label: string
  sublabel: string
  kind: 'base' | 'add' | 'subtotal' | 'revenue' | 'margin'
  startCny: number
  endCny: number
  deltaCny: number
  tone: 'slate' | 'amber' | 'rose' | 'indigo' | 'emerald'
}

/**
 * 单刀（每 $1.00 官方等价模型配额）真实成本桥接瀑布图分解
 */
export function buildUnitCostWaterfall(params: {
  report: EvaluatedLedgerReport
  mode: CostAccountingMode
  sellMultiplier?: number
  errorAccounts?: number
  totalAccounts?: number
}): WaterfallStep[] {
  const { report, mode } = params
  const fx = report.fxCnyPerUsd || DEFAULT_FX_CNY_PER_USD
  const mult = params.sellMultiplier ?? DEFAULT_SELL_MULTIPLIER
  const targetUnitCost =
    mode === 'accrued' ? report.accruedUnitCnyPerUsd : report.cashUnitCnyPerUsd

  // 1) 理论 100% 满载 Plus 纯号底价：¥10.10 / ($111.84 * 30/7) ≈ ¥0.0211/$
  const theoreticalPlusFloor = Number((10.1 / (PLUS_7D_ANCHOR_USD * (30 / 7))).toFixed(3))

  // 按实际台账比例分解从理论底价 -> 实测单刀成本的四大增量因子
  const totalAcc = Math.max(1, params.totalAccounts ?? 37)
  const errAcc = Math.max(0, params.errorAccounts ?? 4)
  const attritionShare = Math.min(0.32, Math.max(0.06, errAcc / totalAcc))

  const infraRatio =
    report.totalCashCny > 0 ? report.infraCashCny / report.totalCashCny : 0.247
  const pro5xItem = report.rows.find((r) => r.item.planType === 'prolite')
  const pro5xCashRatio =
    pro5xItem && report.accountCashCny > 0
      ? (pro5xItem.item.amountCny / report.totalCashCny) * 0.55
      : 0.25

  const gap = Math.max(0.005, targetUnitCost - theoreticalPlusFloor)
  const infraDelta = Number((gap * infraRatio).toFixed(3))
  const pro5xDelta = Number((gap * pro5xCashRatio).toFixed(3))
  const attritionDelta = Number((gap * attritionShare).toFixed(3))
  const idleWindowDelta = Number(
    Math.max(0.002, gap - infraDelta - pro5xDelta - attritionDelta).toFixed(3),
  )

  const s0 = theoreticalPlusFloor
  const s1 = Number((s0 + idleWindowDelta).toFixed(3))
  const s2 = Number((s1 + pro5xDelta).toFixed(3))
  const s3 = Number((s2 + attritionDelta).toFixed(3))
  const s4 = Number((s3 + infraDelta).toFixed(3))

  const unitRevenue = Number((mult * fx).toFixed(3))
  const netMargin = Number((unitRevenue - s4).toFixed(3))

  return [
    {
      key: 'base_floor',
      label: '纯号理论底价',
      sublabel: '100%满载',
      kind: 'base',
      startCny: 0,
      endCny: s0,
      deltaCny: s0,
      tone: 'slate',
    },
    {
      key: 'window_idle',
      label: mode === 'cash' ? '未用窗口余量' : '闲时窗口空置',
      sublabel: mode === 'cash' ? '在库配额' : '夜间未满',
      kind: 'add',
      startCny: s0,
      endCny: s1,
      deltaCny: idleWindowDelta,
      tone: 'amber',
    },
    {
      key: 'pro5x_mix',
      label: 'Pro 100 储备',
      sublabel: '峰值分摊',
      kind: 'add',
      startCny: s1,
      endCny: s2,
      deltaCny: pro5xDelta,
      tone: 'amber',
    },
    {
      key: 'attrition_401',
      label: '凭证失效损耗',
      sublabel: `${errAcc}号 (401)`,
      kind: 'add',
      startCny: s2,
      endCny: s3,
      deltaCny: attritionDelta,
      tone: 'rose',
    },
    {
      key: 'infra_opex',
      label: '代理与服务器',
      sublabel: 'IP+主机',
      kind: 'add',
      startCny: s3,
      endCny: s4,
      deltaCny: infraDelta,
      tone: 'slate',
    },
    {
      key: 'realized_cost',
      label: '平台单位成本',
      sublabel: `倍率 ${(s4 / fx).toFixed(3)}x`,
      kind: 'subtotal',
      startCny: 0,
      endCny: s4,
      deltaCny: s4,
      tone: 'indigo',
    },
    {
      key: 'billed_rev',
      label: '计费金额折算',
      sublabel: `${(mult * 1).toFixed(2)}x 倍率`,
      kind: 'revenue',
      startCny: 0,
      endCny: Math.max(0.01, unitRevenue),
      deltaCny: unitRevenue,
      tone: netMargin >= 0 ? 'emerald' : 'rose',
    },
  ]
}

export interface TornadoFactorBar {
  key: string
  label: string
  lowScenarioLabel: string
  highScenarioLabel: string
  baselineProfitCny: number
  lowProfitCny: number
  highProfitCny: number
  swingCny: number
  deltaDownCny: number
  deltaUpCny: number
}

/**
 * 龙卷风单因素扰动弹性分析（评估在固定包月席位商业契约下，各运营参数波动对月净毛利的冲击幅度）
 */
export function buildTornadoSensitivity(baseInput: PodSimulationInput): TornadoFactorBar[] {
  const baseSim = simulatePodSizing(baseInput)
  // 锚定当前名义包月席位单价（固定客户合同月费，考察上游成本与客户端行为变化对毛利的真实双向冲击）
  const contractMonthlyRevenueCny = baseSim.monthlyRevenueCny
  const baseFixedContractProfit = contractMonthlyRevenueCny - baseSim.totalMonthlyCostCny

  const evalFixedContractProfit = (overrides: Partial<PodSimulationInput>): number => {
    const sim = simulatePodSizing({ ...baseInput, ...overrides })
    // 若调的是 sellMultiplier，则反映定价变动；否则固定合同总营收考察成本端冲击
    const rev =
      overrides.sellMultiplier !== undefined ? sim.monthlyRevenueCny : contractMonthlyRevenueCny
    return Number((rev - sim.totalMonthlyCostCny).toFixed(0))
  }

  const rawFactors: Array<{
    key: string
    label: string
    lowLabel: string
    highLabel: string
    lowProfit: number
    highProfit: number
  }> = [
    {
      key: 'sell_mult',
      label: '对外售价（倍率 / 包月价）',
      lowLabel: `降价到 ${Math.max(0.12, baseInput.sellMultiplier - 0.1).toFixed(2)}x`,
      highLabel: `提价到 ${(baseInput.sellMultiplier + 0.1).toFixed(2)}x`,
      lowProfit: evalFixedContractProfit({
        sellMultiplier: Math.max(0.12, baseInput.sellMultiplier - 0.1),
      }),
      highProfit: evalFixedContractProfit({
        sellMultiplier: baseInput.sellMultiplier + 0.1,
      }),
    },
    {
      key: 'cache_hit',
      label: '客户端缓存命中率',
      lowLabel: '降至 65%（高消耗）',
      highLabel: '升至 97%（高复用）',
      lowProfit: evalFixedContractProfit({ cacheHitPct: 65 }),
      highProfit: evalFixedContractProfit({ cacheHitPct: 97 }),
    },
    {
      key: 'daily_reqs',
      label: '每人每天调用次数',
      lowLabel: `${Math.round(baseInput.dailyReqsPerSeat * 1.6)} 次/天（高频猛跑）`,
      highLabel: `${Math.round(baseInput.dailyReqsPerSeat * 0.65)} 次/天（日常使用）`,
      lowProfit: evalFixedContractProfit({
        dailyReqsPerSeat: Math.round(baseInput.dailyReqsPerSeat * 1.6),
      }),
      highProfit: evalFixedContractProfit({
        dailyReqsPerSeat: Math.round(baseInput.dailyReqsPerSeat * 0.65),
      }),
    },
    {
      key: 'attrition_401',
      label: '每月账号掉线比例',
      lowLabel: '42% 频繁掉线',
      highLabel: '4% 极少掉线',
      lowProfit: evalFixedContractProfit({ attritionPct: 42 }),
      highProfit: evalFixedContractProfit({ attritionPct: 4 }),
    },
    {
      key: 'plus_price',
      label: 'Plus 号拿货单价',
      lowLabel: '涨到 ¥22/个',
      highLabel: '降到 ¥4.35/个（试用号）',
      lowProfit: evalFixedContractProfit({ plusUnitCostCny: 22.0 }),
      highProfit: evalFixedContractProfit({ plusUnitCostCny: 4.35 }),
    },
    {
      key: 'long_ctx',
      label: '超长对话 (>272K) 占比',
      lowLabel: '占 38%（双倍扣额度）',
      highLabel: '占 3%（短小精悍）',
      lowProfit: evalFixedContractProfit({ longContextPct: 38 }),
      highProfit: evalFixedContractProfit({ longContextPct: 3 }),
    },
  ]

  return rawFactors
    .map((f) => {
      const minP = Math.min(f.lowProfit, f.highProfit)
      const maxP = Math.max(f.lowProfit, f.highProfit)
      return {
        key: f.key,
        label: f.label,
        lowScenarioLabel: f.lowProfit <= f.highProfit ? f.lowLabel : f.highLabel,
        highScenarioLabel: f.lowProfit <= f.highProfit ? f.highLabel : f.lowLabel,
        baselineProfitCny: Number(baseFixedContractProfit.toFixed(0)),
        lowProfitCny: minP,
        highProfitCny: maxP,
        swingCny: Number((maxP - minP).toFixed(0)),
        deltaDownCny: Number((minP - baseFixedContractProfit).toFixed(0)),
        deltaUpCny: Number((maxP - baseFixedContractProfit).toFixed(0)),
      }
    })
    .sort((a, b) => b.swingCny - a.swingCny)
}

export type PhasePricingMode = 'seat_monthly' | 'usage_multiplier'

export interface PhaseMatrixCell {
  cacheHitPct: number
  priceKey: string
  priceValue: number
  requiredPlusAccounts: number
  monthlyCostCny: number
  monthlyRevenueCny: number
  monthlyProfitCny: number
  marginPct: number
  paybackDays: number | null
  zone: 'loss' | 'breakeven' | 'healthy' | 'prime'
}

export interface ProfitabilityPhaseMatrix {
  mode: PhasePricingMode
  cacheRows: number[]
  priceCols: Array<{ key: string; label: string; value: number }>
  cells: PhaseMatrixCell[][]
  /** 每个缓存命中率行对应的盈亏平衡临界价格（¥/席/月 或 倍率 x） */
  breakEvenFrontier: Array<{
    cacheHitPct: number
    breakEvenPrice: number
    requiredPlus: number
  }>
}

/**
 * 构建二维盈亏等高线相图矩阵（Prompt 缓存命中率 × 席位包月价 / 按量倍率）
 */
export function buildProfitabilityPhaseMatrix(
  baseInput: PodSimulationInput,
  mode: PhasePricingMode,
): ProfitabilityPhaseMatrix {
  const cacheRows = [96, 92, 86, 78, 68, 55]
  const priceCols =
    mode === 'seat_monthly'
      ? [
          { key: 's29', label: '¥29/席', value: 29 },
          { key: 's49', label: '¥49/席', value: 49 },
          { key: 's79', label: '¥79/席', value: 79 },
          { key: 's159', label: '¥159/席', value: 159 },
          { key: 's299', label: '¥299/席', value: 299 },
          { key: 's599', label: '¥599/席', value: 599 },
        ]
      : [
          { key: 'm001', label: '0.015x', value: 0.015 },
          { key: 'm003', label: '0.03x', value: 0.03 },
          { key: 'm008', label: '0.08x', value: 0.08 },
          { key: 'm015', label: '0.15x', value: 0.15 },
          { key: 'm030', label: '0.30x', value: 0.3 },
          { key: 'm045', label: '0.45x', value: 0.45 },
        ]

  const seats = Math.max(1, Math.round(baseInput.seats))
  const cells: PhaseMatrixCell[][] = []
  const breakEvenFrontier: ProfitabilityPhaseMatrix['breakEvenFrontier'] = []

  // 在按量模式下，引入实测窗口空置系数（0.48 有效售出率），真实展现低倍率叠加空置与战损后的破发边界
  const windowUtilizationFactor = 0.48

  for (const cachePct of cacheRows) {
    const sim = simulatePodSizing({ ...baseInput, cacheHitPct: cachePct })
    // 包月席位制：成本随重度无缓存消耗剧增；按量倍率制：固定预置池在空置损耗下的有效成本
    const effectiveCostCny =
      mode === 'seat_monthly'
        ? sim.totalMonthlyCostCny
        : Number((sim.totalMonthlyCostCny / windowUtilizationFactor).toFixed(2))

    const bePrice =
      mode === 'seat_monthly'
        ? Number((effectiveCostCny / seats).toFixed(0))
        : Number((effectiveCostCny / Math.max(1, sim.monthlyOfficialUsd * baseInput.fxCnyPerUsd)).toFixed(4))

    breakEvenFrontier.push({
      cacheHitPct: cachePct,
      breakEvenPrice: bePrice,
      requiredPlus: sim.recommendedPlusAccounts,
    })

    const rowCells: PhaseMatrixCell[] = priceCols.map((col) => {
      const revenueCny =
        mode === 'seat_monthly'
          ? seats * col.value
          : Number((sim.monthlyOfficialUsd * col.value * baseInput.fxCnyPerUsd).toFixed(2))

      const profitCny = Number((revenueCny - effectiveCostCny).toFixed(0))
      const marginPct =
        revenueCny > 0 ? Number(((profitCny / revenueCny) * 100).toFixed(1)) : -100

      const zone: PhaseMatrixCell['zone'] =
        profitCny < -effectiveCostCny * 0.04
          ? 'loss'
          : marginPct < 25
            ? 'breakeven'
            : marginPct < 75
              ? 'healthy'
              : 'prime'

      const dailyRev = revenueCny / 30
      const paybackDays =
        profitCny > 0 && dailyRev > 0
          ? Number((Math.max(1272.41, effectiveCostCny) / dailyRev).toFixed(1))
          : null

      return {
        cacheHitPct: cachePct,
        priceKey: col.key,
        priceValue: col.value,
        requiredPlusAccounts: sim.recommendedPlusAccounts,
        monthlyCostCny: Number(effectiveCostCny.toFixed(0)),
        monthlyRevenueCny: Number(revenueCny.toFixed(0)),
        monthlyProfitCny: profitCny,
        marginPct,
        paybackDays,
        zone,
      }
    })
    cells.push(rowCells)
  }

  return {
    mode,
    cacheRows,
    priceCols,
    cells,
    breakEvenFrontier,
  }
}

export interface CohortEfficiencyItem {
  id: string
  name: string
  planType: 'plus' | 'prolite'
  quantity: number
  boundCount: number
  aliveCount: number
  errorCount: number
  survivalRatePct: number | null
  unitAcquisitionCny: number
  producedUsdPerAccount: number | null
  realizedUnitCostCnyPerUsd: number | null
  roiMultiple: number | null
  roleTag: string
}

export function buildCohortEfficiencyFrontier(
  report: EvaluatedLedgerReport,
): CohortEfficiencyItem[] {
  return report.rows
    .filter((r) => r.item.category === 'account' && r.item.quantity > 0)
    .map((r) => {
      const qty = Math.max(1, r.item.quantity)
      const boundCount = r.matchedTotal
      const alive = r.matchedTotal > 0 ? r.aliveCount : 0
      const err = r.matchedTotal > 0 ? r.errorCount : 0
      const survival =
        r.matchedTotal > 0 ? Number(((alive / r.matchedTotal) * 100).toFixed(1)) : null
      const unitAcq = Number((r.item.amountCny / qty).toFixed(2))
      const yieldPerAcc =
        r.estimatedProducedUsd > 0 ? Number((r.estimatedProducedUsd / qty).toFixed(2)) : null
      const unitCost = r.unitCashCnyPerUsd
      const roi = r.roiMultiple
      const planType: 'plus' | 'prolite' = r.item.planType === 'prolite' ? 'prolite' : 'plus'

      const roleTag =
        boundCount === 0
          ? '未绑定线上账号，绑定后显示真实存活率与产出'
          : planType === 'prolite'
            ? 'Pro 100 储备号（无 5 小时窗口上限，适合承载突发高并发）'
            : unitAcq < 6
              ? '低成本批次（单位成本低，约 18% 凭证失效率）'
              : '主力标准批次（在线稳定性高，适合常规补充）'

      return {
        id: r.item.id,
        name: composeCostLedgerItemName(r.item),
        planType,
        quantity: qty,
        boundCount,
        aliveCount: alive,
        errorCount: err,
        survivalRatePct: survival,
        unitAcquisitionCny: unitAcq,
        producedUsdPerAccount: yieldPerAcc,
        realizedUnitCostCnyPerUsd: unitCost,
        roiMultiple: roi,
        roleTag,
      }
    })
}

export { BASE_COST_PER_REQ_AT_95_CACHE_USD, MAX_ACCOUNTS_PER_PROXY }

// ==================== ToB 线下签约 · 变量驱动回本与预期盈利推演引擎 ====================

export type ToBContractMode = 'seat_monthly' | 'enterprise_retainer' | 'usage_discount'

export interface ToBScenarioConfig {
  contractMode: ToBContractMode
  /** 签约或服务总席位数（人） */
  seats: number
  /** 按席位包月报价（¥/人/月） */
  seatMonthlyPriceCny: number
  /** 按企业整包买断月费（¥/月） */
  retainerMonthlyCny: number
  /** 按官方等价美金线下折扣结算倍率（如 0.15 = 官方 1.5 折） */
  settlementMultiplier: number
  /** 每人每天平均请求次数 */
  dailyReqsPerSeat: number
  /** 客户端缓存命中率 (%) */
  cacheHitPct: number
  /** >272K 超长对话占比 (%) */
  longContextPct: number
  /** 每月 401 掉线需补号比例 (%) */
  attritionPct: number
  /** Plus 补号采购单价 (¥/个) */
  plusUnitCostCny: number
  /** 静态住宅代理 IP 单价 (¥/个/月) */
  proxyUnitCostCny: number
}

export const TOB_SCENARIO_STORAGE_KEY = 'inverge_tob_scenario_v1'

export function createDefaultToBScenario(): ToBScenarioConfig {
  return {
    contractMode: 'seat_monthly',
    seats: 30,
    seatMonthlyPriceCny: 199,
    retainerMonthlyCny: 6000,
    settlementMultiplier: 0.15,
    dailyReqsPerSeat: 180,
    cacheHitPct: 93,
    longContextPct: 10,
    attritionPct: 12,
    plusUnitCostCny: 10.1,
    proxyUnitCostCny: 19.8,
  }
}

export function loadToBScenarioFromStorage(): ToBScenarioConfig {
  const fallback = createDefaultToBScenario()
  if (typeof window === 'undefined') return fallback
  try {
    const raw = window.localStorage.getItem(TOB_SCENARIO_STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<ToBScenarioConfig>
    return {
      ...fallback,
      ...parsed,
    }
  } catch {
    return fallback
  }
}

export function saveToBScenarioToStorage(cfg: ToBScenarioConfig): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(TOB_SCENARIO_STORAGE_KEY, JSON.stringify(cfg))
  } catch {
    // 忽略存储限制
  }
}

export interface ToBPaybackCurvePoint {
  day: number
  label: string
  /** 首月实际现金总投入阶梯（已录成本 + 扩容差额 + 月中掉线补号） */
  cumulativeCashOutlayCny: number
  /** 稳态按日均摊运营成本线 */
  cumulativeSteadyCostCny: number
  /** 按当前签约变量推算的累计合同收入 */
  cumulativeContractRevCny: number
  /** ±20% 签约/用量波动带 */
  revUpperCny: number
  revLowerCny: number
  /** 现金净结余 */
  netCashCny: number
}

export interface ToBPaybackSimulation {
  /** 已录入真实总付现成本 (¥) */
  recordedCashCny: number
  /** 为承接该负载相比现有号池需立即增配的扩容成本 (¥) */
  incrementalExpansionCny: number
  /** 月度 401 掉线预计补号现金支出 (¥) */
  monthlyAttritionReplaceCny: number
  /** 首月需收回的全部现金总投入 (¥) */
  firstMonthCashTargetCny: number
  /** 次月起稳态每月总运营成本 (¥/月) */
  steadyMonthlyCostCny: number
  /** 建议配置总 Plus 号数与住宅 IP 数 */
  requiredPlusAccounts: number
  requiredResidentialIps: number
  deltaPlusToBuy: number
  deltaIpsToBuy: number
  /** 预计每月交付给客户的官方等价模型配额 ($) */
  monthlyOfficialUsd: number
  /** 当前方案下的预期月合同总收入 (¥/月) */
  monthlyContractRevenueCny: number
  /** 折合每 $1 官方模型配额的合同报价 (¥/$) 与等效官方折扣 (x) */
  impliedCnyPerOfficialUsd: number
  impliedOfficialMultiplier: number
  /** 首月收回全部现款后的净结余 (¥) */
  firstMonthNetCashCny: number
  /** 稳态每月预期净盈利 (¥/月) 与毛利率 (%) */
  steadyMonthlyProfitCny: number
  steadyGrossMarginPct: number
  /** 预计收回全部首月现金投入所需天数；若入不敷出则为 null */
  paybackDays: number | null
  canPaybackWithin30d: boolean
  /** 当前成本变量下的三大保本红线（零利润底价） */
  breakEvenSeatPriceCny: number
  breakEvenRetainerCny: number
  breakEvenDiscountMultiplier: number
  /** 30 天逐日回本推演轨迹 (Day 0 .. Day 30) */
  points: ToBPaybackCurvePoint[]
}

export function simulateToBPaybackScenario(params: {
  config: ToBScenarioConfig
  recordedCashCny: number
  existingHealthyPlusEquiv?: number
  existingProxyCount?: number
  serverMonthlyCny?: number
  fxCnyPerUsd?: number
}): ToBPaybackSimulation {
  const { config } = params
  const fx = params.fxCnyPerUsd || DEFAULT_FX_CNY_PER_USD
  const serverMonthlyCny = params.serverMonthlyCny ?? 117
  const recordedCashCny = Math.max(0, params.recordedCashCny)
  // 现有 36 个 Plus + 1 个 Pro 5x 约等价 42 个标准 Plus 的持续承载力，10 个住宅 IP
  const existingPlusCap = params.existingHealthyPlusEquiv ?? 40
  const existingIps = params.existingProxyCount ?? 10

  const pod = simulatePodSizing({
    seats: config.seats,
    dailyReqsPerSeat: config.dailyReqsPerSeat,
    cacheHitPct: config.cacheHitPct,
    longContextPct: config.longContextPct,
    attritionPct: config.attritionPct,
    sellMultiplier: config.settlementMultiplier,
    plusUnitCostCny: config.plusUnitCostCny,
    proxyUnitCostCny: config.proxyUnitCostCny,
    serverMonthlyCny,
    fxCnyPerUsd: fx,
  })

  // 若目标活跃承载超过现有池子，首日需立刻补齐缺口账号与代理 IP
  const deltaPlusToBuy = Math.max(0, pod.activePlusNeeded - existingPlusCap)
  const requiredIpsNow = Math.ceil((existingPlusCap + deltaPlusToBuy) / MAX_ACCOUNTS_PER_PROXY)
  const deltaIpsToBuy = Math.max(0, requiredIpsNow - existingIps)
  const incrementalExpansionCny = Number(
    (deltaPlusToBuy * config.plusUnitCostCny + deltaIpsToBuy * config.proxyUnitCostCny).toFixed(2),
  )

  // 月中因 401 掉线需陆续补仓的 Plus 账号支出
  const replacedAccountsCount = Math.max(
    0,
    pod.recommendedPlusAccounts - pod.activePlusNeeded,
  )
  const monthlyAttritionReplaceCny = Number(
    (replacedAccountsCount * config.plusUnitCostCny).toFixed(2),
  )

  const day0CashOutlay = Number((recordedCashCny + incrementalExpansionCny).toFixed(2))
  const firstMonthCashTargetCny = Number(
    (day0CashOutlay + monthlyAttritionReplaceCny).toFixed(2),
  )
  const steadyMonthlyCostCny = pod.totalMonthlyCostCny

  let monthlyContractRevenueCny = 0
  if (config.contractMode === 'seat_monthly') {
    monthlyContractRevenueCny = Number((config.seats * config.seatMonthlyPriceCny).toFixed(2))
  } else if (config.contractMode === 'enterprise_retainer') {
    monthlyContractRevenueCny = Number(config.retainerMonthlyCny.toFixed(2))
  } else {
    monthlyContractRevenueCny = Number(
      (pod.monthlyOfficialUsd * config.settlementMultiplier * fx).toFixed(2),
    )
  }

  const dailyRev = monthlyContractRevenueCny / 30
  const dailySteadyCost = steadyMonthlyCostCny / 30

  // 构建 0..30 天逐日阶梯成本（第 10 / 20 / 28 天分三次体现 401 掉线补号支出）与预期合同回款轨迹
  const points: ToBPaybackCurvePoint[] = []
  for (let d = 0; d <= 30; d += 1) {
    const attritionSteps = (d >= 10 ? 1 : 0) + (d >= 20 ? 1 : 0) + (d >= 28 ? 1 : 0)
    const cumCash = Number(
      (day0CashOutlay + (monthlyAttritionReplaceCny * attritionSteps) / 3).toFixed(2),
    )
    const cumSteady = Number((dailySteadyCost * d).toFixed(2))
    const cumRev = Number((dailyRev * d).toFixed(2))
    const spread = cumRev * 0.18

    points.push({
      day: d,
      label: d === 0 ? '第0天' : `第${d}天`,
      cumulativeCashOutlayCny: cumCash,
      cumulativeSteadyCostCny: cumSteady,
      cumulativeContractRevCny: cumRev,
      revUpperCny: Number((cumRev + spread).toFixed(2)),
      revLowerCny: Number(Math.max(0, cumRev - spread).toFixed(2)),
      netCashCny: Number((cumRev - cumCash).toFixed(2)),
    })
  }

  // 计算精确回本天数：优先在 0..30 天阶梯曲线上求最后一次转正零点，若 30 天未回本且日净现金流 > 0 则外推天数
  let paybackDays: number | null = null
  let lastNeg = -1
  for (let i = 0; i < points.length; i += 1) {
    if (points[i].netCashCny < 0) lastNeg = i
  }

  if (dailyRev <= 0) {
    paybackDays = null
  } else if (lastNeg >= 0 && lastNeg + 1 < points.length) {
    const p0 = points[lastNeg]
    const p1 = points[lastNeg + 1]
    const dy = p1.netCashCny - p0.netCashCny
    const frac = dy > 1e-6 ? Math.max(0, Math.min(1, -p0.netCashCny / dy)) : 0
    paybackDays = Number((p0.day + frac).toFixed(1))
  } else if (lastNeg === points.length - 1) {
    // 30 天尚未覆盖首月总现款：考察扣除持续月度运营成本后是否有净正现金流可继续回本
    const netDailyAfterOp = dailyRev - dailySteadyCost
    if (netDailyAfterOp > 1) {
      const deficitAt30 = Math.abs(points[30].netCashCny)
      paybackDays = Number((30 + deficitAt30 / netDailyAfterOp).toFixed(1))
    } else {
      paybackDays = null
    }
  } else {
    paybackDays = 0.5
  }

  const firstMonthNetCashCny = Number(
    (monthlyContractRevenueCny - firstMonthCashTargetCny).toFixed(0),
  )
  const steadyMonthlyProfitCny = Number(
    (monthlyContractRevenueCny - steadyMonthlyCostCny).toFixed(0),
  )
  const steadyGrossMarginPct =
    monthlyContractRevenueCny > 0
      ? Number(((steadyMonthlyProfitCny / monthlyContractRevenueCny) * 100).toFixed(1))
      : -100

  const impliedCnyPerOfficialUsd =
    pod.monthlyOfficialUsd > 0
      ? Number((monthlyContractRevenueCny / pod.monthlyOfficialUsd).toFixed(3))
      : 0
  const impliedOfficialMultiplier = Number((impliedCnyPerOfficialUsd / fx).toFixed(3))

  const seatsSafe = Math.max(1, config.seats)
  const breakEvenSeatPriceCny = Math.ceil(steadyMonthlyCostCny / seatsSafe)
  const breakEvenRetainerCny = Math.ceil(steadyMonthlyCostCny)
  const breakEvenDiscountMultiplier =
    pod.monthlyOfficialUsd * fx > 0
      ? Number((steadyMonthlyCostCny / (pod.monthlyOfficialUsd * fx)).toFixed(3))
      : 0

  return {
    recordedCashCny,
    incrementalExpansionCny,
    monthlyAttritionReplaceCny,
    firstMonthCashTargetCny,
    steadyMonthlyCostCny: Number(steadyMonthlyCostCny.toFixed(2)),
    requiredPlusAccounts: pod.recommendedPlusAccounts,
    requiredResidentialIps: pod.recommendedResidentialIps,
    deltaPlusToBuy,
    deltaIpsToBuy,
    monthlyOfficialUsd: pod.monthlyOfficialUsd,
    monthlyContractRevenueCny,
    impliedCnyPerOfficialUsd,
    impliedOfficialMultiplier,
    firstMonthNetCashCny,
    steadyMonthlyProfitCny,
    steadyGrossMarginPct,
    paybackDays,
    canPaybackWithin30d: paybackDays !== null && paybackDays <= 30,
    breakEvenSeatPriceCny,
    breakEvenRetainerCny,
    breakEvenDiscountMultiplier,
    points,
  }
}

export interface ToBSensitivityRow {
  key: string
  label: string
  badScenarioLabel: string
  goodScenarioLabel: string
  badProfitCny: number
  goodProfitCny: number
  deltaDownCny: number
  deltaUpCny: number
  swingCny: number
  badPaybackText: string
  goodPaybackText: string
}

export function buildToBVariableSensitivity(params: {
  config: ToBScenarioConfig
  recordedCashCny: number
  fxCnyPerUsd?: number
}): ToBSensitivityRow[] {
  const { config, recordedCashCny, fxCnyPerUsd } = params
  const base = simulateToBPaybackScenario({ config, recordedCashCny, fxCnyPerUsd })
  const baseProfit = base.steadyMonthlyProfitCny

  const evalOverride = (patch: Partial<ToBScenarioConfig>) =>
    simulateToBPaybackScenario({
      config: { ...config, ...patch },
      recordedCashCny,
      fxCnyPerUsd,
    })

  const fmtPb = (d: number | null) => (d === null ? '无法回本' : `${d}天回本`)

  const pricePatchLow: Partial<ToBScenarioConfig> =
    config.contractMode === 'seat_monthly'
      ? { seatMonthlyPriceCny: Math.max(29, Math.round(config.seatMonthlyPriceCny * 0.65)) }
      : config.contractMode === 'enterprise_retainer'
        ? { retainerMonthlyCny: Math.max(500, Math.round(config.retainerMonthlyCny * 0.65)) }
        : { settlementMultiplier: Number(Math.max(0.02, config.settlementMultiplier * 0.65).toFixed(2)) }

  const pricePatchHigh: Partial<ToBScenarioConfig> =
    config.contractMode === 'seat_monthly'
      ? { seatMonthlyPriceCny: Math.round(config.seatMonthlyPriceCny * 1.35) }
      : config.contractMode === 'enterprise_retainer'
        ? { retainerMonthlyCny: Math.round(config.retainerMonthlyCny * 1.35) }
        : { settlementMultiplier: Number((config.settlementMultiplier * 1.35).toFixed(2)) }

  const specs: Array<{
    key: string
    label: string
    badText: string
    goodText: string
    badSim: ToBPaybackSimulation
    goodSim: ToBPaybackSimulation
  }> = [
    {
      key: 'quote_price',
      label: 'ToB 签约报价 (±35%)',
      badText: '报价让利 -35%',
      goodText: '溢价签约 +35%',
      badSim: evalOverride(pricePatchLow),
      goodSim: evalOverride(pricePatchHigh),
    },
    {
      key: 'cache_hit',
      label: '客户缓存命中率',
      badText: '掉到 62% (费号)',
      goodText: '升到 96% (省号)',
      badSim: evalOverride({ cacheHitPct: 62 }),
      goodSim: evalOverride({ cacheHitPct: 96 }),
    },
    {
      key: 'daily_intensity',
      label: '每人每天调用频次',
      badText: `${Math.round(config.dailyReqsPerSeat * 1.7)} 次/天 (猛跑)`,
      goodText: `${Math.round(config.dailyReqsPerSeat * 0.6)} 次/天 (常规)`,
      badSim: evalOverride({ dailyReqsPerSeat: Math.round(config.dailyReqsPerSeat * 1.7) }),
      goodSim: evalOverride({ dailyReqsPerSeat: Math.round(config.dailyReqsPerSeat * 0.6) }),
    },
    {
      key: 'plus_cost',
      label: 'Plus 补号拿货单价',
      badText: '涨到 ¥22/个',
      goodText: '降到 ¥4.5/个',
      badSim: evalOverride({ plusUnitCostCny: 22 }),
      goodSim: evalOverride({ plusUnitCostCny: 4.5 }),
    },
    {
      key: 'attrition',
      label: '每月 401 掉线补号率',
      badText: '40% 频繁掉线',
      goodText: '4% 极少掉线',
      badSim: evalOverride({ attritionPct: 40 }),
      goodSim: evalOverride({ attritionPct: 4 }),
    },
    {
      key: 'long_ctx',
      label: '>272K 超长对话占比',
      badText: '占 38% (双倍扣额)',
      goodText: '占 3% (自动压缩)',
      badSim: evalOverride({ longContextPct: 38 }),
      goodSim: evalOverride({ longContextPct: 3 }),
    },
  ]

  return specs
    .map((sp) => {
      const badP = sp.badSim.steadyMonthlyProfitCny
      const goodP = sp.goodSim.steadyMonthlyProfitCny
      return {
        key: sp.key,
        label: sp.label,
        badScenarioLabel: sp.badText,
        goodScenarioLabel: sp.goodText,
        badProfitCny: badP,
        goodProfitCny: goodP,
        deltaDownCny: badP - baseProfit,
        deltaUpCny: goodP - baseProfit,
        swingCny: Math.abs(goodP - badP),
        badPaybackText: fmtPb(sp.badSim.paybackDays),
        goodPaybackText: fmtPb(sp.goodSim.paybackDays),
      }
    })
    .sort((a, b) => b.swingCny - a.swingCny)
}
