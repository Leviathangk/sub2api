<template>
  <button
    :type="type"
    data-slot="button"
    :class="classes"
  >
    <slot />
  </button>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { buttonClass, type ButtonSize, type ButtonVariant } from '../lib/buttonClasses'

const props = withDefaults(
  defineProps<{
    variant?: ButtonVariant
    size?: ButtonSize
    type?: 'button' | 'submit' | 'reset'
    className?: string
    /** 直接传入经过合并的完整按钮类名，用于需要覆盖默认尺寸/间距的场景。 */
    rawClass?: string
  }>(),
  {
    variant: 'default',
    size: 'default',
    type: 'button',
    className: '',
    rawClass: ''
  }
)

const classes = computed(
  () => props.rawClass || buttonClass(props.variant, props.size, props.className)
)
</script>
