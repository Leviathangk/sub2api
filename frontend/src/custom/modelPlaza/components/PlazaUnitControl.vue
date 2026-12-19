<template>
  <div class="inv-segmented" role="group" aria-label="计价单位">
    <button v-for="unit in units" :key="unit" type="button" :aria-pressed="tokenUnit === unit"
      class="inv-segmented-btn" :class="{ 'inv-segmented-btn--active': tokenUnit === unit }"
      @click="tokenUnit = unit"
    >/ 1{{ unit }}</button>
  </div>
</template>

<script setup lang="ts">
import type { TokenUnit } from '../lib/types'
const units: TokenUnit[] = ['M', 'K']
const tokenUnit = defineModel<TokenUnit>('tokenUnit', { required: true })
</script>
