<template>
  <div class="border-border/70 border-b pb-3 last:border-b-0">
    <button
      type="button"
      class="group flex w-full items-center justify-between py-2.5 text-left"
      :aria-expanded="open"
      @click="open = !open"
    >
      <span class="text-foreground text-sm font-semibold">{{ title }}</span>
      <PlazaIcon
        name="ChevronDown"
        :class="cn('text-muted-foreground size-4 transition-transform', open && 'rotate-180')"
      />
    </button>
    <div v-if="open" class="flex flex-wrap gap-1.5">
      <button
        v-for="option in options"
        :key="option.value"
        type="button"
        :class="chipClass(option.value === value)"
        :aria-pressed="option.value === value"
        :title="option.label"
        @click="emit('change', option.value)"
      >
        <span v-if="option.vendorIcon" class="shrink-0">
          <PlazaVendorIcon
            :icon="option.vendorIcon.icon"
            :name="option.vendorIcon.name"
            :size="14"
          />
        </span>
        <span class="truncate">{{ option.label }}</span>
        <span
          v-if="option.suffix || option.count != null"
          :class="
            cn(
              'rounded-md px-1.5 py-0.5 text-[12px]',
              option.value === value
                ? 'bg-background text-foreground'
                : 'bg-muted text-muted-foreground'
            )
          "
        >
          {{ option.suffix ?? option.count }}
        </span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { cn } from '../lib/cn'
import type { FilterOption } from '../lib/types'
import PlazaIcon from './PlazaIcon.vue'
import PlazaVendorIcon from './PlazaVendorIcon.vue'

defineProps<{
  title: string
  value: string
  options: FilterOption[]
}>()

const emit = defineEmits<{
  (e: 'change', value: string): void
}>()

const open = ref(true)

const CHIP_SECONDARY =
  "group/button inline-flex shrink-0 items-center justify-center border border-transparent bg-clip-padding font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 bg-secondary text-secondary-foreground hover:bg-secondary/80 rounded-md [&_svg:not([class*='size-'])]:size-3.5 h-auto max-w-full gap-1.5 px-2 py-1 text-xs"

const CHIP_OUTLINE =
  "group/button inline-flex shrink-0 items-center justify-center border bg-clip-padding font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 border-border bg-background hover:bg-muted hover:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50 rounded-md [&_svg:not([class*='size-'])]:size-3.5 h-auto max-w-full gap-1.5 px-2 py-1 text-xs"

function chipClass(active: boolean): string {
  return active ? CHIP_SECONDARY : CHIP_OUTLINE
}
</script>
