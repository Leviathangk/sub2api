<template>
  <div :class="cn('relative', className)">
    <PlazaIcon
      name="Search"
      class="text-muted-foreground/60 pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
    />
    <input
      ref="inputRef"
      type="text"
      :placeholder="placeholder || '搜索模型名称、厂商或能力...'"
      :value="modelValue"
      class="border-border/60 bg-background placeholder:text-muted-foreground/50 hover:border-border focus:border-primary/50 focus:ring-primary/20 h-10 w-full rounded-lg border pr-16 pl-10 text-sm transition-all outline-none focus:ring-2"
      aria-label="搜索模型"
      @input="onInput"
    />
    <div class="absolute top-1/2 right-2.5 flex -translate-y-1/2 items-center gap-1">
      <button
        v-if="modelValue"
        type="button"
        :class="CLEAR_BUTTON"
        aria-label="清空搜索"
        @click="emit('update:modelValue', '')"
      >
        <PlazaIcon name="X" class="size-4" />
      </button>
      <kbd
        v-else
        class="bg-muted text-muted-foreground pointer-events-none hidden rounded border px-1.5 py-0.5 font-mono text-[10px] sm:inline-block"
      >
        ⌘K
      </kbd>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { cn } from '../lib/cn'
import PlazaIcon from './PlazaIcon.vue'

withDefaults(
  defineProps<{
    modelValue: string
    placeholder?: string
    className?: string
  }>(),
  { placeholder: '', className: '' }
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
}>()

const inputRef = ref<HTMLInputElement | null>(null)

const CLEAR_BUTTON =
  "group/button text-muted-foreground/60 hover:text-foreground hover:bg-muted dark:hover:bg-muted/50 inline-flex size-7 shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"

function onInput(event: Event) {
  emit('update:modelValue', (event.target as HTMLInputElement).value)
}

function handleKeyDown(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key === 'k') {
    event.preventDefault()
    inputRef.value?.focus()
  }
  if (event.key === 'Escape' && document.activeElement === inputRef.value) {
    inputRef.value?.blur()
  }
}

onMounted(() => document.addEventListener('keydown', handleKeyDown))
onBeforeUnmount(() => document.removeEventListener('keydown', handleKeyDown))

</script>
