import { reactive } from 'vue'
import type { TrendDataPoint } from '@/types'
import type { AdminUsageStatsResponse } from '@/api/admin/usage'

export const adminUsageBridge = reactive<{
  stats: AdminUsageStatsResponse | null
  trendData: TrendDataPoint[]
  trendLoading: boolean
}>({
  stats: null,
  trendData: [],
  trendLoading: false,
})
