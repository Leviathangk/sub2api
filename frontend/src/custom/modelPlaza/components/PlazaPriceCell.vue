<template>
  <span v-if="value == null" class="text-muted-foreground/40">—</span>
  <span v-else class="font-mono text-xs whitespace-nowrap">
    {{ paidPerUnit(value, rate, tokenUnit) }}
  </span>
</template>

<script setup lang="ts">
import { paidPerUnit } from '../lib/format'
import type { TokenUnit } from '../lib/types'

withDefaults(
  defineProps<{
    value?: number | null
    rate?: number
    tokenUnit?: TokenUnit
  }>(),
  { value: null, rate: 1, tokenUnit: 'M' }
)
</script>
