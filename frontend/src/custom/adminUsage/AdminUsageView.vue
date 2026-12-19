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
            明确区分「客户实扣余额 ($)」「折前标准价 ($)」「号池窗口配额消耗 ($，非现金支出)」与「采购真钱摊销 (¥)」。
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
          <RouterLink :to="COST_ANALYTICS_PATH" class="inv-btn-ghost">采购成本台账 →</RouterLink>
        </div>
      </header>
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

const rootRef = shallowRef<HTMLElement | null>(null)
const target = useStageMasthead()
const showCharts = ref(true)
const modes = [
  { label: '展开 4 维分布图', charts: true },
  { label: '收起图表 · 聚焦排行与流水', charts: false },
]

watch(showCharts, (visible) => {
  if (visible) {
    void nextTick(() => window.dispatchEvent(new Event('resize')))
  }
})

const TH_RENAMES: Record<string, string> = {
  实际: '客户实扣',
  成本: '号池窗口消耗',
  标准: '折前标准价',
  消费: '客户实扣 ($)',
  总消费: '客户实扣 ($)',
  费用: '客户实扣 / 号池消耗',
  Actual: 'Billed ($)',
  'Account Cost': 'Pool Quota ($)',
  Cost: 'Pool Quota ($)',
  Standard: 'Standard ($)',
}

function disambiguateLabels() {
  const host = rootRef.value
  if (!host) return

  // 1. 修正分布图表与排行/明细表头里容易误导的「实际 / 成本 / 标准 / 消费 / 费用」
  for (const th of host.querySelectorAll<HTMLElement>('th')) {
    // 处理纯文本表头或带排序箭头的表头首文本节点
    for (const node of Array.from(th.childNodes)) {
      if (node.nodeType !== Node.TEXT_NODE || !node.textContent) continue
      const trimmed = node.textContent.trim()
      const mapped = TH_RENAMES[trimmed]
      if (mapped) {
        node.textContent = node.textContent.replace(trimmed, mapped)
      }
    }
  }

  // 2. 修正明细表每行底下的橙色「A $0.xxxxxx」缩写，明确标注为「号池消耗 $0.xxxxxx」
  for (const badge of host.querySelectorAll<HTMLElement>('td .text-orange-500')) {
    const raw = badge.textContent?.trim() || ''
    if (raw.startsWith('A $')) {
      badge.textContent = raw.replace(/^A \$/, '号池消耗 $')
      badge.title = '从该上游订阅账号 5h/7d 免费刷新窗口扣减的基础配额（与账号池窗口配额同口径，非人民币采购支出）'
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
})
</script>

<style scoped>
.inv-admin-usage.logs-only :deep(.space-y-6 > .space-y-4 > .grid) {
  display: none;
}
.inv-admin-usage :deep(.space-y-6 > * + *) {
  margin-top: 14px;
}
/* 将明细行里的「号池消耗」从刺眼的警报橙色收敛为沉稳次级灰蓝，避免被误认为亏损告警 */
.inv-admin-usage :deep(td .text-orange-500) {
  color: var(--inv-muted) !important;
}
</style>
