import { computed, nextTick, shallowRef } from 'vue'

const activeCardRef = shallowRef<HTMLElement | null>(null)

function triggerChartReflow() {
  if (typeof window === 'undefined') return
  const fire = () => window.dispatchEvent(new Event('resize'))
  void nextTick(() => {
    fire()
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => fire())
    }
    setTimeout(fire, 90)
    setTimeout(fire, 220)
  })
}

function syncRootClasses(target: HTMLElement | null, prev: HTMLElement | null) {
  if (prev) {
    prev.classList.remove('inv-chart-card--fullscreen')
    const prevAutoBtn = prev.querySelector<HTMLButtonElement>(':scope .inv-fs-auto-btn')
    if (prevAutoBtn) {
      updateAutoButtonVisual(prevAutoBtn, false)
    }
  }
  if (target) {
    target.classList.add('inv-chart-card--fullscreen')
    const autoBtn = target.querySelector<HTMLButtonElement>(':scope .inv-fs-auto-btn')
    if (autoBtn) {
      updateAutoButtonVisual(autoBtn, true)
    }
  }
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('inv-has-chart-fs', Boolean(target))
  }
}

export function updateAutoButtonVisual(btn: HTMLButtonElement, active: boolean) {
  btn.classList.toggle('inv-fs-btn--active', active)
  btn.setAttribute('aria-pressed', active ? 'true' : 'false')
  btn.title = active ? '退出放大 (Esc)' : '放大查看此图表（也可双击图表区）'
  btn.innerHTML = active
    ? `<svg class="inv-fs-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path stroke-linecap="round" stroke-linejoin="round" d="M6 2.5v3.5H2.5M10 2.5v3.5h3.5M6 13.5V10H2.5M10 13.5V10h3.5"/></svg><span>退出放大 (Esc)</span>`
    : `<svg class="inv-fs-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path stroke-linecap="round" stroke-linejoin="round" d="M2.5 6V2.5H6M13.5 6V2.5H10M2.5 10v3.5H6M13.5 10v3.5H10"/></svg><span>放大</span>`
}

export function openChartFullscreen(cardEl: HTMLElement) {
  const prev = activeCardRef.value
  if (prev === cardEl) return
  activeCardRef.value = cardEl
  syncRootClasses(cardEl, prev)
  triggerChartReflow()
}

export function closeChartFullscreen() {
  const prev = activeCardRef.value
  if (!prev) return
  activeCardRef.value = null
  syncRootClasses(null, prev)
  triggerChartReflow()
}

export function toggleChartFullscreen(cardEl: HTMLElement | null) {
  if (!cardEl) return
  if (activeCardRef.value === cardEl) {
    closeChartFullscreen()
  } else {
    openChartFullscreen(cardEl)
  }
}

export function useChartFullscreen() {
  const isOpen = computed(() => activeCardRef.value !== null)
  return {
    activeCard: activeCardRef,
    isOpen,
    openChartFullscreen,
    closeChartFullscreen,
    toggleChartFullscreen,
  }
}
