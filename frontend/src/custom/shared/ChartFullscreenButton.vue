<template>
  <button
    ref="btnRef"
    type="button"
    class="inv-fs-btn"
    :class="{ 'inv-fs-btn--active': isThisActive }"
    :aria-pressed="isThisActive"
    :aria-label="isThisActive ? '退出放大 (Esc)' : '放大查看此图表'"
    :title="isThisActive ? '退出放大 (Esc)' : '放大查看此图表（也可双击图表区）'"
    @click.stop="onToggle"
  >
    <template v-if="!isThisActive">
      <svg
        class="inv-fs-icon"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        aria-hidden="true"
      >
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M2.5 6V2.5H6M13.5 6V2.5H10M2.5 10v3.5H6M13.5 10v3.5H10"
        />
      </svg>
      <span>放大</span>
    </template>
    <template v-else>
      <svg
        class="inv-fs-icon"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        aria-hidden="true"
      >
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M6 2.5v3.5H2.5M10 2.5v3.5h3.5M6 13.5V10H2.5M10 13.5V10h3.5"
        />
      </svg>
      <span>退出放大 (Esc)</span>
    </template>
  </button>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef } from 'vue'
import { closeChartFullscreen, toggleChartFullscreen, useChartFullscreen } from './useChartFullscreen'

const btnRef = shallowRef<HTMLButtonElement | null>(null)
const hostCardRef = shallowRef<HTMLElement | null>(null)
const { activeCard } = useChartFullscreen()

function resolveCard(): HTMLElement | null {
  const el = btnRef.value
  if (!el) return null
  return el.closest<HTMLElement>('[data-chart-card], .inv-bento-card, .card')
}

onMounted(() => {
  hostCardRef.value = resolveCard()
})

const isThisActive = computed(() => {
  const card = hostCardRef.value || resolveCard()
  return Boolean(card && activeCard.value === card)
})

function onToggle() {
  const card = resolveCard()
  hostCardRef.value = card
  toggleChartFullscreen(card)
}

onBeforeUnmount(() => {
  if (hostCardRef.value && activeCard.value === hostCardRef.value) {
    closeChartFullscreen()
  }
})
</script>
