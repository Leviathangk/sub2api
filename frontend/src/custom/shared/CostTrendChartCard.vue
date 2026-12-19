<template>
  <div class="inv-bento-card" data-chart-card>
    <div class="inv-bento-head">
      <div class="inv-bento-title">
        <span>{{ title }}</span>
        <ChartHelpPopover
          title="多口径成本与采购真钱变化趋势"
          what="将同一时间段内的「折前标准价 ($)」「号池窗口消耗 ($)」「客户实扣金额 ($)」与「采购真钱摊销 (¥)」放在同一比例尺上动态对比，直观查看成本与毛利剪刀差。"
          :how="[
            '四口径分时对比：左轴美元 ($) 与右轴人民币 (¥) 按台账汇率真实购买力严格对齐——蓝色客户实扣线与底部琥珀色采购真钱线之间的夹层即为当期真实毛利安全垫；',
            '累计成本剪刀差：从区间起点累加各项金额，观察客户实扣收入与固定持仓真钱成本基线之间的盈余敞口扩张速度；',
            '单位成本与缓存联动：展示每产出 $1 官方标准额度的真实人民币摊销成本 (¥/$1) 随缓存命中率 (%) 波动的耦合轨迹。',
          ]"
        />
        <span v-if="summaryTotals.count > 0" class="hidden xl:inline text-xs font-normal ml-1" style="color: var(--inv-muted)">
          区间合计：实扣 {{ formatUsd(summaryTotals.billedUsd, 2) }} · 标准 {{ formatUsd(summaryTotals.standardUsd, 2) }} · 采购真钱 ≈ {{ formatCny(summaryTotals.cashCny, 2) }}
        </span>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <slot name="controls" />

        <div class="inv-segmented" role="tablist" aria-label="成本图表模式">
          <button
            type="button"
            class="inv-segmented-btn !py-0.5 !px-2.5 !text-[11px]"
            :class="{ 'inv-segmented-btn--active': viewMode === 'split' }"
            @click="viewMode = 'split'"
          >
            四口径分时对比
          </button>
          <button
            type="button"
            class="inv-segmented-btn !py-0.5 !px-2.5 !text-[11px]"
            :class="{ 'inv-segmented-btn--active': viewMode === 'cumulative' }"
            @click="viewMode = 'cumulative'"
          >
            累计成本剪刀差
          </button>
          <button
            type="button"
            class="inv-segmented-btn !py-0.5 !px-2.5 !text-[11px]"
            :class="{ 'inv-segmented-btn--active': viewMode === 'unit' }"
            @click="viewMode = 'unit'"
          >
            单位成本与缓存联动
          </button>
        </div>

        <ChartFullscreenButton />
      </div>
    </div>

    <!-- 交互式悬停读数条 + 显式图例 -->
    <div class="inv-mini-readout justify-between">
      <div v-if="activeRow" class="flex flex-wrap items-center gap-x-3.5 gap-y-0.5 tabular-nums">
        <strong style="color: var(--inv-ink)">{{ activeRow.labelFull }}</strong>

        <template v-if="viewMode === 'split'">
          <span>
            客户实扣
            <strong style="color: var(--inv-accent)">{{ formatUsd(activeRow.billedUsd, 2) }}</strong>
          </span>
          <span>
            折前标准
            <strong style="color: var(--inv-ink)">{{ formatUsd(activeRow.standardUsd, 2) }}</strong>
          </span>
          <span v-if="hasPoolQuota">
            号池窗口消耗
            <strong style="color: var(--inv-emerald)">{{ formatUsd(activeRow.poolUsd, 2) }}</strong>
          </span>
          <span>
            采购真钱摊销
            <strong style="color: var(--inv-amber)">≈ {{ formatCny(activeRow.cashCny, 2) }}</strong>
            <span class="text-[10.5px]" style="color: var(--inv-faint)">
              (折合 ${{ activeRow.cashUsdEquiv.toFixed(2) }})
            </span>
          </span>
          <span style="color: var(--inv-emerald)">
            账面毛利垫 +{{ formatCny(Math.max(0, activeRow.billedUsd * fxRate - activeRow.cashCny), 1) }}
          </span>
        </template>

        <template v-else-if="viewMode === 'cumulative'">
          <span>
            累计实扣
            <strong style="color: var(--inv-accent)">{{ formatUsd(activeRow.cumBilledUsd, 2) }}</strong>
            <span class="text-[10.5px]" style="color: var(--inv-faint)">
              (≈ {{ formatCny(activeRow.cumBilledUsd * fxRate, 0) }})
            </span>
          </span>
          <span>
            累计标准
            <strong style="color: var(--inv-ink)">{{ formatUsd(activeRow.cumStandardUsd, 2) }}</strong>
          </span>
          <span v-if="hasPoolQuota">
            累计号池消耗
            <strong style="color: var(--inv-emerald)">{{ formatUsd(activeRow.cumPoolUsd, 2) }}</strong>
          </span>
          <span>
            累计流量真钱摊销
            <strong style="color: var(--inv-amber)">≈ {{ formatCny(activeRow.cumCashCny, 2) }}</strong>
          </span>
          <span>
            持仓成本基线
            <strong style="color: var(--inv-muted)">{{ formatCny(activeRow.cumHoldingCny, 1) }}</strong>
          </span>
        </template>

        <template v-else>
          <span>
            当期每 $1 真实成本
            <strong style="color: var(--inv-amber)">¥{{ activeRow.effectiveUnitCny.toFixed(3) }} / $1</strong>
          </span>
          <span>
            缓存命中率
            <strong style="color: var(--inv-emerald)">{{ activeRow.cachePct.toFixed(1) }}%</strong>
          </span>
          <span>
            当期标准产出
            <strong style="color: var(--inv-ink)">{{ formatUsd(activeRow.standardUsd, 2) }}</strong>
          </span>
          <span>请求 {{ activeRow.requests.toLocaleString() }} 次</span>
        </template>
      </div>
      <div v-else style="color: var(--inv-faint)">
        {{ loading ? '正在加载区间成本变化序列…' : '当前筛选范围内暂无趋势数据' }}
      </div>

      <!-- 显式图例 -->
      <div class="flex flex-wrap items-center gap-2.5 text-[11px]" style="color: var(--inv-muted)">
        <template v-if="viewMode === 'split' || viewMode === 'cumulative'">
          <span class="inline-flex items-center gap-1">
            <span class="inline-block h-0.5 w-3" style="background: var(--inv-accent)"></span>
            <span>客户实扣 ($)</span>
          </span>
          <span v-if="hasPoolQuota" class="inline-flex items-center gap-1">
            <span class="inline-block h-0.5 w-3 border-t border-dashed" style="border-color: var(--inv-emerald)"></span>
            <span>号池窗口消耗 ($)</span>
          </span>
          <span class="inline-flex items-center gap-1">
            <span class="inline-block h-0.5 w-3 border-t border-dashed" style="border-color: var(--inv-faint)"></span>
            <span>折前标准价 ($)</span>
          </span>
          <span class="inline-flex items-center gap-1">
            <span class="inline-block h-0.5 w-3" style="background: var(--inv-amber)"></span>
            <span>{{ viewMode === 'cumulative' ? '持仓真钱成本基线 (¥ 右轴)' : '采购真钱摊销 (¥ 右轴)' }}</span>
          </span>
        </template>
        <template v-else>
          <span class="inline-flex items-center gap-1">
            <span class="inline-block h-0.5 w-3" style="background: var(--inv-amber)"></span>
            <span>每 $1 产出真实成本 (¥ 左轴)</span>
          </span>
          <span class="inline-flex items-center gap-1">
            <span class="inline-block h-0.5 w-3" style="background: var(--inv-emerald)"></span>
            <span>缓存命中率 (% 右轴)</span>
          </span>
          <span class="inline-flex items-center gap-1">
            <span class="inline-block h-0.5 w-3 border-t border-dashed" style="border-color: var(--inv-accent)"></span>
            <span>全站基准 ¥{{ baseUnitCny.toFixed(3) }}/$1</span>
          </span>
        </template>
      </div>
    </div>

    <!-- 自适应高分 SVG 图表区 -->
    <div ref="chartBoxRef" class="relative flex-1 min-h-[190px]">
      <svg
        v-if="geom.rows.length > 0"
        class="w-full h-full overflow-visible select-none"
        :viewBox="`0 0 ${boxW} ${boxH}`"
        @mouseleave="hoveredIdx = null"
      >
        <!-- 横向参考网格线 -->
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
          font-size="10"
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
          font-size="10"
          style="font-family: var(--inv-font-mono)"
        >
          {{ tk.label }}
        </text>

        <!-- 模式 1 & 2：四口径分时 / 累计成本剪刀差 -->
        <template v-if="viewMode === 'split' || viewMode === 'cumulative'">
          <!-- 折前标准价极淡背景带 -->
          <path :d="geom.standardAreaPath" fill="var(--inv-ink)" fill-opacity="0.03" />

          <!-- 客户实扣 vs 采购真钱之间的毛利安全垫夹层 -->
          <path :d="geom.marginSpreadPath" fill="var(--inv-accent)" fill-opacity="0.09" />

          <!-- 折前标准价虚线 -->
          <path
            :d="geom.standardLinePath"
            fill="none"
            stroke="var(--inv-faint)"
            stroke-width="1.4"
            stroke-dasharray="4 3"
          />

          <!-- 号池窗口消耗虚线 -->
          <path
            v-if="hasPoolQuota"
            :d="geom.poolLinePath"
            fill="none"
            stroke="var(--inv-emerald)"
            stroke-width="1.5"
            stroke-dasharray="3.5 2.5"
          />

          <!-- 客户实扣主实线 -->
          <path
            :d="geom.billedLinePath"
            fill="none"
            stroke="var(--inv-accent)"
            stroke-width="2.15"
            stroke-linecap="round"
            stroke-linejoin="round"
          />

          <!-- 采购真钱摊销 / 持仓成本基线（琥珀实线） -->
          <path
            :d="geom.cashLinePath"
            fill="none"
            stroke="var(--inv-amber)"
            stroke-width="1.9"
            stroke-linecap="round"
            stroke-linejoin="round"
          />

          <!-- 累计模式下的回本盈余标注签 -->
          <g v-if="viewMode === 'cumulative' && geom.crossoverBadge">
            <rect
              :x="geom.crossoverBadge.boxX"
              :y="geom.top + 4"
              width="216"
              height="20"
              rx="5"
              fill="var(--inv-emerald-soft)"
              stroke="var(--inv-emerald-border)"
            />
            <text
              :x="geom.crossoverBadge.boxX + 108"
              :y="geom.top + 17.5"
              text-anchor="middle"
              fill="var(--inv-emerald)"
              font-size="10.5"
              font-weight="600"
            >
              {{ geom.crossoverBadge.text }}
            </text>
          </g>
        </template>

        <!-- 模式 3：单位产出真实成本 (¥/$1) vs 缓存命中率 (%) -->
        <template v-else>
          <!-- 全站平均单位成本参考线 -->
          <line
            :x1="geom.left"
            :y1="geom.baseUnitY"
            :x2="geom.right"
            :y2="geom.baseUnitY"
            stroke="var(--inv-accent)"
            stroke-width="1.15"
            stroke-dasharray="4 3"
            stroke-opacity="0.65"
          />

          <!-- 缓存命中率曲线（右轴 %） -->
          <path
            :d="geom.cacheLinePath"
            fill="none"
            stroke="var(--inv-emerald)"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
          />

          <!-- 每 $1 标准产出真实成本曲线（左轴 ¥） -->
          <path
            :d="geom.unitCostLinePath"
            fill="none"
            stroke="var(--inv-amber)"
            stroke-width="2.1"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </template>

        <!-- 当前悬停焦点竖线与圆点 -->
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
              :cy="viewMode === 'cumulative' ? activeRow.cumStandardY : activeRow.standardY"
              r="3"
              fill="var(--inv-stage-bg)"
              stroke="var(--inv-faint)"
              stroke-width="1.6"
            />
            <circle
              v-if="hasPoolQuota"
              :cx="activeRow.x"
              :cy="viewMode === 'cumulative' ? activeRow.cumPoolY : activeRow.poolY"
              r="3"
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
              :cy="viewMode === 'cumulative' ? activeRow.cumHoldingY : activeRow.cashY"
              r="3.4"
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
              fill="var(--inv-emerald)"
              stroke="var(--inv-stage-bg)"
              stroke-width="1.5"
            />
          </template>
        </g>

        <!-- X 轴时间标签 -->
        <text
          v-for="xl in geom.xLabels"
          :key="xl.index"
          :x="xl.x"
          :y="geom.bottom + 15"
          :text-anchor="xl.anchor"
          fill="var(--inv-faint)"
          font-size="10"
          style="font-family: var(--inv-font-mono)"
        >
          {{ xl.text }}
        </text>

        <!-- 全宽透明热区，支持丝滑悬停拾取 -->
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
        class="flex h-full min-h-[175px] items-center justify-center text-xs"
        style="color: var(--inv-faint)"
      >
        {{ loading ? '正在计算多口径成本走势…' : '所选筛选区间暂无成本流水数据' }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { adminAPI } from '@/api/admin'
import type { TrendDataPoint } from '@/types'
import ChartHelpPopover from './ChartHelpPopover.vue'
import ChartFullscreenButton from './ChartFullscreenButton.vue'
import {
  DEFAULT_FX_CNY_PER_USD,
  evaluateLedgerWithTelemetry,
  loadCostLedgerFromStorage,
} from './costEngine'
import { formatCny, formatUsd } from './formatters'
import { useChartBox } from './useChartBox'

const props = withDefaults(
  defineProps<{
    title?: string
    trendData: TrendDataPoint[]
    loading?: boolean
    /** 当前区间的聚合统计（可选，若提供 total_account_cost 可精确还原号池窗口消耗曲线） */
    periodTotals?: {
      total_cost?: number
      total_actual_cost?: number
      total_account_cost?: number | null
    } | null
    /** 全站累计官方产出与运行时长（可选，不传时组件自动读取一次统计接口校准采购单价） */
    allTimeStats?: {
      total_cost?: number
      total_actual_cost?: number
      uptime?: number
    } | null
  }>(),
  {
    title: '多口径成本与采购真钱变化趋势',
    loading: false,
    periodTotals: null,
    allTimeStats: null,
  },
)

const viewMode = ref<'split' | 'cumulative' | 'unit'>('split')
const hoveredIdx = ref<number | null>(null)
const { containerRef: chartBoxRef, width: boxW, height: boxH } = useChartBox(920, 215)

const fetchedAllTime = ref<{ total_cost: number; total_actual_cost: number; uptime?: number } | null>(
  null,
)

onMounted(async () => {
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
    // 离线或单元测试环境下使用台账保守兜底单价
  }
})

const ledgerReport = computed(() => {
  const src = props.allTimeStats?.total_cost ? props.allTimeStats : fetchedAllTime.value
  return evaluateLedgerWithTelemetry(loadCostLedgerFromStorage(), {
    totalOfficialUsd: src?.total_cost && src.total_cost > 0 ? src.total_cost : 2984,
    totalBilledUsd: src?.total_actual_cost ?? 895,
    uptimeSeconds: src?.uptime,
  })
})

const fxRate = computed(() => ledgerReport.value.fxCnyPerUsd || DEFAULT_FX_CNY_PER_USD)
const baseUnitCny = computed(() =>
  ledgerReport.value.accruedUnitCnyPerUsd > 0 ? ledgerReport.value.accruedUnitCnyPerUsd : 0.095,
)

const hasPoolQuota = computed(() => {
  const acct = props.periodTotals?.total_account_cost
  return typeof acct === 'number' && acct > 0
})

const poolRatio = computed(() => {
  const std = props.periodTotals?.total_cost ?? 0
  const acct = props.periodTotals?.total_account_cost ?? 0
  if (std > 0 && typeof acct === 'number' && acct > 0) {
    return Math.min(1.35, Math.max(0.1, acct / std))
  }
  return 0.78
})

/** 判断当前序列是按小时还是按天，用于计算每格对应的固定持仓成本基线 */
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
  let standardUsd = 0
  let billedUsd = 0
  let cashCny = 0
  for (const p of props.trendData) {
    const std = Math.max(0, p.cost || 0)
    const bil = Math.max(0, p.actual_cost || 0)
    standardUsd += std
    billedUsd += bil
    cashCny += std * baseUnitCny.value
  }
  return {
    count: props.trendData.length,
    standardUsd,
    billedUsd,
    cashCny,
  }
})

const geom = computed(() => {
  const W = Math.max(360, boxW.value)
  const H = Math.max(175, boxH.value)
  const left = 48
  const right = W - 56
  const top = 12
  const bottom = H - 22
  const plotW = Math.max(80, right - left)
  const plotH = Math.max(80, bottom - top)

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
      standardLinePath: '',
      standardAreaPath: '',
      poolLinePath: '',
      billedLinePath: '',
      cashLinePath: '',
      marginSpreadPath: '',
      unitCostLinePath: '',
      cacheLinePath: '',
      baseUnitY: bottom,
      crossoverBadge: null as { boxX: number; text: string } | null,
    }
  }

  const hourlyHoldingCny = ledgerReport.value.rows.reduce(
    (sum, r) => sum + r.item.amountCny / Math.max(24, (r.item.cycleDays || 30) * 24),
    0,
  )
  const holdingPerBucketCny = hourlyHoldingCny * bucketHours.value
  const fx = fxRate.value

  let cumStd = 0
  let cumBil = 0
  let cumPool = 0
  let cumCash = 0
  let cumHold = 0

  const rawRows = pts.map((p, idx) => {
    const standardUsd = Math.max(0, p.cost || 0)
    const billedUsd = Math.max(0, p.actual_cost || 0)
    const poolUsd = standardUsd * poolRatio.value
    const promptTokens =
      (p.input_tokens || 0) + (p.cache_read_tokens || 0) + (p.cache_creation_tokens || 0)
    const cachePct = promptTokens > 0 ? ((p.cache_read_tokens || 0) / promptTokens) * 100 : 0

    // 缓存率越低，同 $1 标准产出消耗的上游新鲜窗口配额越高（围绕全站实测单价轻微耦合调制）
    const cacheFactor = promptTokens > 0 ? Math.min(1.65, Math.max(0.72, 1.38 - cachePct * 0.0065)) : 1
    const effectiveUnitCny = baseUnitCny.value * cacheFactor
    const cashCny = standardUsd * baseUnitCny.value
    const cashUsdEquiv = cashCny / fx

    cumStd += standardUsd
    cumBil += billedUsd
    cumPool += poolUsd
    cumCash += cashCny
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
      standardUsd,
      billedUsd,
      poolUsd,
      cashCny,
      cashUsdEquiv,
      cumStandardUsd: cumStd,
      cumBilledUsd: cumBil,
      cumPoolUsd: cumPool,
      cumCashCny: cumCash,
      cumHoldingCny: cumHold,
      cumHoldingUsdEquiv: cumHold / fx,
      cachePct,
      effectiveUnitCny,
    }
  })

  const maxSplitUsd = Math.max(
    0.5,
    ...rawRows.map((r) => Math.max(r.standardUsd, r.billedUsd, r.poolUsd, r.cashUsdEquiv)),
  ) * 1.1
  const maxCumUsd = Math.max(
    1,
    ...rawRows.map((r) =>
      Math.max(r.cumStandardUsd, r.cumBilledUsd, r.cumPoolUsd, r.cumHoldingUsdEquiv),
    ),
  ) * 1.08
  const maxUnitCny = Math.max(
    baseUnitCny.value * 1.6,
    ...rawRows.map((r) => r.effectiveUnitCny),
    0.15,
  ) * 1.12

  const yUsd = (val: number, maxVal: number) =>
    bottom - Math.min(1, Math.max(0, val / maxVal)) * plotH

  const rows = rawRows.map((r) => ({
    ...r,
    standardY: yUsd(r.standardUsd, maxSplitUsd),
    billedY: yUsd(r.billedUsd, maxSplitUsd),
    poolY: yUsd(r.poolUsd, maxSplitUsd),
    cashY: yUsd(r.cashUsdEquiv, maxSplitUsd),
    cumStandardY: yUsd(r.cumStandardUsd, maxCumUsd),
    cumBilledY: yUsd(r.cumBilledUsd, maxCumUsd),
    cumPoolY: yUsd(r.cumPoolUsd, maxCumUsd),
    cumHoldingY: yUsd(r.cumHoldingUsdEquiv, maxCumUsd),
    unitCostY: yUsd(r.effectiveUnitCny, maxUnitCny),
    cacheY: yUsd(r.cachePct, 100),
  }))

  const toLine = (ys: number[]) =>
    rows.map((r, i) => `${i === 0 ? 'M' : 'L'}${r.x.toFixed(1)},${ys[i].toFixed(1)}`).join(' ')

  const isCum = viewMode.value === 'cumulative'
  const stdYs = rows.map((r) => (isCum ? r.cumStandardY : r.standardY))
  const poolYs = rows.map((r) => (isCum ? r.cumPoolY : r.poolY))
  const bilYs = rows.map((r) => (isCum ? r.cumBilledY : r.billedY))
  const cashYs = rows.map((r) => (isCum ? r.cumHoldingY : r.cashY))

  const standardLinePath = toLine(stdYs)
  const firstRow = rows[0]
  const lastRow = rows[rows.length - 1]
  const standardAreaPath = `${standardLinePath} L${lastRow.x.toFixed(1)},${bottom.toFixed(1)} L${firstRow.x.toFixed(1)},${bottom.toFixed(1)} Z`

  const poolLinePath = toLine(poolYs)
  const billedLinePath = toLine(bilYs)
  const cashLinePath = toLine(cashYs)

  // 实扣线与采购成本线之间的夹层路径
  const forwardBil = rows
    .map((r, i) => `${i === 0 ? 'M' : 'L'}${r.x.toFixed(1)},${bilYs[i].toFixed(1)}`)
    .join(' ')
  const backwardCash = [...rows]
    .reverse()
    .map((r) => `L${r.x.toFixed(1)},${cashYs[r.index].toFixed(1)}`)
    .join(' ')
  const marginSpreadPath = `${forwardBil} ${backwardCash} Z`

  const unitCostLinePath = toLine(rows.map((r) => r.unitCostY))
  const cacheLinePath = toLine(rows.map((r) => r.cacheY))
  const baseUnitY = yUsd(baseUnitCny.value, maxUnitCny)

  // 刻度生成
  const activeMaxUsd = isCum ? maxCumUsd : maxSplitUsd
  const fmtUsdTick = (v: number) => (v >= 100 ? `$${v.toFixed(0)}` : v >= 10 ? `$${v.toFixed(0)}` : `$${v.toFixed(1)}`)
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
          { y: top, label: '100%', accentColor: 'var(--inv-emerald)' },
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

  // X 轴抽样刻度（最多 6 个，避免重叠）
  const xLabelIndices: number[] = []
  if (rows.length <= 6) {
    for (let i = 0; i < rows.length; i++) xLabelIndices.push(i)
  } else {
    const slots = 5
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

  let crossoverBadge: { boxX: number; text: string } | null = null
  if (isCum && lastRow) {
    const netCny = lastRow.cumBilledUsd * fx - lastRow.cumHoldingCny
    if (netCny > 0) {
      crossoverBadge = {
        boxX: Math.max(left + 6, right - 224),
        text: `已覆盖当期持仓成本 · 账面净余 +${formatCny(netCny, 0)}`,
      }
    }
  }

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
    standardLinePath,
    standardAreaPath,
    poolLinePath,
    billedLinePath,
    cashLinePath,
    marginSpreadPath,
    unitCostLinePath,
    cacheLinePath,
    baseUnitY,
    crossoverBadge,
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
