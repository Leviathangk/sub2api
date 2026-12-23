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
          <div class="inv-bento-title"><span>逐账号回本明细</span><span class="text-xs font-normal" style="color: var(--inv-muted)">标准费用 $ 与实际计费 ¥ 分开看</span></div>
          <div class="flex flex-wrap gap-2">
            <input v-model.trim="search" class="input py-1.5 text-xs" placeholder="筛选邮箱" />
            <select v-model="statusFilter" class="input py-1.5 text-xs" aria-label="回本状态筛选">
              <option value="all">全部状态</option>
              <option value="profitable">已盈利</option>
              <option value="paid_back">已回本</option>
              <option value="unpaid">未回本</option>
              <option value="failed_unpaid">失效未回本</option>
              <option value="missing_cost">待补价</option>
            </select>
          </div>
        </div>

        <div class="inv-table-wrap">
          <table class="inv-table inv-table--compact">
            <thead><tr><th>账号邮箱</th><th>规格 / 状态</th><th>买入成本</th><th>标准费用</th><th>计费金额</th><th>账号毛利</th><th>回本倍数</th><th>分组收益</th></tr></thead>
            <tbody>
              <tr v-for="row in filteredRows" :key="row.account_email">
                <td class="font-medium">
                  {{ row.account_email }}
                  <button v-if="pending.has(row.account_email)" type="button" class="ml-2 text-xs hover:underline"
                    style="color:var(--inv-accent)" @click="openEdit(pending.get(row.account_email)!)">补价</button>
                </td>
                <td><span>{{ row.plan_type || '—' }}</span><div class="text-[11px]" style="color: var(--inv-faint)">{{ statusLabel(row) }}</div></td>
                <td class="font-mono">{{ row.cost_cny === null ? '待补价' : formatCny(row.cost_cny) }}<div class="text-[11px]" style="color: var(--inv-faint)">{{ row.cost_entry_count }} 笔成本</div></td>
                <td class="font-mono">${{ row.official_usd.toFixed(2) }}<div class="text-[11px]" style="color: var(--inv-faint)">{{ row.requests }} 次请求</div></td>
                <td class="font-mono">{{ formatCny(row.actual_cny) }}<div class="text-[11px]" style="color: var(--inv-faint)">${{ row.actual_usd.toFixed(2) }}</div></td>
                <td class="font-mono" :style="row.profit_cny === null ? { color: 'var(--inv-faint)' } : row.profit_cny >= 0 ? { color: 'var(--inv-emerald)' } : { color: 'var(--inv-rose)' }">{{ row.profit_cny === null ? '—' : formatCny(row.profit_cny) }}</td>
                <td class="font-mono">{{ row.payback_multiple === null ? '—' : `${row.payback_multiple.toFixed(2)}x` }}</td>
                <td><div v-if="row.group_breakdown.length" class="flex flex-col gap-0.5 text-[11px]"><span v-for="group in row.group_breakdown" :key="`${row.account_email}-${group.group_name}`">{{ group.group_name }} {{ group.rate_multiplier.toFixed(3) }}x · {{ formatCny(group.actual_usd * snapshot.fx_cny_per_usd) }}</span></div><span v-else style="color: var(--inv-faint)">—</span></td>
              </tr>
              <tr v-if="!loading && filteredRows.length === 0"><td colspan="8" class="text-center" style="color: var(--inv-faint)">暂无符合条件的账号</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="inv-bento-card">
        <div class="inv-bento-head"><div class="inv-bento-title"><span>账号成本流水</span><span class="text-xs font-normal" style="color: var(--inv-muted)">购入日未确认时留空，添加或导入日仅供参考</span></div><button type="button" class="inv-btn-primary !py-1.5 !px-3 !text-xs" @click="openCreate">+ 录入账号成本</button></div>
        <div class="inv-table-wrap"><table class="inv-table inv-table--compact"><thead><tr><th>账号邮箱</th><th>账号类型</th><th>买入价格</th><th>购入日期</th><th>到期日期</th><th>购入时分组</th><th>备注</th><th>操作</th></tr></thead><tbody><tr v-for="entry in visibleEntries" :key="entry.id"><td class="font-medium">{{ entry.account_email }}</td><td>{{ accountTypeLabel(entry.account_type) }}<span v-if="entry.plan_type" class="text-[11px] ml-1" style="color: var(--inv-faint)">{{ entry.plan_type }}</span></td><td class="font-mono">{{ entry.purchase_price_cny === null ? '待补' : formatCny(entry.purchase_price_cny) }}</td><td>{{ formatDate(entry.purchased_at) }}</td><td>{{ entry.expires_at ? formatDate(entry.expires_at) : '—' }}</td><td>{{ entry.group_name_snapshot || '—' }}<span v-if="entry.rate_multiplier_snapshot != null" class="text-[11px] ml-1" style="color: var(--inv-faint)">{{ entry.rate_multiplier_snapshot }}x</span></td><td>{{ entry.notes || '—' }}</td><td><button class="text-xs mr-2" style="color: var(--inv-muted)" @click="openEdit(entry)">编辑</button><button class="text-xs" style="color: var(--inv-rose)" @click="removeEntry(entry.id)">删除</button></td></tr><tr v-if="visibleEntries.length === 0"><td colspan="8" class="text-center" style="color: var(--inv-faint)">暂无匹配的成本流水</td></tr></tbody></table></div>
      </section>

      <Teleport to="body"><div v-if="modalOpen" class="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/45 p-4" @click.self="modalOpen = false"><form class="w-full max-w-lg max-h-[90vh] overflow-auto rounded-2xl p-6 flex flex-col gap-4" style="background: var(--inv-stage-bg); border: 1px solid var(--inv-border-strong)" @submit.prevent="saveEntry"><div class="flex justify-between"><h3 class="text-base font-semibold">{{ editing ? '编辑账号成本' : '录入账号成本' }}</h3><button type="button" @click="modalOpen = false">✕</button></div><div class="grid grid-cols-2 gap-3"><label class="flex flex-col gap-1 text-xs">账号邮箱<input v-model.trim="draft.account_email" class="input py-2 text-sm" type="email" required /></label><label class="flex flex-col gap-1 text-xs">买入价格 (¥)<input v-model.number="draft.purchase_price_cny" class="input py-2 text-sm" type="number" min="0" step="0.0001" placeholder="0 表示待补价" /></label><label class="flex flex-col gap-1 text-xs">账号类型<select v-model="draft.account_type" class="input py-2 text-sm" required @change="resetGroup"><option v-for="type in accountTypes" :key="type.value" :value="type.value">{{ type.label }}</option></select></label><label class="flex flex-col gap-1 text-xs">账号规格<select v-model="draft.plan_type" class="input py-2 text-sm"><option value="">请选择规格</option><option value="plus">Plus</option><option value="prolite">Pro 100</option><option value="pro">Pro</option></select></label><label class="flex flex-col gap-1 text-xs">购入日期<input v-model="draft.purchased_at" class="input py-2 text-sm" type="date" /></label><label class="flex flex-col gap-1 text-xs">到期日期<input v-model="draft.expires_at" class="input py-2 text-sm" type="date" /></label><label class="flex flex-col gap-1 text-xs col-span-2">购入时分组<select v-model="draft.group_name_snapshot" class="input py-2 text-sm" :required="!editing" @change="syncGroupRate"><option value="">{{ editing ? '购入时分组待确认' : '请选择分组' }}</option><option v-if="historicalGroup" :value="historicalGroup">{{ historicalGroup }}（历史）</option><optgroup v-for="platform in groupPlatforms" :key="platform.value" :label="platform.label"><option v-for="group in groupsByPlatform(platform.value)" :key="group.name" :value="group.name">{{ group.name }} · {{ Number(group.rate_multiplier).toFixed(3) }}x</option></optgroup></select><span class="text-[11px]" style="color: var(--inv-faint)">分组倍率：{{ selectedGroupRateLabel }}</span></label></div><label class="flex flex-col gap-1 text-xs">备注<input v-model.trim="draft.notes" class="input py-2 text-sm" placeholder="例如：卡密批次、续费说明" /></label><div v-if="formError" class="text-xs" style="color: var(--inv-rose)">{{ formError }}</div><div class="flex justify-end gap-2"><button type="button" class="inv-btn-ghost" @click="modalOpen = false">取消</button><button type="submit" class="inv-btn-primary" :disabled="saving">{{ saving ? '保存中...' : '保存' }}</button></div></form></div></Teleport>
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import AppLayout from '@/components/layout/AppLayout.vue'
import { adminAPI } from '@/api/admin'
import type { AccountCostEntry, AccountCostEntryPayload, AccountPaybackRow, AccountPaybackSnapshot } from '@/api/admin/accountPayback'
import type { AdminGroup } from '@/types'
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
const accountTypes = computed(() => {
  const platforms = [...new Set(groups.value.map((group) => String(group.platform || '').toLowerCase()).filter(Boolean))]
  if (!platforms.includes('openai')) platforms.push('openai')
  return platforms.map((value) => ({ value, label: platformLabel(value) }))
})
const groupPlatforms = computed(() => accountTypes.value.filter(p => p.value === draft.account_type))
const draft = reactive<AccountCostEntryPayload>({ account_email: '', purchase_price_cny: 0, purchased_at: '', expires_at: null, plan_type: '', account_type: 'openai', group_name_snapshot: '', rate_multiplier_snapshot: null, notes: '' })

const filteredRows = computed(() => snapshot.value.accounts.filter((row) => (!search.value || row.account_email.toLowerCase().includes(search.value.toLowerCase())) && (statusFilter.value === 'all' || row.payback_status === statusFilter.value)))
const pending = computed(() => new Map(snapshot.value.entries
  .filter(entry => !entry.purchase_price_cny)
  .map(entry => [entry.account_email, entry])))
const visibleEntries = computed(() => {
  const emails = new Set(filteredRows.value.map(row => row.account_email))
  return snapshot.value.entries.filter(entry => emails.has(entry.account_email))
})
const totalCost = computed(() => filteredRows.value.reduce((sum, row) => sum + (row.cost_cny || 0), 0))
const totalActualCny = computed(() => filteredRows.value.reduce((sum, row) => sum + row.actual_cny, 0))
const missingCostCount = computed(() => filteredRows.value.filter((row) => !row.cost_complete).length)
const profitableCount = computed(() => filteredRows.value.filter((row) => row.payback_status === 'profitable').length)

function accountTypeLabel(value: string) { return platformLabel(value || 'openai') }
function platformLabel(value: string) {
  const labels: Record<string, string> = { openai: 'OpenAI', anthropic: 'Anthropic', gemini: 'Gemini', google: 'Google' }
  return labels[value] || value.toUpperCase()
}
function groupsByPlatform(platform: string) {
  return groups.value.filter((group) => String(group.platform || '').toLowerCase() === platform)
}
const historicalGroup = computed(() => {
  const name = editing.value?.group_name_snapshot
  return name && !groups.value.some(g => g.name === name) ? name : ''
})
const selectedGroupRateLabel = computed(() => draft.rate_multiplier_snapshot == null
  ? '—' : `${draft.rate_multiplier_snapshot.toFixed(3)}x`)
function resetGroup() {
  draft.group_name_snapshot = ''
  draft.rate_multiplier_snapshot = null
  draft.plan_type = ''
}
function syncGroupRate() {
  if (editing.value?.group_name_snapshot === draft.group_name_snapshot && editing.value) {
    draft.rate_multiplier_snapshot = editing.value.rate_multiplier_snapshot
    return
  }
  const group = groups.value.find(g => g.name === draft.group_name_snapshot && g.platform === draft.account_type)
  draft.rate_multiplier_snapshot = group?.rate_multiplier ?? null
}
function formatDate(value: string) { return value ? value.slice(0, 10) : '—' }
function formatCny(value: number) { return `¥${value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` }
function statusLabel(row: AccountPaybackRow) { const labels: Record<string, string> = { profitable: '已盈利', paid_back: '已回本', unpaid: '未回本', failed_unpaid: '失效未回本', missing_cost: '待补价', invalid_cost: '成本无效' }; return `${labels[row.payback_status] || row.payback_status} · ${row.account_status}${row.schedulable ? '' : ' · 不可调度'}` }
function resetDraft() { Object.assign(draft, { account_email: '', purchase_price_cny: 0, purchased_at: '', expires_at: null, plan_type: '', account_type: 'openai', group_name_snapshot: '', rate_multiplier_snapshot: null, notes: '' }); formError.value = '' }
function openCreate() { editing.value = null; resetDraft(); modalOpen.value = true }
function openEdit(entry: AccountCostEntry) { editing.value = entry; Object.assign(draft, { account_email: entry.account_email, purchase_price_cny: entry.purchase_price_cny, purchased_at: entry.purchased_at.slice(0, 10), expires_at: entry.expires_at ? formatDate(entry.expires_at) : null, plan_type: entry.plan_type, account_type: entry.account_type || 'openai', group_name_snapshot: entry.group_name_snapshot, rate_multiplier_snapshot: entry.rate_multiplier_snapshot, notes: entry.notes }); formError.value = ''; modalOpen.value = true }
async function load() { loading.value = true; error.value = ''; try { const [payback, liveGroups] = await Promise.all([adminAPI.accountPayback.getAccountPayback(), adminAPI.groups.getAll()]); snapshot.value = payback; groups.value = liveGroups.filter((group) => group.status === 'active' && (!payback.preview || group.platform === 'openai')) } catch (err) { error.value = err instanceof Error ? err.message : '读取账号回本数据失败' } finally { loading.value = false } }
async function saveEntry() {
  if (saving.value) return
  saving.value = true
  formError.value = ''
  try {
    const payload = { ...draft, purchase_price_cny: Number(draft.purchase_price_cny || 0) }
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
