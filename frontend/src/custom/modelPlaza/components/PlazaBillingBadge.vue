<template>
  <span
    v-if="caption"
    :class="cn('text-info text-xs font-normal', className)"
  >
    {{ label }}
  </span>
  <span
    v-else
    data-slot="badge"
    :class="
      cn(
        'group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-4xl border px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-all [&>svg]:pointer-events-none [&>svg]:size-3 border-info/30 bg-info/10 text-info',
        className
      )
    "
  >
    {{ label }}
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { AdaptedModel } from '../lib/adapter'
import { cn } from '../lib/cn'

const props = withDefaults(
  defineProps<{
    model: Pick<AdaptedModel, 'billingMode'>
    caption?: boolean
    className?: string
  }>(),
  { caption: false, className: '' }
)

const label = computed(() => {
  const mode = props.model.billingMode || 'token'
  if (mode === 'image') return '按图片计费'
  if (mode === 'per_request') return '按次计费'
  return '按 Token 计费'
})
</script>
