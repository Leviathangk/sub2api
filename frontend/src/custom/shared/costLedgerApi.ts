import { apiClient } from '@/api/client'
import {
  type CostLedgerItem,
  type CostLedgerStoreData,
  type LedgerCategory,
} from './costEngine'

interface ApiCostLedgerSettings {
  fx_cny_per_usd: number
  runtime_hours_override: number | null
}

interface ApiCostLedgerItem {
  id: number
  legacy_id: string | null
  category: string
  name: string
  detail: string
  amount_cny: number
  unit_price_cny: number
  quantity: number
  cycle_days: number
  purchased_at: string
  plan_type: string | null
  account_ids: number[] | null
  created_at: string
  updated_at: string
}

interface ApiCostLedgerSnapshot {
  settings: ApiCostLedgerSettings
  items: ApiCostLedgerItem[]
}

export interface CostLedgerItemPayload {
  legacy_id?: string | null
  category: LedgerCategory
  name: string
  detail: string
  amount_cny: number
  quantity: number
  cycle_days: number
  purchased_at?: string | null
  plan_type?: 'plus' | 'prolite' | null
  account_ids?: number[]
  account_id_start?: number | null
  account_id_end?: number | null
}

export interface CostLedgerSettingsPayload {
  fx_cny_per_usd?: number
  runtime_hours_override?: number | null
  clear_runtime_hours_override?: boolean
}

interface ApiCostLedgerImportResult {
  imported: number
  skipped: number
  ledger: ApiCostLedgerSnapshot
}

export interface CostLedgerImportResult {
  imported: number
  skipped: number
  ledger: CostLedgerStoreData
}

const LEDGER_CATEGORIES: LedgerCategory[] = ['account', 'proxy', 'server', 'domain', 'other']

function normalizeCategory(value: string): LedgerCategory {
  return LEDGER_CATEGORIES.includes(value as LedgerCategory)
    ? (value as LedgerCategory)
    : 'other'
}

function mapItem(raw: ApiCostLedgerItem): CostLedgerItem {
  const planType =
    raw.plan_type === 'plus' || raw.plan_type === 'prolite' ? raw.plan_type : ''
  return {
    id: String(raw.id),
    dbId: raw.id,
    legacyId: raw.legacy_id ?? null,
    category: normalizeCategory(raw.category),
    name: raw.name,
    detail: raw.detail || '',
    amountCny: Number(raw.amount_cny || 0),
    quantity: Math.max(1, Number(raw.quantity || 1)),
    cycleDays: Math.max(1, Number(raw.cycle_days || 30)),
    purchasedAt: raw.purchased_at || null,
    planType,
    accountIds: Array.isArray(raw.account_ids)
      ? raw.account_ids.map((id) => Number(id)).filter((id) => Number.isFinite(id))
      : [],
  }
}

function mapSnapshot(raw: ApiCostLedgerSnapshot): CostLedgerStoreData {
  return {
    fxCnyPerUsd:
      typeof raw.settings?.fx_cny_per_usd === 'number' && raw.settings.fx_cny_per_usd > 0
        ? raw.settings.fx_cny_per_usd
        : 6.735,
    runtimeHoursOverride:
      typeof raw.settings?.runtime_hours_override === 'number' &&
      raw.settings.runtime_hours_override > 0
        ? raw.settings.runtime_hours_override
        : null,
    items: Array.isArray(raw.items) ? raw.items.map(mapItem) : [],
  }
}

export async function fetchCostLedger(): Promise<CostLedgerStoreData> {
  const { data } = await apiClient.get<ApiCostLedgerSnapshot>('/admin/cost-ledger')
  return mapSnapshot(data)
}

export async function createCostLedgerItem(
  payload: CostLedgerItemPayload,
): Promise<CostLedgerItem> {
  const { data } = await apiClient.post<ApiCostLedgerItem>('/admin/cost-ledger/items', payload)
  return mapItem(data)
}

export async function updateCostLedgerItem(
  id: number,
  payload: CostLedgerItemPayload,
): Promise<CostLedgerItem> {
  const { data } = await apiClient.put<ApiCostLedgerItem>(`/admin/cost-ledger/items/${id}`, payload)
  return mapItem(data)
}

export async function deleteCostLedgerItem(id: number): Promise<void> {
  await apiClient.delete(`/admin/cost-ledger/items/${id}`)
}

export async function updateCostLedgerSettings(
  payload: CostLedgerSettingsPayload,
): Promise<void> {
  await apiClient.put('/admin/cost-ledger/settings', payload)
}

export async function importCostLedger(payload: {
  fx_cny_per_usd?: number
  runtime_hours_override?: number | null
  items: CostLedgerItemPayload[]
}): Promise<CostLedgerImportResult> {
  const { data } = await apiClient.post<ApiCostLedgerImportResult>(
    '/admin/cost-ledger/import',
    payload,
  )
  return {
    imported: Number(data.imported || 0),
    skipped: Number(data.skipped || 0),
    ledger: mapSnapshot(data.ledger),
  }
}
