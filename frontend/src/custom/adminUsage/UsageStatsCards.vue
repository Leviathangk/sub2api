<template>
  <div class="inv-kpi-strip" data-testid="inv-usage-stats-cards">
    <!-- 1. 区间请求总数 -->
    <div class="inv-kpi-card">
      <div class="inv-kpi-card-top">
        <span>区间请求总数</span>
        <ChartHelpPopover
          title="区间请求总数"
          what="统计下方「时间范围」与筛选条件内的有效模型调用总次数。"
          :how="[
            '默认展示近 24 小时数据；切换日期范围、用户、密钥或模型筛选器时将实时联动重算；',
            '如需查看平台自上线以来的全量历史累计总数，请前往「全局总览」。',
          ]"
        />
      </div>
      <div class="inv-kpi-card-val">
        {{ (stats?.total_requests ?? 0).toLocaleString() }}
      </div>
      <div class="inv-kpi-card-sub">
        <span class="inv-dot inv-dot--indigo"></span>
        <span>仅统计当前所选时间与筛选范围</span>
      </div>
    </div>

    <!-- 2. 区间 Token 用量（双单位 + 缓存命中率构成） -->
    <div class="inv-kpi-card">
      <div class="inv-kpi-card-top">
        <span>区间 Token 用量</span>
        <ChartHelpPopover
          title="区间 Token 用量与缓存命中率"
          what="汇总当前筛选范围内的新输入、模型输出与缓存命中读取 Token 总和。"
          :how="[
            '同时提供中文（万/亿）与国际通用单位（M = 百万，B = 十亿）对照：例如 5.88 亿 = 588.13M；',
            '公式：总 Token = 新输入 + 输出 + 缓存命中读取；缓存命中部分上游仅按 0.1x 扣减窗口配额。',
          ]"
        />
      </div>
      <div class="inv-kpi-card-val flex items-baseline gap-1.5 flex-wrap">
        <span>{{ formatCompactTokens(totalTokens) }}</span>
        <span v-if="intlTokensLabel" class="text-xs font-mono font-normal" style="color: var(--inv-muted)">
          ({{ intlTokensLabel }})
        </span>
      </div>
      <div
        class="inv-kpi-card-sub"
        :title="`新输入 ${formatIntlTokens(inputTokens)} + 输出 ${formatIntlTokens(outputTokens)} + 缓存 ${formatIntlTokens(cacheTokens)}`"
      >
        <span>
          新输入 {{ formatIntlTokens(inputTokens) }} + 输出 {{ formatIntlTokens(outputTokens) }} + 缓存
          {{ formatIntlTokens(cacheTokens) }}
        </span>
        <span style="color: var(--inv-emerald); font-weight: 600">
          (缓存命中率 {{ cacheHitPct.toFixed(1) }}%)
        </span>
      </div>
    </div>

    <!-- 3. 计费金额与摊销成本（严格区分财务金额与资源侧窗口配额） -->
    <div class="inv-kpi-card">
      <div class="inv-kpi-card-top">
        <span>{{ showAccountCost ? '计费金额 & 摊销成本' : '计费金额' }}</span>
        <ChartHelpPopover
          v-if="showAccountCost"
          title="官方原价、计费金额、摊销成本与窗口配额说明"
          what="严格按行业标准区分财务侧金额与资源侧配额，避免概念混淆："
          :how="[
            `官方原价 ($${standardCost.toFixed(4)} · 1.000x)：按 OpenAI 官方按量 API 价格表计算的产出基准；`,
            `计费金额 ($${actualCost.toFixed(4)})：按分组计费倍率（如 0.300x）对调用方账户记账扣减的金额；`,
            `摊销成本 (≈ ${formatCny(estimatedAmortizedCny, 2)})：按台账实测单位成本 (¥${unitCnyPerUsd.toFixed(3)}/$1) 分摊的账号与静态代理人民币成本；`,
            `订阅等效基准 (≈ $${subEquivUsd.toFixed(2)})：同等工作量直购官方 Plus ($20) 订阅的实效折算参考；`,
            totalAccountCost != null
              ? `已用窗口配额 ($${totalAccountCost.toFixed(2)})：资源侧订阅号 5h/7d 窗口扣减的配额水位（到点自动重置，非现金成本）。`
              : '前往「成本核算」可查看完整 7 档官方 Coding Plan 对标与台账明细。',
          ]"
        />
        <ChartHelpPopover
          v-else
          title="计费金额与官方原价对比"
          what="展示所选时间范围内按分组计费倍率实际扣减的账户金额，以及对应的 OpenAI 官方原价基准。"
          :how="[
            '计费金额 = 官方原价 × 当前密钥所属分组的计费倍率（例如 0.30x 即官方原价 3 折）。',
          ]"
        />
      </div>

      <div class="inv-kpi-card-val flex items-baseline gap-1.5 flex-wrap">
        <span>${{ formatMoney4(actualCost) }}</span>
        <span
          class="text-xs font-mono font-normal"
          :class="{ 'line-through': strikeStandardCost && hasDiscount }"
          style="color: var(--inv-muted)"
        >
          官方原价 ${{ formatMoney4(standardCost) }}
        </span>
      </div>

      <!-- 管理端：展示摊销成本 + 订阅等效 + 已用窗口配额 -->
      <div v-if="showAccountCost" class="inv-kpi-card-sub">
        <RouterLink
          :to="COST_ANALYTICS_PATH"
          class="hover:underline font-medium"
          style="color: var(--inv-amber)"
          title="点击前往「成本核算」查看全系官方 Coding Plan 对标与采购台账"
        >
          摊销成本 ≈ {{ formatCny(estimatedAmortizedCny, 2) }}
        </RouterLink>
        <template v-if="totalAccountCost != null">
          <span>·</span>
          <span title="订阅号池 5h/7d 周期内已使用的窗口配额水位（到点自动重置，非财务现金支出）">
            已用窗口配额 <strong style="color: var(--inv-ink-secondary)">${{ totalAccountCost.toFixed(2) }}</strong>
          </span>
        </template>
      </div>

      <!-- 开发者工作台：仅展示计费倍率节省金额 -->
      <div v-else class="inv-kpi-card-sub">
        <span class="inv-dot inv-dot--emerald"></span>
        <span v-if="hasDiscount" style="color: var(--inv-emerald)">
          计费倍率已为您节省 ${{ formatMoney4(Math.max(0, standardCost - actualCost)) }}
        </span>
        <span v-else>按当前分组计费倍率结算</span>
      </div>
    </div>

    <!-- 4. 平均响应耗时 -->
    <div class="inv-kpi-card">
      <div class="inv-kpi-card-top">
        <span>平均响应耗时</span>
        <ChartHelpPopover
          title="端到端平均响应耗时"
          what="统计所选区间内有效请求从网关接收至流式输出完毕的平均总耗时。"
          :how="[
            '包含上游模型首字推理等待 (TTFT) 与完整流式生成时间；',
            '如需查看首字耗时直方图与各模型阶段拆解，请前往「容量与性能 → 缓存与响应性能」。',
          ]"
          align="right"
        />
      </div>
      <div class="inv-kpi-card-val">
        {{ formatDuration(stats?.average_duration_ms ?? 0) }}
      </div>
      <div class="inv-kpi-card-sub">
        <span>含首字推理等待与流式生成全过程</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watchEffect } from 'vue'
import { RouterLink } from 'vue-router'
import { adminAPI } from '@/api/admin'
import type { AdminUsageStatsResponse } from '@/api/admin/usage'
import type { UsageStatsResponse } from '@/types'
import ChartHelpPopover from '@/custom/shared/ChartHelpPopover.vue'
import { getCodingPlanBenchmarkRate } from '@/custom/shared/codingPlanBenchmarks'
import {
  COST_ANALYTICS_PATH,
  DEFAULT_FX_CNY_PER_USD,
  evaluateLedgerWithTelemetry,
} from '@/custom/shared/costEngine'
import {
  costLedgerState,
  ensureCostLedgerLoaded,
} from '@/custom/shared/costLedgerStore'
import { computeCacheHitPct, formatCompactTokens, formatCny } from '@/custom/shared/formatters'
import { adminUsageBridge } from './usageBridge'

const props = withDefaults(
  defineProps<{
    stats: (AdminUsageStatsResponse | UsageStatsResponse) | null
    showAccountCost?: boolean
    strikeStandardCost?: boolean
  }>(),
  {
    showAccountCost: true,
    strikeStandardCost: false,
  },
)

watchEffect(() => {
  if (props.showAccountCost) {
    adminUsageBridge.stats = (props.stats as AdminUsageStatsResponse | null) ?? null
  }
})

const totalTokens = computed(() => Number(props.stats?.total_tokens || 0))
const inputTokens = computed(() => Number(props.stats?.total_input_tokens || 0))
const outputTokens = computed(() => Number(props.stats?.total_output_tokens || 0))
const cacheReadTokens = computed(() => Number(props.stats?.total_cache_read_tokens || 0))
const cacheCreationTokens = computed(() => Number(props.stats?.total_cache_creation_tokens || 0))
const cacheTokens = computed(
  () => Number(props.stats?.total_cache_tokens ?? cacheReadTokens.value + cacheCreationTokens.value),
)
const cacheHitPct = computed(() => computeCacheHitPct(cacheReadTokens.value, inputTokens.value))

const actualCost = computed(() => Number(props.stats?.total_actual_cost || 0))
const standardCost = computed(() => Number(props.stats?.total_cost || 0))
const totalAccountCost = computed(() => {
  const s = props.stats as (AdminUsageStatsResponse & { total_account_cost?: number }) | null
  return typeof s?.total_account_cost === 'number' ? s.total_account_cost : null
})

const unitCnyPerUsd = ref<number>(0.09)
const fxRate = ref<number>(DEFAULT_FX_CNY_PER_USD)

onMounted(async () => {
  if (!props.showAccountCost) return
  try {
    await ensureCostLedgerLoaded()
    const ledger = costLedgerState.data
    fxRate.value = ledger.fxCnyPerUsd || DEFAULT_FX_CNY_PER_USD
    const dashStats = await adminAPI.dashboard.getStats()
    if (dashStats && Number(dashStats.total_cost) > 0) {
      const report = evaluateLedgerWithTelemetry(ledger, {
        totalOfficialUsd: Number(dashStats.total_cost || 0),
        totalBilledUsd: Number(dashStats.total_actual_cost || 0),
        uptimeSeconds: Number(dashStats.uptime || 0),
      })
      if (report.accruedUnitCnyPerUsd > 0) {
        unitCnyPerUsd.value = report.accruedUnitCnyPerUsd
      }
    }
  } catch {
    // 离线或无权限时保持台账默认经验值
  }
})

const estimatedAmortizedCny = computed(() => standardCost.value * unitCnyPerUsd.value)
const subEquivUsd = computed(() => {
  const bench = getCodingPlanBenchmarkRate('plus', 360, fxRate.value)
  return standardCost.value * bench.effectiveRate
})
const hasDiscount = computed(() => standardCost.value > actualCost.value + 0.00005)

function formatIntlTokens(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0'
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)}B`
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`
  return Math.round(value).toLocaleString()
}

const intlTokensLabel = computed(() => {
  if (totalTokens.value < 10_000) return ''
  return formatIntlTokens(totalTokens.value)
})

function formatMoney4(val: number): string {
  if (!Number.isFinite(val)) return '0.0000'
  return val.toFixed(4)
}

function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0ms'
  if (ms < 1000) return `${Math.round(ms)}ms`
  return `${(ms / 1000).toFixed(2)}s`
}
</script>
