<template>
  <div class="inv-usage" :class="{ 'logs-only': !showCharts }">
    <Teleport :to="target || 'body'" :disabled="!target">
      <header class="inv-cockpit-head">
        <div class="inv-cockpit-title-row">
          <h1 class="inv-cockpit-title">调用明细与统计</h1>
          <button v-if="!showCharts" type="button" class="inv-status" @click="showCharts = true">分布图表已折叠 · 点击展开 4 维分析图表</button>
        </div>
        <div class="inv-segmented" role="group" aria-label="图表显示">
          <button v-for="mode in modes" :key="mode.label" type="button"
            class="inv-segmented-btn" :class="{ 'inv-segmented-btn--active': showCharts === mode.charts }"
            :aria-pressed="showCharts === mode.charts" @click="showCharts = mode.charts"
          >{{ mode.label }}</button>
        </div>
      </header>
    </Teleport>
    <UpstreamUsageView />
  </div>
</template>

<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import UpstreamUsageView from '../../views/user/UsageView.vue'
import { useStageMasthead } from '@/custom/layout/stageSlot'

const target = useStageMasthead()
const showCharts = ref(false)
const modes = [
  { label: '聚焦调用日志 (收起图表)', charts: false },
  { label: '展开分布图表', charts: true },
]

watch(showCharts, (visible) => {
  if (visible) {
    void nextTick(() => window.dispatchEvent(new Event('resize')))
  }
})
</script>

<style scoped>
/* Keep the date range picker and KPI cards usable in both modes. */
.inv-usage.logs-only :deep(.space-y-6 > .space-y-4 > .grid) { display: none; }
.inv-usage :deep(.space-y-6 > * + *) { margin-top: 12px; }
.inv-usage :deep(.space-y-6 > .card.p-6),
.inv-usage :deep(.space-y-6 > .space-y-4 > .card) { padding: 12px 14px; }
.inv-usage :deep(.card.p-6 > .flex.items-end) { gap: 12px; }
.inv-usage :deep(.card.p-6 > .flex.items-end > .flex-1) {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 145px), 1fr));
  gap: 9px;
  flex-basis: min(100%, 650px);
  min-width: 0;
}
.inv-usage :deep(.card.p-6 > .flex.items-end > .flex-1 > div) { min-width: 0; }
.inv-usage :deep(.input-label) { font-size: 12px; margin-bottom: 4px; }
.inv-usage :deep(.inv-segmented-btn) { padding-inline: 9px; }
</style>
