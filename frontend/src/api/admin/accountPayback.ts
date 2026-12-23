import { apiClient } from '@/api/client'

export interface AccountCostEntry {
  id: number
  account_email: string
  purchase_price_cny: number | null
  purchased_at: string
  expires_at: string | null
  plan_type: string
  account_type: string
  group_name_snapshot: string
  rate_multiplier_snapshot: number | null
  notes: string
}

export interface AccountPaybackGroup {
  group_id: number | null
  group_name: string
  rate_multiplier: number
  requests: number
  official_usd: number
  actual_cny: number
}

export interface AccountPaybackRow {
  account_email: string
  plan_type: string
  account_status: string
  schedulable: boolean
  cost_cny: number | null
  cost_entry_count: number
  priced_entry_count: number
  cost_complete: boolean
  official_usd: number
  actual_cny: number
  requests: number
  profit_cny: number | null
  payback_multiple: number | null
  payback_status: 'missing_cost' | 'invalid_cost' | 'profitable' | 'paid_back' | 'failed_unpaid' | 'unpaid'
  group_breakdown: AccountPaybackGroup[]
}

export interface AccountPaybackSnapshot {
  first_purchase_supported: boolean
  preview: boolean
  snapshot_day?: string
  bound_proxy_count?: number
  entries: AccountCostEntry[]
  accounts: AccountPaybackRow[]
}

export interface AccountCostEntryPayload {
  account_email: string
  purchase_price_cny?: number | null
  purchased_at: string
  expires_at?: string | null
  plan_type?: string
  account_type?: string
  group_name_snapshot?: string
  rate_multiplier_snapshot?: number | null
  notes?: string
}

export async function getAccountPayback(): Promise<AccountPaybackSnapshot> {
  const { data } = await apiClient.get<AccountPaybackSnapshot>('/admin/cost-ledger/account-payback')
  return data
}

export async function createAccountCost(payload: AccountCostEntryPayload): Promise<AccountCostEntry> {
  const { data } = await apiClient.post<AccountCostEntry>('/admin/cost-ledger/account-payback/costs', payload)
  return data
}

export async function updateAccountCost(id: number, payload: AccountCostEntryPayload): Promise<AccountCostEntry> {
  const { data } = await apiClient.put<AccountCostEntry>(`/admin/cost-ledger/account-payback/costs/${id}`, payload)
  return data
}

export async function deleteAccountCost(id: number): Promise<void> {
  await apiClient.delete(`/admin/cost-ledger/account-payback/costs/${id}`)
}

export default {
  getAccountPayback,
  createAccountCost,
  updateAccountCost,
  deleteAccountCost,
}
