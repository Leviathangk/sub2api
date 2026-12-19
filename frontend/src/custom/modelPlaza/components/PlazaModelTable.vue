<template>
  <div class="model-table" role="region" aria-label="模型及分组实付价格" tabindex="0">
    <table class="w-full text-left text-sm">
      <thead>
        <tr>
          <th>模型 ID 与定位</th>
          <th>规格与能力</th>
          <th>分组与倍率</th>
          <th class="text-right">实付输入 <small>/ 1{{ tokenUnit }}</small></th>
          <th class="text-right">实付输出 <small>/ 1{{ tokenUnit }}</small></th>
          <th class="text-right">缓存读取</th>
          <th class="text-right">操作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="model in models" :key="model.key" @click="emit('select', model)">
          <td>
            <div class="flex items-start gap-2.5">
              <PlazaVendorIcon :icon="model.vendor.icon" :name="model.vendor.name" :size="21" class="mt-1 shrink-0" />
              <div class="identity min-w-0">
                <PlazaModelId :name="model.name" />
                <p class="mt-1 truncate text-xs" :title="model.description">
                  <span v-if="model.displayName !== model.name" class="font-medium">{{ model.displayName }} · </span>
                  {{ model.description }}
                </p>
              </div>
            </div>
          </td>
          <td class="specs"><PlazaSpecs :model="model" /></td>
          <td>
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="group-name" :title="model.groupName">{{ model.groupName }}</span>
              <span class="inv-status">{{ formatRate(model.rate) }}</span>
            </div>
          </td>
          <td v-for="key in fields" :key="key" class="text-right">
            <PlazaPaidPrice :model="model" :field="key" :token-unit="tokenUnit" />
          </td>
          <td class="text-right">
            <button type="button" class="inv-link-action whitespace-nowrap" @click.stop="emit('select', model)">详情与接入 →</button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
import type { AdaptedModel } from '../lib/adapter'
import type { TokenUnit } from '../lib/types'
import { formatRate } from '../lib/format'
import PlazaModelId from './PlazaModelId.vue'
import PlazaPaidPrice from './PlazaPaidPrice.vue'
import PlazaSpecs from './PlazaSpecs.vue'
import PlazaVendorIcon from './PlazaVendorIcon.vue'

defineProps<{ models: AdaptedModel[]; tokenUnit: TokenUnit }>()
const emit = defineEmits<{ select: [model: AdaptedModel] }>()
const fields = ['inputPrice', 'outputPrice', 'cacheReadPrice'] as const
</script>

<style scoped>
.model-table {
  max-width: 100%;
  overflow-x: auto;
  background: var(--inv-stage-bg);
  border: 1px solid var(--inv-border);
  border-radius: 14px;
}
th, td { padding: 12px clamp(10px, .9vw, 18px); vertical-align: middle; }
th { font-size: 12px; font-weight: 550; white-space: nowrap; background: var(--inv-surface-subtle); }
th, p, .group-name { color: var(--inv-muted); }
p span { color: var(--inv-ink-secondary); }
td { border-top: 1px solid var(--inv-border); }
tbody tr { cursor: pointer; transition: background-color .15s; }
tbody tr:hover, tbody tr:focus-within { background: var(--inv-surface-subtle); }
.identity { width: clamp(195px, 18vw, 440px); }
.specs { min-width: 162px; width: 23%; }
.group-name {
  max-width: 9rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  border: 1px solid var(--inv-border);
  border-radius: 7px;
  padding: 3px 7px;
}
td.text-right { white-space: nowrap; }
</style>
