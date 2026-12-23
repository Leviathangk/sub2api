<template>
  <AppLayout>
    <div class="inv-cockpit overview !gap-4">
      <header class="inv-cockpit-head">
        <div class="inv-cockpit-title-row">
          <h1 class="inv-cockpit-title">成本总览</h1>
          <span class="inv-status">{{ preview ? '本地快照 · 非实时' : range ? '按支出日期 · 人民币' : '全部时间 · 人民币' }}</span>
        </div>
        <div class="range-tools flex flex-wrap items-center gap-2">
          <div class="period flex items-center gap-2 text-xs" role="group" aria-label="支出日期范围">
            支出日期
            <DateRangePicker :start-date="range?.startDate || ''" :end-date="range?.endDate || ''" @change="applyRange" />
          </div>
          <button v-if="range || rangeError" class="link" aria-label="清除支出日期范围" @click="clearRange">清除</button>
          <button class="inv-btn-ghost !text-xs" :disabled="loading" @click="load()">{{ loading ? '读取中…' : '刷新数据' }}</button>
        </div>
      </header>
      <p v-if="rangeError" role="alert" class="loss text-xs">{{ rangeError }}</p>
      <p v-if="error" role="alert" class="notice loss">{{ error }}</p>
      <template v-if="report">
        <section class="inv-bento-card" :aria-label="range ? '区间支出' : '回本情况'">
          <template v-if="range">
            <div class="formula">
              <div>账号支出<strong>{{ formatCny(report.accountCost) }}</strong><small>按买入和续费日期统计</small></div>
              <span>＋</span>
              <div>其他支出<strong>{{ formatCny(report.extra) }}</strong><small>按每笔支出日期统计</small></div>
              <span>＝</span>
              <div>区间总投入<strong>{{ formatCny(report.total) }}</strong><small>{{ range.startDate }} 至 {{ range.endDate }}（含首尾）</small></div>
            </div>
            <small v-if="report.accountCount">涉及 {{ report.accountCount }} 个账号，截至目前累计计费 {{ formatCny(report.billed) }}，不是区间内的计费。</small>
          </template>
          <div v-else class="formula">
            <div>
              累计计费<strong>{{ formatCny(report.billed) }}</strong>
              <small>用户实际计费，不是充值到账</small>
            </div>
            <span>−</span>
            <div>
              累计投入<strong>{{ formatCny(report.total) }}</strong>
              <small>账号买入、续费及其他支出</small>
            </div>
            <span>＝</span>
            <div>
              {{ report.balance !== null && report.balance < 0 ? '距回本还差' : '结余' }}
              <strong :class="{ gain: (report.balance ?? 0) > 0, loss: (report.balance ?? 0) < 0 }">
                {{ report.balance === null ? '—' : formatCny(Math.abs(report.balance)) }}
              </strong>
              <small>仅扣除已登记成本，不代表净利润</small>
            </div>
          </div>
          <div v-if="!range" class="coverage">
            <span>计费覆盖率</span>
            <div class="track"><div :style="{ width: Math.min(100, (report.coverage ?? 0) * 100) + '%' }" /></div>
            <b>{{ report.coverage === null ? '暂无已登记投入' : (report.coverage * 100).toFixed(1) + '%' }}</b>
          </div>
          <div v-if="report.warnings.length" class="notice" role="status">
            <b class="mr-2">待核对</b>{{ report.warnings.join(' ') }}
          </div>
        </section>

        <section class="inv-bento-card" aria-label="成本构成">
          <div class="inv-bento-head">
            <h2 class="inv-bento-title">成本构成</h2>
            <RouterLink class="link" :to="ACCOUNT_PAYBACK_PATH">查看账号回本 →</RouterLink>
          </div>
          <div class="track flex my-2" aria-hidden="true">
            <div v-for="part in report.breakdown" :key="part.key" :class="part.key" :style="{ width: part.pct + '%' }" />
          </div>
          <div class="parts">
            <div v-for="part in report.breakdown" :key="part.key">
              <div class="flex items-center gap-2">
                <i :class="part.key" />{{ part.label }}<small>{{ part.pct.toFixed(1) }}%</small>
              </div>
              <b>{{ formatCny(part.amount) }}</b>
              <small v-if="part.key === 'account'">{{ report.accountCount }} 个账号 · {{ report.entryCount }} 笔 · {{ report.paid }} 个已回本</small>
              <small v-else>{{ range ? '区间登记' : '累计登记' }} {{ part.quantity }} 个</small>
            </div>
          </div>
        </section>

        <section class="inv-bento-card" aria-label="支出明细">
          <div class="inv-bento-head">
            <h2 class="inv-bento-title">支出明细 <small>{{ report.rows.length }} 项 · {{ formatCny(report.total) }}</small></h2>
            <button class="inv-btn-primary !text-xs" :disabled="loading" @click="open()">＋ 新增支出</button>
          </div>
          <div class="inv-table-wrap">
            <table class="inv-table">
              <thead><tr><th>支出日期</th><th>类别</th><th>项目</th><th>数量</th><th>单价</th><th>总支出</th><th>操作</th></tr></thead>
              <tbody>
                <tr v-for="{ item, day, pending } in report.rows" :key="item.id">
                  <td>{{ day || '—' }}</td>
                  <td>{{ item.category === 'account' ? '账号' : categories[item.category] }}</td>
                  <td class="description">
                    <template v-if="item.category === 'account'">{{ item.detail }} {{ item.name }}</template>
                    <template v-else>{{ normalizeCostLedgerBaseName(item.name) }}<small v-if="item.detail">{{ item.detail }}</small></template>
                  </td>
                  <td>{{ item.quantity }}</td>
                  <td>{{ pending ? '待补价' : formatCny(item.amountCny / item.quantity, 4) }}</td>
                  <td><b>{{ formatCny(item.amountCny) }}</b><small v-if="pending">仅含已登记金额</small></td>
                  <td v-if="item.category === 'account'"><RouterLink class="link" :to="ACCOUNT_PAYBACK_PATH">账号回本 →</RouterLink></td>
                  <td v-else>
                    <button class="link" :disabled="loading" @click="open(item)">编辑</button>
                    <button class="loss ml-4" :disabled="loading" @click="open(item, true)">删除</button>
                  </td>
                </tr>
                <tr v-if="!report.rows.length"><td colspan="7">{{ range ? '所选日期内暂无支出。' : '暂无支出，账号费用请在「账号回本」登记。' }}</td></tr>
              </tbody>
            </table>
          </div>
        </section>
      </template>
      <ExpenseDialog v-if="dialog" v-bind="dialog" @close="dialog = null" @saved="load(true)" />
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue'
import DateRangePicker from '@/components/common/DateRangePicker.vue'
import { adminAPI } from '@/api/admin'
import type { AccountPaybackSnapshot } from '@/api/admin/accountPayback'
import AppLayout from '@/components/layout/AppLayout.vue'
import { normalizeCostLedgerBaseName, type CostLedgerItem } from '@/custom/shared/costEngine'
import { costLedgerState, refreshCostLedger } from '@/custom/shared/costLedgerStore'
import { ACCOUNT_PAYBACK_PATH } from '@/custom/shared/domainNav'
import { formatCny } from '@/custom/shared/formatters'
import ExpenseDialog from './ExpenseDialog.vue'
import { buildOverview, categories, type Expense, type ExpenseRange } from './summary'

const preview = ref(false)
const loading = ref(false)
const error = ref('')
const range = ref<ExpenseRange>()
const rangeError = ref('')
const source = shallowRef<{ snapshot: AccountPaybackSnapshot; items: CostLedgerItem[] } | null>(null)
const report = computed(() => {
  if (!source.value) return null
  const { snapshot, items } = source.value
  const bound = snapshot.preview ? null : snapshot.bound_proxy_count ?? null
  return buildOverview(snapshot, items, bound, range.value)
})
function clearRange() {
  range.value = undefined
  rangeError.value = ''
}
function applyRange({ startDate, endDate }: ExpenseRange) {
  if (!startDate && !endDate) return clearRange()
  if (!startDate || !endDate || startDate > endDate) {
    rangeError.value = '请选择完整的起止日期，结束日不能早于开始日。当前筛选未变。'
    return
  }
  rangeError.value = ''
  range.value = { startDate, endDate }
}
const dialog = shallowRef<{ item?: Expense; deleting: boolean } | null>(null)
function open(item?: Expense, deleting = false) {
  dialog.value = { item, deleting }
}
async function load(saved = false) {
  dialog.value = null
  loading.value = true
  error.value = ''
  if (saved) source.value = null
  try {
    const [snapshot] = await Promise.all([adminAPI.accountPayback.getAccountPayback(), refreshCostLedger()])
    preview.value = snapshot.preview
    source.value = { snapshot, items: costLedgerState.data.items }
  } catch {
    source.value = null
    error.value = (saved ? '支出变更已提交，请勿重复录入。' : '') + '未能完整读取账号回本和支出台账，请刷新重试。'
  } finally {
    loading.value = false
  }
}
// 同标签切页时重新挂载；在其他标签页维护账号后，切回总览时也重读。
function refreshOnReturn() {
  if (!document.hidden && !loading.value && !dialog.value) void load()
}
onMounted(() => {
  document.addEventListener('visibilitychange', refreshOnReturn)
  void load()
})
onUnmounted(() => document.removeEventListener('visibilitychange', refreshOnReturn))
</script>

<style scoped>
.overview { color: var(--inv-ink); font-size: 0.875rem; font-variant-numeric: tabular-nums; }
.overview section { flex-shrink: 0; }
.overview small { display: block; color: var(--inv-muted); font-size: 0.76rem; font-weight: 400; }
.formula { display: grid; grid-template-columns: 1fr auto 1fr auto 1fr; align-items: center; gap: 1.5rem; padding: .5rem 0; }
.formula > span { color: var(--inv-muted); font-size: 1.5rem; }
.formula strong { display: block; font-size: clamp(1.5rem, 2.35vw, 2.25rem); letter-spacing: -.035em; line-height: 1.6; overflow-wrap: anywhere; }
.coverage { display: flex; align-items: center; gap: 1rem; font-size: .81rem; margin-top: .8rem; }
.track { height: .55rem; border-radius: 1rem; background: var(--inv-surface-hover); overflow: hidden; }
.coverage .track { flex: 1; }
.coverage .track div { height: 100%; background: var(--inv-emerald); }
.notice { background: var(--inv-amber-soft); color: var(--inv-amber); font-size: .81rem; padding: .65rem .8rem; border-radius: .55rem; margin-top: .9rem; }
.parts { display: grid; grid-template-columns: repeat(auto-fit, minmax(10.5rem, 1fr)); gap: .9rem; padding: .5rem 0 .25rem; }
.parts b { display: block; font-size: 1.17rem; margin: .22rem 0; }
.parts i { width: .55rem; height: .55rem; border-radius: 50%; }
.account { background: var(--inv-accent-bright); }
.proxy { background: #0d9488; }
.server { background: #8b5cf6; }
.domain { background: #f59e0b; }
.other { background: #94a3b8; }
.link { color: var(--inv-accent); font-size: .82rem; }
.loss { color: var(--inv-rose); }
.gain { color: var(--inv-emerald); }
.link:hover, button.loss:hover { text-decoration: underline; }
.inv-table td.description { min-width: 10rem; max-width: 25rem; white-space: normal; overflow-wrap: anywhere; }
.inv-table :is(td, th):nth-child(n+4) { text-align: right; }
@media (min-width: 761px) {
  .period :deep(.date-picker-dropdown) { left: auto; right: 0; }
}
@media (max-width: 760px) {
  .range-tools { position: relative; width: 100%; }
  .period :deep(.relative) { position: static; }
  .period :deep(.date-picker-dropdown) { width: 100%; min-width: 0; left: 0; }
  .period :deep(.date-picker-custom) { flex-direction: column; align-items: stretch; }
  .period :deep(.date-picker-separator) { display: none; }
  .formula { grid-template-columns: 1fr; gap: .75rem; }
  .formula > span { display: none; }
  .formula > div { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 0 .75rem; }
  .formula strong { text-align: right; font-size: 1.3rem; }
  .formula small { grid-column: span 2; }
  .parts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
