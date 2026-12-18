import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'

export interface ChartBoxSize {
  containerRef: Ref<HTMLElement | null>
  width: Ref<number>
  height: Ref<number>
}

/**
 * 响应式图表画布尺寸测量器：
 * 在 1080p / 2K / 4K 不同宽屏下实时读取容器真实像素宽高，
 * 让 SVG viewBox 与物理容器 1:1 等比伸缩，既撑满大屏高度又不产生字体拉伸变形。
 */
export function useChartBox(
  initialWidth = 640,
  initialHeight = 200,
  minHeight = 160,
): ChartBoxSize {
  const containerRef = ref<HTMLElement | null>(null)
  const width = ref(initialWidth)
  const height = ref(initialHeight)
  let observer: ResizeObserver | null = null

  const measure = (el: HTMLElement) => {
    const rect = el.getBoundingClientRect()
    const nextW = Math.round(rect.width)
    const nextH = Math.round(rect.height)
    if (nextW >= 120) width.value = nextW
    if (nextH >= minHeight) height.value = nextH
  }

  onMounted(() => {
    if (containerRef.value) {
      measure(containerRef.value)
    }
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver((entries) => {
        const target = entries[0]?.target as HTMLElement | undefined
        if (target) measure(target)
      })
      if (containerRef.value) {
        observer.observe(containerRef.value)
      }
    }
  })

  onBeforeUnmount(() => {
    observer?.disconnect()
    observer = null
  })

  return { containerRef, width, height }
}
