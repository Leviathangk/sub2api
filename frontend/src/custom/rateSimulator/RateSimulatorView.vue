<template>
  <AppLayout>
    <main class="inv-cockpit simulator">
      <header class="inv-cockpit-head">
        <div class="inv-cockpit-title-row">
          <h1 class="inv-cockpit-title">倍率试算</h1>
          <span class="inv-status">单账号 · {{ preview ? '本地快照' : '只读模拟' }}</span>
        </div>
        <button class="inv-btn-ghost !text-xs" :disabled="loading" @click="load">{{ loading ? '读取中…' : '刷新样本' }}</button>
      </header>
      <p v-if="error" class="negative" role="alert">{{ error }}</p>
      <template v-else-if="!loading">
        <p v-if="!options.length" class="inv-bento-card">暂无符合条件的单期账号样本。</p>
        <template v-else>
          <section class="inv-bento-card controls" aria-label="单号试算条件">
            <div class="inputs">
              <div>
                <label for="account-type">账号类型</label>
                <Select id="account-type" :model-value="typeKey" :options="options" aria-label="账号类型" @update:model-value="changeType" />
              </div>
              <div>
                <label for="price">账号买价（元）</label>
                <input id="price" v-model.number="form.price" name="price" type="number" class="input" min="0.0001" step="0.0001" placeholder="花了多少钱" />
              </div>
              <div>
                <label for="rate">销售倍率</label>
                <input id="rate" v-model.number="form.rate" name="rate" type="number" class="input" min="0.0001" step="0.0001" />
              </div>
              <div>
                <label for="weeks">使用周数<span v-if="result"> · {{ form.weeks * 7 }} 天</span></label>
                <input id="weeks" v-model.number="form.weeks" name="weeks" type="number" class="input" min="1" step="1" />
              </div>
            </div>
            <p v-if="sample" class="hint">
              截至 {{ asOf }}，参考 {{ sample.count }} 个同类型账号，每个观察 {{ sample.shortest }}{{ sample.shortest === sample.longest ? '' : `–${sample.longest}` }} 天。
              折算单号每周用量约 <b>{{ formatUsd(sample.mean) }}</b>（官方价）。
              <span v-if="sample.short || sample.count < 5">{{ sample.short ? '观察不足一周' : '样本少于 5 个' }}，估算仅供参考。</span>
            </p>
          </section>
          <p v-if="!sample" role="alert" class="hint">缺少有效的观察期或快照截止日，无法折算周用量。</p>
          <p v-else-if="!result" role="alert" class="negative">买价和倍率请填正数，使用周数请填正整数。</p>
          <template v-else>
            <section class="inv-kpi-strip" aria-label="单号试算结果" aria-live="polite">
              <div class="inv-kpi-card">
                <span class="inv-kpi-card-top">{{ form.weeks }} 周保本倍率</span>
                <strong class="inv-kpi-card-val">{{ multiple(result.breakEven) }}</strong>
                <span class="hint">按平均用量计算</span>
              </div>
              <div class="inv-kpi-card">
                <span class="inv-kpi-card-top">预计计费</span>
                <strong class="inv-kpi-card-val">{{ formatCny(result.current.billed) }}</strong>
                <span class="hint">{{ form.weeks }} 周用量约 {{ formatUsd(result.standard) }}</span>
              </div>
              <div class="inv-kpi-card">
                <span class="inv-kpi-card-top">预计毛利</span>
                <strong class="inv-kpi-card-val" :class="tone(result.current.profit)">{{ signed(result.current.profit) }}</strong>
                <span class="hint">只扣一次账号买价</span>
              </div>
              <div class="inv-kpi-card">
                <span class="inv-kpi-card-top">预计回本时间</span>
                <strong class="inv-kpi-card-val">{{ days(result.current.days) }}</strong>
                <span class="hint">{{ result.current.multiple >= 1 ? '预计周期内可回本' : '预计周期内未回本' }}</span>
              </div>
            </section>
            <section class="inv-bento-card">
              <div class="inv-bento-head">
                <h2 class="inv-bento-title">不同倍率下，1 个账号用 {{ form.weeks }} 周能赚多少？</h2>
                <span class="hint">点击倍率带入试算，不影响实际计费</span>
              </div>
              <div class="inv-table-wrap">
                <table class="inv-table">
                  <thead><tr><th>销售倍率</th><th>预计计费</th><th>预计毛利</th><th>回本倍数</th><th>预计回本时间</th><th>样本预计回本比例</th></tr></thead>
                  <tbody>
                    <tr v-for="row in result.rows" :key="row.multiplier" :class="{ chosen: row.multiplier === form.rate }">
                      <td>
                        <button class="link" :aria-pressed="row.multiplier === form.rate" @click="form.rate = row.multiplier">{{ multiple(row.multiplier) }}</button>
                        <small v-if="row.multiplier === result.breakEven">保本</small>
                        <small v-else-if="row.multiplier === form.rate">当前</small>
                      </td>
                      <td>{{ formatCny(row.billed) }}</td>
                      <td><b :class="tone(row.profit)">{{ signed(row.profit) }}</b></td>
                      <td>{{ row.multiple.toFixed(2) }} 倍</td>
                      <td>{{ days(row.days) }}</td>
                      <td>{{ row.paid }}/{{ sample.count }} · {{ (row.share * 100).toFixed(1) }}%</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div class="formula hint">
                <b>怎么算的？</b> 同类型账号按各自累计官方价用量 ÷ 观察天数 × 7，再取平均。
                <p>{{ formatUsd(sample.mean, 4) }} / 周 × {{ form.weeks }} 周 × {{ multiple(form.rate) }} − {{ formatCny(form.price, 4) }} ≈ {{ signed(result.current.profit) }}</p>
                <p>假设每周用量不变，不是固定额度或满月实绩。按未舍入值计算，不换汇，不含续费和其他支出。</p>
                <details>
                  <summary>样本与回本口径</summary>
                  优先选覆盖至少 7 个自然日的同套餐单期账号，保留闲置、失效和零用量账号。观察期从首购日至统计截止日或更早的套餐到期日，含首尾。
                  样本比例按各号周用量分别推算，不代表实际回本概率。回本时间按买价除以日均计费估计；改变周数只改变累计计费，不改变日均速度。
                </details>
              </div>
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
import { getAccountPayback } from '@/api/admin/accountPayback'
import { calendarDay } from '@/custom/shared/accountHistory'
import { formatCny, formatUsd } from '@/custom/shared/formatters'
import { DEFAULT_SELL_MULTIPLIER } from '@/custom/shared/costEngine'
import { collectSamples, referencePrice, simulate, weeklySample, type Inputs, type Sample } from './simulation'

const samples = shallowRef<Sample[]>([])
const preview = ref(false)
const asOf = ref('')
const loading = ref(true)
const error = ref('')
const typeKey = ref('')
const form = reactive<Inputs>({ price: 0, rate: DEFAULT_SELL_MULTIPLIER, weeks: 4 })
const options = computed(() => Array.from(new Map(samples.value.map(s => [s.key, s.label])), ([value, label]) => ({ value, label })))
const typed = computed(() => samples.value.filter(s => s.key === typeKey.value))
const sample = computed(() => weeklySample(typed.value, asOf.value))
const result = computed(() => simulate(sample.value, form))

function changeType(value: unknown) {
  if (typeof value !== 'string' || value === typeKey.value) return
  typeKey.value = value
  const latest = typed.value[0]?.day
  form.price = referencePrice(typed.value.filter(row => row.day === latest)) ?? 0
}
async function load() {
  loading.value = true
  error.value = ''
  try {
    const snapshot = await getAccountPayback()
    samples.value = collectSamples(snapshot).samples
    preview.value = snapshot.preview
    asOf.value = snapshot.preview ? snapshot.snapshot_day ?? '' : calendarDay(new Date().toISOString())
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
.controls { gap: .85rem; }
.inputs { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 1rem; }
.inputs label, .hint { font-size: .78rem; color: var(--inv-muted); line-height: 1.65; }
.inputs label { display: block; margin-bottom: .3rem; }
.inputs input { width: 100%; min-width: 0; font-size: .875rem; }
.simulator :is(strong, b) { overflow-wrap: anywhere; }
.link { color: var(--inv-accent); font-weight: 600; }
.link:hover { text-decoration: underline; }
.simulator .positive { color: var(--inv-emerald); }
.simulator .negative { color: var(--inv-rose); }
.formula { padding: .8rem; margin-top: .8rem; border-radius: .6rem; background: var(--inv-surface-subtle); }
.formula p:first-of-type { color: var(--inv-ink); font-weight: 600; margin: .2rem 0; }
.inv-table :is(td,th) { padding-block: .65rem; text-align: right; }
.inv-table :is(td,th):first-child { text-align: left; padding-left: .5rem; }
.inv-table .chosen { background: var(--inv-accent-soft); }
.inv-table small { color: var(--inv-muted); margin-left: .5rem; }
summary { cursor: pointer; margin-top: .3rem; }
@media (max-width: 900px) { .inputs { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
