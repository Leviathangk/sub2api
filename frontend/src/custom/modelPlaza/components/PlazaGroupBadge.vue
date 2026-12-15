<template>
  <span
    :class="
      cn(
        'border-border bg-muted/60 text-foreground inline-flex h-5 items-center gap-1.5 rounded-full border px-2 text-xs font-medium',
        className
      )
    "
  >
    <span class="bg-chart-1 size-1.5 rounded-full" />
    <span class="max-w-40 truncate">{{ groupName }}</span>
    <span v-if="rate != null" class="text-muted-foreground font-mono">
      {{ formatRate(rate) }}
    </span>
  </span>
</template>

<script setup lang="ts">
import { cn } from '../lib/cn'
import { formatRate } from '../lib/format'

withDefaults(
  defineProps<{
    groupName: string
    rate?: number | null
    className?: string
  }>(),
  { rate: null, className: '' }
)
</script>
