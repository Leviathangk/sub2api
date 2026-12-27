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
            <div class="quota-input">
              <div class="flex items-baseline justify-between gap-1">
                <label for="weekly-quota">每周额度（$）</label>
                <button v-if="defaultQuota != null && quota !== defaultQuota" type="button" class="link text-xs" @click="quota = defaultQuota">恢复默认</button>
              </div>
              <input id="weekly-quota" v-model.number="quota" name="weeklyQuota" type="number" class="input" min="0.0001" step="any"
                placeholder="填写官方价等值" aria-describedby="quota-help" :aria-invalid="invalidQuota" />
            </div>
          </div>
          <p id="quota-help" class="hint">
            每周额度只影响满额预估。{{ defaultQuota == null ? '该套餐暂无默认估值，可手填。' : `套餐估值 ${formatUsd(defaultQuota)} / 周。` }}
            <span v-if="invalidQuota" role="alert" class="negative">请填写大于 0 的每周额度。</span>
          </p>
        </section>
        <p v-if="!sample && !validQuota" class="hint">暂无历史样本，填写每周额度后可单独试算满额收益。</p>
        <p v-else-if="!result" role="alert" class="negative">买价和倍率请填正数，使用周数请填正整数。</p>
        <template v-else>
          <section class="comparison" aria-label="单号试算结果" aria-live="polite">
            <article v-for="scenario in scenarios" :key="scenario.key" class="inv-bento-card" :class="scenario.key">
              <div class="inv-bento-head">
                <h2 class="inv-bento-title">{{ scenario.title }}</h2>
                <span v-if="scenario.data" class="hint">{{ formatUsd(scenario.data.weekly) }} / 周（官方价）</span>
              </div>
              <template v-if="scenario.data">
                <div class="metrics">
                  <div><span>{{ form.weeks }} 周毛利</span><strong :class="tone(scenario.data.profit)">{{ signed(scenario.data.profit) }}</strong></div>
                  <div><span>预计计费</span><strong>{{ formatCny(scenario.data.billed) }}</strong></div>
                  <div><span>保本倍率</span><strong>{{ multiple(scenario.data.breakEven) }}</strong></div>
                  <div><span>预计回本时间</span><strong>{{ days(scenario.data.days) }}</strong></div>
                </div>
                <p v-if="scenario.key === 'historical' && sample" class="hint">
                  截至 {{ asOf }} · {{ sample.count }} 个同类型账号 · 每号观察 {{ sample.shortest }}{{ sample.shortest === sample.longest ? '' : `–${sample.longest}` }} 天。
                  <span v-if="sample.short || sample.count < 5">{{ sample.short ? '观察不足一周' : '样本少于 5 个' }}，仅供参考。</span>
                </p>
                <p v-else class="hint">{{ quota === defaultQuota ? '按套餐估值' : '按手填额度' }}假设每周用满，不是官方固定上限。</p>
              </template>
              <p v-else class="hint">{{ scenario.key === 'full' ? '填写有效的每周额度后即可估算。' : '缺少有效观察期，暂无历史估算。' }}</p>
            </article>
          </section>
          <section class="inv-bento-card">
            <div class="inv-bento-head">
              <h2 class="inv-bento-title">不同倍率下，1 个账号用 {{ form.weeks }} 周能赚多少？</h2>
              <span class="hint">点击倍率带入试算，不影响实际计费</span>
            </div>
            <div class="inv-table-wrap">
              <table class="inv-table">
                <thead>
                  <tr><th rowspan="2">销售倍率</th><th colspan="5" scope="colgroup">按历史用量</th><th colspan="4" scope="colgroup">按满额估算</th></tr>
                  <tr><th>预计计费</th><th>预计毛利</th><th>回本倍数</th><th>回本周期</th><th>样本达标</th><th>预计计费</th><th>预计毛利</th><th>回本倍数</th><th>回本周期</th></tr>
                </thead>
                <tbody>
                  <tr v-for="row in result.rows" :key="row.multiplier" :class="{ chosen: row.multiplier === form.rate }">
                    <td>
                      <button class="link" :aria-pressed="row.multiplier === form.rate" @click="form.rate = row.multiplier">{{ multiple(row.multiplier) }}</button>
                      <small v-if="row.multiplier === result.current.historical?.breakEven">历史保本</small>
                      <small v-if="row.multiplier === result.current.full?.breakEven">满额保本</small>
                    </td>
                    <template v-for="key in modes" :key="key">
                      <td :class="{ start: key === 'full' }">{{ row[key] ? formatCny(row[key].billed) : '—' }}</td>
                      <td><b v-if="row[key]" :class="tone(row[key].profit)">{{ signed(row[key].profit) }}</b><span v-else>—</span></td>
                      <td>{{ row[key] ? row[key].multiple.toFixed(2) + ' 倍' : '—' }}</td>
                      <td>{{ row[key] ? days(row[key].days) : '—' }}</td>
                      <td v-if="key === 'historical'">{{ sample && row.paid != null ? `${row.paid}/${sample.count} · ${(row.paid / sample.count * 100).toFixed(1)}%` : '—' }}</td>
                    </template>
                  </tr>
                </tbody>
              </table>
            </div>
            <div class="formula hint">
              <b>毛利 = 每周官方价用量 × 使用周数 × 销售倍率 − 买价</b>
              <template v-for="scenario in scenarios" :key="scenario.key">
                <p v-if="scenario.data">{{ scenario.title }}：{{ formatUsd(scenario.data.weekly, 4) }} × {{ form.weeks }} 周 × {{ multiple(form.rate) }} − {{ formatCny(form.price, 4) }} ≈ {{ signed(scenario.data.profit) }}</p>
              </template>
              <p>正常样本假设每周用量不变，已无效样本最多计入历史实绩。按未舍入值计算，不换汇，不含续费和其他支出。</p>
              <details>
                <summary>样本与回本口径</summary>
                优先选满 7 天的同套餐单期账号，保留闲置、零用量及提前无效的样本。观察期从首购日到统计日、到期日、无效日中最早一天，含首尾。
                历史周用量按各号累计官方价用量 ÷ 观察天数 × 7 推算，已无效账号在试算期内不超过实际累计用量，再折成周均。样本达标比例不代表实际回本概率。
              </details>
            </div>
          </section>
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
import { collectSamples, fullWeekEstimates, referencePrice, simulate, weeklySample, type Inputs, type Sample } from './simulation'

const samples = shallowRef<Sample[]>([])
const preview = ref(false)
const asOf = ref('')
const loading = ref(true)
const error = ref('')
const typeKey = ref('')
const form = reactive<Inputs>({ price: 0, rate: DEFAULT_SELL_MULTIPLIER, weeks: 4 })
const options = computed(() => {
  const types = new Map(samples.value.map(s => [s.key, s.label]))
  for (const [key, estimate] of fullWeekEstimates) types.set(key, estimate.label)
  return Array.from(types, ([value, label]) => ({ value, label }))
})
const typed = computed(() => samples.value.filter(s => s.key === typeKey.value))
const sample = computed(() => weeklySample(typed.value, asOf.value))
const defaultQuota = computed(() => fullWeekEstimates.get(typeKey.value)?.weekly)
const quota = ref<number | ''>('')
const validQuota = computed(() => typeof quota.value === 'number' && Number.isFinite(quota.value) && quota.value > 0)
const invalidQuota = computed(() => !validQuota.value && (quota.value !== '' || defaultQuota.value != null))
const result = computed(() => simulate(sample.value, form, typeKey.value, quota.value))
const modes = ['historical', 'full'] as const
const scenarios = computed(() => modes.map(key => ({
  key, title: key === 'historical' ? '历史用量预估' : '满额收益预估', data: result.value?.current[key],
})))

function changeType(value: unknown) {
  if (typeof value !== 'string' || value === typeKey.value) return
  typeKey.value = value
  quota.value = defaultQuota.value ?? ''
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
    if (!options.value.some(o => o.value === typeKey.value)) changeType('openai:plus')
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
.inputs { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 1rem; }
.inputs label, .hint { font-size: .78rem; color: var(--inv-muted); line-height: 1.65; }
.inputs label { display: block; margin-bottom: .3rem; }
.inputs input { width: 100%; min-width: 0; font-size: .875rem; }
.simulator :is(strong, b) { overflow-wrap: anywhere; }
.link { color: var(--inv-accent); font-weight: 600; }
.link:hover { text-decoration: underline; }
.simulator .positive { color: var(--inv-emerald); }
.simulator .negative { color: var(--inv-rose); }
.formula { padding: .8rem; margin-top: .8rem; border-radius: .6rem; background: var(--inv-surface-subtle); }
.comparison { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
.comparison article { min-width: 0; }
.comparison .historical { border-top: 3px solid var(--inv-accent-bright); }
.comparison .full { border-top: 3px solid var(--inv-emerald); }
.metrics { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .8rem 1rem; margin: .3rem 0 .8rem; }
.metrics span { color: var(--inv-muted); font-size: .78rem; }
.metrics strong { display: block; font-size: 1.15rem; letter-spacing: -.03em; }
.metrics div:first-child strong { font-size: 1.4rem; }
.inv-table th[colspan] { text-align: center; }
.inv-table :is(th[colspan], .start, thead tr:nth-child(2) th:is(:first-child, :nth-child(6))) { border-left: 1px solid var(--inv-border); }
.inv-table :is(td,th) { padding-block: .65rem; text-align: right; }
.inv-table :is(td,th[rowspan]):first-child { text-align: left; padding-left: .5rem; }
.inv-table .chosen { background: var(--inv-accent-soft); }
.inv-table small { color: var(--inv-muted); margin-left: .5rem; }
summary { cursor: pointer; margin-top: .3rem; }
@media (max-width: 1250px) { .inputs { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 900px) { .quota-input { grid-column: 1 / -1; } .comparison { grid-template-columns: 1fr; } .inputs { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
