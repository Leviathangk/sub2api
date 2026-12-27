<template>
  <AppLayout>
    <main class="inv-cockpit weekly-usage">
      <header class="inv-cockpit-head">
        <div class="inv-cockpit-title-row">
          <h1 class="inv-cockpit-title">周实际用量</h1>
          <span class="inv-status">7d 周满结算 · 实际跑出额度</span>
        </div>
        <button class="inv-btn-ghost !text-xs" :disabled="loading" @click="load">{{ loading ? '读取中…' : '刷新' }}</button>
      </header>
      <p class="hint">仅记录 7d 用量满后结算的当周实际跑出额度（非官方定价上限、非 0.3x 实扣）；同一账号同一周只写一次。</p>

      <section class="inv-bento-card controls" aria-label="筛选条件">
        <div class="inputs">
          <div>
            <label for="wu-platform">账号类型</label>
            <Select id="wu-platform" :model-value="platform" :options="platformOptions" aria-label="账号类型" @update:model-value="setPlatform" />
          </div>
          <div>
            <label for="wu-plan">套餐类型</label>
            <Select id="wu-plan" :model-value="planType" :options="planOptions" aria-label="套餐类型" @update:model-value="setPlanType" />
          </div>
        </div>
      </section>

      <p v-if="error" class="negative" role="alert">{{ error }}</p>
      <div v-else-if="loading" class="hint">正在加载周实际用量…</div>
      <div v-else-if="rows.length === 0" class="hint">暂无已结算的周实际用量</div>
      <section v-else class="inv-bento-card">
        <div class="inv-bento-head">
          <h2 class="inv-bento-title">周用量台账（{{ visibleRows.length }} 条）</h2>
        </div>
        <div class="inv-table-wrap">
          <table class="inv-table">
            <thead>
              <tr>
                <th>账号类型</th>
                <th>套餐类型</th>
                <th>账号名称</th>
                <th>周窗口</th>
                <th>周实际跑出额度</th>
                <th>请求数</th>
                <th>结算来源</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in visibleRows" :key="`${row.account_id}-${row.week_start}`">
                <td>{{ displayPlatform(row.platform) }}</td>
                <td>{{ displayPlan(row.plan_type) }}</td>
                <td class="start">{{ row.account_name }}</td>
                <td>{{ formatWindow(row.week_start, row.week_end) }}</td>
                <td><b>{{ formatAmount(row.usage_amount) }}</b></td>
                <td>{{ row.requests.toLocaleString('zh-CN') }}</td>
                <td>{{ row.source }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </main>
  </AppLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AppLayout from '@/components/layout/AppLayout.vue'
import Select from '@/components/common/Select.vue'
import { getWeeklyUsage, type WeeklyUsageRow } from './weeklyUsageApi'

const ALL = 'all'
const rows = ref<WeeklyUsageRow[]>([])
const loading = ref(true)
const error = ref('')
const platform = ref(ALL)
const planType = ref(ALL)

const platforms = computed(() => Array.from(new Set(rows.value.map(row => row.platform).filter(Boolean))).sort())
const plans = computed(() => Array.from(new Set(rows.value.map(row => row.plan_type).filter(Boolean))).sort())
const platformOptions = computed(() => [{ value: ALL, label: '全部账号类型' }, ...platforms.value.map(value => ({ value, label: displayPlatform(value) }))])
const planOptions = computed(() => [{ value: ALL, label: '全部套餐类型' }, ...plans.value.map(value => ({ value, label: displayPlan(value) }))])
const visibleRows = computed(() => rows.value.filter(row =>
  (platform.value === ALL || row.platform === platform.value) &&
  (planType.value === ALL || row.plan_type === planType.value),
))

function setPlatform(value: unknown) {
  if (typeof value === 'string') platform.value = value
}
function setPlanType(value: unknown) {
  if (typeof value === 'string') planType.value = value
}
function displayPlatform(value: string) {
  return ({ openai: 'OpenAI', anthropic: 'Claude', gemini: 'Gemini' } as Record<string, string>)[value.toLowerCase()] ?? value
}
function displayPlan(value: string) {
  return ({ plus: 'Plus', prolite: 'Pro 100', pro: 'Pro' } as Record<string, string>)[value.toLowerCase()] ?? value
}
function formatWindow(start: string, end: string) {
  return `${start.slice(0, 10)} ～ ${end.slice(0, 10)}`
}
function formatAmount(value: number) {
  return Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    rows.value = await getWeeklyUsage()
  } catch {
    error.value = '读取周实际用量失败，请刷新重试。'
  } finally {
    loading.value = false
  }
}
onMounted(load)
</script>

<style scoped>
.weekly-usage { color: var(--inv-ink); font-variant-numeric: tabular-nums; font-size: .84rem; }
.weekly-usage > * { flex-shrink: 0; min-width: 0; }
.controls { gap: .85rem; }
.inputs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; max-width: 34rem; }
.inputs label, .hint { font-size: .78rem; color: var(--inv-muted); line-height: 1.65; }
.inputs label { display: block; margin-bottom: .3rem; }
.inv-table :is(td, th) { padding-block: .65rem; text-align: right; }
.inv-table :is(td, th):first-child { text-align: left; padding-left: .5rem; }
.inv-table .start { text-align: left; }
.positive { color: var(--inv-emerald); }
.negative { color: var(--inv-rose); }
</style>
