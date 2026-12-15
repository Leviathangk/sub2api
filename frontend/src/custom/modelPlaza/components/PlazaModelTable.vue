<template>
  <div class="relative w-full overflow-x-auto overflow-y-hidden rounded-xl border">
    <table class="w-full caption-bottom text-sm tabular-nums [font-family:var(--font-body)]">
      <thead>
        <tr class="[&_tr]:border-b">
          <th class="text-muted-foreground h-10 px-3 text-left align-middle text-xs font-medium whitespace-nowrap">
            模型
          </th>
          <th class="text-muted-foreground h-10 px-3 text-left align-middle text-xs font-medium whitespace-nowrap">
            计费方式
          </th>
          <th class="text-muted-foreground h-10 px-3 text-left align-middle text-xs font-medium whitespace-nowrap">
            实付价 / {{ tokenUnitLabel }}
          </th>
          <th class="text-muted-foreground h-10 px-3 text-left align-middle text-xs font-medium whitespace-nowrap">
            官方价 / {{ tokenUnitLabel }}
          </th>
          <th class="text-muted-foreground h-10 px-3 text-left align-middle text-xs font-medium whitespace-nowrap">
            厂商
          </th>
          <th class="text-muted-foreground h-10 px-3 text-left align-middle text-xs font-medium whitespace-nowrap">
            标签
          </th>
          <th class="text-muted-foreground h-10 px-3 text-left align-middle text-xs font-medium whitespace-nowrap">
            分组
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in rows"
          :key="row.model.key"
          class="group border-b transition-colors last:border-0 hover:[background-color:color-mix(in_oklch,var(--muted)_50%,var(--background))] cursor-pointer"
          @click="emit('select', row.model)"
        >
          <td class="p-3 align-middle">
            <div class="flex max-w-full min-w-0 items-center gap-2">
              <PlazaVendorIcon
                :icon="row.model.vendor.icon"
                :name="row.model.vendor.name"
                :size="16"
              />
              <div class="min-w-0">
                <div class="truncate font-mono text-sm font-medium">
                  {{ row.model.name }}
                </div>
                <div
                  v-if="row.model.contextLength > 0"
                  class="text-muted-foreground text-xs font-normal"
                >
                  上下文 {{ formatTokenCount(row.model.contextLength) }}
                </div>
              </div>
            </div>
          </td>
          <td class="p-3 align-middle">
            <PlazaBillingBadge :model="row.model" />
          </td>
          <td class="p-3 align-middle">
            <div class="max-w-full min-w-0">
              <div v-if="row.isToken" class="grid grid-cols-2 gap-x-4 gap-y-0.5 text-xs">
                <div>
                  <span class="text-muted-foreground font-normal">输入 </span>
                  <span class="font-mono text-sm font-semibold">
                    {{ paidPerUnit(row.tier.inputPrice, row.model.rate, tokenUnit) }}
                  </span>
                </div>
                <div>
                  <span class="text-muted-foreground font-normal">输出 </span>
                  <span class="font-mono text-sm font-semibold">
                    {{ paidPerUnit(row.tier.outputPrice, row.model.rate, tokenUnit) }}
                  </span>
                </div>
                <div
                  v-if="row.tier.cacheReadPrice != null"
                  class="text-muted-foreground col-span-2 font-normal"
                >
                  缓存读取
                  <span class="text-foreground font-mono">
                    {{ paidPerUnit(row.tier.cacheReadPrice, row.model.rate, tokenUnit) }}
                  </span>
                </div>
              </div>
              <span v-else class="font-mono text-sm">
                {{ formatRequestPrice(row.tier.perRequestPrice ?? row.model.pricing?.per_request_price, row.model.rate) }}
                / 次
              </span>
            </div>
          </td>
          <td class="p-3 align-middle">
            <div v-if="row.isToken" class="text-muted-foreground font-mono text-xs leading-5">
              <div>
                入 {{ officialPerUnit(row.official.inputPrice ?? row.official.input_price, tokenUnit) }}
              </div>
              <div>
                出 {{ officialPerUnit(row.official.outputPrice ?? row.official.output_price, tokenUnit) }}
              </div>
            </div>
            <span v-else class="text-muted-foreground/50 text-xs">—</span>
          </td>
          <td class="p-3 align-middle">
            <div class="flex items-center gap-1.5">
              <PlazaVendorIcon
                :icon="row.model.vendor.icon"
                :name="row.model.vendor.name"
                :size="14"
              />
              <span class="text-sm">{{ row.model.vendor.name }}</span>
            </div>
          </td>
          <td class="p-3 align-middle">
            <div class="flex max-w-52 flex-wrap gap-1">
              <PlazaTag v-for="tag in row.model.tags.slice(0, 3)" :key="tag">
                {{ tag }}
              </PlazaTag>
              <span
                v-if="row.model.tags.length > 3"
                class="text-muted-foreground text-xs"
              >
                +{{ row.model.tags.length - 3 }}
              </span>
            </div>
          </td>
          <td class="p-3 align-middle">
            <PlazaGroupBadge :group-name="row.model.groupName" :rate="row.model.rate" />
          </td>
        </tr>
        <tr v-if="rows.length === 0">
          <td colspan="7" class="text-muted-foreground h-40 text-center text-sm">
            没有符合条件的模型
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { firstTier, type AdaptedModel } from '../lib/adapter'
import {
  formatRequestPrice,
  formatTokenCount,
  formatTokenUnit,
  officialPerUnit,
  paidPerUnit
} from '../lib/format'
import type { TokenUnit } from '../lib/types'
import PlazaBillingBadge from './PlazaBillingBadge.vue'
import PlazaGroupBadge from './PlazaGroupBadge.vue'
import PlazaTag from './PlazaTag.vue'
import PlazaVendorIcon from './PlazaVendorIcon.vue'

const props = withDefaults(
  defineProps<{
    models: AdaptedModel[]
    tokenUnit?: TokenUnit
    page: number
    pageSize: number
  }>(),
  { tokenUnit: 'M' }
)

const emit = defineEmits<{
  (e: 'select', model: AdaptedModel): void
}>()

const tokenUnitLabel = computed(() => formatTokenUnit(props.tokenUnit))

const rows = computed(() => {
  const start = (props.page - 1) * props.pageSize
  return props.models.slice(start, start + props.pageSize).map((model) => ({
    model,
    tier: firstTier(model),
    isToken: (model.billingMode || 'token') === 'token',
    official: (model.officialIntervals[0] || model.officialPricing || {}) as Record<string, any>
  }))
})
</script>
