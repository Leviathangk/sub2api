<template>
  <div class="space-y-1">
    <p class="text-xs font-medium tabular-nums" title="上下文 / 最大输出">
      <template v-if="!model.contextLength && isImage(model)">图像生成</template>
      <template v-else>{{ model.contextLength ? formatTokenCount(model.contextLength) : '—' }} / {{ model.maxOutput ? formatTokenCount(model.maxOutput) : '—' }}</template>
    </p>
    <div v-if="chips.length" class="flex flex-wrap gap-1">
      <span v-for="label in chips" :key="label">{{ label }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { AdaptedModel } from '../lib/adapter'
import { hasVision, isImage } from '../lib/categories'
import { formatTokenCount } from '../lib/format'

const props = defineProps<{ model: AdaptedModel }>()
const chips = computed(() => {
  const model = props.model
  const threshold = model.intervals[0]?.maxTokens ?? model.intervals[1]?.minTokens
  const tiers = [model.serviceTiers?.fast_supported && 'Fast', model.serviceTiers?.flex_supported && 'Flex']
  return [
    model.capabilities.includes('reasoning') && '推理',
    model.capabilities.includes('tool_call') && '工具',
    hasVision(model) && '视觉',
    isImage(model) && '图像',
    model.intervals.length > 1 && (threshold ? `${formatTokenCount(threshold)} 阶梯` : '阶梯计费'),
    tiers.filter(Boolean).join('/'),
  ].filter((label): label is string => !!label)
})
</script>

<style scoped>
span {
  font-size: 11px;
  color: var(--inv-ink-secondary);
  background: var(--inv-surface-subtle);
  border: 1px solid var(--inv-border);
  padding: 1px 5px;
  border-radius: 6px;
  white-space: nowrap;
}
</style>
