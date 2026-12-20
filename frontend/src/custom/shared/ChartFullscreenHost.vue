<template>
  <Teleport to="body">
    <div
      v-if="isOpen"
      class="inv-chart-fs-backdrop"
      aria-hidden="true"
      @click="closeChartFullscreen"
    ></div>
  </Teleport>
</template>

<script setup lang="ts">
import { inject, nextTick, onBeforeUnmount, onMounted, watch } from 'vue'
import { routeLocationKey } from 'vue-router'
import {
  closeChartFullscreen,
  toggleChartFullscreen,
  updateAutoButtonVisual,
  useChartFullscreen,
} from './useChartFullscreen'

const { isOpen, activeCard } = useChartFullscreen()
const route = inject(routeLocationKey, null)

if (route) {
  watch(
    () => route.fullPath,
    () => {
      closeChartFullscreen()
    },
  )
}

function onKeydown(ev: KeyboardEvent) {
  if (ev.key === 'Escape' && isOpen.value) {
    ev.stopPropagation()
    closeChartFullscreen()
  }
}

/**
 * 自动为上游含 <canvas> 的图表卡片（如模型分布 / 分组分布 / 端点分布 / 运维监控趋势图）
 * 挂载统一的全屏按钮，无需侵入修改上游图表源文件。
 */
function enhanceCanvasCards() {
  if (typeof document === 'undefined') return
  const mainEl = document.querySelector('main.inv-stage-main')
  if (!mainEl) return

  // 若当前全屏卡片已被卸载出 DOM，立即回收遮罩状态
  if (activeCard.value && !document.body.contains(activeCard.value)) {
    closeChartFullscreen()
  }

  for (const card of mainEl.querySelectorAll<HTMLElement>('.card')) {
    // 跳过已有显式或自动全屏按钮的卡片
    if (card.querySelector(':scope .inv-fs-btn')) continue
    // 匹配包含 canvas 图表的卡片，或用量页 2x2 图表网格内的分布图卡片（即使处于暂无数据态也保持工具栏一致）
    const isUsageGridChartCard = Boolean(
      card.parentElement?.classList.contains('grid') &&
        card.closest('.space-y-4') &&
        card.querySelector(':scope > .mb-4 h3, :scope > h3'),
    )
    const hasOwnCanvas = Boolean(card.querySelector('canvas') && !card.querySelector('.card canvas'))
    if (!hasOwnCanvas && !isUsageGridChartCard) continue

    const headerRow =
      card.querySelector<HTMLElement>(':scope > .mb-4.flex.items-center.justify-between') ||
      card.querySelector<HTMLElement>(':scope > .flex.items-center.justify-between')

    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'inv-fs-btn inv-fs-auto-btn'
    updateAutoButtonVisual(btn, activeCard.value === card)
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation()
      toggleChartFullscreen(card)
    })

    if (headerRow) {
      const rightGroup = headerRow.querySelector<HTMLElement>(':scope > div.flex')
      if (rightGroup) {
        rightGroup.appendChild(btn)
      } else {
        // 若右侧为直接挂载的 inline-flex 切换器（如分组使用分布），用 margin-left: auto 将切换器与全屏钮紧凑靠右并列
        const secondChild = headerRow.children[1] as HTMLElement | undefined
        if (secondChild) {
          secondChild.style.marginLeft = 'auto'
        }
        headerRow.appendChild(btn)
      }
    } else {
      const h3 = card.querySelector<HTMLElement>(':scope > h3')
      if (h3) {
        h3.classList.add('inv-fs-heading-with-btn')
        h3.appendChild(btn)
      }
    }
  }
}

let observer: MutationObserver | null = null
let rafScheduled = false
function scheduleEnhance() {
  if (rafScheduled) return
  rafScheduled = true
  const run = () => {
    rafScheduled = false
    enhanceCanvasCards()
  }
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(run)
  } else {
    setTimeout(run, 16)
  }
}

function onDblClick(ev: MouseEvent) {
  const target = ev.target as HTMLElement | null
  if (!target) return
  if (target.closest('button, a, input, select, .inv-segmented, .inv-help-wrap')) return
  const visualArea = target.closest('svg, canvas')
  if (!visualArea) return
  const card = target.closest<HTMLElement>('[data-chart-card], .inv-bento-card, .card')
  if (card && card.querySelector('.inv-fs-btn')) {
    toggleChartFullscreen(card)
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown, true)
  window.addEventListener('dblclick', onDblClick)
  void nextTick(() => {
    enhanceCanvasCards()
    const targetRoot = document.querySelector('main.inv-stage-main') || document.body
    if (targetRoot && typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver(() => scheduleEnhance())
      observer.observe(targetRoot, { subtree: true, childList: true })
    }
  })
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown, true)
  window.removeEventListener('dblclick', onDblClick)
  observer?.disconnect()
  closeChartFullscreen()
})
</script>

<style>
.inv-fs-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.28rem;
  height: 25px;
  padding: 0 8px;
  border-radius: 7px;
  border: 1px solid var(--inv-border-strong);
  background: var(--inv-surface-subtle);
  color: var(--inv-ink-secondary);
  font-size: 11px;
  font-weight: 560;
  line-height: 1;
  cursor: pointer;
  flex-shrink: 0;
  white-space: nowrap;
  transition:
    color 0.15s ease,
    border-color 0.15s ease,
    background-color 0.15s ease;
}

.inv-fs-btn:hover {
  color: var(--inv-accent);
  border-color: var(--inv-accent-border);
  background: var(--inv-accent-soft);
}

.inv-fs-btn--active {
  height: 28px;
  padding: 0 11px;
  border-color: var(--inv-accent-border);
  background: var(--inv-accent-soft);
  color: var(--inv-accent);
}

.inv-fs-icon {
  width: 12.5px;
  height: 12.5px;
  flex-shrink: 0;
}

.inv-fs-heading-with-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.inv-chart-fs-backdrop {
  position: fixed;
  inset: 0;
  z-index: 115;
  background: rgba(9, 13, 22, 0.58);
  backdrop-filter: blur(4px);
}

html.inv-has-chart-fs {
  overflow: hidden;
}

html.inv-has-chart-fs .inv-stage-surface {
  overflow: visible !important;
}

.inv-chart-card--fullscreen {
  position: fixed !important;
  inset: clamp(14px, 2.2vw, 30px) !important;
  z-index: 120 !important;
  width: auto !important;
  height: auto !important;
  max-width: none !important;
  max-height: none !important;
  margin: 0 !important;
  padding: clamp(1.1rem, 1.8vw, 1.65rem) clamp(1.25rem, 2.2vw, 1.9rem) !important;
  border-radius: 18px !important;
  background: var(--inv-stage-bg) !important;
  border: 1px solid var(--inv-border-strong) !important;
  box-shadow: 0 30px 90px -16px rgba(9, 13, 22, 0.48) !important;
  display: flex !important;
  flex-direction: column !important;
  overflow-y: auto !important;
}

/* 全屏态下，帮助说明浮层确保高于全屏卡片 */
.inv-chart-card--fullscreen .inv-help-popover {
  z-index: 135 !important;
}

/* 全屏态下，响应式图表容器与固定高度 viewBox SVG 均放大铺满舞台 */
.inv-chart-card--fullscreen > div[class*='min-h-'] {
  flex: 1 1 auto !important;
  min-height: 460px !important;
}

.inv-chart-card--fullscreen svg.w-full[viewBox] {
  flex: 1 1 auto !important;
  height: 100% !important;
  min-height: 440px !important;
  max-height: calc(100vh - 200px) !important;
}

/* 全屏态下，上游 Chart.js 折线/环形图与明细表同步舒展放大 */
.inv-chart-card--fullscreen > .h-48:not(.w-48) {
  flex: 1 1 auto !important;
  height: calc(100vh - 200px) !important;
  min-height: 360px !important;
}

.inv-chart-card--fullscreen .sm\:flex-row {
  flex: 1 1 auto !important;
  align-items: center !important;
  gap: 2.25rem !important;
}

.inv-chart-card--fullscreen .h-48.w-48 {
  width: clamp(260px, 28vw, 380px) !important;
  height: clamp(260px, 28vw, 380px) !important;
}

.inv-chart-card--fullscreen .max-h-48 {
  max-height: calc(100vh - 210px) !important;
}
</style>
