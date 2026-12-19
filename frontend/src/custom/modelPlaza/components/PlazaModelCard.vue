<template>
  <article class="inv-bento-card model-card" @click="emit('select', model)">
    <header class="flex items-start gap-2">
      <PlazaVendorIcon :icon="model.vendor.icon" :name="model.vendor.name" :size="22" class="shrink-0" />
      <div class="min-w-0 flex-1 space-y-1">
        <h2 class="truncate text-sm font-semibold" :title="model.displayName">{{ model.displayName }}</h2>
        <PlazaModelId :name="model.name" />
      </div>
      <span class="inv-status shrink-0">{{ formatRate(model.rate) }}</span>
    </header>
    <p class="inv-cockpit-desc line-clamp-2 min-h-10" :title="model.description">{{ model.description }}</p>
    <PlazaSpecs :model="model" />
    <div class="prices mt-auto grid grid-cols-3">
      <div v-for="column in columns" :key="column.key" class="min-w-0">
        <span>{{ column.key === 'inputPrice' && model.billingMode !== 'token' ? '按次' : column.label }}</span>
        <PlazaPaidPrice :model="model" :field="column.key" :token-unit="tokenUnit" />
      </div>
    </div>
    <footer class="flex items-center justify-between gap-2">
      <span class="inv-cockpit-desc truncate">{{ model.groupName }}</span>
      <button type="button" class="inv-link-action shrink-0" @click.stop="emit('select', model)">计费与代码 →</button>
    </footer>
  </article>
</template>

<script setup lang="ts">
import type { AdaptedModel } from '../lib/adapter'
import type { TokenUnit } from '../lib/types'
import { formatRate } from '../lib/format'
import PlazaVendorIcon from './PlazaVendorIcon.vue'
import PlazaModelId from './PlazaModelId.vue'
import PlazaSpecs from './PlazaSpecs.vue'
import PlazaPaidPrice from './PlazaPaidPrice.vue'

defineProps<{ model: AdaptedModel; tokenUnit: TokenUnit }>()
const emit = defineEmits<{ select: [model: AdaptedModel] }>()
const columns = [
  { key: 'inputPrice', label: '输入' },
  { key: 'outputPrice', label: '输出' },
  { key: 'cacheReadPrice', label: '缓存读' },
] as const
</script>

<style scoped>
.model-card { gap: 14px; cursor: pointer; transition: border-color .15s; }
.model-card:hover, .model-card:focus-within { border-color: var(--inv-accent-border); }
.prices { background: var(--inv-surface-subtle); border-radius: 10px; padding: 10px 0; }
.prices > div { padding-inline: 8px; }
.prices > div + div { border-left: 1px solid var(--inv-border); }
.prices span { font-size: 11px; color: var(--inv-muted); }
.prices :deep(.plaza-price) { font-size: 12px; }
</style>
