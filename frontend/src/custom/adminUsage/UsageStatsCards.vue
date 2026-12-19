<template>
  <section class="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4" aria-label="所选时间范围统计指标">
    <!-- 1. 所选时间范围请求数 -->
    <div class="inv-kpi-card">
      <div class="inv-kpi-card-top">
        <span>区间请求总数</span>
        <ChartHelpPopover
          title="所选时间范围请求总数"
          what="仅统计下方「时间范围」与筛选条件当前命中的有效 API 请求次数（默认打开为近 24 小时）。"
          :how="[
            '如需查看建站以来的全站历史累计请求与 Token，请前往「全局总览」；',
            '切换下方时间范围或用户/模型筛选后，本组卡片将同步重算。',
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

    <!-- 2. 所选时间范围 Token 用量（同时标注中文“亿”与国际“M/B”，并写明加法构成） -->
    <div class="inv-kpi-card">
      <div class="inv-kpi-card-top">
        <span>区间 Token 用量</span>
        <ChartHelpPopover
          title="区间总 Token 构成公式"
          what="区间总 Token = 未命中缓存的新输入 + 模型生成输出 + 缓存命中 Token（含缓存读取与写入）。"
          :how="[
            `新输入：${formatTokensIntl(inputTokens)}（按标准输入单价计费）`,
            `生成输出：${formatTokensIntl(outputTokens)}（按标准输出单价计费）`,
            `缓存读取：${formatTokensIntl(cacheReadTokens)} · 缓存写入：${formatTokensIntl(cacheCreationTokens)}（缓存读取通常仅按 1 折扣减窗口配额）`,
          ]"
        />
      </div>
      <div class="inv-kpi-card-val flex flex-wrap items-baseline gap-1.5">
        <span>{{ formatTokensPrimary(totalTokens) }}</span>
        <span
          v-if="secondaryTokenUnit"
          class="text-xs font-normal"
          style="color: var(--inv-muted)"
        >
          ({{ secondaryTokenUnit }})
        </span>
      </div>
      <div class="inv-kpi-card-sub">
        <span>
          新输入 {{ formatTokensIntl(inputTokens) }} + 输出 {{ formatTokensIntl(outputTokens) }} + 缓存
          {{ formatTokensIntl(cacheTokens) }}
        </span>
        <span v-if="cacheHitPct > 0" style="color: var(--inv-emerald)">
          ({{ cacheHitPct }}%)
        </span>
      </div>
    </div>

    <!-- 3. 费用与配额三本账（管理端明确区分：客户实扣 / 折前标准价 / 号池窗口消耗 / 采购摊销真钱） -->
    <div class="inv-kpi-card">
      <div class="inv-kpi-card-top">
        <span>{{ showAccountCost ? '客户实扣与号池消耗' : '区间实扣余额' }}</span>
        <ChartHelpPopover
          v-if="showAccountCost"
          title="四项金额口径说明（避免把窗口配额误认为真钱支出）"
          what="明确区分客户账户虚拟余额扣费、号池免费刷新窗口配额消耗，以及我们实际采购账号与代理的人民币真钱摊销成本。"
          :how="[
            `客户实扣 ($${actualCost.toFixed(4)})：按分组倍率（如 0.3x）从客户平台余额实际扣除的金额；`,
            `折前标准价 ($${standardCost.toFixed(4)})：按对客模型阶梯单价（含 >272K 长上下文加价）算出的折前官方 API 参考总价；`,
            `号池窗口消耗 ($${(totalAccountCost ?? 0).toFixed(4)})：从订阅号池 5h/7d 免费刷新窗口扣减的基础配额（与首页「账号池剩余窗口配额」同一把尺子，不是付给上游的真钱！）；`,
            `采购真钱摊销 (≈ ${estimatedTrueCnyLabel})：按「成本与报价」台账日均单位成本 (¥${unitCnyPerUsd.toFixed(3)}/$1) 折算，支撑本区间流量实际消耗的买号+静态住宅 IP 人民币真钱。`,
          ]"
        />
        <ChartHelpPopover
          v-else
          title="区间实扣余额与折扣节省"
          what="展示当前筛选时间范围内从您账户余额实际扣除的金额，以及对比官方标准 API 原价为您节省的额度。"
          :how="[
            `实扣余额：$${actualCost.toFixed(4)}（已乘分组专属折扣倍率）`,
            `折前官方标准价：$${standardCost.toFixed(4)}`,
          ]"
        />
      </div>

      <div class="inv-kpi-card-val flex flex-wrap items-baseline gap-1.5">
        <span>${{ actualCost.toFixed(4) }}</span>
        <span class="text-xs font-normal" style="color: var(--inv-muted)">
          折前标准
          <span :class="{ 'line-through': strikeStandardCost || standardCost > actualCost }">
            ${{ standardCost.toFixed(4) }}
          </span>
        </span>
      </div>

      <div v-if="showAccountCost" class="inv-kpi-card-sub">
        <span v-if="totalAccountCost != null">
          号池窗口消耗 <strong style="color: var(--inv-ink-secondary)">${{ totalAccountCost.toFixed(2) }}</strong>
        </span>
        <span v-if="totalAccountCost != null">·</span>
        <RouterLink
          :to="COST_ANALYTICS_PATH"
          class="inv-true-cny-link"
          :title="`按采购台账日均单位成本 ¥${unitCnyPerUsd.toFixed(3)}/$1 折算的人民币真钱成本，点击查看成本台账`"
        >
          采购真钱摊销 ≈ {{ estimatedTrueCnyLabel }}
        </RouterLink>
      </div>
      <div v-else class="inv-kpi-card-sub">
        <span class="inv-dot inv-dot--emerald"></span>
        <span>
          分组折扣已为您节省 ${{ Math.max(0, standardCost - actualCost).toFixed(4) }}
        </span>
      </div>
    </div>

    <!-- 4. 平均响应耗时 -->
    <div class="inv-kpi-card">
      <div class="inv-kpi-card-top">
        <span>平均响应总耗时</span>
      </div>
      <div class="inv-kpi-card-val">
        {{ formatDuration(stats?.average_duration_ms || 0) }}
      </div>
      <div class="inv-kpi-card-sub">
        <span>含首字推理等待与流式输出全过程</span>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watchEffect } from 'vue'
import { RouterLink } from 'vue-router'
import { adminAPI } from '@/api/admin'
import type { AdminUsageStatsResponse } from '@/api/admin/usage'
import type { UsageStatsResponse } from '@/types'
import ChartHelpPopover from '@/custom/shared/ChartHelpPopover.vue'
import { adminUsageBridge } from './usageBridge'
import {
  COST_ANALYTICS_PATH,
  evaluateLedgerWithTelemetry,
  loadCostLedgerFromStorage,
} from '@/custom/shared/costEngine'
import { computeCacheHitPct, formatCompactTokens, formatCny } from '@/custom/shared/formatters'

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

// 同步读取「成本与报价」台账与全局吞吐，计算真实的每 $1 标准额度人民币摊销单价
const unitCnyPerUsd = ref<number>(0.095)

onMounted(async () => {
  if (!props.showAccountCost) return
  try {
    const ledger = loadCostLedgerFromStorage()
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

const estimatedTrueCny = computed(() => standardCost.value * unitCnyPerUsd.value)
const estimatedTrueCnyLabel = computed(() =>
  formatCny(estimatedTrueCny.value, estimatedTrueCny.value >= 100 ? 1 : 2),
)

function formatTokensIntl(value: number): string {
  if (value >= 1e9) return `${(value / 1e9).toFixed(2)}B`
  if (value >= 1e6) return `${(value / 1e6).toFixed(2)}M`
  if (value >= 1e3) return `${(value / 1e3).toFixed(1)}K`
  return value.toLocaleString()
}

function formatTokensPrimary(value: number): string {
  if (value >= 1e8) return formatCompactTokens(value)
  return formatTokensIntl(value)
}

const secondaryTokenUnit = computed(() => {
  if (totalTokens.value >= 1e8) {
    return formatTokensIntl(totalTokens.value)
  }
  return ''
})

function formatDuration(ms: number): string {
  return ms < 1000 ? `${ms.toFixed(0)}ms` : `${(ms / 1000).toFixed(2)}s`
}
</script>

<style scoped>
.inv-true-cny-link {
  color: var(--inv-accent);
  font-weight: 600;
  text-decoration: none;
}
.inv-true-cny-link:hover {
  text-decoration: underline;
}
</style>
