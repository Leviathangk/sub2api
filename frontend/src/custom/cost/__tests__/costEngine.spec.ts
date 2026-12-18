import { describe, expect, it } from 'vitest'
import type { AccountListItem } from '@/types'
import {
  COST_ANALYTICS_PATH,
  MAX_ACCOUNTS_PER_PROXY,
  createDefaultCostLedger,
  estimateAccountHeadroom,
  evaluateLedgerWithTelemetry,
  simulatePodSizing,
} from '@/custom/shared/costEngine'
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
      totalBilledUsd: 844.84,
    })
    expect(report.totalCashCny).toBeCloseTo(1272.41, 2)
    expect(report.cashUnitCnyPerUsd).toBeCloseTo(0.452, 2)
    expect(report.cashPaybackMultiple).toBeGreaterThan(4.4)
    expect(report.accruedUnitCnyPerUsd).toBeLessThan(report.cashUnitCnyPerUsd)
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
    expect(sim.grossMarginPct).toBeGreaterThan(85)
  })
})
