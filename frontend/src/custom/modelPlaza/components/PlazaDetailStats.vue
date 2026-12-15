<template>
  <div
    v-if="stats.length > 0"
    class="bg-muted/20 grid grid-cols-2 gap-px overflow-hidden rounded-lg border @md/details:grid-cols-3 @2xl/details:grid-cols-5"
  >
    <div
      v-for="stat in stats"
      :key="stat.key"
      class="bg-background flex min-w-0 flex-col gap-0.5 px-3 py-2.5"
    >
      <span
        class="text-muted-foreground inline-flex min-w-0 items-center gap-1 text-[10px] font-medium tracking-wider uppercase"
      >
        <PlazaIcon :name="stat.icon" class="size-3 shrink-0" />
        <span class="truncate">{{ stat.label }}</span>
      </span>
      <span
        v-if="stat.modalities"
        class="text-foreground inline-flex items-center gap-1 truncate text-sm font-semibold tabular-nums"
      >
        <span class="font-medium">{{ stat.modalities.input || '—' }}</span>
        <template v-if="stat.modalities.output.length > 0">
          <span class="text-muted-foreground/40">→</span>
          <span class="font-medium">{{ stat.modalities.output.join(' / ') }}</span>
        </template>
      </span>
      <span
        v-else
        class="text-foreground truncate text-sm font-semibold tabular-nums"
      >
        {{ stat.value }}
      </span>
      <span
        v-if="stat.hint"
        class="text-muted-foreground/60 truncate text-[10px]"
      >
        {{ stat.hint }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { AdaptedModel } from '../lib/adapter'
import { formatDate, formatTokenCount } from '../lib/format'
import PlazaIcon from './PlazaIcon.vue'

const props = defineProps<{
  model: AdaptedModel
}>()

interface StatItem {
  key: string
  icon: string
  label: string
  value?: string
  hint?: string
  modalities?: {
    input: string
    output: string[]
  }
}

const stats = computed<StatItem[]>(() => {
  const m = props.model
  const list: StatItem[] = []
  if (m.contextLength > 0) {
    list.push({
      key: 'context',
      icon: 'Layers',
      label: '上下文',
      value: formatTokenCount(m.contextLength),
      hint: '最大输入窗口'
    })
  }
  if (m.maxOutput > 0) {
    list.push({
      key: 'max-output',
      icon: 'Maximize2',
      label: '最大输出',
      value: formatTokenCount(m.maxOutput),
      hint: '单次回复上限'
    })
  }
  if (m.inputModalities.length > 0 || m.outputModalities.length > 0) {
    list.push({
      key: 'modalities',
      icon: 'FileText',
      label: '模态',
      modalities: {
        input: m.modalityLabels.input.join(' / '),
        output: m.modalityLabels.output
      }
    })
  }
  if (m.knowledge) {
    list.push({
      key: 'knowledge',
      icon: 'Sparkles',
      label: '知识截止',
      value: formatDate(m.knowledge)
    })
  }
  if (m.releaseDate) {
    list.push({
      key: 'release',
      icon: 'CalendarClock',
      label: '发布日期',
      value: formatDate(m.releaseDate)
    })
  }
  return list
})
</script>
