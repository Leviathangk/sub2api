import { apiClient } from '@/api/client'

export interface AccountCostEntry {
  id: number
  account_email: string
  purchase_price_cny: number | null
  purchase_source?: string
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

export type LifecycleHandling = 'pending' | 'recovering' | 'retry' | 'offboarded' | 'active' | 'paused' | 'relisting'
export type LifecycleFaultCode = 'revoked' | '401' | ''
export type LifecycleOutcome = string
export type LifecycleAction = 'invalidate' | 'retry' | 'release' | 'undo' | 'relist' | 'recheck'

export interface LifecycleChangePayloadBase {
  reason: string
  email: string
  revision: number
  status: string
  schedulable: boolean
  binding_version: string
}
export type LifecycleChangePayload =
  | (LifecycleChangePayloadBase & { action: 'relist'; proxy_id: number })
  | (LifecycleChangePayloadBase & { action: Exclude<LifecycleAction, 'relist'>; proxy_id?: number | null })

export interface AccountLifecycle {
  account_id: number
  revision: number
  ambiguous: boolean
  deleted: boolean
  expired: boolean
  error_401_count: number
  refresh_502_count: number
  cyber_count: number
  recovery_count: number
  last_error_at: string | null
  invalidated_at: string | null
  invalid_reason: string
  /** 新版生命周期字段；旧接口缺失时页面只按旧停用状态展示。 */
  incident_id?: number
  fault_code?: LifecycleFaultCode
  handling?: LifecycleHandling
  round_502_count?: number
  last_refresh_at?: string | null
  fault_at?: string | null
  outcome?: LifecycleOutcome
  proxy_id?: number | null
  proxy_label?: string
  proxy_used?: number
  binding_version?: string
  group_ids?: number[]
  cache_pending?: boolean
  has_shadows?: boolean
}

export interface AccountPaybackRow {
  lifecycle?: AccountLifecycle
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
  relist_proxies?: Array<{ id: number; label: string; used: number }>
  entries: AccountCostEntry[]
  accounts: AccountPaybackRow[]
}

export interface AccountCostEntryPayload {
  account_email: string
  purchase_price_cny?: number | null
  purchase_source?: string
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

export async function changeLifecycle(id: number, payload: LifecycleChangePayload) {
  const { data } = await apiClient.put<{ cache_pending: boolean; released?: number }>(`/admin/cost-ledger/account-payback/accounts/${id}/lifecycle`, payload)
  return data
}

export default {
  changeLifecycle,
  getAccountPayback,
  createAccountCost,
  updateAccountCost,
  deleteAccountCost,
}
