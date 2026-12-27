import { apiClient } from '@/api/client'

export interface WeeklyUsageRow {
  account_id: number
  platform: string
  plan_type: string
  account_name: string
  week_start: string
  week_end: string
  usage_amount: number
  requests: number
  source: string
  created_at: string
}

export async function getWeeklyUsage(filters: { platform?: string; plan_type?: string } = {}): Promise<WeeklyUsageRow[]> {
  const params: Record<string, string> = {}
  if (filters.platform) params.platform = filters.platform
  if (filters.plan_type) params.plan_type = filters.plan_type
  const { data } = await apiClient.get<WeeklyUsageRow[]>('/admin/weekly-usage', { params })
  return data
}
