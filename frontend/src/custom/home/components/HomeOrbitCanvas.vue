<template>
  <canvas ref="canvasRef" class="hm-orbit" aria-hidden="true" />
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    dark: boolean
    variant?: 'hero' | 'cta'
  }>(),
  { variant: 'hero' }
)

interface Particle {
  phi: number
  theta: number
  radius: number
  size: number
  speed: number
  color: 0 | 1 | 2
  phase: number
}

const canvasRef = ref<HTMLCanvasElement | null>(null)

let ctx: CanvasRenderingContext2D | null = null
let raf = 0
let resizeObserver: ResizeObserver | null = null
let width = 0
let height = 0
let startTime = 0
let reducedMotion = false
let particles: Particle[] = []
let mediaQuery: MediaQueryList | null = null
let onMediaChange: (() => void) | null = null

const PALETTE = {
  pink: '255, 47, 160',
  cyan: '22, 216, 224'
}

function buildParticles() {
  const count = props.variant === 'cta' ? 170 : 130
  const list: Particle[] = []
  for (let i = 0; i < count; i += 1) {
    // 用分布均匀的球面点组成一个缓慢旋转的粒子球
    const u = (i + 0.5) / count
    const phi = Math.acos(1 - 1.25 * u)
    const theta = Math.PI * (1 + Math.sqrt(5)) * i
    const accent = i % 9 === 0 ? 1 : i % 13 === 0 ? 2 : 0
    list.push({
      phi,
      theta,
      radius: 0.74 + ((i * 37) % 100) / 300,
      size: 0.7 + ((i * 17) % 100) / 90,
      speed: 0.08 + ((i * 29) % 100) / 800,
      color: accent as 0 | 1 | 2,
      phase: (i * 1.37) % (Math.PI * 2)
    })
  }
  particles = list
}

function resize() {
  const canvas = canvasRef.value
  if (!canvas) return
  const rect = canvas.getBoundingClientRect()
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  width = Math.max(1, Math.round(rect.width))
  height = Math.max(1, Math.round(rect.height))
  canvas.width = Math.round(width * dpr)
  canvas.height = Math.round(height * dpr)
  ctx = canvas.getContext('2d')
  if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
}

function draw(now: number) {
  if (!ctx) return
  if (!startTime) startTime = now
  const elapsed = reducedMotion ? 0 : (now - startTime) / 1000
  const centerX = width / 2
  const centerY = height / 2
  const baseRadius = Math.min(width, height) * (props.variant === 'cta' ? 0.34 : 0.36)

  ctx.clearRect(0, 0, width, height)

  // 柔和的核心光晕，使用品牌粉/青两色
  const glow = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, baseRadius * 1.7)
  if (props.dark) {
    glow.addColorStop(0, 'rgba(255, 47, 160, 0.16)')
    glow.addColorStop(0.45, 'rgba(22, 216, 224, 0.09)')
    glow.addColorStop(1, 'rgba(15, 13, 11, 0)')
  } else {
    glow.addColorStop(0, 'rgba(255, 47, 160, 0.12)')
    glow.addColorStop(0.45, 'rgba(22, 216, 224, 0.08)')
    glow.addColorStop(1, 'rgba(250, 250, 249, 0)')
  }
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, width, height)

  // 三条细轨道环
  ctx.lineWidth = 1
  for (let ring = 0; ring < 3; ring += 1) {
    const r = baseRadius * (0.86 + ring * 0.28)
    const tilt = 0.34 + ring * 0.13
    ctx.save()
    ctx.translate(centerX, centerY)
    ctx.rotate(-0.42 + ring * 0.32 + elapsed * 0.025 * (ring % 2 === 0 ? 1 : -1))
    ctx.beginPath()
    ctx.ellipse(0, 0, r, r * tilt, 0, 0, Math.PI * 2)
    ctx.strokeStyle = props.dark
      ? `rgba(239, 238, 236, ${0.08 + ring * 0.025})`
      : `rgba(8, 5, 3, ${0.07 + ring * 0.02})`
    ctx.stroke()
    ctx.restore()
  }

  // 球面粒子，按深度排序后绘制，形成前后层次
  const dots: Array<{ x: number; y: number; z: number; size: number; color: number; alpha: number }> = []
  const tilt = -0.28
  const cosTilt = Math.cos(tilt)
  const sinTilt = Math.sin(tilt)
  for (const p of particles) {
    const angle = p.theta + elapsed * p.speed * (props.variant === 'cta' ? 1 : 0.7)
    const rx = Math.cos(p.phi) * Math.cos(angle)
    const ry = Math.sin(p.phi)
    const rz = Math.cos(p.phi) * Math.sin(angle)
    const y1 = ry * cosTilt - rz * sinTilt
    const z1 = ry * sinTilt + rz * cosTilt
    const perspective = 1 / (1.9 - z1 * 0.72)
    const breathe = 0.85 + Math.sin(elapsed * 0.8 + p.phase) * 0.15
    dots.push({
      x: centerX + rx * baseRadius * p.radius * perspective * 1.9,
      y: centerY + y1 * baseRadius * p.radius * perspective * 1.9,
      z: z1,
      size: p.size * perspective * breathe,
      color: p.color,
      alpha: (0.28 + ((z1 + 1) / 2) * 0.65) * breathe
    })
  }
  dots.sort((a, b) => a.z - b.z)

  for (const dot of dots) {
    const rgb =
      dot.color === 1 ? PALETTE.pink : dot.color === 2 ? PALETTE.cyan : props.dark ? '239, 238, 236' : '8, 5, 3'
    ctx.beginPath()
    ctx.arc(dot.x, dot.y, dot.size, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(${rgb}, ${Math.min(1, dot.alpha)})`
    ctx.fill()
  }
}

function loop(now: number) {
  draw(now)
  if (!reducedMotion) raf = requestAnimationFrame(loop)
}

onMounted(() => {
  mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  reducedMotion = mediaQuery.matches
  onMediaChange = () => {
    reducedMotion = mediaQuery?.matches ?? false
    if (reducedMotion) {
      cancelAnimationFrame(raf)
      raf = 0
      startTime = 0
      draw(performance.now())
    } else if (!raf) {
      raf = requestAnimationFrame(loop)
    }
  }
  mediaQuery.addEventListener('change', onMediaChange)
  buildParticles()
  resize()
  resizeObserver = new ResizeObserver(() => {
    resize()
    if (reducedMotion) draw(performance.now())
  })
  if (canvasRef.value) resizeObserver.observe(canvasRef.value)
  if (reducedMotion) draw(performance.now())
  else raf = requestAnimationFrame(loop)
})

watch(
  () => props.dark,
  () => {
    if (reducedMotion) draw(performance.now())
  }
)

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  resizeObserver?.disconnect()
  if (mediaQuery && onMediaChange) mediaQuery.removeEventListener('change', onMediaChange)
})
</script>
