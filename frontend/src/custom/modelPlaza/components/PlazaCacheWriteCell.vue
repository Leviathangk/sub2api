<template>
  <span v-if="parts.length === 0" class="text-muted-foreground/40">—</span>
  <span v-else class="font-mono text-xs whitespace-nowrap">
    <template v-for="(part, index) in parts" :key="part.key">
      <span v-if="index > 0">{{ ' ' }}</span>
      <span :class="part.muted ? 'text-muted-foreground/60' : ''">{{ part.muted ? `${part.key} ` : '' }}{{ part.text }}</span>
    </template>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { PricingTier } from '../lib/adapter'
import { paidPerUnit } from '../lib/format'
import type { TokenUnit } from '../lib/types'

const props = withDefaults(
  defineProps<{
    tier?: Partial<PricingTier>
    rate?: number
    tokenUnit?: TokenUnit
  }>(),
  { tier: () => ({}), rate: 1, tokenUnit: 'M' }
)

const parts = computed(() => {
  const list: Array<{ key: string; text: string; muted: boolean }> = []
  if (props.tier.cacheWritePrice != null) {
    list.push({
      key: '30m',
      text: paidPerUnit(props.tier.cacheWritePrice, props.rate, props.tokenUnit),
      muted: false
    })
  }
  if (props.tier.cacheWrite1hPrice != null) {
    list.push({
      key: '1h',
      text: paidPerUnit(props.tier.cacheWrite1hPrice, props.rate, props.tokenUnit),
      muted: true
    })
  }
  if (props.tier.cacheWrite12hPrice != null) {
    list.push({
      key: '12h',
      text: paidPerUnit(props.tier.cacheWrite12hPrice, props.rate, props.tokenUnit),
      muted: true
    })
  }
  return list
})
</script>
