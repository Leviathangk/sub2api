import { reactive } from 'vue'
import {
  COST_LEDGER_STORAGE_KEY,
  DEFAULT_FX_CNY_PER_USD,
  normalizeCostLedgerBaseName,
  type CostLedgerStoreData,
} from './costEngine'
import {
  createCostLedgerItem,
  deleteCostLedgerItem,
  fetchCostLedger,
  importCostLedger,
  updateCostLedgerItem,
  updateCostLedgerSettings,
  type CostLedgerItemPayload,
  type CostLedgerSettingsPayload,
} from './costLedgerApi'

function emptyLedger(): CostLedgerStoreData {
  return {
    fxCnyPerUsd: DEFAULT_FX_CNY_PER_USD,
    runtimeHoursOverride: null,
    items: [],
  }
}

export const costLedgerState = reactive<{
  loaded: boolean
  loading: boolean
  error: string
  data: CostLedgerStoreData
}>({
  loaded: false,
  loading: false,
  error: '',
  data: emptyLedger(),
})

let loadPromise: Promise<void> | null = null

export function getCostLedgerErrorMessage(err: unknown, fallback = '操作失败'): string {
  if (err && typeof err === 'object' && 'message' in err) {
    const message = (err as { message?: unknown }).message
    if (typeof message === 'string' && message.trim()) return message
  }
  if (err instanceof Error && err.message) return err.message
  return fallback
}

export async function ensureCostLedgerLoaded(force = false): Promise<void> {
  if (costLedgerState.loaded && !force) return
  if (loadPromise && !force) return loadPromise
  costLedgerState.loading = true
  costLedgerState.error = ''
  const request = fetchCostLedger()
    .then((data) => {
      costLedgerState.data = data
      costLedgerState.loaded = true
    })
    .catch((err) => {
      costLedgerState.error = getCostLedgerErrorMessage(err, '读取成本台账失败')
      throw err
    })
    .finally(() => {
      costLedgerState.loading = false
      if (loadPromise === request) loadPromise = null
    })
  loadPromise = request
  return request
}

export async function refreshCostLedger(): Promise<void> {
  await ensureCostLedgerLoaded(true)
}

export async function createLedgerItem(payload: CostLedgerItemPayload) {
  const item = await createCostLedgerItem(payload)
  await refreshCostLedger()
  return item
}

export async function updateLedgerItem(id: number, payload: CostLedgerItemPayload) {
  const item = await updateCostLedgerItem(id, payload)
  await refreshCostLedger()
  return item
}

export async function deleteLedgerItem(id: number): Promise<void> {
  await deleteCostLedgerItem(id)
  await refreshCostLedger()
}

export async function saveLedgerSettings(payload: CostLedgerSettingsPayload): Promise<void> {
  await updateCostLedgerSettings(payload)
  await refreshCostLedger()
}

export async function importLegacyLedger(data: CostLedgerStoreData): Promise<{
  imported: number
  skipped: number
}> {
  const payload = {
    fx_cny_per_usd: data.fxCnyPerUsd,
    runtime_hours_override: data.runtimeHoursOverride,
    items: data.items.map<CostLedgerItemPayload>((item) => ({
      legacy_id: item.id,
      category: item.category,
      name: normalizeCostLedgerBaseName(item.name),
      detail: item.detail,
      amount_cny: item.amountCny,
      quantity: Math.max(1, Number(item.quantity) || 1),
      cycle_days: Math.max(1, Number(item.cycleDays) || 30),
      purchased_at: item.purchasedAt ?? null,
      plan_type: item.category === 'account' ? item.planType || 'plus' : null,
      ...(Array.isArray(item.accountIds) && item.accountIds.length > 0
        ? { account_ids: item.accountIds }
        : {}),
      ...(typeof item.accountIdStart === 'number'
        ? { account_id_start: item.accountIdStart }
        : {}),
      ...(typeof item.accountIdEnd === 'number' ? { account_id_end: item.accountIdEnd } : {}),
    })),
  }
  const result = await importCostLedger(payload)
  costLedgerState.data = result.ledger
  costLedgerState.loaded = true
  try {
    window.localStorage.removeItem(COST_LEDGER_STORAGE_KEY)
  } catch {
    // 忽略隐私模式或存储异常
  }
  return { imported: result.imported, skipped: result.skipped }
}
