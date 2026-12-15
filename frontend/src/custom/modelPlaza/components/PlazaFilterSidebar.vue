<template>
  <aside :class="rawClass || cn('bg-card rounded-xl border p-3', className)">
    <div v-if="showHeader" class="mb-2.5 flex items-center justify-between gap-2">
      <div>
        <h2 class="text-foreground text-sm font-bold">筛选</h2>
        <p class="text-muted-foreground mt-1 text-xs">
          按分组、厂商、能力、计费方式和上下文档位筛选模型。
        </p>
      </div>
      <button
        type="button"
        :class="RESET_BUTTON"
        :disabled="!hasActiveFilters"
        @click="emit('clearFilters')"
      >
        <PlazaIcon name="RotateCcw" class="size-3.5" />
        重置
      </button>
    </div>

    <span
      v-if="showHeader && hasActiveFilters"
      data-slot="badge"
      class="bg-secondary text-secondary-foreground group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-4xl border border-transparent px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-all [&>svg]:pointer-events-none [&>svg]:size-3 mb-3"
    >
      已应用筛选
    </span>

    <div class="space-y-1">
      <PlazaFilterSection
        title="分组"
        :value="filters.group"
        :options="groupOptions"
        @change="emit('filterChange', 'group', $event)"
      />
      <PlazaFilterSection
        title="厂商"
        :value="filters.vendor"
        :options="vendorOptions"
        @change="emit('filterChange', 'vendor', $event)"
      />
      <PlazaFilterSection
        title="模型标签"
        :value="filters.tag"
        :options="tagOptions"
        @change="emit('filterChange', 'tag', $event)"
      />
      <PlazaFilterSection
        title="计费方式"
        :value="filters.pricing"
        :options="pricingOptions"
        @change="emit('filterChange', 'pricing', $event)"
      />
      <PlazaFilterSection
        title="上下文阶梯"
        :value="filters.context"
        :options="contextOptions"
        @change="emit('filterChange', 'context', $event)"
      />
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { ModelPlazaGroup } from '@/api/modelPlaza'
import type { AdaptedModel } from '../lib/adapter'
import { cn } from '../lib/cn'
import { formatRate } from '../lib/format'
import type { FilterOption, PlazaFilters } from '../lib/types'
import PlazaFilterSection from './PlazaFilterSection.vue'
import PlazaIcon from './PlazaIcon.vue'

const ALL = 'all'

const props = withDefaults(
  defineProps<{
    models: AdaptedModel[]
    groups: ModelPlazaGroup[]
    filters: PlazaFilters
    hasActiveFilters: boolean
    className?: string
    rawClass?: string
    showHeader?: boolean
  }>(),
  { className: '', rawClass: '', showHeader: true }
)

const emit = defineEmits<{
  (e: 'filterChange', key: keyof PlazaFilters, value: string): void
  (e: 'clearFilters'): void
}>()

const RESET_BUTTON =
  "group/button inline-flex shrink-0 items-center justify-center border border-transparent bg-clip-padding font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 hover:bg-muted hover:text-foreground dark:hover:bg-muted/50 rounded-md [&_svg:not([class*='size-'])]:size-3.5 h-7 gap-1.5 px-2 text-xs"

const counts = computed(() => {
  const vendors = new Map<string, number>()
  const tags = new Map<string, number>()
  const groups = new Map<string, number>()
  const pricing = { token: 0, request: 0 }
  const context = { tiered: 0, fixed: 0 }
  for (const model of props.models) {
    vendors.set(model.vendor.name, (vendors.get(model.vendor.name) ?? 0) + 1)
    groups.set(model.groupName, (groups.get(model.groupName) ?? 0) + 1)
    for (const tag of new Set(model.tags || [])) {
      tags.set(tag, (tags.get(tag) ?? 0) + 1)
    }
    if ((model.billingMode || 'token') === 'token') pricing.token += 1
    else pricing.request += 1
    if (model.intervals.length > 1) context.tiered += 1
    else context.fixed += 1
  }
  return { vendors, tags, groups, pricing, context }
})

const vendorMap = computed(() => {
  const map = new Map<string, AdaptedModel['vendor']>()
  for (const model of props.models) map.set(model.vendor.name, model.vendor)
  return map
})

const groupOptions = computed<FilterOption[]>(() => [
  { value: ALL, label: '全部分组', count: props.models.length },
  ...props.groups.map((group) => ({
    value: group.name,
    label: group.name,
    suffix: formatRate(group.user_rate_multiplier ?? group.rate_multiplier)
  }))
])

const vendorOptions = computed<FilterOption[]>(() => [
  { value: ALL, label: '全部厂商', count: props.models.length },
  ...[...counts.value.vendors.entries()].map(([name, count]) => {
    const vendor = vendorMap.value.get(name)
    return {
      value: name,
      label: name,
      count,
      vendorIcon: vendor ? { icon: vendor.icon, name } : undefined
    }
  })
])

const tagOptions = computed<FilterOption[]>(() => [
  { value: ALL, label: '全部标签', count: props.models.length },
  ...[...counts.value.tags.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([tag, count]) => ({ value: tag, label: tag, count }))
])

const pricingOptions = computed<FilterOption[]>(() => [
  { value: ALL, label: '全部方式', count: props.models.length },
  { value: 'token', label: '按 Token 计费', count: counts.value.pricing.token },
  { value: 'request', label: '按次 / 按图', count: counts.value.pricing.request }
])

const contextOptions = computed<FilterOption[]>(() => [
  { value: ALL, label: '全部档位', count: props.models.length },
  { value: 'tiered', label: '有上下文阶梯', count: counts.value.context.tiered },
  { value: 'fixed', label: '固定单价', count: counts.value.context.fixed }
])
</script>
