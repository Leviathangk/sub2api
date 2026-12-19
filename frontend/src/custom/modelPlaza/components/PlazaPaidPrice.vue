<template>
  <div class="plaza-price" :class="{ cache: field === 'cacheReadPrice' }">
    <template v-if="base != null">
      <strong>{{ format(base, model.rate) }}<small v-if="perRequest"> /次</small></strong>
      <s v-if="model.rate !== 1 || reference !== base" :title="official == null ? '折前基础价' : '官方参考价'">{{ format(reference, 1) }}</s>
    </template>
    <span v-else>—</span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { firstOfficialTier, firstTier, type AdaptedModel } from '../lib/adapter'
import { formatRequestPrice, paidPerUnit } from '../lib/format'
import type { TokenUnit } from '../lib/types'

const props = defineProps<{
  model: AdaptedModel
  field: 'inputPrice' | 'outputPrice' | 'cacheReadPrice'
  tokenUnit: TokenUnit
}>()
const perRequest = computed(() => props.model.billingMode !== 'token')
const priceKey = computed(() => perRequest.value ? 'perRequestPrice' : props.field)
const base = computed(() => {
  if (perRequest.value && props.field !== 'inputPrice') return null
  return firstTier(props.model)[priceKey.value]
})
const official = computed(() => firstOfficialTier(props.model)[priceKey.value])
const reference = computed(() => official.value ?? base.value)
function format(value: number | null, rate: number) {
  return perRequest.value ? formatRequestPrice(value, rate) : paidPerUnit(value, rate, props.tokenUnit)
}
</script>

<style scoped>
.plaza-price {
  font: 13px/1.6 var(--inv-font-mono);
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
strong { font-weight: 650; }
s, span { display: block; font-size: 11px; color: var(--inv-muted); }
.cache strong { color: var(--inv-emerald); }
</style>
