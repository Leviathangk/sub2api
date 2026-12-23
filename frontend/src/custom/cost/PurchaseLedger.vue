<template>
  <section class="grid grid-cols-1 gap-4 xl:grid-cols-12">
    <div class="inv-bento-card min-w-0 xl:col-span-8" data-chart-card>
      <div class="inv-bento-head">
        <h2 class="inv-bento-title">采购成本台账 · {{ report.rows.length }} 项 · {{ formatCny(report.totalCashCny) }}</h2>
        <div class="flex items-center gap-3">
          <button class="text-xs" :disabled="loading" @click="emit('refresh')">{{ loading ? '刷新中…' : '刷新台账' }}</button>
          <ChartFullscreenButton />
        </div>
      </div>
      <div class="inv-table-wrap">
        <table class="inv-table inv-table--compact purchases">
          <thead>
            <tr>
              <th>采购项目</th><th>总支出</th><th>平均单价</th><th>当期摊销</th>
              <th>账号状态</th><th>计费金额</th><th>官方原价</th><th>单位成本</th><th>成本倍率</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="row in report.rows" :key="row.item.id">
              <tr class="purchase-row">
                <td>
                  <button v-if="row.details.length" class="batch" :aria-expanded="expanded === row.item.id"
                    @click="expanded = expanded === row.item.id ? '' : row.item.id">
                    <span aria-hidden="true">{{ expanded === row.item.id ? '▾' : '▸' }}</span>
                    {{ composeCostLedgerItemName(row.item) }}
                  </button>
                  <span v-else>{{ composeCostLedgerItemName(row.item) }}</span>
                  <small>{{ row.day || '日期未填' }}<span v-if="row.item.detail"> · {{ row.item.detail }}</span></small>
                </td>
                <td><b>{{ formatCny(row.item.amountCny) }}</b><small v-if="row.pending">含待补价</small></td>
                <td>{{ row.pending ? '—' : formatCny(getLedgerItemUnitPriceCny(row.item), 4) }}</td>
                <td>{{ formatCny(row.accruedCny) }}</td>
                <td>
                  <template v-if="row.details.length">
                    {{ row.aliveCount - row.cooldownCount }} 可调度
                    <small v-if="row.cooldownCount">{{ row.cooldownCount }} 暂停调度</small>
                    <small v-if="row.errorCount">{{ row.errorCount }} 非活跃</small>
                    <small v-if="row.matchedTotal < row.item.quantity">{{ row.item.quantity - row.matchedTotal }} 未匹配</small>
                  </template>
                  <span v-else>—</span>
                </td>
                <td>{{ hasUsage(row) ? formatCny(row.billed) : '—' }}</td>
                <td>{{ hasUsage(row) ? formatUsd(row.estimatedProducedUsd) : '—' }}</td>
                <td>{{ row.unitCashCnyPerUsd == null ? '—' : `${formatCny(row.unitCashCnyPerUsd, 3)}/$1` }}</td>
                <td>{{ row.unitCashCnyPerUsd == null ? '—' : `${(row.unitCashCnyPerUsd / report.fxCnyPerUsd).toFixed(3)}x` }}</td>
              </tr>
              <tr v-if="row.details.length && expanded === row.item.id" class="details">
                <td colspan="9">
                  <div class="detail-list">
                    <div class="detail-line"><b>账号邮箱</b><b>购入价</b><b>到期日</b><b>累计计费</b><b>官方原价</b></div>
                    <div v-for="d in row.details" :key="d.entry.id" class="detail-line member">
                      <span>{{ d.entry.account_email }}<small v-if="d.account?.lifecycle?.invalidated_at && !d.account.lifecycle.ambiguous">已无效 · 成本已全额计入</small></span>
                      <span>{{ d.entry.purchase_price_cny ? formatCny(d.entry.purchase_price_cny, 4) : '待补价' }}</span>
                      <span>{{ calendarDay(d.entry.expires_at) || '—' }}</span>
                      <template v-if="d.ownsUsage && d.account">
                        <span>{{ formatCny(d.account.actual_cny) }}</span><span>{{ formatUsd(d.account.official_usd) }}</span>
                      </template>
                      <span v-else class="col-span-2">{{ d.account ? '已归入最近一笔' : '未匹配' }}</span>
                    </div>
                  </div>
                </td>
              </tr>
            </template>
            <tr v-if="!report.rows.length"><td colspan="9">暂无已登记的采购记录</td></tr>
          </tbody>
        </table>
      </div>
      <div class="foot">
        账号采购合计 <b>{{ formatCny(report.accountCashCny) }}</b> · 其他支出合计 <b>{{ formatCny(report.infraCashCny) }}</b>
        · 当期摊销合计 <b>{{ formatCny(report.accruedCostCny) }}</b>
        <small>点击账号批次展开。续费逐笔计成本，同一邮箱的累计产出只归到最近一笔，不代表该期独立收益。</small>
      </div>
    </div>
    <div class="inv-bento-card min-w-0 xl:col-span-4" data-chart-card>
      <div class="inv-bento-head">
        <h2 class="inv-bento-title">账号批次成本与回本</h2>
        <ChartFullscreenButton />
      </div>
      <p v-if="!cohorts.length" class="foot">暂无账号采购记录</p>
      <div v-for="row in cohorts" :key="row.item.id" class="cohort">
        <div class="flex items-center justify-between gap-2">
          <b>{{ composeCostLedgerItemName(row.item) }}</b>
          <b>{{ row.roiMultiple == null ? '—' : `回本 ${row.roiMultiple.toFixed(2)} 倍` }}</b>
        </div>
        <small>{{ row.day || '日期未填' }} · {{ row.item.detail }} · 活跃 {{ row.aliveCount }}/{{ row.item.quantity }}</small>
        <div class="flex flex-wrap gap-x-3 mt-2">
          <span>平均单价 {{ row.pending ? '待补价' : formatCny(getLedgerItemUnitPriceCny(row.item), 4) }}</span>
          <span>单号产出 {{ hasUsage(row) ? formatUsd(row.estimatedProducedUsd / row.item.quantity) : '—' }}</span>
          <span>单位成本 {{ row.unitCashCnyPerUsd == null ? '—' : `${formatCny(row.unitCashCnyPerUsd, 3)}/$1` }}</span>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import ChartFullscreenButton from '@/custom/shared/ChartFullscreenButton.vue'
import { composeCostLedgerItemName, getLedgerItemUnitPriceCny } from '@/custom/shared/costEngine'
import { calendarDay } from '@/custom/shared/accountHistory'
import { formatCny, formatUsd } from '@/custom/shared/formatters'
import type { LinkedRow, linkedReport } from './linkedLedger'

const props = defineProps<{ report: ReturnType<typeof linkedReport>; loading: boolean }>()
const emit = defineEmits<{ refresh: [] }>()
const expanded = ref('')
const cohorts = computed(() => props.report.rows.filter(row => row.details.length))
function hasUsage(row: LinkedRow) { return row.details.some(d => d.ownsUsage && d.account) }
</script>

<style scoped>
.purchases :is(th, td) { padding: .7rem .3rem; text-align: right; font-size: .77rem; }
.purchases :is(th, td):first-child { text-align: left; }
.purchases td:first-child { max-width: 14rem; }
button { color: var(--inv-accent); }
button:hover { text-decoration: underline; }
.batch { font-weight: 600; }
small { display: block; margin-top: .18rem; font-size: .72rem; color: var(--inv-muted); white-space: normal; overflow-wrap: anywhere; }
.detail-list { max-height: 22rem; overflow: auto; }
.detail-line { display: grid; grid-template-columns: minmax(16rem, 2fr) repeat(4, minmax(6rem, 1fr)); padding: .45rem; gap: .6rem; }
.detail-line:first-child { position: sticky; top: 0; background: var(--inv-surface-subtle); }
.detail-line span:first-child { white-space: normal; overflow-wrap: anywhere; }
.foot, .cohort { font-size: .78rem; font-variant-numeric: tabular-nums; color: var(--inv-muted); padding-top: .75rem; }
.foot b, .cohort b { color: var(--inv-ink); }
.cohort { padding: .65rem; background: var(--inv-surface-subtle); border: 1px solid var(--inv-border); border-radius: .75rem; }
.cohort + .cohort { margin-top: .55rem; }
</style>
