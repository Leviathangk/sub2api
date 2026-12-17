<template>
  <AppLayout>
    <div class="inv-page">
      <!-- 大气页眉（Executive Masthead） -->
      <header class="inv-masthead">
        <div>
          <div class="inv-eyebrow">
            <span class="inv-dot inv-dot--emerald"></span>
            <span>INVERGE COMPUTE ENGINE · 实时生产态势</span>
          </div>
          <h1 class="inv-title">全局总览</h1>
          <p class="inv-subtitle">
            双口径单位美金成本实时校准，聚合全站 Token 吞吐、Prompt 缓存效率与号池健康储备。
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <div class="inv-segmented" role="tablist" aria-label="时间范围">
            <button
              v-for="opt in rangeOptions"
              :key="opt.key"
              type="button"
              class="inv-segmented-btn"
              :class="{ 'inv-segmented-btn--active': activeRange === opt.key }"
              @click="selectRange(opt.key)"
            >
              {{ opt.label }}
            </button>
          </div>

          <button
            type="button"
            class="inv-btn-ghost"
            :disabled="loading"
            @click="loadAll"
          >
            <span>{{ loading ? '同步中…' : '刷新' }}</span>
          </button>
        </div>
      </header>

      <!-- 4 栏雕塑感无框核心指标带 -->
      <section class="inv-kpi-band" aria-label="全局核心经营指标">
        <div class="inv-kpi-item">
          <span class="inv-kpi-label">今日官方等价吞吐</span>
          <div class="inv-kpi-value">
            {{ formatUsd(stats?.today_cost ?? 0) }}
          </div>
          <div class="inv-kpi-meta">
            <span>实扣 {{ formatUsd(stats?.today_actual_cost ?? 0) }}</span>
            <span>·</span>
            <span>累计 {{ formatUsd(stats?.total_cost ?? 0, 0) }}</span>
          </div>
        </div>

        <div class="inv-kpi-item">
          <div class="flex items-center justify-between gap-2">
            <span class="inv-kpi-label">单刀真实净成本</span>
            <button
              type="button"
              class="text-[11px] font-medium transition-colors"
              style="color: var(--inv-accent)"
              @click="costMode = costMode === 'accrued' ? 'cash' : 'accrued'"
            >
              {{ costMode === 'accrued' ? '权责摊销 ⇄' : '现金回本 ⇄' }}
            </button>
          </div>
          <div class="inv-kpi-value">
            ¥{{ activeUnitCost.toFixed(3) }}<span class="inv-kpi-unit">/ $</span>
          </div>
          <div class="inv-kpi-meta">
            <span>
              {{
                costMode === 'accrued'
                  ? `现金口径 ¥${ledgerReport.cashUnitCnyPerUsd.toFixed(3)}`
                  : `权责口径 ¥${ledgerReport.accruedUnitCnyPerUsd.toFixed(3)}`
              }}
            </span>
            <span>·</span>
            <span>已回本 {{ ledgerReport.cashPaybackMultiple.toFixed(2) }}×</span>
          </div>
        </div>

        <div class="inv-kpi-item">
          <span class="inv-kpi-label">Prompt 缓存命中效率</span>
          <div class="inv-kpi-value">{{ todayCacheHitPct.toFixed(1) }}%</div>
          <div class="inv-kpi-meta">
            <span>今日 {{ formatCompactTokens(stats?.today_tokens ?? 0) }} Tokens</span>
            <span>·</span>
            <span>{{ (stats?.today_requests ?? 0).toLocaleString() }} 次请求</span>
          </div>
        </div>

        <div class="inv-kpi-item">
          <span class="inv-kpi-label">可用算力通道</span>
          <div class="inv-kpi-value">
            {{ poolSummary.availableConcurrency || (stats?.normal_accounts ?? 0) * 3 }}
            <span class="inv-kpi-unit">路</span>
          </div>
          <div class="inv-kpi-meta">
            <span class="inv-dot inv-dot--emerald"></span>
            <span>
              {{ poolSummary.healthyAccounts || (stats?.normal_accounts ?? 0) }} /
              {{ poolSummary.totalAccounts || (stats?.total_accounts ?? 0) }} 号健康在线
            </span>
          </div>
        </div>
      </section>

      <!-- 主分析舞台：左侧呼吸感矢量趋势曲线 + 右侧经营与风控洞察 -->
      <section class="inv-main-grid">
        <!-- 左 66%：矢量平滑面积图 -->
        <div class="inv-chart-stage">
          <div class="inv-section-header">
            <div>
              <h2 class="inv-section-title">吞吐趋势与缓存效率</h2>
              <p class="text-xs mt-0.5" style="color: var(--inv-faint)">
                {{ rangeSubtitle }} · 悬停节点可检视单时段官方等价额与缓存命中率
              </p>
            </div>
            <div class="flex items-center gap-4 text-xs" style="color: var(--inv-muted)">
              <span class="inline-flex items-center gap-1.5">
                <span class="inline-block h-0.5 w-3.5 rounded" style="background: var(--inv-accent)"></span>
                <span>官方等价吞吐 ($)</span>
              </span>
              <span class="inline-flex items-center gap-1.5">
                <span
                  class="inline-block h-0.5 w-3.5 border-t border-dashed"
                  style="border-color: var(--inv-faint)"
                ></span>
                <span>缓存命中率 (%)</span>
              </span>
            </div>
          </div>

          <div class="inv-svg-container" @mouseleave="hoverIdx = null">
            <svg
              v-if="chartGeometry.points.length > 0"
              viewBox="0 0 760 270"
              class="w-full h-[270px] overflow-visible"
              role="img"
              aria-label="吞吐与缓存效率趋势图"
            >
              <defs>
                <linearGradient id="inv-area-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="var(--inv-accent)" stop-opacity="0.16" />
                  <stop offset="100%" stop-color="var(--inv-accent)" stop-opacity="0.0" />
                </linearGradient>
              </defs>

              <!-- 3 条极细水平基准线 -->
              <line
                v-for="y in [42, 122, 202]"
                :key="y"
                x1="12"
                :y1="y"
                x2="748"
                :y2="y"
                stroke="var(--inv-hairline)"
                stroke-width="1"
              />

              <!-- 吞吐面积与平滑曲线 -->
              <path :d="chartGeometry.areaPath" fill="url(#inv-area-fill)" />
              <path
                :d="chartGeometry.costPath"
                fill="none"
                stroke="var(--inv-accent)"
                stroke-width="2.15"
                stroke-linecap="round"
              />

              <!-- 缓存率虚线轨迹 -->
              <path
                :d="chartGeometry.cachePath"
                fill="none"
                stroke="var(--inv-faint)"
                stroke-width="1.5"
                stroke-dasharray="4 4"
                stroke-linecap="round"
              />

              <!-- 悬停指示标线 -->
              <template v-if="activePoint">
                <line
                  :x1="activePoint.x"
                  y1="26"
                  :x2="activePoint.x"
                  y2="222"
                  stroke="var(--inv-border-strong)"
                  stroke-width="1"
                />
                <circle
                  :cx="activePoint.x"
                  :cy="activePoint.yCost"
                  r="4.5"
                  fill="var(--inv-accent)"
                  stroke="var(--inv-stage-bg)"
                  stroke-width="2"
                />
                <circle
                  :cx="activePoint.x"
                  :cy="activePoint.yCache"
                  r="3.5"
                  fill="var(--inv-faint)"
                  stroke="var(--inv-stage-bg)"
                  stroke-width="1.5"
                />
              </template>

              <!-- X 轴稀疏刻度 -->
              <text
                v-for="tick in chartGeometry.xTicks"
                :key="tick.label + tick.x"
                :x="tick.x"
                y="252"
                text-anchor="middle"
                fill="var(--inv-faint)"
                font-size="11"
              >
                {{ tick.label }}
              </text>

              <!-- 透明交互热区 -->
              <rect
                v-for="(pt, idx) in chartGeometry.points"
                :key="pt.raw.date"
                :x="pt.hitX"
                y="16"
                :width="pt.hitW"
                height="215"
                fill="transparent"
                class="cursor-crosshair"
                @mouseenter="hoverIdx = idx"
              />
            </svg>

            <div
              v-else
              class="flex h-[270px] items-center justify-center text-sm"
              style="color: var(--inv-faint)"
            >
              {{ loading ? '正在加载趋势数据…' : '当前时间范围暂无调用趋势记录' }}
            </div>

            <!-- 悬浮高对比数据浮层 -->
            <div
              v-if="activePoint"
              class="inv-chart-tooltip"
              :style="{
                left: `${Math.min(78, Math.max(12, (activePoint.x / 760) * 100))}%`,
              }"
            >
              <div class="font-medium text-xs" style="color: var(--inv-ink)">
                {{ activePoint.labelFull }}
              </div>
              <div class="mt-1 flex items-center gap-3 text-xs tabular-nums">
                <span style="color: var(--inv-accent)">
                  {{ formatUsd(activePoint.raw.cost) }}
                </span>
                <span style="color: var(--inv-muted)">
                  缓存 {{ activePoint.cachePct.toFixed(1) }}%
                </span>
                <span style="color: var(--inv-faint)">
                  {{ activePoint.raw.requests.toLocaleString() }} 笔
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- 右 34%：无框极简三大分析工作台直通洞察 -->
        <aside class="inv-insights-stage">
          <div class="inv-section-header">
            <h2 class="inv-section-title">数据科学诊断直达</h2>
            <router-link :to="COST_ANALYTICS_PATH" class="inv-link-action">
              <span>成本与盈亏</span>
              <span aria-hidden="true">→</span>
            </router-link>
          </div>

          <div class="inv-insight-list">
            <div class="inv-insight-row">
              <div class="flex items-start gap-2.5 min-w-0">
                <span class="inv-dot inv-dot--indigo mt-1.5"></span>
                <div class="min-w-0">
                  <div class="inv-insight-name">推理性能与缓存耦合</div>
                  <div class="inv-insight-desc">累计缓存 {{ totalCacheHitPct.toFixed(1) }}% · 平均耗时 {{ ((stats?.average_duration_ms ?? 0) / 1000).toFixed(1) }}s</div>
                </div>
              </div>
              <div class="text-right shrink-0">
                <router-link
                  to="/admin/efficiency-analytics"
                  class="inv-insight-metric hover:underline"
                  style="color: var(--inv-accent)"
                >
                  ${{ avgOfficialPerReq.toFixed(3) }}/笔 →
                </router-link>
                <div class="inv-insight-sub">实扣 ${{ avgActualPerReq.toFixed(3) }} · 性能与缓存</div>
              </div>
            </div>

            <div class="inv-insight-row">
              <div class="flex items-start gap-2.5 min-w-0">
                <span class="inv-dot inv-dot--emerald mt-1.5"></span>
                <div class="min-w-0">
                  <div class="inv-insight-name">容量水库与自动扩容预测</div>
                  <div class="inv-insight-desc">5H 余量 {{ formatUsd(poolSummary.remaining5hUsd) }} · 7D {{ formatUsd(poolSummary.remaining7dUsd, 0) }}</div>
                </div>
              </div>
              <div class="text-right shrink-0">
                <router-link
                  to="/admin/pool-analytics"
                  class="inv-insight-metric hover:underline"
                  style="color: var(--inv-accent)"
                >
                  续航 {{ runwayDaysText }} →
                </router-link>
                <div class="inv-insight-sub">回血脉冲与 Erlang-C</div>
              </div>
            </div>

            <div class="inv-insight-row">
              <div class="flex items-start gap-2.5 min-w-0">
                <span class="inv-dot mt-1.5"></span>
                <div class="min-w-0">
                  <div class="inv-insight-name">网关吞吐与流式速率</div>
                  <div class="inv-insight-desc">
                    已现金回本 {{ ledgerReport.cashPaybackMultiple.toFixed(2) }}× · 活跃密钥 {{ stats?.active_api_keys ?? 0 }} 个
                  </div>
                </div>
              </div>
              <div class="text-right shrink-0">
                <div class="inv-insight-metric">{{ stats?.rpm ?? 0 }} RPM</div>
                <div class="inv-insight-sub">{{ formatCompactTokens(stats?.tpm ?? 0) }} TPM</div>
              </div>
            </div>

            <div class="inv-insight-row">
              <div class="flex items-start gap-2.5 min-w-0">
                <span
                  class="inv-dot mt-1.5"
                  :class="
                    (poolSummary.errorAccounts || stats?.error_accounts || 0) > 0
                      ? 'inv-dot--amber'
                      : 'inv-dot--emerald'
                  "
                ></span>
                <div class="min-w-0">
                  <div class="inv-insight-name">号池异常与限流巡检</div>
                  <div class="inv-insight-desc">
                    {{ poolSummary.cooldownAccounts || (stats?.ratelimit_accounts ?? 0) }} 号冷却回血中
                  </div>
                </div>
              </div>
              <div class="text-right shrink-0">
                <router-link
                  to="/admin/transparent-pool"
                  class="inv-insight-metric hover:underline"
                  style="color: var(--inv-accent)"
                >
                  {{ poolSummary.errorAccounts || (stats?.error_accounts ?? 0) }} 号待处置 →
                </router-link>
                <div class="inv-insight-sub">37 节点实时清单</div>
              </div>
            </div>
          </div>
        </aside>
      </section>

      <!-- 底部克制双栏单行排行（模型消耗分布 & 活跃用户消费） -->
      <section class="inv-bottom-grid">
        <div>
          <div class="inv-section-header">
            <h2 class="inv-section-title">模型消耗分布</h2>
            <router-link to="/admin/usage" class="inv-link-action">
              <span>全部调用明细</span>
              <span aria-hidden="true">→</span>
            </router-link>
          </div>
          <div class="inv-table-wrap">
            <table class="inv-table">
              <thead>
                <tr>
                  <th>模型</th>
                  <th>请求数</th>
                  <th>缓存率</th>
                  <th class="text-right">官方等价 / 实扣</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="topModels.length === 0">
                  <td colspan="4" style="color: var(--inv-faint)">暂无模型消耗数据</td>
                </tr>
                <tr v-for="m in topModels" :key="m.model">
                  <td class="font-medium" style="font-family: var(--inv-font-mono); font-size: 0.8rem">
                    {{ m.model }}
                  </td>
                  <td>{{ m.requests.toLocaleString() }}</td>
                  <td style="color: var(--inv-muted)">
                    {{ computeCacheHitPct(m.cache_read_tokens, m.input_tokens).toFixed(1) }}%
                  </td>
                  <td class="text-right">
                    <span class="font-medium">{{ formatUsd(m.cost) }}</span>
                    <span class="ml-1.5 text-xs" style="color: var(--inv-faint)">
                      / {{ formatUsd(m.actual_cost) }}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <div class="inv-section-header">
            <h2 class="inv-section-title">用户消费排行</h2>
            <router-link to="/admin/users" class="inv-link-action">
              <span>用户与订阅</span>
              <span aria-hidden="true">→</span>
            </router-link>
          </div>
          <div class="inv-table-wrap">
            <table class="inv-table">
              <thead>
                <tr>
                  <th>用户</th>
                  <th>活跃状态</th>
                  <th class="text-right">实扣消费金额</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="topUsers.length === 0">
                  <td colspan="3" style="color: var(--inv-faint)">暂无用户消费记录</td>
                </tr>
                <tr v-for="(u, index) in topUsers" :key="u.user_id">
                  <td class="font-medium">
                    <span class="mr-2 text-xs" style="color: var(--inv-faint)">#{{ index + 1 }}</span>
                    <span>{{ u.username || u.email || `User #${u.user_id}` }}</span>
                  </td>
                  <td>
                    <span class="inline-flex items-center gap-1.5 text-xs" style="color: var(--inv-muted)">
                      <span class="inv-dot inv-dot--emerald"></span>
                      <span>{{ u.requests ? `${u.requests.toLocaleString()} 次请求` : '已计费' }}</span>
                    </span>
                  </td>
                  <td class="text-right font-medium">
                    {{ formatUsd(u.actual_cost ?? u.total_actual_cost ?? 0) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AppLayout from '@/components/layout/AppLayout.vue'
import { adminAPI } from '@/api/admin'
import type {
  AccountListItem,
  AccountUsageInfo,
  DashboardStats,
  ModelStat,
  TrendDataPoint,
} from '@/types'
import { formatDateLocalInput } from '@/utils/format'
import {
  COST_ANALYTICS_PATH,
  evaluateLedgerWithTelemetry,
  loadCostLedgerFromStorage,
  summarizePoolHeadroom,
  type CostAccountingMode,
} from '@/custom/shared/costEngine'
import {
  computeCacheHitPct,
  formatCompactTokens,
  formatUsd,
} from '@/custom/shared/formatters'

type RangeKey = '24h' | '7d' | '30d'

interface RankingUserRow {
  user_id: number
  username?: string
  email?: string
  requests?: number
  actual_cost?: number
  total_actual_cost?: number
}

const rangeOptions: Array<{ key: RangeKey; label: string }> = [
  { key: '24h', label: '24 小时' },
  { key: '7d', label: '近 7 日' },
  { key: '30d', label: '近 30 日' },
]

const activeRange = ref<RangeKey>('24h')
const costMode = ref<CostAccountingMode>('accrued')
const loading = ref(false)
const hoverIdx = ref<number | null>(null)

const stats = ref<DashboardStats | null>(null)
const trend = ref<TrendDataPoint[]>([])
const models = ref<ModelStat[]>([])
const topUsers = ref<RankingUserRow[]>([])
const accounts = ref<AccountListItem[]>([])
const usageByAccountId = ref<Record<string, AccountUsageInfo>>({})

const ledgerStore = ref(loadCostLedgerFromStorage())

const rangeSubtitle = computed(() => {
  if (activeRange.value === '24h') return '按小时粒度'
  if (activeRange.value === '7d') return '过去 7 天按日粒度'
  return '过去 30 天按日粒度'
})

const todayCacheHitPct = computed(() =>
  computeCacheHitPct(stats.value?.today_cache_read_tokens, stats.value?.today_input_tokens),
)

const totalCacheHitPct = computed(() =>
  computeCacheHitPct(stats.value?.total_cache_read_tokens, stats.value?.total_input_tokens),
)

const avgOfficialPerReq = computed(() => {
  const reqs = stats.value?.total_requests || 0
  return reqs > 0 ? (stats.value?.total_cost || 0) / reqs : 0
})

const avgActualPerReq = computed(() => {
  const reqs = stats.value?.total_requests || 0
  return reqs > 0 ? (stats.value?.total_actual_cost || 0) / reqs : 0
})

const poolSummary = computed(() =>
  summarizePoolHeadroom(accounts.value, usageByAccountId.value),
)

const ledgerReport = computed(() =>
  evaluateLedgerWithTelemetry(ledgerStore.value, {
    totalOfficialUsd: stats.value?.total_cost ?? 0,
    totalBilledUsd: stats.value?.total_actual_cost ?? 0,
    uptimeSeconds: stats.value?.uptime,
    accounts: accounts.value,
    usageMap: usageByAccountId.value,
  }),
)

const activeUnitCost = computed(() =>
  costMode.value === 'accrued'
    ? ledgerReport.value.accruedUnitCnyPerUsd
    : ledgerReport.value.cashUnitCnyPerUsd,
)

const runwayDaysText = computed(() => {
  const dailyBurn = stats.value?.today_cost || 0
  if (dailyBurn <= 0 || poolSummary.value.remaining7dUsd <= 0) return '充足'
  const days = poolSummary.value.remaining7dUsd / dailyBurn
  return `${Math.min(30, days).toFixed(1)} 天`
})

const topModels = computed(() =>
  [...models.value].sort((a, b) => b.cost - a.cost).slice(0, 6),
)

// 构建平滑三次贝塞尔曲线几何
function buildSmoothPath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return ''
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[Math.max(0, i - 1)]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[Math.min(pts.length - 1, i + 2)]
    const cp1x = p1.x + (p2.x - p0.x) / 6
    const cp1y = p1.y + (p2.y - p0.y) / 6
    const cp2x = p2.x - (p3.x - p1.x) / 6
    const cp2y = p2.y - (p3.y - p1.y) / 6
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`
  }
  return d
}

function formatTickLabel(raw: string, range: RangeKey): string {
  if (!raw) return ''
  if (range === '24h') {
    const match = raw.match(/(\d{2}:\d{2})/)
    if (match) return match[1]
    const d = new Date(raw)
    if (!Number.isNaN(d.getTime())) {
      return `${String(d.getHours()).padStart(2, '0')}:00`
    }
  }
  return raw.slice(5, 10)
}

const chartGeometry = computed(() => {
  const list = trend.value
  if (!list.length) {
    return {
      points: [],
      costPath: '',
      areaPath: '',
      cachePath: '',
      xTicks: [],
    }
  }
  const left = 22
  const right = 738
  const top = 34
  const bottom = 216
  const width = right - left
  const height = bottom - top

  const maxCost = Math.max(0.01, ...list.map((p) => p.cost || 0))
  const step = list.length > 1 ? width / (list.length - 1) : 0

  const points = list.map((raw, idx) => {
    const x = list.length > 1 ? left + idx * step : (left + right) / 2
    const yCost = bottom - (Math.max(0, raw.cost || 0) / maxCost) * height
    const cachePct = computeCacheHitPct(raw.cache_read_tokens, raw.input_tokens)
    const yCache = bottom - (cachePct / 100) * (height * 0.85)
    const hitW = list.length > 1 ? step : width
    return {
      raw,
      x,
      yCost,
      yCache,
      cachePct,
      labelShort: formatTickLabel(raw.date, activeRange.value),
      labelFull: raw.date,
      hitX: Math.max(0, x - hitW / 2),
      hitW,
    }
  })

  const costPath = buildSmoothPath(points.map((p) => ({ x: p.x, y: p.yCost })))
  const cachePath = buildSmoothPath(points.map((p) => ({ x: p.x, y: p.yCache })))
  const first = points[0]
  const last = points[points.length - 1]
  const areaPath = `${costPath} L ${last.x.toFixed(1)} ${bottom} L ${first.x.toFixed(1)} ${bottom} Z`

  const tickCount = Math.min(5, points.length)
  const xTicks: Array<{ x: number; label: string }> = []
  for (let i = 0; i < tickCount; i += 1) {
    const idx =
      tickCount === 1 ? 0 : Math.round((i / (tickCount - 1)) * (points.length - 1))
    xTicks.push({ x: points[idx].x, label: points[idx].labelShort })
  }

  return { points, costPath, areaPath, cachePath, xTicks }
})

const activePoint = computed(() => {
  const pts = chartGeometry.value.points
  if (!pts.length || hoverIdx.value === null) return null
  return pts[hoverIdx.value] ?? null
})

function resolveRangeDates(range: RangeKey): {
  start_date: string
  end_date: string
  granularity: 'hour' | 'day'
} {
  const now = new Date()
  const end = formatDateLocalInput(now)
  if (range === '24h') {
    const start = formatDateLocalInput(new Date(now.getTime() - 24 * 3_600_000))
    return { start_date: start, end_date: end, granularity: 'hour' }
  }
  const days = range === '7d' ? 6 : 29
  const start = formatDateLocalInput(new Date(now.getTime() - days * 86_400_000))
  return { start_date: start, end_date: end, granularity: 'day' }
}

async function selectRange(key: RangeKey) {
  if (activeRange.value === key) return
  activeRange.value = key
  await loadRangePanels()
}

async function loadRangePanels() {
  const params = resolveRangeDates(activeRange.value)
  const [trendRes, modelRes, userRes] = await Promise.allSettled([
    adminAPI.dashboard.getUsageTrend(params),
    adminAPI.dashboard.getModelStats({
      start_date: params.start_date,
      end_date: params.end_date,
    }),
    adminAPI.dashboard.getUserSpendingRanking({
      start_date: params.start_date,
      end_date: params.end_date,
      limit: 6,
    }),
  ])

  if (trendRes.status === 'fulfilled') {
    trend.value = trendRes.value.trend ?? []
  }
  if (modelRes.status === 'fulfilled') {
    models.value = modelRes.value.models ?? []
  }
  if (userRes.status === 'fulfilled') {
    const rawRanking = userRes.value as unknown as {
      ranking?: RankingUserRow[]
      items?: RankingUserRow[]
    }
    topUsers.value = rawRanking.ranking ?? rawRanking.items ?? []
  }
}

async function loadPoolSnapshot() {
  try {
    const listRes = await adminAPI.accounts.list(1, 200)
    accounts.value = listRes.items ?? []
    const ids = accounts.value.map((a) => a.id)
    if (ids.length > 0) {
      const usageRes = await adminAPI.accounts.getBatchUsage(ids, false)
      usageByAccountId.value = usageRes.usage ?? {}
    }
  } catch (err) {
    console.warn('Failed to load pool snapshot for dashboard:', err)
  }
}

async function loadAll() {
  loading.value = true
  ledgerStore.value = loadCostLedgerFromStorage()
  try {
    const [statsRes] = await Promise.allSettled([
      adminAPI.dashboard.getStats(),
      loadRangePanels(),
      loadPoolSnapshot(),
    ])
    if (statsRes.status === 'fulfilled') {
      stats.value = statsRes.value
    }
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void loadAll()
})
</script>

<style scoped>
.inv-main-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 2.5rem;
}

@media (min-width: 1120px) {
  .inv-main-grid {
    grid-template-columns: minmax(0, 1.85fr) minmax(300px, 1fr);
    gap: 3.25rem;
  }
}

.inv-chart-stage {
  min-width: 0;
}

.inv-svg-container {
  position: relative;
  padding-top: 0.5rem;
}

.inv-chart-tooltip {
  pointer-events: none;
  position: absolute;
  top: 0.25rem;
  transform: translateX(-50%);
  padding: 0.5rem 0.85rem;
  border-radius: 10px;
  background: var(--inv-stage-bg);
  border: 1px solid var(--inv-border-strong);
  box-shadow: var(--inv-stage-shadow);
  white-space: nowrap;
}

.inv-insights-stage {
  min-width: 0;
}

.inv-insight-list {
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--inv-hairline);
}

.inv-insight-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 1.05rem 0;
  border-bottom: 1px solid var(--inv-hairline);
}

.inv-insight-name {
  font-size: 0.84375rem;
  font-weight: 520;
  color: var(--inv-ink);
}

.inv-insight-desc {
  margin-top: 0.2rem;
  font-size: 0.75rem;
  color: var(--inv-faint);
}

.inv-insight-metric {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--inv-ink);
  font-variant-numeric: tabular-nums;
}

.inv-insight-sub {
  margin-top: 0.2rem;
  font-size: 0.75rem;
  color: var(--inv-faint);
  font-variant-numeric: tabular-nums;
}

.inv-bottom-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 2.75rem;
  padding-top: 0.5rem;
}

@media (min-width: 1120px) {
  .inv-bottom-grid {
    grid-template-columns: 1fr 1fr;
    gap: 3.25rem;
  }
}
</style>
