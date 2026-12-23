<template>
  <AppLayout>
    <div class="inv-cockpit !gap-4">
      <header class="inv-cockpit-head">
        <div>
          <div class="inv-cockpit-title-row">
            <h1 class="inv-cockpit-title">账号回本</h1>
            <span class="inv-status">{{ snapshot.preview ? '本地快照 · 非实时' : '仅核算账号成本' }}</span>
          </div>
          <p class="inv-cockpit-desc mt-1">
            按邮箱汇总用户计费金额，不等同于充值到账。成本为 ¥0 表示待补价，暂不计算利润与回本倍数。
          </p>
        </div>
        <button type="button" class="inv-btn-ghost !py-1.5 !px-3 !text-xs" :disabled="loading" @click="load">
          {{ loading ? '读取中...' : '刷新数据' }}
        </button>
      </header>

      <div v-if="error" class="rounded-lg px-3 py-2 text-xs" style="background: var(--inv-rose-soft); color: var(--inv-rose)">
        {{ error }}
      </div>

      <section class="inv-kpi-strip" aria-label="账号回本概览">
        <div class="inv-kpi-card"><div class="inv-kpi-card-top"><span>账号数</span></div><div class="inv-kpi-card-val">{{ filteredRows.length }}</div><div class="inv-kpi-card-sub">按邮箱去重</div></div>
        <div class="inv-kpi-card"><div class="inv-kpi-card-top"><span>已录入成本</span></div><div class="inv-kpi-card-val">{{ formatCny(totalCost) }}</div><div class="inv-kpi-card-sub">待补价：{{ missingCostCount }} 个账号</div></div>
        <div class="inv-kpi-card"><div class="inv-kpi-card-top"><span>计费金额</span></div><div class="inv-kpi-card-val">{{ formatCny(totalActualCny) }}</div><div class="inv-kpi-card-sub">用户计费额 × 汇率 {{ snapshot.fx_cny_per_usd }}</div></div>
        <div class="inv-kpi-card"><div class="inv-kpi-card-top"><span>已盈利账号</span></div><div class="inv-kpi-card-val" style="color: var(--inv-emerald)">{{ profitableCount }}</div><div class="inv-kpi-card-sub">已回本且收入超过成本</div></div>
      </section>

      <section class="inv-bento-card">
        <div class="inv-bento-head">
          <div class="inv-bento-title">逐账号回本明细</div>
          <div class="flex flex-wrap gap-2">
            <input v-model.trim="search" class="input !w-40 py-1.5 text-xs" placeholder="筛选邮箱" />
            <select v-model="typeFilter" class="input !w-auto py-1.5 text-xs" aria-label="账号类型筛选">
              <option value="">全部账号类型</option>
              <optgroup v-for="[platform, types] in typeGroups" :key="platform" :label="platformLabel(platform)">
                <option v-for="[key, type] in types" :key="key" :value="key">
                  {{ typeGroups.size > 1 ? `${platformLabel(platform)} · ` : '' }}{{ planLabel(type.plan) }} ({{ type.count }})
                </option>
              </optgroup>
            </select>
            <select v-model="groupFilter" class="input !w-auto py-1.5 text-xs" aria-label="计费分组筛选">
              <option value="">全部计费分组</option>
              <option v-for="name in billedGroups" :key="name" :value="name">{{ name }}</option>
            </select>
            <select v-model="statusFilter" class="input !w-auto py-1.5 text-xs" aria-label="回本状态筛选">
              <option value="all">全部状态</option>
              <option value="profitable">已盈利</option>
              <option value="paid_back">已回本</option>
              <option value="unpaid">未回本</option>
              <option value="failed_unpaid">失效未回本</option>
              <option value="missing_cost">待补价</option>
            </select>
            <button type="button" class="inv-btn-primary !py-1.5 !px-3 !text-xs" @click="openCreate()">+ 录入账号成本</button>
          </div>
        </div>
        <p v-if="groupFilter" class="secondary">筛选在此组计费过的账号，金额仍为账号在全部分组的合计。</p>
        <div class="inv-table-wrap">
          <table class="inv-table inv-table--compact payback-table">
            <thead>
              <tr>
                <th>账号邮箱</th><th>账号类型</th><th>购入日期 / 到期日期</th><th>分组收益</th><th>累计成本</th>
                <th>计费金额 / 标准费用</th><th>账号毛利 / 回本倍数</th><th>回本状态</th><th>操作</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="row in filteredRows" :key="row.account_email">
                <tr class="account-row">
                  <td>
                    <span class="font-medium">{{ row.account_email }}</span>
                    <div class="secondary">
                      {{ row.account_status || '状态未知' }}{{ row.schedulable ? '' : ' · 不可调度' }}
                    </div>
                  </td>
                  <td>
                    <span class="font-medium">{{ planLabel(row.plan) }}</span>
                    <div class="secondary">{{ platformLabel(row.platform) }}</div>
                  </td>
                  <td>
                    <div>{{ row.firstDay || '—' }}</div>
                    <div class="secondary" :title="row.latest?.expires_at ? '本期套餐到期日' : '缺少本期到期日时，按本期购入或续费日加 30 天预计'">{{ row.expiry }}</div>
                  </td>
                  <td>
                    <div v-for="group in row.group_breakdown" :key="group.group_id ?? group.group_name">
                      {{ group.group_name || '未分组' }}
                      <div class="secondary">{{ group.rate_multiplier.toFixed(3) }}x · {{ formatCny(group.actual_usd * snapshot.fx_cny_per_usd) }}</div>
                    </div>
                    <span v-if="!row.group_breakdown.length">—</span>
                  </td>
                  <td>{{ row.cost_cny === null ? '—' : formatCny(row.cost_cny) }}</td>
                  <td>
                    {{ formatCny(row.actual_cny) }} <span class="secondary">${{ row.actual_usd.toFixed(2) }}</span>
                    <div class="secondary">${{ row.official_usd.toFixed(2) }} · {{ row.requests }} 次请求</div>
                  </td>
                  <td>
                    <span :style="{ color: row.profit_cny == null ? 'var(--inv-faint)' : row.profit_cny >= 0 ? 'var(--inv-emerald)' : 'var(--inv-rose)' }">
                      {{ row.profit_cny === null ? '—' : formatCny(row.profit_cny) }}
                    </span>
                    <div class="secondary">{{ row.payback_multiple === null ? '—' : `${row.payback_multiple.toFixed(2)}x` }}</div>
                  </td>
                  <td>{{ statusLabel(row) }}</td>
                  <td>
                    <div class="actions">
                      <button v-if="row.pending" type="button" @click="openEdit(row.pending)">补价</button>
                      <button v-else-if="row.latest" type="button" @click="openEdit(row.latest)">编辑</button>
                      <button v-else type="button" @click="openCreate(row)">录入</button>
                      <button v-if="row.latest" type="button" @click="openCreate(row, row.latest)">续费</button>
                      <button v-if="row.history.length" type="button" :aria-expanded="expanded === row.account_email"
                        @click="expanded = expanded === row.account_email ? '' : row.account_email">
                        {{ expanded === row.account_email ? '收起' : `流水 ${row.history.length}` }}
                      </button>
                    </div>
                  </td>
                </tr>
                <tr v-if="expanded === row.account_email && row.history.length">
                  <td colspan="9">
                    <ul aria-label="账号成本流水">
                      <li v-for="entry in row.history" :key="entry.id" class="flex flex-wrap items-center gap-x-5 gap-y-1 py-2 text-xs">
                        <span>{{ calendarDay(entry.purchased_at) || '日期待补' }} → {{ expiryLabel(entry) }}</span>
                        <span>{{ platformLabel(entry.account_type) }} {{ planLabel(entry.plan_type) }}</span>
                        <strong>{{ entry.purchase_price_cny ? formatCny(entry.purchase_price_cny) : '待补价' }}</strong>
                        <span>购入时分组：{{ entry.group_name_snapshot || '—' }} {{ entry.rate_multiplier_snapshot == null ? '' : `${entry.rate_multiplier_snapshot}x` }}</span>
                        <span class="secondary whitespace-normal break-all">{{ entry.notes }}</span>
                        <div class="actions ml-auto">
                          <button type="button" @click="openEdit(entry)">编辑</button>
                          <button type="button" style="color: var(--inv-rose)" @click="removeEntry(entry.id)">删除</button>
                        </div>
                      </li>
                    </ul>
                  </td>
                </tr>
              </template>
              <tr v-if="!loading && filteredRows.length === 0"><td colspan="9" class="text-center secondary">暂无符合条件的账号</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <Teleport to="body"><div v-if="modalOpen" class="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/45 p-4" @click.self="modalOpen = false"><form class="w-full max-w-lg max-h-[90vh] overflow-auto rounded-2xl p-6 flex flex-col gap-4" style="background: var(--inv-stage-bg); border: 1px solid var(--inv-border-strong)" @submit.prevent="saveEntry"><div class="flex justify-between"><h3 class="text-base font-semibold">{{ editing ? '编辑账号成本' : renewing ? '账号续费' : '录入账号成本' }}</h3><button type="button" @click="modalOpen = false">✕</button></div><div class="grid grid-cols-2 gap-3"><label class="flex flex-col gap-1 text-xs">账号邮箱<input v-model.trim="draft.account_email" class="input py-2 text-sm" type="email" :readonly="renewing" required /></label><label class="flex flex-col gap-1 text-xs">买入价格 (¥)<input v-model.number="draft.purchase_price_cny" class="input py-2 text-sm" type="number" min="0" step="0.0001" placeholder="0 表示待补价" /></label><label class="flex flex-col gap-1 text-xs">账号平台<select v-model="draft.account_type" class="input py-2 text-sm" required @change="resetGroup"><option v-for="type in platforms" :key="type.value" :value="type.value">{{ type.label }}</option></select></label>
            <label class="flex flex-col gap-1 text-xs">账号类型
              <select v-model="draft.plan_type" class="input py-2 text-sm">
                <option value="">请选择类型</option>
                <option v-for="plan in availablePlans" :key="plan" :value="plan">{{ planLabel(plan) }}</option>
              </select>
            </label>
            <label class="flex flex-col gap-1 text-xs">{{ renewing ? '续费日期' : '购入日期' }}<input v-model="draft.purchased_at" :required="renewing" class="input py-2 text-sm" type="date" /></label><label class="flex flex-col gap-1 text-xs">套餐到期日期（未知留空）<input v-model="draft.expires_at" class="input py-2 text-sm" type="date" /></label><label class="flex flex-col gap-1 text-xs col-span-2">购入时分组<select v-model="draft.group_name_snapshot" class="input py-2 text-sm" :required="!editing" @change="syncGroupRate"><option value="">{{ editing ? '购入时分组待确认' : '请选择分组' }}</option><option v-if="historicalGroup" :value="historicalGroup">{{ historicalGroup }}（历史）</option><optgroup v-for="platform in groupPlatforms" :key="platform.value" :label="platform.label"><option v-for="group in groupsByPlatform(platform.value)" :key="group.name" :value="group.name">{{ group.name }} · {{ Number(group.rate_multiplier).toFixed(3) }}x</option></optgroup></select><span class="text-[11px]" style="color: var(--inv-faint)">分组倍率：{{ selectedGroupRateLabel }}</span></label></div><label class="flex flex-col gap-1 text-xs">备注<input v-model.trim="draft.notes" class="input py-2 text-sm" placeholder="例如：卡密批次、续费说明" /></label><div v-if="formError" class="text-xs" style="color: var(--inv-rose)">{{ formError }}</div><div class="flex justify-end gap-2"><button type="button" class="inv-btn-ghost" @click="modalOpen = false">取消</button><button type="submit" class="inv-btn-primary" :disabled="saving">{{ saving ? '保存中...' : '保存' }}</button></div></form></div></Teleport>
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import AppLayout from '@/components/layout/AppLayout.vue'
import { adminAPI } from '@/api/admin'
import type { AccountCostEntry, AccountCostEntryPayload, AccountPaybackRow, AccountPaybackSnapshot } from '@/api/admin/accountPayback'
import type { AdminGroup } from '@/types'
import { attachHistory, calendarDay, expiryLabel } from './history'
const snapshot = ref<AccountPaybackSnapshot>({ preview: false, fx_cny_per_usd: 6.735, entries: [], accounts: [] })
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const formError = ref('')
const search = ref('')
const statusFilter = ref('all')
const modalOpen = ref(false)
const editing = ref<AccountCostEntry | null>(null)
const groups = ref<AdminGroup[]>([])
const platforms = computed(() => {
  const names = new Set(groups.value.map(group => group.platform.toLowerCase()).filter(Boolean))
  names.add('openai')
  if (editing.value?.account_type) names.add(editing.value.account_type)
  return [...names].map(value => ({ value, label: platformLabel(value) }))
})
const groupPlatforms = computed(() => platforms.value.filter(p => p.value === draft.account_type))
const draft = reactive<AccountCostEntryPayload>({ account_email: '', purchase_price_cny: 0, purchased_at: '', expires_at: null, plan_type: '', account_type: 'openai', group_name_snapshot: '', rate_multiplier_snapshot: null, notes: '' })

const renewing = ref(false)
const expanded = ref('')
const groupFilter = ref('')
const typeFilter = ref('')
const rows = computed(() => attachHistory(snapshot.value.accounts, snapshot.value.entries).map(row => {
  const platform = row.latest?.account_type?.trim().toLowerCase() || ''
  const plan = row.plan_type || row.latest?.plan_type || ''
  // 平台与套餐一起匹配，避免不同平台的同名套餐混在一起。
  return { ...row, platform, plan, typeKey: JSON.stringify([platform, plan]) }
}))
const typeGroups = computed(() => {
  const result = new Map<string, Map<string, { plan: string; count: number }>>()
  for (const { platform, plan, typeKey } of rows.value) {
    const types = result.get(platform) ?? new Map<string, { plan: string; count: number }>()
    types.set(typeKey, { plan, count: (types.get(typeKey)?.count ?? 0) + 1 })
    result.set(platform, types)
  }
  return result
})
const availablePlans = computed(() => {
  const options = new Set(draft.account_type === 'openai' ? ['plus', 'prolite', 'pro'] : [])
  for (const row of rows.value) {
    if (row.platform === draft.account_type && row.plan) options.add(row.plan)
  }
  if (draft.plan_type) options.add(draft.plan_type)
  return [...options]
})
const billedGroups = computed(() => [...new Set(rows.value.flatMap(row => row.group_breakdown.map(g => g.group_name)).filter(Boolean))])
const filteredRows = computed(() => rows.value.filter(row =>
  row.account_email.toLowerCase().includes(search.value.toLowerCase()) &&
  (!typeFilter.value || row.typeKey === typeFilter.value) &&
  (statusFilter.value === 'all' || row.payback_status === statusFilter.value) &&
  (!groupFilter.value || row.group_breakdown.some(g => g.group_name === groupFilter.value))
))
const totalCost = computed(() => filteredRows.value.reduce((sum, row) => sum + (row.cost_cny || 0), 0))
const totalActualCny = computed(() => filteredRows.value.reduce((sum, row) => sum + row.actual_cny, 0))
const missingCostCount = computed(() => filteredRows.value.filter((row) => !row.cost_complete).length)
const profitableCount = computed(() => filteredRows.value.filter((row) => row.payback_status === 'profitable').length)

function platformLabel(value: string) {
  const labels: Record<string, string> = { openai: 'OpenAI', anthropic: 'Anthropic', gemini: 'Gemini', google: 'Google' }
  return value ? labels[value] || value.toUpperCase() : '平台未登记'
}
function groupsByPlatform(platform: string) {
  return groups.value.filter((group) => String(group.platform || '').toLowerCase() === platform)
}
const historicalGroup = computed(() => {
  const name = editing.value?.group_name_snapshot
  return name && editing.value?.account_type === draft.account_type && !groupsByPlatform(draft.account_type || '').some(g => g.name === name) ? name : ''
})
const selectedGroupRateLabel = computed(() => draft.rate_multiplier_snapshot == null
  ? '—' : `${draft.rate_multiplier_snapshot.toFixed(3)}x`)
function resetGroup() {
  draft.group_name_snapshot = ''
  draft.rate_multiplier_snapshot = null
  draft.plan_type = ''
}
function syncGroupRate() {
  if (editing.value && editing.value.account_type === draft.account_type && editing.value.group_name_snapshot === draft.group_name_snapshot) {
    draft.rate_multiplier_snapshot = editing.value.rate_multiplier_snapshot
    return
  }
  const group = groups.value.find(g => g.name === draft.group_name_snapshot && g.platform === draft.account_type)
  draft.rate_multiplier_snapshot = group?.rate_multiplier ?? null
}
function planLabel(plan?: string) {
  const labels: Record<string, string> = { plus: 'Plus', prolite: 'Pro 100', pro: 'Pro' }
  return plan ? labels[plan] || plan : '未分类'
}
function formatCny(value: number) { return `¥${value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` }
function statusLabel(row: AccountPaybackRow) { const labels: Record<string, string> = { profitable: '已盈利', paid_back: '已回本', unpaid: '未回本', failed_unpaid: '失效未回本', missing_cost: '待补价', invalid_cost: '成本无效' }; return labels[row.payback_status] || row.payback_status }
function resetDraft() { Object.assign(draft, { account_email: '', purchase_price_cny: 0, purchased_at: '', expires_at: null, plan_type: '', account_type: 'openai', group_name_snapshot: '', rate_multiplier_snapshot: null, notes: '' }); formError.value = '' }
function openCreate(row?: AccountPaybackRow, previous?: AccountCostEntry) {
  editing.value = null
  renewing.value = !!previous
  resetDraft()
  if (row) {
    draft.account_email = row.account_email
    draft.account_type = previous?.account_type || 'openai'
    draft.plan_type = row.plan_type || previous?.plan_type || ''
  }
  if (previous) {
    draft.purchased_at = calendarDay(new Date().toISOString())
    const group = groupsByPlatform(draft.account_type || '').find(g => g.name === previous.group_name_snapshot)
    if (group) {
      draft.group_name_snapshot = group.name
      syncGroupRate()
    }
  }
  modalOpen.value = true
}
function openEdit(entry: AccountCostEntry) {
  editing.value = entry
  renewing.value = false
  Object.assign(draft, {
    account_email: entry.account_email, purchase_price_cny: entry.purchase_price_cny,
    purchased_at: calendarDay(entry.purchased_at), expires_at: calendarDay(entry.expires_at) || null,
    plan_type: entry.plan_type, account_type: entry.account_type || 'openai',
    group_name_snapshot: entry.group_name_snapshot, rate_multiplier_snapshot: entry.rate_multiplier_snapshot,
    notes: entry.notes,
  })
  formError.value = ''
  modalOpen.value = true
}
async function load() {
  loading.value = true
  error.value = ''
  try {
    const [payback, liveGroups] = await Promise.all([adminAPI.accountPayback.getAccountPayback(), adminAPI.groups.getAll()])
    snapshot.value = payback
    if (!rows.value.some(row => row.typeKey === typeFilter.value)) typeFilter.value = ''
    groups.value = liveGroups.filter(group => group.status === 'active' && (!payback.preview || group.platform === 'openai'))
  } catch (err) {
    error.value = err instanceof Error ? err.message : '读取账号回本数据失败'
  } finally {
    loading.value = false
  }
}
async function saveEntry() {
  if (saving.value) return
  saving.value = true
  formError.value = ''
  try {
    const payload = { ...draft, expires_at: draft.expires_at || null, purchase_price_cny: Number(draft.purchase_price_cny || 0) }
    if (editing.value) await adminAPI.accountPayback.updateAccountCost(editing.value.id, payload)
    else await adminAPI.accountPayback.createAccountCost(payload)
    modalOpen.value = false
    await load()
  } catch (err) {
    formError.value = err instanceof Error ? err.message : '保存账号成本失败'
  } finally {
    saving.value = false
  }
}
async function removeEntry(id: number) { if (!window.confirm('确认删除这条账号成本记录？')) return; try { await adminAPI.accountPayback.deleteAccountCost(id); await load() } catch (err) { error.value = err instanceof Error ? err.message : '删除账号成本失败' } }
onMounted(load)
</script>

<style scoped>
.inv-table-wrap { container-type: inline-size; }
.payback-table :is(th, td) { padding: 0.75rem 0.5rem; }
@container (max-width: 72rem) {
  .payback-table :is(th, td) { padding-inline: 0.32rem; }
}
@container (max-width: 67rem) {
  .payback-table .account-row td:first-child {
    min-width: 10rem;
    max-width: 13rem;
    white-space: normal;
    overflow-wrap: anywhere;
  }
  .payback-table th { font-size: 0.72rem; }
  .payback-table .actions { gap: 0.4rem; }
}
.secondary { color: var(--inv-muted); font-size: 0.72rem; }
.actions { display: flex; gap: 0.6rem; font-size: 0.75rem; color: var(--inv-accent); }
.actions button:hover { text-decoration: underline; }
</style>
