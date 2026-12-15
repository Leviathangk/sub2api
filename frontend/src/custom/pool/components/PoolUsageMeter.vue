<template>
  <div class="pool-usage-row" :title="tooltip">
    <span class="pool-usage-label">{{ label }}</span>
    <div class="pool-usage-track">
      <div
        class="pool-usage-fill"
        :class="`pool-usage-fill-${tone}`"
        :style="{ width: barWidth }"
      ></div>
    </div>
    <span class="pool-usage-value" :class="`pool-usage-value-${tone}`">
      {{ percentText }}
    </span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  formatShortDateTime,
  formatUsagePercent,
  getUsageTone,
  type PoolUsageWindow,
} from '../poolModel'

const props = defineProps<{
  label: string
  window: PoolUsageWindow
}>()

const percentText = computed(() => formatUsagePercent(props.window))

const tone = computed(() => {
  if (props.window.utilizationUnknown) return 'empty'
  return getUsageTone(props.window.utilization)
})

const barWidth = computed(() => {
  const value = props.window.utilization
  if (props.window.utilizationUnknown || value === null || !Number.isFinite(value)) {
    return '0%'
  }
  return `${Math.max(0, Math.min(100, value))}%`
})

const tooltip = computed(() => {
  const percent = percentText.value
  if (props.window.resetsAt) {
    return `${props.label} 用量：${percent}，重置时间 ${formatShortDateTime(props.window.resetsAt)}`
  }
  return `${props.label} 用量：${percent}`
})
</script>
