import { describe, expect, it } from 'vitest'
import type { AccountListItem, AccountUsageInfo, TrendDataPoint } from '@/types'
import {
  analyzePoolDistribution,
  buildConcurrencyQueuingSeries,
  buildQuotaFluidTrajectory,
  buildReplenishmentSpectrum,
  erlangCProbability,
  evaluateAutoscalingSignals,
} from '../poolDynamics'
import {
  buildBreakEvenTrajectory,
  buildProfitabilityPhaseMatrix,
  buildToBVariableSensitivity,
  buildTornadoSensitivity,
  buildUnitCostWaterfall,
  createDefaultToBScenario,
  simulateToBPaybackScenario,
} from '../costEconomics'
import {
  DEFAULT_FX_CNY_PER_USD,
  createDefaultCostLedger,
  evaluateLedgerWithTelemetry,
} from '../costEngine'
import { buildCacheBurnCouplingSeries } from '../efficiencyAnalytics'

const NOW = Date.parse('2026-12-18T00:00:00Z')

function mockPlusAccount(id: number, overrides: Partial<AccountListItem> = {}): AccountListItem {
  return {
    id,
    name: `plus-${id}`,
    platform: 'openai',
    type: 'oauth',
    status: 'active',
    schedulable: true,
    concurrency: 3,
    current_concurrency: 0,
    priority: 50,
    rate_multiplier: 1,
    proxy_id: ((id - 1) % 4) + 1,
    created_at: '2026-12-15T11:27:00Z',
    updated_at: '2026-12-17T23:55:00Z',
    credentials: { plan_type: 'plus' },
    extra: {},
    ...overrides,
  } as unknown as AccountListItem
}

describe('模型配额号池流体动力学与排队论引擎 (poolDynamics)', () => {
  it('Erlang-C 公式满足排队论边界与单调性且高维无数值溢出', () => {
    expect(erlangCProbability(10, 0)).toBe(0)
    expect(erlangCProbability(10, 12)).toBe(1)
    // M/M/1 特例：C(1, ρ) = ρ
    expect(erlangCProbability(1, 0.5)).toBeCloseTo(0.5, 5)

    const pLow = erlangCProbability(30, 12)
    const pHigh = erlangCProbability(30, 26)
    expect(pLow).toBeGreaterThanOrEqual(0)
    expect(pHigh).toBeGreaterThan(pLow)

    // 大规模槽位 c = 240 无 NaN / Infinity
    const pLarge = erlangCProbability(240, 225)
    expect(Number.isFinite(pLarge)).toBe(true)
    expect(pLarge).toBeGreaterThan(0.1)
    expect(pLarge).toBeLessThanOrEqual(1)
  })

  it('水库动力学精确计入未来窗口重置恢复脉冲并在高压情景下触发 SCALE_OUT', () => {
    const accounts: AccountListItem[] = [
      mockPlusAccount(1, { rate_limit_reset_at: new Date(NOW + 40 * 60_000).toISOString() }),
      mockPlusAccount(2),
      mockPlusAccount(3),
      mockPlusAccount(4, { status: 'error', schedulable: false }),
    ]
    const usageMap: Record<string, AccountUsageInfo> = {
      '1': {
        updated_at: null,
        five_hour: {
          utilization: 100,
          resets_at: new Date(NOW + 40 * 60_000).toISOString(),
          remaining_seconds: 2400,
        },
        seven_day: {
          utilization: 20,
          resets_at: new Date(NOW + 4 * 86_400_000).toISOString(),
          remaining_seconds: 345600,
        },
        seven_day_sonnet: null,
      },
      '2': {
        updated_at: null,
        five_hour: {
          utilization: 50,
          resets_at: new Date(NOW + 90 * 60_000).toISOString(),
          remaining_seconds: 5400,
        },
        seven_day: {
          utilization: 15,
          resets_at: new Date(NOW + 5 * 86_400_000).toISOString(),
          remaining_seconds: 432000,
        },
        seven_day_sonnet: null,
      },
    }
    const hourlyTrend: TrendDataPoint[] = Array.from({ length: 12 }, (_, i) => ({
      date: `2026-12-17 ${String(i + 12).padStart(2, '0')}:00`,
      requests: 120,
      input_tokens: 500_000,
      output_tokens: 20_000,
      cache_creation_tokens: 0,
      cache_read_tokens: 9_500_000,
      total_tokens: 10_020_000,
      cost: 12,
      actual_cost: 3.6,
    }))

    const spectrum = buildReplenishmentSpectrum(accounts, usageMap, '6h', NOW)
    const totalUnlock = spectrum.reduce((s, b) => s + b.totalUnlockUsd, 0)
    // 1号解封 +$18，2号重置恢复 +$9 => 合计 +$27
    expect(totalUnlock).toBeCloseTo(27, 1)

    const stressFluid = buildQuotaFluidTrajectory({
      mode: '5h',
      accounts,
      usageMap,
      hourlyTrend,
      burnMultiplier: 4.5,
      nowMs: NOW,
    })
    expect(stressFluid.netTtdMinutesP90).not.toBeNull()

    const queuing = buildConcurrencyQueuingSeries({
      accounts,
      usageMap,
      hourlyTrend,
      demandMultiplier: 4.5,
      nowMs: NOW,
    })
    const dist = analyzePoolDistribution(accounts, usageMap, [], NOW)
    const decision = evaluateAutoscalingSignals({
      fluid5h: stressFluid,
      queuing,
      distribution: dist,
      totalAccounts: accounts.length,
      errorAccounts: 1,
    })

    expect(decision.action).toBe('SCALE_OUT')
    expect(decision.recommendedPlusDelta).toBeGreaterThanOrEqual(4)
    expect(decision.recommendedProxyDelta).toBe(Math.ceil(decision.recommendedPlusDelta / 4))
  })
})

describe('单元经济学、盈亏拐点与缓存负相关耦合 (costEconomics & efficiencyAnalytics)', () => {
  it('计算阶梯投入盈亏平衡时刻、成本瀑布桥接与二维相图破发边界', () => {
    const ledger = createDefaultCostLedger()
    const report = evaluateLedgerWithTelemetry(ledger, {
      totalOfficialUsd: 2816.15,
      totalBilledCny: 844.84,
    })
    const be = buildBreakEvenTrajectory({
      ledger,
      report,
      sellMultiplier: 0.3,
    })

    expect(be.currentRevenueCny).toBe(844.84)
    expect(be.currentNetCashProfitCny).toBe(-427.57)
    expect(be.breakEvenOfficialUsd).toBeCloseTo(1272.41 / 0.3, 2)
    expect(be.breakEvenHoursCash).not.toBeNull()
    expect(be.breakEvenHoursCash!).toBeGreaterThan(report.runtimeHours)
    expect(be.breakEvenIsProjected).toBe(true)

    const wf = buildUnitCostWaterfall({ report, mode: 'accrued', sellMultiplier: 0.3 })
    expect(wf).toHaveLength(7)
    expect(wf[6].endCny).toBe(0.3)
    expect(wf[5].endCny).toBeCloseTo(report.accruedUnitCnyPerUsd, 2)

    const simInput = {
      seats: 50,
      dailyReqsPerSeat: 180,
      cacheHitPct: 95,
      longContextPct: 10,
      attritionPct: 12,
      sellMultiplier: 0.3,
      plusUnitCostCny: 10.1,
      proxyUnitCostCny: 19.8,
      serverMonthlyCny: 117,
      fxCnyPerUsd: DEFAULT_FX_CNY_PER_USD,
    }
    const tornado = buildTornadoSensitivity(simInput)
    expect(tornado[0].swingCny).toBeGreaterThanOrEqual(tornado[1].swingCny)

    const phase = buildProfitabilityPhaseMatrix(simInput, 'seat_monthly')
    // 低缓存 (55%) + 低席位月费 (¥199) 应落入亏损破发区或临界区，高缓存 + 高单价落入 prime 区
    expect(phase.cells[0][5].zone).toBe('prime')
    expect(phase.breakEvenFrontier[5].breakEvenPrice).toBeGreaterThan(
      phase.breakEvenFrontier[0].breakEvenPrice,
    )
  })

  it('缓存命中率与单笔燃尽成本呈显著 Pearson 负相关', () => {
    const pts: TrendDataPoint[] = [
      {
        date: '2026-12-16 12:00',
        requests: 464,
        input_tokens: 40_106_788,
        output_tokens: 155_706,
        cache_creation_tokens: 0,
        cache_read_tokens: 11_611_530,
        total_tokens: 51_874_024,
        cost: 331.42,
        actual_cost: 99.43,
      },
      {
        date: '2026-12-17 11:00',
        requests: 1551,
        input_tokens: 9_775_104,
        output_tokens: 457_465,
        cache_creation_tokens: 0,
        cache_read_tokens: 190_725_443,
        total_tokens: 200_958_012,
        cost: 162.53,
        actual_cost: 48.76,
      },
      {
        date: '2026-12-17 17:00',
        requests: 387,
        input_tokens: 2_797_834,
        output_tokens: 75_833,
        cache_creation_tokens: 0,
        cache_read_tokens: 114_954_595,
        total_tokens: 117_828_262,
        cost: 32.85,
        actual_cost: 9.86,
      },
    ]
    const res = buildCacheBurnCouplingSeries(pts)
    expect(res.pearsonCorrelation).toBeLessThan(-0.85)
    expect(res.anomalyBucketsCount).toBe(1)
  })

  it('ToB 线下签约推演引擎：无平台实收假设下，调节缓存率与报价实时改变回本天数与预期月盈利', () => {
    const baseCfg = createDefaultToBScenario()
    const simHealthy = simulateToBPaybackScenario({
      config: baseCfg,
      recordedCashCny: 1272.41,
    })
    expect(simHealthy.paybackDays).not.toBeNull()
    expect(simHealthy.paybackDays!).toBeLessThan(15)
    expect(simHealthy.steadyMonthlyProfitCny).toBeGreaterThan(3000)

    // 当客户端缓存率暴跌至 55% 且席位包月报价压低至 ¥45/人 时，需大量增配号源导致回本周期拉长甚至亏损
    const simBadCacheLowPrice = simulateToBPaybackScenario({
      config: { ...baseCfg, cacheHitPct: 55, seatMonthlyPriceCny: 45 },
      recordedCashCny: 1272.41,
    })
    expect(simBadCacheLowPrice.requiredPlusAccounts).toBeGreaterThan(simHealthy.requiredPlusAccounts * 2)
    expect(simBadCacheLowPrice.steadyMonthlyProfitCny).toBeLessThan(0)
    expect(simBadCacheLowPrice.paybackDays).toBeNull()

    const sens = buildToBVariableSensitivity({
      config: baseCfg,
      recordedCashCny: 1272.41,
    })
    expect(sens).toHaveLength(6)
    expect(sens[0].swingCny).toBeGreaterThanOrEqual(sens[1].swingCny)
  })
})
