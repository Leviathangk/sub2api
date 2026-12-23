<template>
  <div ref="rootRef" class="inv-admin-usage" :class="{ 'logs-only': !showCharts }">
    <Teleport :to="target || 'body'" :disabled="!target">
      <header class="inv-cockpit-head">
        <div>
          <div class="inv-cockpit-title-row">
            <h1 class="inv-cockpit-title">用量与排行</h1>
            <span class="inv-status">按所选时间范围统计（默认近 24 小时 · 全站历史累计见「全局总览」）</span>
          </div>
          <p class="inv-cockpit-desc mt-1">
            统一核算「官方原价 ($)」「计费金额 (¥)」「摊销成本 (¥)」与「官方订阅等效基准」，并将资源侧「已用窗口配额」独立标识。
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="inv-segmented" role="group" aria-label="分布图表显示">
            <button
              v-for="mode in modes"
              :key="mode.label"
              type="button"
              class="inv-segmented-btn"
              :class="{ 'inv-segmented-btn--active': showCharts === mode.charts }"
              :aria-pressed="showCharts === mode.charts"
              @click="showCharts = mode.charts"
            >
              {{ mode.label }}
            </button>
          </div>
          <RouterLink :to="COST_ANALYTICS_PATH" class="inv-btn-ghost">成本核算 →</RouterLink>
        </div>
      </header>
    </Teleport>

    <!-- 成本与官方 Coding Plan 基准对比趋势图：挂载在「时间范围 / 粒度」工具条正下方 -->
    <Teleport v-if="costSlotEl" :to="costSlotEl">
      <CostTrendChartCard
        title="成本与官方 Coding Plan 基准对比趋势"
        :trend-data="adminUsageBridge.trendData"
        :loading="adminUsageBridge.trendLoading"
        :period-totals="adminUsageBridge.stats"
      />
    </Teleport>

    <UpstreamAdminUsageView />
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { RouterLink } from 'vue-router'
import UpstreamAdminUsageView from '../../views/admin/UsageView.vue'
import { useStageMasthead } from '@/custom/layout/stageSlot'
import { COST_ANALYTICS_PATH } from '@/custom/shared/costEngine'
import CostTrendChartCard from '@/custom/shared/CostTrendChartCard.vue'
import { adminUsageBridge } from './usageBridge'

const rootRef = shallowRef<HTMLElement | null>(null)
const costSlotEl = shallowRef<HTMLElement | null>(null)
const target = useStageMasthead()
const showCharts = ref(true)
const modes = [
  { label: '展开成本与分布图表', charts: true },
  { label: '收起图表 · 聚焦排行与流水', charts: false },
]

watch(showCharts, (visible) => {
  if (visible) {
    void nextTick(() => window.dispatchEvent(new Event('resize')))
  }
})

const TH_RENAMES: Record<string, string> = {
  实际: '计费金额',
  成本: '已用窗口配额',
  标准: '官方原价',
  消费: '计费金额 (¥)',
  总消费: '计费金额 (¥)',
  费用: '计费金额 / 窗口配额',
  Actual: 'Billed (¥)',
  'Account Cost': 'Window Quota ($)',
  Cost: 'Window Quota ($)',
  Standard: 'Official List ($)',
}

function ensureCostChartSlot() {
  const host = rootRef.value
  if (!host) return
  if (costSlotEl.value && host.contains(costSlotEl.value)) return

  const chartsWrap = host.querySelector<HTMLElement>('.space-y-6 > .space-y-4')
  if (!chartsWrap) return

  const firstGrid = chartsWrap.querySelector<HTMLElement>(':scope > .grid')
  const slot = document.createElement('div')
  slot.className = 'inv-usage-cost-slot'
  if (firstGrid) {
    chartsWrap.insertBefore(slot, firstGrid)
  } else {
    chartsWrap.appendChild(slot)
  }
  costSlotEl.value = slot
}

function disambiguateLabels() {
  const host = rootRef.value
  if (!host) return

  ensureCostChartSlot()

  // 1. 统一分布图、用户排行与流水表头为标准术语
  for (const th of host.querySelectorAll<HTMLElement>('th')) {
    for (const node of Array.from(th.childNodes)) {
      if (node.nodeType !== Node.TEXT_NODE || !node.textContent) continue
      const trimmed = node.textContent.trim()
      const mapped = TH_RENAMES[trimmed]
      if (mapped) {
        node.textContent = node.textContent.replace(trimmed, mapped)
      }
    }
  }

  // 2. 统一分布卡片右上角的「按实际消费」按钮文案为标准术语「按计费金额」
  for (const btn of host.querySelectorAll<HTMLButtonElement>('.card button')) {
    const raw = btn.textContent?.trim() || ''
    if (raw === '按实际消费') {
      btn.textContent = '按计费金额'
    }
  }

  // 3. 将明细表行内的「A $0.xxxxxx」明确标注为资源侧「窗口配额 $0.xxxxxx」
  for (const badge of host.querySelectorAll<HTMLElement>('td .text-orange-500')) {
    const raw = badge.textContent?.trim() || ''
    if (raw.startsWith('A $')) {
      badge.textContent = raw.replace(/^A \$/, '窗口配额 $')
      badge.title = '该请求占用对应上游订阅账号 5h/7d 周期的窗口配额（资源水位，到点自动重置，非财务现金支出）'
    }
  }
}

let observer: MutationObserver | null = null
onMounted(() => {
  disambiguateLabels()
  if (rootRef.value) {
    observer = new MutationObserver(() => disambiguateLabels())
    observer.observe(rootRef.value, { subtree: true, childList: true, characterData: true })
  }
})

onBeforeUnmount(() => {
  observer?.disconnect()
  costSlotEl.value = null
})
</script>

<style scoped>
.inv-admin-usage.logs-only :deep(.space-y-6 > .space-y-4 > .grid),
.inv-admin-usage.logs-only :deep(.inv-usage-cost-slot) {
  display: none;
}
.inv-admin-usage :deep(.space-y-6 > * + *) {
  margin-top: 16px;
}
/* 让 2x2 分布图表与趋势图高度更舒展，避免饼图与列表过于局促 */
.inv-admin-usage :deep(.space-y-6 > .space-y-4 > .grid > .card) {
  min-height: 276px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}
.inv-admin-usage :deep(.space-y-6 > .space-y-4 > .grid > .card .max-h-48) {
  max-height: 220px;
}
/* 将明细行里的「窗口配额」从刺眼橙色收敛为沉稳次级灰蓝 */
.inv-admin-usage :deep(td .text-orange-500) {
  color: var(--inv-muted) !important;
}
</style>
