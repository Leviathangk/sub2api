<template>
  <button
    type="button"
    data-slot="button"
    :class="classes"
    :aria-label="copied ? '已复制' : title"
    :title="copied ? '已复制' : title"
    @click.stop="handleCopy"
  >
    <PlazaIcon
      v-if="copied"
      name="Check"
      :class="cn('text-success', iconClassName)"
    />
    <PlazaIcon
      v-else
      name="Copy"
      :class="iconClassName"
    />
  </button>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { cn } from '../lib/cn'
import { copyText } from '../lib/format'
import {
  BUTTON_BASE,
  BUTTON_SIZES,
  BUTTON_VARIANTS,
  type ButtonSize,
  type ButtonVariant
} from '../lib/buttonClasses'
import PlazaIcon from './PlazaIcon.vue'

const props = withDefaults(
  defineProps<{
    value: string
    className?: string
    iconClassName?: string
    variant?: ButtonVariant
    size?: ButtonSize
    title?: string
  }>(),
  {
    className: '',
    iconClassName: '',
    variant: 'ghost',
    size: 'icon',
    title: '复制'
  }
)

const copied = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

const classes = computed(() => {
  // v2 中 CopyButton 用 className 里的 size-6 / size-7 覆盖默认图标按钮尺寸；
  // 这里避免生成冲突的尺寸类，保持和 tailwind-merge 一致。
  const sizeOverride = props.className.match(/\bsize-\d+\b/)?.[0]
  const sizePart = sizeOverride
    ? `shrink-0 rounded-lg [&_svg:not([class*='size-'])]:size-4`
    : BUTTON_SIZES[props.size]
  return cn(BUTTON_BASE, BUTTON_VARIANTS[props.variant], sizePart, 'shrink-0', props.className)
})

watch(() => props.value, () => { copied.value = false })

async function handleCopy() {
  const ok = await copyText(props.value)
  if (!ok) return
  copied.value = true
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    copied.value = false
  }, 1600)
}

onBeforeUnmount(() => {
  if (timer) clearTimeout(timer)
})
</script>
