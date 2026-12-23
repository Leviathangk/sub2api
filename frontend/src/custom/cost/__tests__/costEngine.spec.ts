import { describe, expect, it } from 'vitest'
import type { AccountListItem } from '@/types'
import {
  COST_ANALYTICS_PATH,
  MAX_ACCOUNTS_PER_PROXY,
  createDefaultCostLedger,
  estimateAccountHeadroom,
  composeCostLedgerItemName,
  evaluateLedgerWithTelemetry,
  getLedgerItemUnitPriceCny,
  normalizeCostLedgerBaseName,
  simulatePodSizing,
} from '@/custom/shared/costEngine'
import {
  OFFICIAL_CODING_PLANS,
  evaluateOfficialCodingPlans,
  getCodingPlanBenchmarkRate,
} from '@/custom/shared/codingPlanBenchmarks'
import { buildCohortEfficiencyFrontier } from '@/custom/shared/costEconomics'
import { costAnalyticsRoute } from '../route'

describe('成本核算与扩容沙盘引擎', () => {
  it('路由仅允许管理员访问', () => {
    expect(costAnalyticsRoute.path).toBe(COST_ANALYTICS_PATH)
    expect(costAnalyticsRoute.meta?.requiresAuth).toBe(true)
    expect(costAnalyticsRoute.meta?.requiresAdmin).toBe(true)
  })

  it('默认采购台账合计精确等于 ¥1,272.41', () => {
    const ledger = createDefaultCostLedger()
    const sum = ledger.items.reduce((acc, i) => acc + i.amountCny, 0)
    expect(sum).toBeCloseTo(1272.41, 2)
  })

  it('双口径核算同时返回权责与现金沉没单刀成本及回本倍数', () => {
    const ledger = createDefaultCostLedger()
    const report = evaluateLedgerWithTelemetry(ledger, {
      totalOfficialUsd: 2816.15,
      totalBilledCny: 844.84,
    })
    expect(report.totalCashCny).toBeCloseTo(1272.41, 2)
    expect(report.cashUnitCnyPerUsd).toBeCloseTo(0.452, 2)
    expect(report.totalBilledCny).toBe(844.84)
    expect(report.cashPaybackMultiple).toBe(0.66)
    const otherFx = evaluateLedgerWithTelemetry({ ...ledger, fxCnyPerUsd: 9 }, {
      totalOfficialUsd: 2816.15, totalBilledCny: 844.84,
    })
    expect(otherFx.cashPaybackMultiple).toBe(report.cashPaybackMultiple)
    expect(otherFx.accruedGrossMarginPct).toBe(report.accruedGrossMarginPct)
    expect(report.accruedUnitCnyPerUsd).toBeLessThan(report.cashUnitCnyPerUsd)
  })

  it('名称与数量分开存储，前端组合展示', () => {
    expect(normalizeCostLedgerBaseName('Plus 试用订阅号 × 11')).toBe('Plus 试用订阅号')
    expect(normalizeCostLedgerBaseName('Plus')).toBe('Plus')
    expect(composeCostLedgerItemName({ name: 'Plus', quantity: 10 })).toBe('Plus × 10')
    expect(composeCostLedgerItemName({ name: 'Plus 试用订阅号 × 11', quantity: 11 })).toBe(
      'Plus 试用订阅号 × 11',
    )
  })

  it('未绑定账号的批次不伪造存活率、单号产出和单位成本', () => {
    const report = evaluateLedgerWithTelemetry(createDefaultCostLedger(), {
      totalOfficialUsd: 100,
      totalBilledCny: 30,
    })
    const cohorts = buildCohortEfficiencyFrontier(report)
    expect(cohorts).toHaveLength(4)
    expect(cohorts[0].boundCount).toBe(0)
    expect(cohorts[0].survivalRatePct).toBeNull()
    expect(cohorts[0].producedUsdPerAccount).toBeNull()
    expect(cohorts[0].realizedUnitCostCnyPerUsd).toBeNull()
    expect(cohorts[0].roleTag).toContain('未绑定')
  })

  it('同一账号多笔采购/续费时产出只归属最新采购项', () => {
    const account = {
      id: 38,
      name: 'plus-38',
      status: 'active',
      schedulable: true,
      concurrency: 3,
      credentials: { plan_type: 'plus' },
      extra: { codex_7d_used_percent: 50 },
    } as unknown as AccountListItem

    const report = evaluateLedgerWithTelemetry(
      {
        fxCnyPerUsd: 6.735,
        runtimeHoursOverride: null,
        items: [
          {
            id: '1',
            dbId: 1,
            category: 'account',
            name: '首次采购',
            detail: '',
            amountCny: 10,
            quantity: 1,
            cycleDays: 30,
            purchasedAt: '2026-11-01T00:00:00Z',
            planType: 'plus',
            accountIds: [38],
          },
          {
            id: '2',
            dbId: 2,
            category: 'account',
            name: '续费',
            detail: '',
            amountCny: 20,
            quantity: 1,
            cycleDays: 30,
            purchasedAt: '2026-12-20T00:00:00Z',
            planType: 'plus',
            accountIds: [38],
          },
        ],
      },
      {
        totalOfficialUsd: 100,
        totalBilledCny: 40,
        accounts: [account],
      },
    )

    const oldRow = report.rows.find((r) => r.item.id === '1')!
    const renewalRow = report.rows.find((r) => r.item.id === '2')!
    expect(oldRow.estimatedProducedUsd).toBe(0)
    expect(renewalRow.estimatedProducedUsd).toBeCloseTo(100, 2)
    expect(renewalRow.roiMultiple).toBe(2)
    expect(oldRow.matchedTotal).toBe(1)
    expect(renewalRow.matchedTotal).toBe(1)
    expect(getLedgerItemUnitPriceCny(renewalRow.item)).toBe(20)
  })

  it('Plus 与 Pro 5x 账号余量按实测美金锚点折算', () => {
    const plusAcc = {
      id: 23,
      name: 'plus-23',
      status: 'active',
      schedulable: true,
      concurrency: 3,
      credentials: { plan_type: 'plus' },
      extra: { codex_5h_used_percent: 50, codex_7d_used_percent: 25 },
    } as unknown as AccountListItem

    const est = estimateAccountHeadroom(plusAcc)
    expect(est.healthy).toBe(true)
    expect(est.availableConcurrency).toBe(3)
    expect(est.remaining5hUsd).toBeCloseTo(9.0, 2)
    expect(est.remaining7dUsd).toBeCloseTo(83.88, 2)
  })

  it('扩容沙盘严格满足每住宅 IP 不超过 4 个账号的风控红线', () => {
    const sim = simulatePodSizing({
      seats: 50,
      dailyReqsPerSeat: 180,
      cacheHitPct: 95,
      longContextPct: 10,
      attritionPct: 12,
      sellMultiplier: 0.3,
      plusUnitCostCny: 10.1,
      proxyUnitCostCny: 19.8,
      serverMonthlyCny: 117,
      fxCnyPerUsd: 6.735,
    })
    expect(sim.recommendedPlusAccounts).toBeGreaterThan(0)
    expect(
      sim.recommendedPlusAccounts / sim.recommendedResidentialIps,
    ).toBeLessThanOrEqual(MAX_ACCOUNTS_PER_PROXY)
    expect(sim.monthlyRevenueCny).toBeCloseTo(sim.monthlyOfficialUsd * 0.3, 1)
    expect(sim.grossMarginPct).toBeCloseTo(100 * (1 - sim.totalMonthlyCostCny / sim.monthlyRevenueCny), 1)
    expect(sim.breakevenMultiplier).toBeCloseTo(sim.totalMonthlyCostCny / sim.monthlyOfficialUsd, 4)
  })

  it('完整覆盖 OpenAI 官方全系 7 档 Coding Plan 并计算订阅等效倍率与单位成本', () => {
    expect(OFFICIAL_CODING_PLANS.map((p) => p.key)).toEqual([
      'go',
      'plus',
      'business_std',
      'pro_100',
      'business_prem',
      'pro_200',
      'pro_500',
    ])

    // 轻度 ($150/月) 强度下，Plus ($20) 配额充足且不撞限流；Go ($8) 标记无 CLI/IDE 权限
    const lightEvaluated = evaluateOfficialCodingPlans({
      monthlyWorkloadUsd: 150,
      fxCnyPerUsd: 6.735,
    })
    const goLight = lightEvaluated.find((e) => e.spec.key === 'go')!
    const plusLight = lightEvaluated.find((e) => e.spec.key === 'plus')!
    expect(goLight.isQuotaCapped).toBe(true)
    expect(plusLight.isQuotaCapped).toBe(false)
    expect(plusLight.effectiveRate).toBeCloseTo(20 / 150, 3)

    // 极重度 ($2,400/月) 强度下，Plus 单号超月上限，Pro 100 ($100) 无 5h 限流且单号周池可覆盖
    const heavyEvaluated = evaluateOfficialCodingPlans({
      monthlyWorkloadUsd: 2400,
      fxCnyPerUsd: 6.735,
    })
    const plusHeavy = heavyEvaluated.find((e) => e.spec.key === 'plus')!
    const pro100Heavy = heavyEvaluated.find((e) => e.spec.key === 'pro_100')!
    expect(plusHeavy.isQuotaCapped).toBe(true)
    expect(pro100Heavy.isQuotaCapped).toBe(false)
    expect(pro100Heavy.effectiveRate).toBeCloseTo(100 / 2400, 3)

    const autoBench = getCodingPlanBenchmarkRate('auto_best', 2400, 6.735)
    expect(autoBench.label).toContain('Pro 100 ($100)')
    expect(autoBench.effectiveRate).toBeCloseTo(100 / 2400, 3)
  })
})
