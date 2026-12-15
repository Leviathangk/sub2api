<template>
  <div
    data-slot="card"
    data-size="default"
    class="group/card bg-card text-card-foreground ring-foreground/10 flex flex-col overflow-hidden rounded-xl py-4 text-sm ring-1 has-data-[slot=card-footer]:pb-0 has-[>img:first-child]:pt-0 data-[size=sm]:gap-3 data-[size=sm]:py-3 data-[size=sm]:has-data-[slot=card-footer]:pb-0 *:[img:first-child]:rounded-t-xl *:[img:last-child]:rounded-b-xl hover:ring-foreground/20 h-full min-w-0 gap-3 transition-colors"
  >
    <div
      data-slot="card-header"
      class="group/card-header @container/card-header auto-rows-min rounded-t-xl px-4 group-data-[size=sm]/card:px-3 has-data-[slot=card-action]:grid-cols-[1fr_auto] has-data-[slot=card-description]:grid-rows-[auto_auto] [.border-b]:pb-4 group-data-[size=sm]/card:[.border-b]:pb-3 flex flex-row items-start gap-3"
    >
      <div
        aria-hidden="true"
        class="bg-muted/50 flex size-10 shrink-0 items-center justify-center rounded-lg"
      >
        <PlazaVendorIcon
          :icon="model.vendor.icon"
          :name="model.vendor.name"
          :size="24"
        />
      </div>
      <div class="min-w-0 flex-1">
        <h3
          class="line-clamp-2 font-mono text-[15px] leading-snug font-semibold [overflow-wrap:anywhere]"
          :title="model.name"
        >
          {{ model.name }}
        </h3>
        <p
          v-if="model.vendor.name"
          class="text-muted-foreground mt-1 truncate text-xs"
          :title="model.vendor.name"
        >
          {{ model.vendor.name }}
        </p>
      </div>
      <PlazaCopyButton
        :value="model.name"
        title="复制模型名称"
        class-name="size-7"
        icon-class-name="size-3.5"
      />
    </div>

    <div
      data-slot="card-content"
      class="px-4 group-data-[size=sm]/card:px-3 flex flex-1 flex-col gap-3"
    >
      <div class="flex min-w-0 flex-col gap-1.5">
        <p class="text-muted-foreground line-clamp-2 text-[13px] leading-5 break-words">
          {{ model.description }}
        </p>
        <div
          v-if="model.tags.length > 0"
          role="group"
          aria-label="模型标签"
          class="text-muted-foreground flex min-w-0 items-baseline gap-1.5 text-xs"
        >
          <span class="shrink-0">标签</span>
          <span class="truncate" :title="model.tags.join(', ')">
            {{ model.tags.slice(0, 2).join(', ') }}
          </span>
          <span
            v-if="model.tags.length > 2"
            class="shrink-0"
            :title="model.tags.slice(2).join(', ')"
          >
            +{{ model.tags.length - 2 }}
          </span>
        </div>
      </div>

      <div
        role="group"
        aria-label="价格"
        class="mt-auto flex min-w-0 flex-col gap-1.5"
      >
        <PlazaBillingBadge :model="model" caption />
        <div class="grid grid-cols-[repeat(auto-fit,minmax(88px,1fr))] gap-x-3 gap-y-2">
          <template v-if="isToken">
            <div class="flex min-w-0 flex-col gap-1">
              <span class="text-muted-foreground text-xs">输入</span>
              <span class="font-mono text-sm font-semibold tabular-nums">
                {{ paidPerUnit(tier.inputPrice, model.rate, tokenUnit) }}
                <span class="text-muted-foreground text-xs font-normal">
                  / {{ tokenUnitLabel }}
                </span>
              </span>
            </div>
            <div class="flex min-w-0 flex-col gap-1">
              <span class="text-muted-foreground text-xs">输出</span>
              <span class="font-mono text-sm font-semibold tabular-nums">
                {{ paidPerUnit(tier.outputPrice, model.rate, tokenUnit) }}
                <span class="text-muted-foreground text-xs font-normal">
                  / {{ tokenUnitLabel }}
                </span>
              </span>
            </div>
            <div v-if="tier.cacheReadPrice != null" class="flex min-w-0 flex-col gap-1">
              <span class="text-muted-foreground text-xs">缓存读取</span>
              <span class="font-mono text-sm font-semibold tabular-nums">
                {{ paidPerUnit(tier.cacheReadPrice, model.rate, tokenUnit) }}
                <span class="text-muted-foreground text-xs font-normal">
                  / {{ tokenUnitLabel }}
                </span>
              </span>
            </div>
          </template>
          <div v-else class="col-span-full flex min-w-0 flex-col gap-1">
            <span class="font-mono text-sm font-semibold tabular-nums">
              {{ formatRequestPrice(tier.perRequestPrice ?? model.pricing?.per_request_price, model.rate) }}
              <span class="text-muted-foreground text-xs font-normal"> / 次</span>
            </span>
          </div>
        </div>
      </div>

      <dl class="grid min-w-0 grid-cols-2 gap-3 text-xs">
        <div class="flex min-w-0 items-baseline gap-1.5">
          <dt class="text-muted-foreground shrink-0">分组</dt>
          <dd class="flex min-w-0 items-baseline gap-1">
            <span class="truncate" :title="model.groupName">{{ model.groupName }}</span>
            <span class="text-muted-foreground shrink-0">{{ formatRate(model.rate) }}</span>
          </dd>
        </div>
        <div v-if="model.contextLength > 0" class="flex min-w-0 items-baseline gap-1.5">
          <dt class="text-muted-foreground shrink-0">上下文</dt>
          <dd class="truncate font-mono">{{ formatTokenCount(model.contextLength) }}</dd>
        </div>
      </dl>
    </div>

    <div
      data-slot="card-footer"
      class="flex items-center rounded-b-xl p-4 group-data-[size=sm]/card:p-3 mt-auto border-0 bg-transparent pt-0"
    >
      <div class="border-border/60 flex w-full items-center justify-between gap-3 border-t pt-2">
        <div class="flex min-w-0 items-center gap-2">
          <PlazaGroupBadge :group-name="model.groupName" :rate="model.rate" />
          <PlazaTag
            v-if="model.intervals.length > 1"
            class-name="hidden sm:inline-flex"
          >
            {{ model.intervals.length }} 档阶梯
          </PlazaTag>
        </div>
        <PlazaButton variant="ghost" size="sm" @click="emit('select', model)">
          详情
          <PlazaIcon name="ChevronRight" class="size-3.5" />
        </PlazaButton>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { firstTier, type AdaptedModel } from '../lib/adapter'
import {
  formatRate,
  formatRequestPrice,
  formatTokenCount,
  formatTokenUnit,
  paidPerUnit
} from '../lib/format'
import type { TokenUnit } from '../lib/types'
import PlazaBillingBadge from './PlazaBillingBadge.vue'
import PlazaButton from './PlazaButton.vue'
import PlazaCopyButton from './PlazaCopyButton.vue'
import PlazaGroupBadge from './PlazaGroupBadge.vue'
import PlazaIcon from './PlazaIcon.vue'
import PlazaTag from './PlazaTag.vue'
import PlazaVendorIcon from './PlazaVendorIcon.vue'

const props = withDefaults(
  defineProps<{
    model: AdaptedModel
    tokenUnit?: TokenUnit
  }>(),
  { tokenUnit: 'M' }
)

const emit = defineEmits<{
  (e: 'select', model: AdaptedModel): void
}>()

const tier = computed(() => firstTier(props.model))
const tokenUnitLabel = computed(() => formatTokenUnit(props.tokenUnit))
const isToken = computed(() => (props.model.billingMode || 'token') === 'token')
</script>
