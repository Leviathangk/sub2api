<template>
  <div class="bg-card rounded-xl border p-3">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-2">
        <button
          type="button"
          :class="FILTER_BUTTON"
          @click="emit('openFilters')"
        >
          <PlazaIcon name="Filter" class="size-4" />
          筛选
          <span
            v-if="activeFilterCount > 0"
            data-slot="badge"
            :class="FILTER_BADGE"
          >
            {{ activeFilterCount }}
          </span>
        </button>

        <div class="text-muted-foreground flex items-baseline gap-1 text-sm">
          <span class="text-foreground font-semibold tabular-nums">
            {{ filteredCount.toLocaleString() }}
          </span>
          <span>个模型</span>
          <span
            v-if="totalCount != null && filteredCount !== totalCount"
            class="text-muted-foreground/60 text-xs"
          >
            / {{ totalCount.toLocaleString() }}
          </span>
        </div>
      </div>

      <div class="flex min-w-0 flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="Token 单位"
          class="bg-muted/60 inline-flex h-8 items-center rounded-lg border p-0.5"
        >
          <button
            v-for="item in TOKEN_UNITS"
            :key="item.value"
            type="button"
            :aria-pressed="tokenUnit === item.value"
            :class="
              cn(
                'h-full rounded-md px-2.5 text-xs font-medium transition-colors',
                tokenUnit === item.value
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              )
            "
            @click="emit('update:tokenUnit', item.value)"
          >
            {{ item.label }}
          </button>
        </div>

        <div ref="sortRef" class="relative">
          <button
            type="button"
            :class="SORT_TRIGGER"
            @click="sortOpen = !sortOpen"
          >
            <PlazaIcon name="ArrowUpDown" class="size-3.5" />
            <span>{{ currentSort.label }}</span>
          </button>
          <div
            v-if="sortOpen"
            class="bg-popover text-popover-foreground absolute right-0 z-50 mt-1 w-48 rounded-lg border p-1 shadow-md"
          >
            <button
              v-for="item in SORT_OPTIONS"
              :key="item.value"
              type="button"
              class="hover:bg-muted flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm"
              @click="selectSort(item.value)"
            >
              <PlazaIcon
                name="Check"
                :class="cn('size-4 shrink-0', sortBy === item.value ? 'opacity-100' : 'opacity-0')"
              />
              {{ item.label }}
            </button>
          </div>
        </div>

        <div
          role="group"
          aria-label="视图模式"
          class="bg-muted/60 inline-flex h-8 items-center rounded-lg border p-0.5"
        >
          <button
            v-for="segment in VIEW_MODES"
            :key="segment.value"
            type="button"
            :class="viewMode === segment.value ? VIEW_ACTIVE : VIEW_INACTIVE"
            :aria-label="segment.label"
            :title="segment.label"
            :aria-pressed="viewMode === segment.value"
            @click="emit('update:viewMode', segment.value)"
          >
            <PlazaIcon :name="segment.icon" class="size-3.5" />
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { cn } from '../lib/cn'
import type { TokenUnit, ViewMode } from '../lib/types'
import PlazaIcon from './PlazaIcon.vue'

const SORT_OPTIONS = [
  { value: 'default', label: '默认排序' },
  { value: 'name', label: '名称 A-Z' },
  { value: 'price_asc', label: '输入价从低到高' },
  { value: 'price_desc', label: '输入价从高到低' },
  { value: 'context_desc', label: '上下文从大到小' }
]

const TOKEN_UNITS: Array<{ value: TokenUnit; label: string }> = [
  { value: 'M', label: '/1M' },
  { value: 'K', label: '/1K' }
]

const VIEW_MODES: Array<{ value: ViewMode; icon: string; label: string }> = [
  { value: 'card', icon: 'Grid2X2', label: '卡片视图' },
  { value: 'table', icon: 'Table2', label: '表格视图' }
]

const props = defineProps<{
  filteredCount: number
  totalCount?: number | null
  sortBy: string
  tokenUnit: TokenUnit
  viewMode: ViewMode
  activeFilterCount: number
}>()

const emit = defineEmits<{
  (e: 'update:sortBy', value: string): void
  (e: 'update:tokenUnit', value: TokenUnit): void
  (e: 'update:viewMode', value: ViewMode): void
  (e: 'openFilters'): void
}>()

const FILTER_BUTTON =
  "group/button inline-flex shrink-0 items-center justify-center border bg-clip-padding font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 border-border bg-background hover:bg-muted hover:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50 h-7 rounded-md px-2.5 text-[0.8rem] [&_svg:not([class*='size-'])]:size-3.5 gap-1.5 xl:hidden"

const FILTER_BADGE =
  "group/badge inline-flex shrink-0 items-center gap-1 overflow-hidden rounded-4xl border border-transparent font-medium whitespace-nowrap transition-all [&>svg]:pointer-events-none [&>svg]:size-3 bg-primary text-primary-foreground ml-0.5 size-5 justify-center p-0 text-[10px]"

const SORT_TRIGGER =
  "group/button inline-flex shrink-0 items-center justify-center border bg-clip-padding font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 border-border bg-background hover:bg-muted hover:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50 rounded-md [&_svg:not([class*='size-'])]:size-3.5 h-8 gap-1.5 px-3 text-xs"

const VIEW_ACTIVE =
  "group/button inline-flex shrink-0 items-center justify-center border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 bg-primary text-primary-foreground hover:bg-primary/80 size-7 rounded-md [&_svg:not([class*='size-'])]:size-3.5 h-full w-7"

const VIEW_INACTIVE =
  "group/button inline-flex shrink-0 items-center justify-center border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 hover:bg-muted hover:text-foreground dark:hover:bg-muted/50 size-7 rounded-md [&_svg:not([class*='size-'])]:size-3.5 h-full w-7"

const sortOpen = ref(false)
const sortRef = ref<HTMLElement | null>(null)

const currentSort = computed(
  () => SORT_OPTIONS.find((item) => item.value === props.sortBy) || SORT_OPTIONS[0]
)

function selectSort(value: string) {
  emit('update:sortBy', value)
  sortOpen.value = false
}

function handleOutsideClick(event: MouseEvent) {
  if (!sortRef.value?.contains(event.target as Node)) sortOpen.value = false
}

onMounted(() => document.addEventListener('mousedown', handleOutsideClick))
onBeforeUnmount(() => document.removeEventListener('mousedown', handleOutsideClick))
</script>
