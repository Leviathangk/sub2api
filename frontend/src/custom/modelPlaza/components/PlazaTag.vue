<template>
  <span
    :class="
      cn(
        'bg-secondary text-secondary-foreground inline-flex h-5 items-center rounded-4xl px-2 text-xs font-medium whitespace-nowrap',
        className
      )
    "
  >
    <slot />
  </span>
</template>

<script setup lang="ts">
import { cn } from '../lib/cn'

withDefaults(defineProps<{ className?: string }>(), { className: '' })
</script>
