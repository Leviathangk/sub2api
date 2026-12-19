<template>
  <AppLayout>
    <div class="inv-cockpit">
      <header class="inv-cockpit-head">
        <div class="inv-cockpit-title-row">
          <h1 class="inv-cockpit-title">工作台总览</h1>
          <span class="inv-status" role="status">
            <span class="inv-dot" :class="{ 'inv-dot--emerald': !loading && stats }"></span>
            {{ loading ? '连接网关中' : stats ? '网关已连接' : '网关状态未知' }}
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <div class="inv-segmented" role="group" aria-label="统计周期">
            <button
              v-for="opt in rangeOptions"
              :key="opt.key"
              type="button"
              class="inv-segmented-btn"
              :class="{ 'inv-segmented-btn--active': activeRange === opt.key }"
              :aria-pressed="activeRange === opt.key"
              @click="changeRange(opt.key)"
            >
              {{ opt.label }}
            </button>
          </div>

          <button
            type="button"
            class="inv-btn-ghost"
            @click="showRedeemDrawer = !showRedeemDrawer"
          >
            <span>{{ showRedeemDrawer ? '收起兑换' : '兑换码充值' }}</span>
          </button>

          <router-link to="/model-plaza" class="inv-btn-ghost">浏览模型</router-link>
          <router-link to="/keys" class="inv-btn-primary">
            <span>管理密钥</span>
          </router-link>
        </div>
      </header>

      <!-- 按需展开的行内极简兑换码充值条（默认静默收起，绝不污染首屏留白） -->
      <form
        v-if="showRedeemDrawer"
        class="inv-panel-subtle flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3"
        @submit.prevent="submitRedeem"
      >
        <div class="flex-1 min-w-0">
          <div class="text-sm font-medium">使用兑换码补充账户额度</div>
          <p class="text-xs mt-0.5" style="color: var(--inv-muted)">
            兑换成功后实时计入可用余额或并发配额；完整记录可在「充值与订阅」查看。
          </p>
        </div>
        <div class="flex items-center gap-2.5">
          <input
            v-model.trim="redeemCode"
            type="text"
            placeholder="输入兑换码…"
            class="input min-w-0 flex-1 py-2 px-3 text-sm sm:w-64"
            :disabled="redeeming"
          />
          <button
            type="submit"
            class="inv-btn-primary whitespace-nowrap"
            :disabled="!redeemCode || redeeming"
          >
            <span>{{ redeeming ? '核销中…' : '立即核销' }}</span>
          </button>
        </div>
        <p
          v-if="redeemNotice"
          class="text-xs w-full sm:w-auto"
          :style="{ color: redeemError ? 'var(--inv-coral)' : 'var(--inv-emerald)' }"
        >
          {{ redeemNotice }}
        </p>
      </form>

      <!-- 3 栏雕塑感开发者核心指标带 -->
      <section class="inv-kpi-band" aria-label="开发者账户指标">
        <div class="inv-kpi-item">
          <span class="inv-kpi-label">可用账户余额</span>
          <div class="inv-kpi-value">{{ formatUsd(availableBalance) }}</div>
          <div class="inv-kpi-meta">
            <span>
              等价官方购买力 {{ formatUsd(availableBalance / effectiveMultiplier) }}
            </span>
            <span>·</span>
            <span>{{ effectiveMultiplier.toFixed(2) }}x 计费</span>
          </div>
        </div>

        <div class="inv-kpi-item">
          <span class="inv-kpi-label">折扣与缓存累计为您节省</span>
          <div class="inv-kpi-value">{{ formatUsd(cumulativeSavedUsd) }}</div>
          <div class="inv-kpi-meta">
            <span class="inv-dot inv-dot--indigo"></span>
            <span>缓存命中率 {{ totalCacheHitPct.toFixed(1) }}%</span>
            <span>·</span>
            <span>累计 {{ formatCompactTokens(stats?.total_tokens ?? 0) }} Tokens</span>
          </div>
        </div>

        <div class="inv-kpi-item">
          <span class="inv-kpi-label">并发配额与实时吞吐</span>
          <div class="inv-kpi-value">
            {{ user?.concurrency ?? '—' }}<span class="inv-kpi-unit">路并发上限</span>
          </div>
          <div class="inv-kpi-meta">
            <span class="inv-dot inv-dot--emerald"></span>
            <span>当前 {{ stats?.rpm ?? 0 }} RPM</span>
            <span>·</span>
            <span>平均响应 {{ ((stats?.average_duration_ms ?? 0) / 1000).toFixed(1) }}s</span>
          </div>
        </div>
      </section>

      <!-- 主工作台双栏：左 62% 趋势曲线 + 右 38% 活跃密钥与一键接入 -->
      <section class="inv-dev-grid">
        <!-- 左 62%：调用与缓存趋势 -->
        <div data-chart-card class="flex flex-col">
          <div class="inv-section-header">
            <div>
              <h2 class="inv-section-title">调用消耗与缓存效率趋势</h2>
              <p class="text-xs mt-0.5" style="color: var(--inv-faint)">
                今日已调用 {{ (stats?.today_requests ?? 0).toLocaleString() }} 次 · 实扣
                {{ formatUsd(stats?.today_actual_cost ?? 0) }}
              </p>
            </div>
            <div class="flex items-center gap-3 text-xs" style="color: var(--inv-muted)">
              <span class="inline-flex items-center gap-1.5">
                <span class="inline-block h-0.5 w-3.5 rounded" style="background: var(--inv-accent)"></span>
                <span>实扣消耗 ($)</span>
              </span>
              <span class="inline-flex items-center gap-1.5">
                <span
                  class="inline-block h-0.5 w-3.5 border-t border-dashed"
                  style="border-color: var(--inv-faint)"
                ></span>
                <span>缓存命中 (%)</span>
              </span>
              <ChartFullscreenButton />
            </div>
          </div>

          <div ref="chartBox" class="relative mt-2 flex-1 min-h-[220px] h-[clamp(220px,28vh,360px)]" @mouseleave="hoverIdx = null">
            <svg
              v-if="chartGeometry.points.length > 0"
              :viewBox="`0 0 ${chartWidth} ${chartHeight}`"
              class="w-full h-full overflow-visible"
              role="img"
              aria-label="开发者调用与缓存趋势图"
            >
              <defs>
                <linearGradient id="inv-dev-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="var(--inv-accent)" stop-opacity="0.16" />
                  <stop offset="100%" stop-color="var(--inv-accent)" stop-opacity="0.0" />
                </linearGradient>
              </defs>

              <line
                v-for="y in [30, (chartHeight - 12) / 2, chartHeight - 42]"
                :key="y"
                x1="12"
                :y1="y"
                :x2="chartWidth - 12"
                :y2="y"
                stroke="var(--inv-hairline)"
                stroke-width="1"
              />

              <path :d="chartGeometry.areaPath" fill="url(#inv-dev-fill)" />
              <path
                :d="chartGeometry.actualPath"
                fill="none"
                stroke="var(--inv-accent)"
                stroke-width="2.1"
                stroke-linecap="round"
              />
              <path
                :d="chartGeometry.cachePath"
                fill="none"
                stroke="var(--inv-faint)"
                stroke-width="1.45"
                stroke-dasharray="4 4"
                stroke-linecap="round"
              />

              <template v-if="activePoint">
                <line
                  :x1="activePoint.x"
                  y1="24"
                  :x2="activePoint.x"
                  :y2="chartHeight - 38"
                  stroke="var(--inv-border-strong)"
                  stroke-width="1"
                />
                <circle
                  :cx="activePoint.x"
                  :cy="activePoint.yActual"
                  r="4.5"
                  fill="var(--inv-accent)"
                  stroke="var(--inv-stage-bg)"
                  stroke-width="2"
                />
              </template>

              <text
                v-for="tick in chartGeometry.xTicks"
                :key="tick.label + tick.x"
                :x="tick.x"
                :y="chartHeight - 12"
                text-anchor="middle"
                fill="var(--inv-faint)"
                font-size="11"
              >
                {{ tick.label }}
              </text>

              <rect
                v-for="(pt, idx) in chartGeometry.points"
                :key="pt.raw.date"
                :x="pt.hitX"
                y="14"
                :width="pt.hitW"
                :height="chartHeight - 42"
                fill="transparent"
                class="cursor-crosshair"
                @mouseenter="hoverIdx = idx"
              />
            </svg>

            <div
              v-else
              class="flex h-full items-center justify-center text-sm"
              style="color: var(--inv-faint)"
            >
              {{ loading ? '正在加载用量趋势…' : '最近周期暂无调用记录，创建密钥即可立即接入' }}
            </div>

            <div
              v-if="activePoint"
              class="inv-dev-tooltip"
              :style="{
                left: `${Math.min(78, Math.max(12, (activePoint.x / chartWidth) * 100))}%`,
              }"
            >
              <div class="font-medium text-xs">{{ activePoint.raw.date }}</div>
              <div class="mt-1 flex items-center gap-3 text-xs tabular-nums">
                <span style="color: var(--inv-accent)">
                  实扣 {{ formatUsd(activePoint.raw.actual_cost) }}
                </span>
                <span style="color: var(--inv-muted)">
                  缓存 {{ activePoint.cachePct.toFixed(1) }}%
                </span>
                <span style="color: var(--inv-faint)">
                  {{ activePoint.raw.requests }} 次
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- 右 38%：活跃 API 密钥与快速接入端点 -->
        <aside class="flex flex-col gap-5">
          <div>
            <div class="inv-section-header">
              <h2 class="inv-section-title">活跃 API 密钥</h2>
              <router-link to="/keys" class="inv-link-action">
                <span>+ 新建或管理</span>
                <span aria-hidden="true">→</span>
              </router-link>
            </div>

            <div class="inv-key-list">
              <div
                v-if="apiKeys.length === 0"
                class="py-6 text-xs"
                style="color: var(--inv-faint)"
              >
                尚未创建 API 密钥，前往「API 密钥」一键生成即可在 T3 Code / Codex CLI / Cursor 中使用。
              </div>

              <div v-for="k in apiKeys" :key="k.id" class="inv-key-row">
                <div class="flex items-start gap-2.5 min-w-0">
                  <span
                    class="inv-dot mt-1.5"
                    :class="k.status === 'active' ? 'inv-dot--emerald' : ''"
                  ></span>
                  <div class="min-w-0">
                    <div class="text-sm font-medium truncate">{{ k.name }}</div>
                    <div
                      class="text-xs mt-0.5 truncate"
                      style="font-family: var(--inv-font-mono); color: var(--inv-faint)"
                    >
                      {{ maskKey(k.key) }}
                    </div>
                  </div>
                </div>

                <div class="text-right shrink-0 flex items-center gap-3">
                  <div>
                    <div class="text-sm font-medium tabular-nums">
                      {{ formatUsd(k.usage_usd ?? k.used_quota ?? 0) }}
                    </div>
                    <div class="text-[11px]" style="color: var(--inv-faint)">
                      {{ k.group?.name || 'Codex-Pro' }}
                    </div>
                  </div>
                  <button
                    v-if="k.key"
                    type="button"
                    class="text-xs px-2 py-1 rounded-md border transition-colors"
                    style="border-color: var(--inv-border); color: var(--inv-ink-secondary)"
                    @click="copyKey(k.id, k.key)"
                  >
                    {{ copiedKeyId === k.id ? '已复制' : '复制' }}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- 极简一行接入配置速查卡 -->
          <div class="inv-panel-subtle !p-4 flex flex-col gap-2">
            <div class="flex items-center justify-between text-xs">
              <span class="font-medium">OpenAI 兼容接入端点</span>
              <router-link
                to="/model-plaza"
                class="inv-link-action"
              >
                <span>查看可用模型价格 →</span>
              </router-link>
            </div>
            <div
              class="flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs"
              style="
                background: var(--inv-stage-bg);
                border: 1px solid var(--inv-border);
                font-family: var(--inv-font-mono);
              "
            >
              <span class="truncate">{{ gatewayBaseUrl }}</span>
              <button
                type="button"
                class="shrink-0 font-sans font-medium"
                style="color: var(--inv-accent)"
                @click="copyGatewayUrl"
              >
                {{ copiedGateway ? '已复制' : '复制' }}
              </button>
            </div>
          </div>
        </aside>
      </section>

      <!-- 底部单行最近调用流水 -->
      <section>
        <div class="inv-section-header">
          <h2 class="inv-section-title">最近调用明细</h2>
          <router-link to="/usage" class="inv-link-action">
            <span>查看完整调用日志</span>
            <span aria-hidden="true">→</span>
          </router-link>
        </div>

        <div class="inv-table-wrap">
          <table class="inv-table">
            <thead>
              <tr>
                <th>时间</th>
                <th>模型</th>
                <th>输入 / 缓存命中 / 输出</th>
                <th>耗时</th>
                <th class="text-right">官方等价 → 实扣</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="recentLogs.length === 0">
                <td colspan="5" style="color: var(--inv-faint)">暂无最近调用记录</td>
              </tr>
              <tr v-for="log in recentLogs" :key="log.id">
                <td class="text-xs" style="color: var(--inv-muted)">
                  {{ formatLogTime(log.created_at) }}
                </td>
                <td style="font-family: var(--inv-font-mono); font-size: 0.8rem" class="font-medium">
                  {{ log.model }}
                </td>
                <td class="text-xs" style="color: var(--inv-ink-secondary)">
                  <span>{{ formatCompactTokens(log.input_tokens) }}</span>
                  <span class="mx-1.5" style="color: var(--inv-faint)">/</span>
                  <span style="color: var(--inv-accent)">
                    {{ formatCompactTokens(log.cache_read_tokens) }} ({{
                      computeCacheHitPct(log.cache_read_tokens, log.input_tokens).toFixed(0)
                    }}%)
                  </span>
                  <span class="mx-1.5" style="color: var(--inv-faint)">/</span>
                  <span>{{ formatCompactTokens(log.output_tokens) }}</span>
                </td>
                <td class="text-xs" style="color: var(--inv-muted)">
                  {{ log.duration_ms ? `${(log.duration_ms / 1000).toFixed(1)}s` : '—' }}
                </td>
                <td class="text-right">
                  <span class="text-xs mr-1.5 line-through" style="color: var(--inv-faint)">
                    {{ formatUsd(log.total_cost, 3) }}
                  </span>
                  <span class="font-medium">{{ formatUsd(log.actual_cost, 3) }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useChartBox } from '@/custom/shared/useChartBox'
import ChartFullscreenButton from '@/custom/shared/ChartFullscreenButton.vue'
import AppLayout from '@/components/layout/AppLayout.vue'
import { useAppStore, useAuthStore } from '@/stores'
import { usageAPI, type UserDashboardStats } from '@/api/usage'
import * as keysAPI from '@/api/keys'
import { redeemAPI } from '@/api/redeem'
import type { ApiKey, TrendDataPoint, UsageLog } from '@/types'
import { formatDateLocalInput } from '@/utils/format'
import { apiEndpoint, INVERGE_BRAND } from '@/custom/shared/brand'
import {
  computeCacheHitPct,
  formatCompactTokens,
  formatUsd,
} from '@/custom/shared/formatters'

type DevRange = '7d' | '30d'

interface ExtendedApiKey extends ApiKey {
  usage_usd?: number
  used_quota?: number
}

const rangeOptions: Array<{ key: DevRange; label: string }> = [
  { key: '7d', label: '近 7 天' },
  { key: '30d', label: '近 30 天' },
]

const authStore = useAuthStore()
const appStore = useAppStore()
const user = computed(() => authStore.user)

const activeRange = ref<DevRange>('7d')
const loading = ref(false)
const hoverIdx = ref<number | null>(null)

const stats = ref<UserDashboardStats | null>(null)
const trend = ref<TrendDataPoint[]>([])
const apiKeys = ref<ExtendedApiKey[]>([])
const recentLogs = ref<UsageLog[]>([])

const showRedeemDrawer = ref(false)
const redeemCode = ref('')
const redeeming = ref(false)
const redeemNotice = ref('')
const redeemError = ref(false)

const copiedKeyId = ref<number | null>(null)
const copiedGateway = ref(false)

const availableBalance = computed(() => Number(user.value?.balance || 0))

const effectiveMultiplier = computed(() => {
  const total = stats.value?.total_cost || 0
  const actual = stats.value?.total_actual_cost || 0
  if (total > 0 && actual > 0) {
    return Math.max(0.05, Math.min(1, actual / total))
  }
  return INVERGE_BRAND.defaultMultiplier
})

const totalCacheHitPct = computed(() =>
  computeCacheHitPct(stats.value?.total_cache_read_tokens, stats.value?.total_input_tokens),
)

// 累计省下金额 = (标准官方计费 - 实际扣费) + Prompt Cache 相对未缓存输入节省估算
const cumulativeSavedUsd = computed(() => {
  const discountSaved = Math.max(
    0,
    (stats.value?.total_cost || 0) - (stats.value?.total_actual_cost || 0),
  )
  return discountSaved
})

const gatewayBaseUrl = computed(() => apiEndpoint(appStore.cachedPublicSettings?.api_base_url))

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

const { containerRef: chartBox, width: chartWidth, height: chartHeight } = useChartBox(720, 250)
const chartGeometry = computed(() => {
  const list = trend.value
  if (!list.length) {
    return { points: [], actualPath: '', areaPath: '', cachePath: '', xTicks: [] }
  }
  const left = 20
  const right = chartWidth.value - 20
  const top = 30
  const bottom = chartHeight.value - 42
  const width = right - left
  const height = bottom - top

  const maxActual = Math.max(0.01, ...list.map((p) => p.actual_cost || 0))
  const step = list.length > 1 ? width / (list.length - 1) : 0

  const points = list.map((raw, idx) => {
    const x = list.length > 1 ? left + idx * step : (left + right) / 2
    const yActual = bottom - (Math.max(0, raw.actual_cost || 0) / maxActual) * height
    const cachePct = computeCacheHitPct(raw.cache_read_tokens, raw.input_tokens)
    const yCache = bottom - (cachePct / 100) * (height * 0.85)
    const hitW = list.length > 1 ? step : width
    return {
      raw,
      x,
      yActual,
      yCache,
      cachePct,
      hitX: Math.max(0, x - hitW / 2),
      hitW: Math.min(chartWidth.value, x + hitW / 2) - Math.max(0, x - hitW / 2),
    }
  })

  const actualPath = buildSmoothPath(points.map((p) => ({ x: p.x, y: p.yActual })))
  const cachePath = buildSmoothPath(points.map((p) => ({ x: p.x, y: p.yCache })))
  const areaPath = `${actualPath} L ${points[points.length - 1].x.toFixed(1)} ${bottom} L ${points[0].x.toFixed(1)} ${bottom} Z`

  const tickCount = Math.min(10, Math.max(2, Math.floor(width / 70)), points.length)
  const xTicks: Array<{ x: number; label: string }> = []
  for (let i = 0; i < tickCount; i += 1) {
    const idx =
      tickCount === 1 ? 0 : Math.round((i / (tickCount - 1)) * (points.length - 1))
    const rawDate = points[idx].raw.date || ''
    const label = rawDate.slice(5, 10)
    xTicks.push({ x: points[idx].x, label })
  }

  return { points, actualPath, areaPath, cachePath, xTicks }
})

const activePoint = computed(() => {
  const pts = chartGeometry.value.points
  if (!pts.length || hoverIdx.value === null) return null
  return pts[hoverIdx.value] ?? null
})

function maskKey(key?: string): string {
  if (!key) return 'sk-••••'
  if (key.length <= 12) return key
  return `${key.slice(0, 7)}…${key.slice(-4)}`
}

function formatLogTime(iso?: string): string {
  if (!iso) return '—'
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return iso
  const mm = String(dt.getMonth() + 1).padStart(2, '0')
  const dd = String(dt.getDate()).padStart(2, '0')
  const hh = String(dt.getHours()).padStart(2, '0')
  const mi = String(dt.getMinutes()).padStart(2, '0')
  const ss = String(dt.getSeconds()).padStart(2, '0')
  return `${mm}-${dd} ${hh}:${mi}:${ss}`
}

async function copyKey(id: number, key: string) {
  try {
    await navigator.clipboard.writeText(key)
    copiedKeyId.value = id
    setTimeout(() => {
      if (copiedKeyId.value === id) copiedKeyId.value = null
    }, 1600)
  } catch {
    // 忽略剪切板异常
  }
}

async function copyGatewayUrl() {
  try {
    await navigator.clipboard.writeText(gatewayBaseUrl.value)
    copiedGateway.value = true
    setTimeout(() => {
      copiedGateway.value = false
    }, 1600)
  } catch {
    // 忽略剪切板异常
  }
}

async function submitRedeem() {
  if (!redeemCode.value || redeeming.value) return
  redeeming.value = true
  redeemNotice.value = ''
  redeemError.value = false
  try {
    const res = await redeemAPI.redeem(redeemCode.value)
    redeemNotice.value = res.message || `核销成功 (+${res.value})`
    redeemCode.value = ''
    await authStore.refreshUser()
  } catch (err: unknown) {
    redeemError.value = true
    redeemNotice.value =
      err instanceof Error && err.message ? err.message : '兑换码无效或已过期'
  } finally {
    redeeming.value = false
  }
}

function resolveDates(range: DevRange): {
  start_date: string
  end_date: string
  granularity: 'day' | 'hour'
} {
  const now = new Date()
  const end = formatDateLocalInput(now)
  const days = range === '7d' ? 6 : 29
  const start = formatDateLocalInput(new Date(now.getTime() - days * 86_400_000))
  return { start_date: start, end_date: end, granularity: 'day' }
}

async function changeRange(key: DevRange) {
  if (activeRange.value === key) return
  activeRange.value = key
  await loadTrend()
}

async function loadTrend() {
  const range = activeRange.value
  const params = resolveDates(range)
  try {
    const res = await usageAPI.getDashboardTrend(params)
    if (activeRange.value === range) trend.value = res.trend ?? []
  } catch (err) {
    console.warn('Failed to load user trend:', err)
  }
}

async function loadAll() {
  loading.value = true
  const range7d = resolveDates('7d')
  try {
    const [statsRes, keysRes, logsRes] = await Promise.allSettled([
      usageAPI.getDashboardStats(),
      keysAPI.list(1, 4),
      usageAPI.getByDateRange(range7d.start_date, range7d.end_date),
      loadTrend(),
      authStore.refreshUser(),
    ])
    if (statsRes.status === 'fulfilled') {
      stats.value = statsRes.value
    }
    if (keysRes.status === 'fulfilled') {
      apiKeys.value = (keysRes.value.items ?? []) as ExtendedApiKey[]
    }
    if (logsRes.status === 'fulfilled') {
      recentLogs.value = (logsRes.value.items ?? []).slice(0, 6)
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
.inv-dev-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.25rem;
}

@media (min-width: 1120px) {
  .inv-dev-grid {
    grid-template-columns: minmax(0, 1.65fr) minmax(320px, 1fr);
    gap: clamp(1rem, 2.25vw, 2.5rem);
  }
}

.inv-dev-tooltip {
  pointer-events: none;
  position: absolute;
  top: 0.25rem;
  transform: translateX(-50%);
  padding: 0.48rem 0.8rem;
  border-radius: 10px;
  background: var(--inv-stage-bg);
  border: 1px solid var(--inv-border-strong);
  box-shadow: var(--inv-stage-shadow);
  white-space: nowrap;
}

.inv-key-list {
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--inv-hairline);
}

.inv-key-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.95rem 0;
  border-bottom: 1px solid var(--inv-hairline);
}
</style>
