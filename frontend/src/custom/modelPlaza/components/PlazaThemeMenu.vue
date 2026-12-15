<template>
  <div ref="rootRef" class="relative">
    <button
      type="button"
      :class="THEME_BUTTON"
      aria-label="切换主题"
      title="切换主题"
      @click="open = !open"
    >
      <PlazaIcon
        name="Sun"
        class="size-[1.2rem] scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90"
      />
      <PlazaIcon
        name="Moon"
        class="absolute size-[1.2rem] scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0"
      />
    </button>
    <div
      v-if="open"
      class="bg-popover text-popover-foreground absolute right-0 z-50 mt-1 min-w-32 rounded-lg border p-1 shadow-md"
    >
      <button
        v-for="item in THEME_ITEMS"
        :key="item.value"
        type="button"
        class="hover:bg-muted flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm"
        @click="selectTheme(item.value)"
      >
        {{ item.label }}
        <PlazaIcon
          name="Check"
          :class="cn('ms-auto', theme !== item.value && 'hidden')"
        />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { cn } from '../lib/cn'
import type { PlazaTheme } from '../lib/types'
import PlazaIcon from './PlazaIcon.vue'

defineProps<{
  theme: PlazaTheme
}>()

const emit = defineEmits<{
  (e: 'update:theme', value: PlazaTheme): void
}>()

const THEME_ITEMS: Array<{ value: PlazaTheme; label: string }> = [
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
  { value: 'system', label: '跟随系统' }
]

const THEME_BUTTON =
  "group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 hover:bg-muted hover:text-foreground dark:hover:bg-muted/50 size-8 relative h-9 w-9"

const open = ref(false)
const rootRef = ref<HTMLElement | null>(null)

function selectTheme(value: PlazaTheme) {
  emit('update:theme', value)
  open.value = false
}

function onDocumentClick(event: MouseEvent) {
  if (!rootRef.value?.contains(event.target as Node)) open.value = false
}

onMounted(() => document.addEventListener('mousedown', onDocumentClick))
onBeforeUnmount(() => document.removeEventListener('mousedown', onDocumentClick))
</script>
