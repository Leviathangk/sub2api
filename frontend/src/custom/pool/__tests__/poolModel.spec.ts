import { describe, expect, it } from 'vitest'
import type { AccountListItem, AccountUsageInfo, AdminGroup } from '@/types'
import {
  ALL_FILTER_VALUE,
  IN_SERVICE_FILTER_VALUE,
  buildGroupFilterOptions,
  buildPlanFilterOptions,
  buildPoolGroupMap,
  buildPoolGroupStats,
  buildPoolRow,
  filterPoolRows,
  formatMultiplier,
  formatRelativeTime,
  getRowRateInfo,
  resolvePoolStatus,
  resolveUsageWindows,
  type PoolFilterState,
} from '../poolModel'

const NOW = Date.parse('2026-12-15T12:00:00Z')

function makeAccount(overrides: Record<string, unknown> = {}): AccountListItem {
  return {
    id: 1,
    name: 'codex-account',
    platform: 'openai',
    type: 'oauth',
    status: 'active',
    schedulable: true,
    concurrency: 3,
    current_concurrency: 0,
    priority: 50,
    rate_multiplier: 1,
    group_ids: [2],
    extra: {},
    credentials: { plan_type: 'plus' },
    last_used_at: null,
    ...overrides,
  } as unknown as AccountListItem
}

const codexGroup = {
  id: 2,
  name: 'Codex-Pro',
  platform: 'openai',
  rate_multiplier: 0.3,
  sort_order: 0,
} as AdminGroup

function makeUsage(overrides: Partial<AccountUsageInfo> = {}): AccountUsageInfo {
  return {
    updated_at: '2026-12-15T11:50:00Z',
    five_hour: null,
    seven_day: null,
    seven_day_sonnet: null,
    ...overrides,
  }
}

function makeFilters(overrides: Partial<PoolFilterState> = {}): PoolFilterState {
  return {
    search: '',
    planLabel: ALL_FILTER_VALUE,
    status: ALL_FILTER_VALUE,
    groupId: ALL_FILTER_VALUE,
    ...overrides,
  }
}

describe('透明号池状态映射', () => {
  it('按错误、限流、临时不可用、暂停、可用的优先级判断状态', () => {
    expect(resolvePoolStatus(makeAccount({ status: 'error' }), NOW)).toBe('error')
    expect(resolvePoolStatus(makeAccount({ status: 'inactive' }), NOW)).toBe('paused')
    expect(
      resolvePoolStatus(
        makeAccount({ rate_limit_reset_at: '2026-12-15T13:00:00Z' }),
        NOW,
      ),
    ).toBe('rate_limited')
    expect(
      resolvePoolStatus(
        makeAccount({ temp_unschedulable_until: '2026-12-15T12:30:00Z' }),
        NOW,
      ),
    ).toBe('temporarily_unavailable')
    expect(
      resolvePoolStatus(
        makeAccount({ overload_until: '2026-12-15T12:30:00Z' }),
        NOW,
      ),
    ).toBe('temporarily_unavailable')
    expect(resolvePoolStatus(makeAccount({ schedulable: false }), NOW)).toBe('paused')
    expect(
      resolvePoolStatus(
        makeAccount({ rate_limit_reset_at: '2026-12-15T11:00:00Z' }),
        NOW,
      ),
    ).toBe('active')
  })
})

describe('透明号池行数据', () => {
  it('解析账号邮箱、套餐标签、分组倍率、并发与用量', () => {
    const groups = buildPoolGroupMap([codexGroup])
    const row = buildPoolRow(
      makeAccount({
        id: 12,
        name: 'codex-boy',
        concurrency: 20,
        current_concurrency: 4,
        group_ids: [2],
        credentials: { plan_type: 'prolite' },
        extra: {
          email_address: 'boy@example.com',
          codex_5h_used_percent: 12,
          codex_7d_used_percent: 34,
          codex_5h_reset_at: '2026-12-15T15:00:00Z',
        },
      }),
      groups,
    )

    expect(row.displayName).toBe('boy@example.com')
    expect(row.secondaryLabel).toContain('codex-boy')
    expect(row.planLabel).toBe('Pro 100')
    expect(row.groups.map((group) => group.name)).toEqual(['Codex-Pro'])
    expect(row.concurrency).toEqual({ current: 4, max: 20, percent: 20 })
    expect(row.fiveHour.utilization).toBe(12)
    expect(row.sevenDay.utilization).toBe(34)
    expect(getRowRateInfo(row).text).toBe('0.3x')
  })

  it('批量用量接口有数据时覆盖 extra 快照', () => {
    const account = makeAccount({
      extra: { codex_5h_used_percent: 5, codex_7d_used_percent: 6 },
    })
    const windows = resolveUsageWindows(
      account,
      makeUsage({
        five_hour: {
          utilization: 55,
          resets_at: '2026-12-15T15:00:00Z',
          remaining_seconds: 3600,
        },
        seven_day: {
          utilization: 77,
          resets_at: '2026-12-20T00:00:00Z',
          remaining_seconds: 86400,
        },
      }),
    )

    expect(windows.fiveHour.utilization).toBe(55)
    expect(windows.sevenDay.utilization).toBe(77)
  })

  it('用量接口缺失时回落到 extra 快照并保留重置时间', () => {
    const windows = resolveUsageWindows(
      makeAccount({
        extra: {
          codex_5h_used_percent: 21,
          codex_5h_reset_at: '2026-12-15T15:00:00Z',
        },
      }),
      null,
    )
    expect(windows.fiveHour).toEqual({
      utilization: 21,
      utilizationUnknown: false,
      resetsAt: '2026-12-15T15:00:00Z',
    })
    expect(windows.sevenDay.utilization).toBeNull()
    expect(windows.sevenDay.utilizationUnknown).toBe(true)
  })
})

describe('透明号池筛选与统计', () => {
  const groupMap = buildPoolGroupMap([
    codexGroup,
    { id: 3, name: '备用组', platform: 'openai', rate_multiplier: 0.5, sort_order: 1 } as AdminGroup,
  ])
  const rows = [
    buildPoolRow(
      makeAccount({ id: 1, name: 'plus-a', extra: { email_address: 'a@example.com' }, current_concurrency: 1 }),
      groupMap,
    ),
    buildPoolRow(
      makeAccount({ id: 2, name: 'pro-b', extra: { email_address: 'b@example.com' }, credentials: { plan_type: 'prolite' }, concurrency: 20, current_concurrency: 2, group_ids: [2, 3] }),
      groupMap,
    ),
    buildPoolRow(
      makeAccount({ id: 3, name: 'error-c', status: 'error', extra: { email_address: 'c@example.com' } }),
      groupMap,
    ),
  ]

  it('支持按邮箱、套餐、状态、分组筛选', () => {
    expect(filterPoolRows(rows, makeFilters({ search: 'b@example' })).map((row) => row.id)).toEqual([2])
    expect(filterPoolRows(rows, makeFilters({ planLabel: 'Plus' })).map((row) => row.id)).toEqual([1, 3])
    expect(filterPoolRows(rows, makeFilters({ status: 'error' })).map((row) => row.id)).toEqual([3])
    expect(filterPoolRows(rows, makeFilters({ groupId: '3' })).map((row) => row.id)).toEqual([2])
  })

  it('在役筛选包含可用、限流中与临时不可用，排除已暂停与错误', () => {
    const future = '2099-01-01T13:00:00Z'
    const inService = [
      buildPoolRow(makeAccount({ id: 1 }), groupMap),
      buildPoolRow(makeAccount({ id: 4, rate_limit_reset_at: future }), groupMap),
      buildPoolRow(makeAccount({ id: 5, temp_unschedulable_until: future }), groupMap),
    ]
    const stats = buildPoolGroupStats(inService, groupMap, IN_SERVICE_FILTER_VALUE)
    expect(filterPoolRows([...inService, ...rows.filter(row => row.id === 3)], makeFilters({ status: IN_SERVICE_FILTER_VALUE })).map(row => row.id)).toEqual([1, 4, 5])
    expect(stats.find(stat => stat.key === '2')).toMatchObject({ total: 3, available: 3 })
  })

  it('筛选选项来自账号数据并包含全部选项', () => {
    expect(buildPlanFilterOptions(rows).map((option) => option.label)).toEqual([
      '全部账号类型',
      'Plus',
      'Pro 100',
    ])
    expect(buildGroupFilterOptions(rows).map((option) => option.value)).toEqual([
      ALL_FILTER_VALUE,
      '2',
      '3',
    ])
  })

  it('按分组聚合可用数、并发占用，共享账号分别计入各分组', () => {
    const stats = buildPoolGroupStats(rows, groupMap)
    const codexStat = stats.find((stat) => stat.key === '2')
    const backupStat = stats.find((stat) => stat.key === '3')

    expect(codexStat).toMatchObject({
      name: 'Codex-Pro',
      total: 3,
      available: 2,
      currentConcurrency: 3,
      maxConcurrency: 26,
    })
    expect(backupStat).toMatchObject({
      name: '备用组',
      total: 1,
      available: 1,
      currentConcurrency: 2,
      maxConcurrency: 20,
    })
  })
})

describe('透明号池格式化', () => {
  it('格式化倍率与相对时间', () => {
    expect(formatMultiplier(0.3)).toBe('0.3x')
    expect(formatMultiplier(0.25)).toBe('0.25x')
    expect(formatMultiplier(null)).toBe('—')
    expect(formatRelativeTime(null, NOW)).toBe('从未使用')
    expect(formatRelativeTime('2026-12-15T11:59:40Z', NOW)).toBe('刚刚')
    expect(formatRelativeTime('2026-12-15T11:55:00Z', NOW)).toBe('5 分钟前')
    expect(formatRelativeTime('2026-12-15T10:00:00Z', NOW)).toBe('2 小时前')
    expect(formatRelativeTime('2026-12-12T12:00:00Z', NOW)).toBe('3 天前')
  })
})
