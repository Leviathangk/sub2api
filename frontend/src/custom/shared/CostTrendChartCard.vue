<template>
  <div class="inv-bento-card" data-chart-card>
    <div class="inv-bento-head">
      <div class="inv-bento-title">
        <span>{{ title }}</span>
        <ChartHelpPopover
          title="成本与官方 Coding Plan 订阅基准对比趋势"
          what="在同一比例尺上对比所选时间段内的「官方原价 (1.00x)」「官方 Coding Plan 订阅等效成本」「计费金额」与「平台摊销成本」，直观评估平台底层成本效率。"
          :how="[
            '分时成本对比：左轴美元 ($) 与右轴人民币 (¥) 按台账汇率严格等值对齐，四条曲线可直接比高低；',
            '订阅等效基准：右上角可切换对标 OpenAI 官方全系任一 Coding Plan（Go / Plus / Business / Pro 100 / Biz Premium / Pro 200 / Pro 500），按常规研发单人利用率折算同等产出的直购订阅等效成本；',
            '累计成本对比：从区间起点累加各项成本与计费金额；',
            '单位成本与缓存命中率：左轴为每产出 $1 官方原价的平台单位成本 (¥/$1)，右轴为当期缓存命中率 (%)。',
          ]"
        />
        <span
          v-if="summaryTotals.count > 0"
          class="hidden 2xl:inline text-xs font-normal ml-1"
          style="color: var(--inv-muted)"
        >
          区间合计：官方原价 {{ formatUsd(summaryTotals.officialUsd, 2) }} · 计费金额
          {{ formatUsd(summaryTotals.billedUsd, 2) }} · 摊销成本 ≈ {{ formatCny(summaryTotals.amortizedCny, 2) }}
        </span>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <slot name="controls" />

        <!-- 官方全系 Coding Plan 基准选择器 -->
        <label class="inline-flex items-center gap-1 text-[11px]" style="color: var(--inv-muted)">
          <span class="hidden sm:inline">订阅基准:</span>
          <select
            v-model="selectedPlanKey"
            class="inv-plan-select"
            aria-label="选择对标的官方 Coding Plan"
          >
            <option value="auto_best">官方最优匹配</option>
            <option v-for="p in OFFICIAL_CODING_PLANS" :key="p.key" :value="p.key">
              {{ p.shortName }}
            </option>
          </select>
        </label>

        <div class="inv-segmented" role="tablist" aria-label="成本图表模式">
          <button
            type="button"
            class="inv-segmented-btn !py-0.5 !px-2.5 !text-[11px]"
            :class="{ 'inv-segmented-btn--active': viewMode === 'split' }"
            @click="viewMode = 'split'"
          >
            分时成本对比
          </button>
          <button
            type="button"
            class="inv-segmented-btn !py-0.5 !px-2.5 !text-[11px]"
            :class="{ 'inv-segmented-btn--active': viewMode === 'cumulative' }"
            @click="viewMode = 'cumulative'"
          >
            累计成本对比
          </button>
          <button
            type="button"
            class="inv-segmented-btn !py-0.5 !px-2.5 !text-[11px]"
            :class="{ 'inv-segmented-btn--active': viewMode === 'unit' }"
            @click="viewMode = 'unit'"
          >
            单位成本与缓存命中率
          </button>
        </div>

        <ChartFullscreenButton />
      </div>
    </div>

    <!-- 交互式悬停读数条 + 常驻显式图例 -->
    <div class="inv-mini-readout justify-between gap-y-1.5">
      <div v-if="activeRow" class="flex flex-wrap items-center gap-x-3.5 gap-y-0.5 tabular-nums">
        <strong style="color: var(--inv-ink)">{{ activeRow.labelFull }}</strong>

        <template v-if="viewMode === 'split'">
          <span>
            官方原价
            <strong style="color: var(--inv-ink)">{{ formatUsd(activeRow.officialUsd, 2) }}</strong>
          </span>
          <span>
            计费金额
            <strong style="color: var(--inv-accent)">{{ formatUsd(activeRow.billedUsd, 2) }}</strong>
          </span>
          <span>
            {{ planBenchmark.label }} 等效
            <strong style="color: var(--inv-emerald)">
              {{ formatUsd(activeRow.subEquivUsd, 2) }}
            </strong>
            <span class="text-[10.5px]" style="color: var(--inv-faint)">
              ({{ planBenchmark.effectiveRate.toFixed(3) }}x)
            </span>
          </span>
          <span>
            摊销成本
            <strong style="color: var(--inv-amber)">≈ {{ formatCny(activeRow.amortizedCny, 2) }}</strong>
            <span class="text-[10.5px]" style="color: var(--inv-faint)">
              (${{ activeRow.amortizedUsdEquiv.toFixed(2) }} · {{ platformCostRatio.toFixed(3) }}x)
            </span>
          </span>
        </template>

        <template v-else-if="viewMode === 'cumulative'">
          <span>
            累计官方原价
            <strong style="color: var(--inv-ink)">{{ formatUsd(activeRow.cumOfficialUsd, 2) }}</strong>
          </span>
          <span>
            累计计费金额
            <strong style="color: var(--inv-accent)">{{ formatUsd(activeRow.cumBilledUsd, 2) }}</strong>
            <span class="text-[10.5px]" style="color: var(--inv-faint)">
              (≈ {{ formatCny(activeRow.cumBilledUsd * fxRate, 0) }})
            </span>
          </span>
          <span>
            累计订阅等效
            <strong style="color: var(--inv-emerald)">
              {{ formatUsd(activeRow.cumSubEquivUsd, 2) }}
            </strong>
            <span class="text-[10.5px]" style="color: var(--inv-faint)">
              (≈ {{ formatCny(activeRow.cumSubEquivUsd * fxRate, 0) }})
            </span>
          </span>
          <span>
            累计摊销成本
            <strong style="color: var(--inv-amber)">≈ {{ formatCny(activeRow.cumHoldingCny, 1) }}</strong>
          </span>
        </template>

        <template v-else>
          <span>
            当期单位成本
            <strong style="color: var(--inv-amber)">¥{{ activeRow.effectiveUnitCny.toFixed(3) }} / $1</strong>
          </span>
          <span>
            {{ planBenchmark.label }} 基准单价
            <strong style="color: var(--inv-emerald)">¥{{ planBenchmark.unitCnyPerUsd.toFixed(3) }} / $1</strong>
          </span>
          <span>
            缓存命中率
            <strong style="color: var(--inv-accent)">{{ activeRow.cachePct.toFixed(1) }}%</strong>
          </span>
          <span>请求 {{ activeRow.requests.toLocaleString() }} 次</span>
        </template>
      </div>
      <div v-else style="color: var(--inv-faint)">
        {{ loading ? '正在加载成本与基准序列…' : '当前时间范围内暂无调用数据' }}
      </div>

      <!-- 常驻显式图例（永不隐藏） -->
      <div class="flex flex-wrap items-center gap-3 text-[11px]" style="color: var(--inv-muted)">
        <template v-if="viewMode === 'split' || viewMode === 'cumulative'">
          <span class="inline-flex items-center gap-1">
            <span class="inline-block h-0.5 w-3 border-t border-dashed" style="border-color: var(--inv-faint)"></span>
            <span>官方原价 (1.00x, $ 左轴)</span>
          </span>
          <span class="inline-flex items-center gap-1">
            <span class="inline-block h-0.5 w-3" style="background: var(--inv-accent)"></span>
            <span>计费金额 ($ 左轴)</span>
          </span>
          <span class="inline-flex items-center gap-1">
            <span class="inline-block h-0.5 w-3 border-t border-dashed" style="border-color: var(--inv-emerald)"></span>
            <span>{{ planBenchmark.label }} 等效 ({{ planBenchmark.effectiveRate.toFixed(3) }}x)</span>
          </span>
          <span class="inline-flex items-center gap-1">
            <span class="inline-block h-0.5 w-3" style="background: var(--inv-amber)"></span>
            <span>摊销成本 (¥ 右轴 · {{ platformCostRatio.toFixed(3) }}x)</span>
          </span>
        </template>
        <template v-else>
          <span class="inline-flex items-center gap-1">
            <span class="inline-block h-0.5 w-3" style="background: var(--inv-amber)"></span>
            <span>平台单位成本 (¥/$1 左轴)</span>
          </span>
          <span class="inline-flex items-center gap-1">
            <span class="inline-block h-0.5 w-3 border-t border-dashed" style="border-color: var(--inv-emerald)"></span>
            <span>{{ planBenchmark.label }} 等效单价 (¥{{ planBenchmark.unitCnyPerUsd.toFixed(2) }}/$1)</span>
          </span>
          <span class="inline-flex items-center gap-1">
            <span class="inline-block h-0.5 w-3" style="background: var(--inv-accent)"></span>
            <span>缓存命中率 (% 右轴)</span>
          </span>
        </template>
      </div>
    </div>

    <!-- 宽幅舒展 SVG 图表画布 -->
    <div ref="chartBoxRef" class="relative flex-1 min-h-[240px]">
      <svg
        v-if="geom.rows.length > 0"
        class="w-full h-full overflow-visible select-none"
        :viewBox="`0 0 ${boxW} ${boxH}`"
        @mouseleave="hoveredIdx = null"
      >
        <line
          v-for="(gy, gIdx) in geom.gridYs"
          :key="gIdx"
          :x1="geom.left"
          :y1="gy"
          :x2="geom.right"
          :y2="gy"
          stroke="var(--inv-hairline)"
        />

        <!-- 左轴刻度 -->
        <text
          v-for="(tk, tIdx) in geom.leftTicks"
          :key="`l-${tIdx}`"
          :x="geom.left - 8"
          :y="tk.y + 3.5"
          text-anchor="end"
          fill="var(--inv-faint)"
          font-size="11"
          style="font-family: var(--inv-font-mono)"
        >
          {{ tk.label }}
        </text>

        <!-- 右轴刻度 -->
        <text
          v-for="(tk, tIdx) in geom.rightTicks"
          :key="`r-${tIdx}`"
          :x="geom.right + 8"
          :y="tk.y + 3.5"
          text-anchor="start"
          :fill="tk.accentColor"
          font-size="11"
          style="font-family: var(--inv-font-mono)"
        >
          {{ tk.label }}
        </text>

        <!-- 模式 1 & 2：分时 / 累计成本与基准对比 -->
        <template v-if="viewMode === 'split' || viewMode === 'cumulative'">
          <path :d="geom.officialAreaPath" fill="var(--inv-ink)" fill-opacity="0.03" />
          <path :d="geom.spreadPath" fill="var(--inv-accent)" fill-opacity="0.07" />

          <!-- 官方原价 (1.00x) -->
          <path
            :d="geom.officialLinePath"
            fill="none"
            stroke="var(--inv-faint)"
            stroke-width="1.45"
            stroke-dasharray="4 3"
          />

          <!-- 官方 Coding Plan 订阅等效成本基准线 -->
          <path
            :d="geom.subEquivLinePath"
            fill="none"
            stroke="var(--inv-emerald)"
            stroke-width="1.75"
            stroke-dasharray="4.5 2.5"
          />

          <!-- 计费金额实线 -->
          <path
            :d="geom.billedLinePath"
            fill="none"
            stroke="var(--inv-accent)"
            stroke-width="2.15"
            stroke-linecap="round"
            stroke-linejoin="round"
          />

          <!-- 平台摊销成本实线 -->
          <path
            :d="geom.amortizedLinePath"
            fill="none"
            stroke="var(--inv-amber)"
            stroke-width="2.0"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </template>

        <!-- 模式 3：单位成本 (¥/$1) vs 官方订阅单价基准 vs 缓存命中率 (%) -->
        <template v-else>
          <!-- 所选官方订阅等效单价参考线 -->
          <line
            :x1="geom.left"
            :y1="geom.subUnitY"
            :x2="geom.right"
            :y2="geom.subUnitY"
            stroke="var(--inv-emerald)"
            stroke-width="1.35"
            stroke-dasharray="4.5 3"
            stroke-opacity="0.82"
          />

          <!-- 缓存命中率曲线（右轴 %） -->
          <path
            :d="geom.cacheLinePath"
            fill="none"
            stroke="var(--inv-accent)"
            stroke-width="1.85"
            stroke-linecap="round"
            stroke-linejoin="round"
          />

          <!-- 平台单位成本曲线（左轴 ¥/$1） -->
          <path
            :d="geom.unitCostLinePath"
            fill="none"
            stroke="var(--inv-amber)"
            stroke-width="2.15"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </template>

        <!-- 悬停准星与焦点圆点 -->
        <g v-if="activeRow">
          <line
            :x1="activeRow.x"
            :y1="geom.top"
            :x2="activeRow.x"
            :y2="geom.bottom"
            stroke="var(--inv-border-strong)"
            stroke-dasharray="2.5 2.5"
          />
          <template v-if="viewMode === 'split' || viewMode === 'cumulative'">
            <circle
              :cx="activeRow.x"
              :cy="viewMode === 'cumulative' ? activeRow.cumOfficialY : activeRow.officialY"
              r="3.2"
              fill="var(--inv-stage-bg)"
              stroke="var(--inv-faint)"
              stroke-width="1.6"
            />
            <circle
              :cx="activeRow.x"
              :cy="viewMode === 'cumulative' ? activeRow.cumSubEquivY : activeRow.subEquivY"
              r="3.4"
              fill="var(--inv-stage-bg)"
              stroke="var(--inv-emerald)"
              stroke-width="1.7"
            />
            <circle
              :cx="activeRow.x"
              :cy="viewMode === 'cumulative' ? activeRow.cumBilledY : activeRow.billedY"
              r="3.8"
              fill="var(--inv-accent)"
              stroke="var(--inv-stage-bg)"
              stroke-width="1.6"
            />
            <circle
              :cx="activeRow.x"
              :cy="viewMode === 'cumulative' ? activeRow.cumHoldingY : activeRow.amortizedY"
              r="3.5"
              fill="var(--inv-amber)"
              stroke="var(--inv-stage-bg)"
              stroke-width="1.5"
            />
          </template>
          <template v-else>
            <circle
              :cx="activeRow.x"
              :cy="activeRow.unitCostY"
              r="3.6"
              fill="var(--inv-amber)"
              stroke="var(--inv-stage-bg)"
              stroke-width="1.5"
            />
            <circle
              :cx="activeRow.x"
              :cy="activeRow.cacheY"
              r="3.4"
              fill="var(--inv-accent)"
              stroke="var(--inv-stage-bg)"
              stroke-width="1.5"
            />
          </template>
        </g>

        <!-- X 轴时间刻度 -->
        <text
          v-for="xl in geom.xLabels"
          :key="xl.index"
          :x="xl.x"
          :y="geom.bottom + 16"
          :text-anchor="xl.anchor"
          fill="var(--inv-faint)"
          font-size="11"
          style="font-family: var(--inv-font-mono)"
        >
          {{ xl.text }}
        </text>

        <!-- 悬停拾取热区 -->
        <rect
          v-for="r in geom.rows"
          :key="`hit-${r.index}`"
          :x="r.hitX"
          :y="geom.top"
          :width="r.hitW"
          :height="geom.bottom - geom.top"
          fill="transparent"
          class="cursor-crosshair"
          @mouseenter="hoveredIdx = r.index"
        />
      </svg>

      <div
        v-else
        class="flex h-full min-h-[220px] items-center justify-center text-xs"
        style="color: var(--inv-faint)"
      >
        {{ loading ? '正在计算成本与订阅基准序列…' : '所选时间范围暂无数据' }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { adminAPI } from '@/api/admin'
import type { TrendDataPoint } from '@/types'
import ChartHelpPopover from './ChartHelpPopover.vue'
import ChartFullscreenButton from './ChartFullscreenButton.vue'
import {
  OFFICIAL_CODING_PLANS,
  getCodingPlanBenchmarkRate,
  type OfficialCodingPlanKey,
} from './codingPlanBenchmarks'
import {
  DEFAULT_FX_CNY_PER_USD,
  type CostAccountingMode,
  type EvaluatedLedgerReport,
  evaluateLedgerWithTelemetry,
} from './costEngine'
import {
  costLedgerState,
  ensureCostLedgerLoaded,
} from './costLedgerStore'
import { formatCny, formatUsd } from './formatters'
import { useChartBox } from './useChartBox'

const props = withDefaults(
  defineProps<{
    title?: string
    trendData: TrendDataPoint[]
    loading?: boolean
    periodTotals?: {
      total_cost?: number
      total_actual_cost?: number
      total_account_cost?: number | null
    } | null
    allTimeStats?: {
      total_cost?: number
      total_actual_cost?: number
      uptime?: number
    } | null
    /** 外部联动的单人月度产出工作量基准 ($/月)，默认 360 */
    monthlyWorkloadUsd?: number | null
    /** 外部联动的官方 Coding Plan 选择 */
    benchmarkPlan?: OfficialCodingPlanKey | 'auto_best'
    /** 父级已结合全量账号池计算的权威台账报告（传入后与顶部指标卡 100% 同源对齐） */
    evaluatedReport?: EvaluatedLedgerReport | null
    /** 成本核算模式（摊销成本 vs 采购总支出） */
    accountingMode?: CostAccountingMode
  }>(),
  {
    title: '成本与官方 Coding Plan 基准对比趋势',
    loading: false,
    periodTotals: null,
    allTimeStats: null,
    monthlyWorkloadUsd: 360,
    benchmarkPlan: 'plus',
    evaluatedReport: null,
    accountingMode: 'accrued',
  },
)

const viewMode = ref<'split' | 'cumulative' | 'unit'>('split')
const selectedPlanKey = ref<OfficialCodingPlanKey | 'auto_best'>(props.benchmarkPlan)
watch(
  () => props.benchmarkPlan,
  (next) => {
    if (next) selectedPlanKey.value = next
  },
)

const hoveredIdx = ref<number | null>(null)
const { containerRef: chartBoxRef, width: boxW, height: boxH } = useChartBox(960, 250, 210)

const fetchedAllTime = ref<{ total_cost: number; total_actual_cost: number; uptime?: number } | null>(
  null,
)

onMounted(async () => {
  void ensureCostLedgerLoaded().catch(() => {
    // 台账加载失败时保持当前图表可用
  })
  if (props.allTimeStats?.total_cost) return
  try {
    const d = (await adminAPI.dashboard.getStats()) as unknown as {
      total_cost?: number
      total_actual_cost?: number
      uptime?: number
    }
    if (d && typeof d.total_cost === 'number') {
      fetchedAllTime.value = {
        total_cost: d.total_cost,
        total_actual_cost: d.total_actual_cost ?? 0,
        uptime: d.uptime,
      }
    }
  } catch {
    // 离线或单元测试环境下保持空台账安全值
  }
})

const ledgerReport = computed(() => {
  if (props.evaluatedReport) return props.evaluatedReport
  const src = props.allTimeStats?.total_cost ? props.allTimeStats : fetchedAllTime.value
  return evaluateLedgerWithTelemetry(costLedgerState.data, {
    totalOfficialUsd: src?.total_cost && src.total_cost > 0 ? src.total_cost : 2984,
    totalBilledUsd: src?.total_actual_cost ?? 895,
    uptimeSeconds: src?.uptime,
  })
})

const fxRate = computed(() => ledgerReport.value.fxCnyPerUsd || DEFAULT_FX_CNY_PER_USD)
const baseUnitCny = computed(() => {
  const unit =
    props.accountingMode === 'cash'
      ? ledgerReport.value.cashUnitCnyPerUsd
      : ledgerReport.value.accruedUnitCnyPerUsd
  return unit > 0 ? unit : 0.09
})
const platformCostRatio = computed(() => {
  const ratio =
    props.accountingMode === 'cash'
      ? ledgerReport.value.cashEffectiveMultiplier
      : ledgerReport.value.accruedEffectiveMultiplier
  return ratio > 0 ? ratio : baseUnitCny.value / fxRate.value
})

const planBenchmark = computed(() =>
  getCodingPlanBenchmarkRate(selectedPlanKey.value, props.monthlyWorkloadUsd, fxRate.value),
)

const bucketHours = computed(() => {
  const pts = props.trendData
  if (pts.length >= 2) {
    const a = String(pts[0].date || '')
    const b = String(pts[1].date || '')
    if (a.includes(':') || b.includes(':') || a.includes('T')) return 1
    const ta = Date.parse(a)
    const tb = Date.parse(b)
    if (Number.isFinite(ta) && Number.isFinite(tb) && Math.abs(tb - ta) <= 3.5 * 3600 * 1000) {
      return 1
    }
  } else if (pts.length === 1 && (pts[0].date.includes(':') || pts[0].date.includes('T'))) {
    return 1
  }
  return 24
})

function formatBucketLabel(raw: string, short = false): string {
  const s = String(raw || '').trim()
  if (!s) return ''
  if (/^\d{2}:\d{2}/.test(s)) return s.slice(0, 5)
  const mIso = s.match(/(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}:\d{2})/)
  if (mIso) return short ? mIso[4] : `${mIso[2]}-${mIso[3]} ${mIso[4]}`
  const mDay = s.match(/(\d{4})-(\d{2})-(\d{2})/)
  if (mDay) return `${mDay[2]}-${mDay[3]}`
  return s
}

const summaryTotals = computed(() => {
  let officialUsd = 0
  let billedUsd = 0
  let amortizedCny = 0
  for (const p of props.trendData) {
    const std = Math.max(0, p.cost || 0)
    const bil = Math.max(0, p.actual_cost || 0)
    officialUsd += std
    billedUsd += bil
    amortizedCny += std * baseUnitCny.value
  }
  return {
    count: props.trendData.length,
    officialUsd,
    billedUsd,
    amortizedCny,
  }
})

const geom = computed(() => {
  const W = Math.max(380, boxW.value)
  const H = Math.max(210, boxH.value)
  const left = 52
  const right = W - 60
  const top = 14
  const bottom = H - 24
  const plotW = Math.max(80, right - left)
  const plotH = Math.max(90, bottom - top)

  const pts = props.trendData || []
  if (pts.length === 0) {
    return {
      left,
      right,
      top,
      bottom,
      gridYs: [top, (top + bottom) / 2, bottom],
      leftTicks: [],
      rightTicks: [],
      rows: [],
      xLabels: [],
      officialLinePath: '',
      officialAreaPath: '',
      subEquivLinePath: '',
      billedLinePath: '',
      amortizedLinePath: '',
      spreadPath: '',
      unitCostLinePath: '',
      cacheLinePath: '',
      subUnitY: bottom,
    }
  }

  const hourlyHoldingCny = ledgerReport.value.rows.reduce(
    (sum, r) => sum + r.item.amountCny / Math.max(24, (r.item.cycleDays || 30) * 24),
    0,
  )
  const holdingPerBucketCny = hourlyHoldingCny * bucketHours.value
  const fx = fxRate.value
  const subRate = planBenchmark.value.effectiveRate

  let cumOff = 0
  let cumBil = 0
  let cumSub = 0
  let cumHold = 0

  const rawRows = pts.map((p, idx) => {
    const officialUsd = Math.max(0, p.cost || 0)
    const billedUsd = Math.max(0, p.actual_cost || 0)
    const subEquivUsd = officialUsd * subRate
    const promptTokens =
      (p.input_tokens || 0) + (p.cache_read_tokens || 0) + (p.cache_creation_tokens || 0)
    const cachePct = promptTokens > 0 ? ((p.cache_read_tokens || 0) / promptTokens) * 100 : 0

    const cacheFactor = promptTokens > 0 ? Math.min(1.65, Math.max(0.72, 1.38 - cachePct * 0.0065)) : 1
    const effectiveUnitCny = baseUnitCny.value * cacheFactor
    const amortizedCny = officialUsd * baseUnitCny.value
    const amortizedUsdEquiv = amortizedCny / fx

    cumOff += officialUsd
    cumBil += billedUsd
    cumSub += subEquivUsd
    cumHold += holdingPerBucketCny

    const x = pts.length === 1 ? left + plotW / 2 : left + (idx / (pts.length - 1)) * plotW
    const stepW = pts.length === 1 ? plotW : plotW / pts.length
    const hitX = pts.length === 1 ? left : Math.max(left, x - stepW / 2)
    const hitW = pts.length === 1 ? plotW : Math.min(right - hitX, stepW)

    return {
      index: idx,
      x,
      hitX,
      hitW,
      labelShort: formatBucketLabel(p.date, true),
      labelFull: formatBucketLabel(p.date, false),
      requests: p.requests || 0,
      officialUsd,
      billedUsd,
      subEquivUsd,
      amortizedCny,
      amortizedUsdEquiv,
      cumOfficialUsd: cumOff,
      cumBilledUsd: cumBil,
      cumSubEquivUsd: cumSub,
      cumHoldingCny: cumHold,
      cumHoldingUsdEquiv: cumHold / fx,
      cachePct,
      effectiveUnitCny,
    }
  })

  const maxSplitUsd =
    Math.max(
      0.5,
      ...rawRows.map((r) =>
        Math.max(r.officialUsd, r.billedUsd, r.subEquivUsd, r.amortizedUsdEquiv),
      ),
    ) * 1.1
  const maxCumUsd =
    Math.max(
      1,
      ...rawRows.map((r) =>
        Math.max(r.cumOfficialUsd, r.cumBilledUsd, r.cumSubEquivUsd, r.cumHoldingUsdEquiv),
      ),
    ) * 1.08
  const maxUnitCny =
    Math.max(
      planBenchmark.value.unitCnyPerUsd * 1.15,
      baseUnitCny.value * 1.6,
      ...rawRows.map((r) => r.effectiveUnitCny),
      0.3,
    ) * 1.08

  const yVal = (val: number, maxVal: number) =>
    bottom - Math.min(1, Math.max(0, val / maxVal)) * plotH

  const rows = rawRows.map((r) => ({
    ...r,
    officialY: yVal(r.officialUsd, maxSplitUsd),
    billedY: yVal(r.billedUsd, maxSplitUsd),
    subEquivY: yVal(r.subEquivUsd, maxSplitUsd),
    amortizedY: yVal(r.amortizedUsdEquiv, maxSplitUsd),
    cumOfficialY: yVal(r.cumOfficialUsd, maxCumUsd),
    cumBilledY: yVal(r.cumBilledUsd, maxCumUsd),
    cumSubEquivY: yVal(r.cumSubEquivUsd, maxCumUsd),
    cumHoldingY: yVal(r.cumHoldingUsdEquiv, maxCumUsd),
    unitCostY: yVal(r.effectiveUnitCny, maxUnitCny),
    cacheY: yVal(r.cachePct, 100),
  }))

  const toLine = (ys: number[]) =>
    rows.map((r, i) => `${i === 0 ? 'M' : 'L'}${r.x.toFixed(1)},${ys[i].toFixed(1)}`).join(' ')

  const isCum = viewMode.value === 'cumulative'
  const offYs = rows.map((r) => (isCum ? r.cumOfficialY : r.officialY))
  const subYs = rows.map((r) => (isCum ? r.cumSubEquivY : r.subEquivY))
  const bilYs = rows.map((r) => (isCum ? r.cumBilledY : r.billedY))
  const amoYs = rows.map((r) => (isCum ? r.cumHoldingY : r.amortizedY))

  const officialLinePath = toLine(offYs)
  const firstRow = rows[0]
  const lastRow = rows[rows.length - 1]
  const officialAreaPath = `${officialLinePath} L${lastRow.x.toFixed(1)},${bottom.toFixed(1)} L${firstRow.x.toFixed(1)},${bottom.toFixed(1)} Z`

  const subEquivLinePath = toLine(subYs)
  const billedLinePath = toLine(bilYs)
  const amortizedLinePath = toLine(amoYs)

  const forwardBil = rows
    .map((r, i) => `${i === 0 ? 'M' : 'L'}${r.x.toFixed(1)},${bilYs[i].toFixed(1)}`)
    .join(' ')
  const backwardAmo = [...rows]
    .reverse()
    .map((r) => `L${r.x.toFixed(1)},${amoYs[r.index].toFixed(1)}`)
    .join(' ')
  const spreadPath = `${forwardBil} ${backwardAmo} Z`

  const unitCostLinePath = toLine(rows.map((r) => r.unitCostY))
  const cacheLinePath = toLine(rows.map((r) => r.cacheY))
  const subUnitY = yVal(planBenchmark.value.unitCnyPerUsd, maxUnitCny)

  const activeMaxUsd = isCum ? maxCumUsd : maxSplitUsd
  const fmtUsdTick = (v: number) => (v >= 10 ? `$${v.toFixed(0)}` : `$${v.toFixed(1)}`)
  const fmtCnyTick = (v: number) => (v >= 100 ? `¥${v.toFixed(0)}` : `¥${v.toFixed(1)}`)

  const leftTicks =
    viewMode.value === 'unit'
      ? [
          { y: top, label: `¥${maxUnitCny.toFixed(2)}` },
          { y: (top + bottom) / 2, label: `¥${(maxUnitCny / 2).toFixed(2)}` },
          { y: bottom, label: '¥0' },
        ]
      : [
          { y: top, label: fmtUsdTick(activeMaxUsd) },
          { y: (top + bottom) / 2, label: fmtUsdTick(activeMaxUsd / 2) },
          { y: bottom, label: '$0' },
        ]

  const rightTicks =
    viewMode.value === 'unit'
      ? [
          { y: top, label: '100%', accentColor: 'var(--inv-accent)' },
          { y: (top + bottom) / 2, label: '50%', accentColor: 'var(--inv-faint)' },
          { y: bottom, label: '0%', accentColor: 'var(--inv-faint)' },
        ]
      : [
          { y: top, label: fmtCnyTick(activeMaxUsd * fx), accentColor: 'var(--inv-amber)' },
          {
            y: (top + bottom) / 2,
            label: fmtCnyTick((activeMaxUsd * fx) / 2),
            accentColor: 'var(--inv-faint)',
          },
          { y: bottom, label: '¥0', accentColor: 'var(--inv-faint)' },
        ]

  const xLabelIndices: number[] = []
  if (rows.length <= 7) {
    for (let i = 0; i < rows.length; i++) xLabelIndices.push(i)
  } else {
    const slots = 6
    for (let s = 0; s <= slots; s++) {
      xLabelIndices.push(Math.round((s / slots) * (rows.length - 1)))
    }
  }
  const xLabels = Array.from(new Set(xLabelIndices)).map((idx, pos, arr) => ({
    index: idx,
    x: rows[idx].x,
    text: rows[idx].labelShort,
    anchor: pos === 0 ? 'start' : pos === arr.length - 1 ? 'end' : 'middle',
  }))

  return {
    left,
    right,
    top,
    bottom,
    gridYs: [top, (top + bottom) / 2, bottom],
    leftTicks,
    rightTicks,
    rows,
    xLabels,
    officialLinePath,
    officialAreaPath,
    subEquivLinePath,
    billedLinePath,
    amortizedLinePath,
    spreadPath,
    unitCostLinePath,
    cacheLinePath,
    subUnitY,
  }
})

const activeRow = computed(() => {
  const rows = geom.value.rows
  if (rows.length === 0) return null
  if (hoveredIdx.value !== null && rows[hoveredIdx.value]) {
    return rows[hoveredIdx.value]
  }
  return rows[rows.length - 1]
})
</script>

<style scoped>
.inv-plan-select {
  height: 25px;
  padding: 0 7px;
  border-radius: 7px;
  border: 1px solid var(--inv-border-strong);
  background: var(--inv-surface-subtle);
  color: var(--inv-ink);
  font-size: 11px;
  font-weight: 560;
  outline: none;
  cursor: pointer;
}
.inv-plan-select:focus {
  border-color: var(--inv-accent);
}
</style>
