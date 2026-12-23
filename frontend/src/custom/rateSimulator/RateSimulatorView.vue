<template>
  <AppLayout>
    <main class="inv-cockpit simulator">
      <header class="inv-cockpit-head">
        <div>
          <div class="inv-cockpit-title-row">
            <h1 class="inv-cockpit-title">倍率试算</h1>
            <span class="inv-status">{{ preview ? '本地快照 · 非实时' : '只读模拟' }}</span>
          </div>
          <p class="inv-cockpit-desc mt-1">假设新账号和参考批次用量相同，算一算卖多少能回本。不会修改线上倍率。</p>
        </div>
        <button class="inv-btn-ghost !text-xs" :disabled="loading" @click="load">{{ loading ? '读取中…' : '刷新样本' }}</button>
      </header>
      <p v-if="error" class="negative" role="alert">{{ error }}</p>
      <template v-else-if="!loading">
        <p v-if="!options.length" class="inv-bento-card">暂无符合条件的单期样本。请核对账号平台、套餐与购入日期。</p>
        <template v-else>
          <section class="inv-bento-card controls" aria-label="参考样本与采购条件">
            <div class="flex flex-wrap items-center gap-3">
              <Select :model-value="typeKey" :options="options" aria-label="参考账号类型" class="w-52" @update:model-value="changeType" />
              <div class="period flex items-center gap-2">
                <span>首购日期</span>
                <DateRangePicker :start-date="range.startDate" :end-date="range.endDate" @change="chooseRange" />
              </div>
              <button class="link" @click="latest">最近一批</button>
              <button class="link" @click="chooseRange({ startDate: '', endDate: '' })">全部日期</button>
              <button class="link ml-auto" :disabled="!selected.length" @click="useSample">按样本均价和数量填入</button>
            </div>
            <p v-if="dateError" role="alert" class="negative">{{ dateError }}</p>
            <div class="inputs">
              <label>购入单价（元）<input v-model.number="form.price" name="price" type="number" class="input" min="0.0001" step="0.0001" placeholder="填入单价" /></label>
              <label>购买数量（个）<input v-model.number="form.count" name="count" type="number" class="input" min="1" step="1" /></label>
              <label>模拟销售倍率<input v-model.number="form.rate" name="rate" type="number" class="input" min="0.0001" step="0.0001" /></label>
              <label title="填这批账号需要承担的代理、服务器等费用合计；不分摊填 0">整批其他成本（元）<input v-model.number="form.extra" name="extra" type="number" class="input" min="0" step="0.01" /></label>
              <label>单号目标毛利（元）<input v-model.number="form.target" name="target" type="number" class="input" min="0" step="0.01" /></label>
              <label>用量截止日<input v-model="form.asOf" name="asOf" type="date" class="input" :readonly="!preview" :min="selected[0]?.day" /></label>
            </div>
            <p class="hint">
              参考 {{ selected.length }} 个账号<span v-if="selected.length"> · 首购 {{ firstDay }}{{ firstDay !== selected[0].day ? ' 至 ' + selected[0].day : '' }} · {{ averagePrice == null ? '样本价格不全，请手填单价' : `均价 ${formatCny(averagePrice, 4)}` }}</span>。其他成本填本批分摊总额，不分摊填 0。
              <span v-if="preview">快照截止日仅用于估算天数，不会截取历史用量。</span>
            </p>
          </section>
          <p v-if="!selected.length" class="inv-bento-card">该时间范围内没有此类型的单期样本，请调整首购日期。</p>
          <p v-else-if="!result" role="alert" class="negative">请填写正数单价、倍率和正整数数量，其他成本和目标毛利不能为负或留空。</p>
          <template v-else>
            <section class="inv-kpi-strip" aria-label="模拟结果" aria-live="polite">
              <div class="inv-kpi-card">
                <span class="inv-kpi-card-top">整批保本倍率</span>
                <strong class="inv-kpi-card-val">{{ multiple(result.breakEven) }}</strong>
                <span class="hint">每号投入 {{ formatCny(result.cost, 4) }}</span>
              </div>
              <div class="inv-kpi-card">
                <span class="inv-kpi-card-top">平均每号毛利</span>
                <strong class="inv-kpi-card-val" :class="tone(result.current.profit)">{{ signed(result.current.profit) }}</strong>
                <span class="hint">每号计费 {{ formatCny(result.current.billed) }}</span>
              </div>
              <div class="inv-kpi-card">
                <span class="inv-kpi-card-top">整批毛利 · {{ form.count }} 个</span>
                <strong class="inv-kpi-card-val" :class="tone(result.current.total)">{{ signed(result.current.total) }}</strong>
                <span class="hint">总投入 {{ formatCny(result.cost * form.count) }}</span>
              </div>
              <div class="inv-kpi-card">
                <span class="inv-kpi-card-top">目标毛利所需倍率</span>
                <strong class="inv-kpi-card-val">{{ multiple(result.targetRate) }}</strong>
                <span class="hint">平均每号赚 {{ formatCny(form.target) }}</span>
              </div>
            </section>
            <section class="inv-bento-card">
              <div class="inv-bento-head">
                <h2 class="inv-bento-title">不同倍率，能回本多少？</h2>
                <span class="hint">点倍率带入试算 · 样本均产出 {{ formatUsd(result.mean) }}（官方价）</span>
              </div>
              <p class="callout">
                <template v-if="result.mean > 0">
                  按 {{ multiple(form.rate) }} 计费，样本中 <b>{{ result.current.paid }} / {{ result.count }}</b> 个能回本。
                  <template v-if="result.current.days != null">按平均日用量估算，整批约 <b>{{ days(result.current.days) }}</b> 回本。</template>
                  <template v-else>{{ form.asOf ? '请核对截止日是否早于首购日。' : '填入快照用量截止日后，可估算整批回本天数。' }}</template>
                </template>
                <template v-else>参考账号累计用量为零，无法反推保本倍率或天数。</template>
              </p>
              <div class="inv-table-wrap">
                <table class="inv-table">
                  <thead><tr><th>倍率</th><th>样本回本比例</th><th>单号计费</th><th>单号毛利</th><th>整批毛利</th><th>回本估时</th></tr></thead>
                  <tbody>
                    <tr v-for="row in result.rows" :key="row.multiplier" :class="{ chosen: row.multiplier === form.rate }">
                      <td>
                        <button class="link font-semibold" :aria-pressed="row.multiplier === form.rate" @click="form.rate = row.multiplier">{{ multiple(row.multiplier) }}</button>
                        <small v-if="row.multiplier === result.breakEven">保本</small>
                        <small v-else-if="row.multiplier === result.targetRate">目标</small>
                        <small v-else-if="row.multiplier === form.rate">试算</small>
                      </td>
                      <td><div class="flex items-center gap-2"><div class="bar"><i :style="{ width: row.share * 100 + '%' }" /></div>{{ row.paid }}/{{ result.count }} · {{ (row.share * 100).toFixed(1) }}%</div></td>
                      <td>{{ formatCny(row.billed) }}</td>
                      <td><span :class="tone(row.profit)">{{ signed(row.profit) }}</span></td>
                      <td><b :class="tone(row.total)">{{ signed(row.total) }}</b></td>
                      <td>{{ days(row.days) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
            <section class="inv-bento-card">
              <div class="inv-bento-head">
                <h2 class="inv-bento-title">用量变化时的毛利</h2>
                <span class="hint">假设每个新号都达到相同产出 · 当前 {{ multiple(form.rate) }}</span>
              </div>
              <div class="scenarios">
                <div v-for="s in result.scenarios" :key="s.label">
                  <b>{{ s.label }} · P{{ s.point }}</b><span class="hint">单号产出 {{ formatUsd(s.standard) }}</span>
                  <strong :class="tone(s.total)">{{ signed(s.total) }}</strong>
                  <span class="hint">整批毛利 · 每号 {{ signed(s.profit) }} · 保本 {{ multiple(s.rate) }}</span>
                </div>
              </div>
              <p class="hint mt-3">
                样本包含 {{ result.zero }} 个零用量账号，不按状态剔除。{{ excluded ? `全库另有 ${excluded} 个多期、资料不全或套餐不一致的账号未计入。` : '' }}
                {{ result.count < 5 ? '样本少于 5 个，分位数参考有限。' : '' }}
                按已观察的累计用量试算，不外推整月，不代表充值实收。
              </p>
              <details class="hint mt-2">
                <summary>计算方法与限制</summary>
                <p>单号计费 = 样本平均官方价用量 × 模拟倍率，不乘汇率。单号毛利 = 计费 − 购入价 − 整批其他成本 ÷ 数量。</p>
                <p>保本和目标倍率按均值反推，向上取四位小数。样本回本比例按每个账号分别判断，不是新号回本概率。P25、P50、P75 分别取样本产出的下四分位、中位、上四分位。</p>
                <p>回本估时 = 单号投入 ÷（样本总产出 ÷ 累计观察天数 × 倍率）。每号从购入日起算到截止日或更早的套餐到期日，含首尾。仅为日均速度估算，不是实际回本日期，超出套餐有效期不保证能回本。</p>
              </details>
            </section>
          </template>
        </template>
      </template>
    </main>
  </AppLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, shallowRef } from 'vue'
import AppLayout from '@/components/layout/AppLayout.vue'
import Select from '@/components/common/Select.vue'
import DateRangePicker from '@/components/common/DateRangePicker.vue'
import { getAccountPayback } from '@/api/admin/accountPayback'
import { calendarDay } from '@/custom/shared/accountHistory'
import { formatCny, formatUsd } from '@/custom/shared/formatters'
import { DEFAULT_SELL_MULTIPLIER } from '@/custom/shared/costEngine'
import { collectSamples, referencePrice, simulate, type Inputs, type Sample } from './simulation'

const samples = shallowRef<Sample[]>([])
const excluded = ref(0)
const preview = ref(false)
const loading = ref(true)
const error = ref('')
const dateError = ref('')
const typeKey = ref('')
const range = ref({ startDate: '', endDate: '' })
const form = reactive<Inputs>({ price: 0, count: 1, rate: DEFAULT_SELL_MULTIPLIER, extra: 0, target: 5, asOf: '' })
const options = computed(() => Array.from(new Map(samples.value.map(s => [s.key, s.label])), ([value, label]) => ({ value, label })))
const typed = computed(() => samples.value.filter(s => s.key === typeKey.value))
const selected = computed(() => typed.value.filter(s => !range.value.startDate || (s.day >= range.value.startDate && s.day <= range.value.endDate)))
const firstDay = computed(() => selected.value[selected.value.length - 1]?.day)
const averagePrice = computed(() => referencePrice(selected.value))
const result = computed(() => simulate(selected.value, form))

function chooseRange({ startDate, endDate }: { startDate: string; endDate: string }) {
  if (!!startDate !== !!endDate || startDate > endDate) {
    dateError.value = '请选择完整的起止日期，结束日不能早于开始日。'
    return
  }
  dateError.value = ''
  range.value = { startDate, endDate }
}
function latest() {
  const day = typed.value[0]?.day ?? ''
  chooseRange({ startDate: day, endDate: day })
}
function useSample() {
  form.price = averagePrice.value ?? 0
  form.count = selected.value.length || 1
}
function changeType(value: unknown) {
  if (typeof value !== 'string') return
  typeKey.value = value
  latest()
  useSample()
}
async function load() {
  loading.value = true
  error.value = ''
  try {
    const snapshot = await getAccountPayback()
    const history = collectSamples(snapshot)
    samples.value = history.samples
    excluded.value = history.excluded
    if (snapshot.preview !== preview.value) form.asOf = ''
    preview.value = snapshot.preview
    if (!preview.value) form.asOf = calendarDay(new Date().toISOString())
    if (!typed.value.length) changeType(options.value.find(o => o.value === 'openai:plus')?.value ?? options.value[0]?.value ?? '')
  } catch {
    error.value = '读取账号回本样本失败，请刷新重试。'
  } finally {
    loading.value = false
  }
}
function multiple(value: number | null) { return value == null ? '—' : `${value}x` }
function days(value: number | null) { return value == null ? '—' : value < 0.1 ? '< 0.1 天' : `${value.toFixed(1)} 天` }
function tone(value: number) { return Math.abs(value) < 0.005 ? '' : value > 0 ? 'positive' : 'negative' }
function signed(value: number) { return (tone(value) ? value > 0 ? '+' : '−' : '') + formatCny(Math.abs(value)) }
onMounted(load)
</script>

<style scoped>
.simulator { color: var(--inv-ink); font-variant-numeric: tabular-nums; font-size: .84rem; }
.simulator > * { flex-shrink: 0; min-width: 0; }
.controls { gap: .85rem; overflow: visible; }
.inputs, .scenarios { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: .75rem; }
.inputs label, .hint { font-size: .77rem; color: var(--inv-muted); line-height: 1.6; }
.inputs input { margin-top: .25rem; width: 100%; min-width: 0; font-size: .875rem; }
.simulator :is(strong, b) { overflow-wrap: anywhere; }
.simulator .link { color: var(--inv-accent); }
.simulator .link:hover { text-decoration: underline; }
.simulator .positive { color: var(--inv-emerald); }
.simulator .negative { color: var(--inv-rose); }
.callout { padding: .6rem .8rem; margin-bottom: .4rem; border-radius: .6rem; background: var(--inv-surface-subtle); }
.inv-table :is(td,th) { padding-block: .63rem; text-align: right; }
.inv-table :is(td,th):nth-child(-n+2) { text-align: left; }
.inv-table .chosen { background: var(--inv-accent-soft); }
.inv-table small { color: var(--inv-muted); margin-left: .5rem; }
.bar { width: 5rem; height: .38rem; border-radius: 1rem; background: var(--inv-border); overflow: hidden; }
.bar i { display: block; height: 100%; background: var(--inv-accent-bright); }
.scenarios { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.scenarios > div { padding: .85rem; border: 1px solid var(--inv-border); border-radius: .75rem; }
.scenarios b { margin-right: .65rem; }
.scenarios strong { display: block; margin: .28rem 0; font-size: 1.2rem; }
summary { cursor: pointer; }
@media (max-width: 1240px) { .inputs { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 680px) {
  .inputs { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .scenarios { grid-template-columns: 1fr; }
  .period { position: relative; width: 100%; flex-wrap: wrap; }
  .period :deep(.relative) { position: static; }
  .period :deep(.date-picker-dropdown) { width: 100%; min-width: 0; }
  .period :deep(.date-picker-custom) { flex-direction: column; align-items: stretch; }
  .period :deep(.date-picker-separator) { display: none; }
}
</style>
