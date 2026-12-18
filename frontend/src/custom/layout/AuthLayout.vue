<template>
  <div class="inv-auth-canvas" :class="{ 'inv-auth-canvas--dark': isDark }">
    <!-- 建筑感环境光与精密光学坐标背景（极克制低对比度，不抢主体） -->
    <div class="inv-auth-ambient" aria-hidden="true"></div>
    <div class="inv-auth-grid" aria-hidden="true"></div>
    <svg
      class="inv-auth-optics"
      viewBox="0 0 1200 800"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <circle cx="600" cy="400" r="245" stroke="currentColor" stroke-width="1" />
      <circle
        cx="600"
        cy="400"
        r="375"
        stroke="currentColor"
        stroke-width="1"
        stroke-dasharray="3 7"
      />
      <line x1="120" y1="400" x2="1080" y2="400" stroke="currentColor" stroke-width="1" />
      <line x1="600" y1="60" x2="600" y2="740" stroke="currentColor" stroke-width="1" />
    </svg>

    <!-- 顶部轻量悬浮栏 -->
    <header class="inv-auth-header">
      <router-link to="/login" class="inline-flex items-center transition-opacity hover:opacity-85">
        <InvergeLogo :size="24" subtitle="转反智能" />
      </router-link>

      <nav class="flex items-center gap-2.5">
        <router-link to="/key-usage" class="inv-auth-pill-link">
          <svg
            class="h-3.5 w-3.5 opacity-75"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
          >
            <path d="M12 20V10M18 20V4M6 20v-4" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          <span>Key 额度查询</span>
        </router-link>

        <button
          type="button"
          class="inv-auth-theme-btn"
          :title="isDark ? '切换浅色模式' : '切换深色模式'"
          :aria-label="isDark ? '切换浅色模式' : '切换深色模式'"
          @click="toggleTheme"
        >
          <svg
            v-if="isDark"
            class="h-3.5 w-3.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
          >
            <circle cx="12" cy="12" r="4" />
            <path
              d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"
            />
          </svg>
          <svg
            v-else
            class="h-3.5 w-3.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
          >
            <path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />
          </svg>
        </button>
      </nav>
    </header>

    <!-- 居中双层精工认证主舱 -->
    <main class="inv-auth-main">
      <div class="inv-auth-bezel">
        <div class="inv-auth-card">
          <div class="inv-auth-crown">
            <div class="inv-auth-jewel">
              <InvergeLogo :size="24" :show-wordmark="false" />
            </div>
          </div>

          <div class="inv-auth-slot">
            <slot />
          </div>

          <div v-if="$slots.footer" class="inv-auth-card-footer">
            <slot name="footer" />
          </div>
        </div>
      </div>
    </main>

    <!-- 底部安静网关身份说明栏 -->
    <footer class="inv-auth-footer">
      <div class="inv-auth-status-pill">
        <span class="inv-auth-status-dot"></span>
        <span>{{ siteSubtitle }}</span>
        <span class="inv-auth-sep">·</span>
        <span>多模型标准协议统一路由</span>
        <span class="inv-auth-sep hidden sm:inline">·</span>
        <span class="hidden sm:inline">&copy; {{ currentYear }} {{ brandName }}</span>
      </div>
    </footer>
  </div>
</template>

<script setup lang="ts">
import '@/custom/shared/executive.css'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useAppStore } from '@/stores'
import InvergeLogo from '@/custom/shared/InvergeLogo.vue'
import { INVERGE_BRAND, resolveBrandDisplayName } from '@/custom/shared/brand'

const appStore = useAppStore()
const isDark = ref(document.documentElement.classList.contains('dark'))
let themeObserver: MutationObserver | null = null

const brandName = computed(() => resolveBrandDisplayName(appStore.siteName))
const siteSubtitle = computed(() => {
  const raw = appStore.cachedPublicSettings?.site_subtitle?.trim()
  if (
    !raw ||
    raw.includes('Subscription to API') ||
    raw.includes('算力') ||
    raw.toLowerCase().includes('gpt')
  ) {
    return INVERGE_BRAND.tagline
  }
  return raw
})

const currentYear = computed(() => new Date().getFullYear())

function toggleTheme() {
  isDark.value = !isDark.value
  document.documentElement.classList.toggle('dark', isDark.value)
  localStorage.setItem('theme', isDark.value ? 'dark' : 'light')
}

onMounted(() => {
  isDark.value = document.documentElement.classList.contains('dark')
  themeObserver = new MutationObserver(() => {
    isDark.value = document.documentElement.classList.contains('dark')
  })
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  })
  appStore.fetchPublicSettings()
})

onBeforeUnmount(() => {
  themeObserver?.disconnect()
})
</script>

<style scoped>
.inv-auth-canvas {
  position: relative;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  background-color: #f4f5f8;
  color: var(--inv-ink);
  font-family: var(--inv-font-sans);
  overflow: hidden;
}

.inv-auth-canvas--dark {
  background-color: #07080d;
}

.inv-auth-ambient {
  pointer-events: none;
  position: absolute;
  inset: 0;
  background:
    radial-gradient(860px 400px at 50% -6%, rgba(79, 70, 229, 0.085), transparent 70%),
    radial-gradient(640px 360px at 85% 95%, rgba(99, 102, 241, 0.045), transparent 72%);
}

.inv-auth-canvas--dark .inv-auth-ambient {
  background:
    radial-gradient(
      900px 440px at 50% -8%,
      rgba(99, 102, 241, 0.22),
      rgba(56, 189, 248, 0.04) 48%,
      transparent 74%
    ),
    radial-gradient(620px 340px at 50% 105%, rgba(67, 56, 202, 0.13), transparent 72%);
}

.inv-auth-grid {
  pointer-events: none;
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(15, 23, 42, 0.032) 1px, transparent 1px),
    linear-gradient(90deg, rgba(15, 23, 42, 0.032) 1px, transparent 1px);
  background-size: 64px 64px;
  mask-image: radial-gradient(ellipse 56% 52% at 50% 50%, black 20%, transparent 82%);
}

.inv-auth-canvas--dark .inv-auth-grid {
  background-image:
    linear-gradient(rgba(255, 255, 255, 0.035) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 255, 255, 0.035) 1px, transparent 1px);
}

.inv-auth-optics {
  pointer-events: none;
  position: absolute;
  left: 50%;
  top: 50%;
  width: 1120px;
  height: 746px;
  transform: translate(-50%, -50%);
  color: rgba(15, 23, 42, 0.055);
  mask-image: radial-gradient(circle at 50% 50%, black 30%, transparent 74%);
}

.inv-auth-canvas--dark .inv-auth-optics {
  color: rgba(255, 255, 255, 0.07);
}

.inv-auth-header {
  position: relative;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1.25rem 2.25rem;
}

.inv-auth-pill-link {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  height: 2rem;
  padding: 0 0.75rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 520;
  color: var(--inv-ink-secondary);
  background: rgba(255, 255, 255, 0.72);
  border: 1px solid rgba(15, 23, 42, 0.08);
  backdrop-filter: blur(10px);
  transition:
    background-color 0.16s ease,
    border-color 0.16s ease;
}

.inv-auth-pill-link:hover {
  background: #ffffff;
  border-color: rgba(15, 23, 42, 0.15);
}

.inv-auth-canvas--dark .inv-auth-pill-link {
  background: rgba(255, 255, 255, 0.045);
  border-color: rgba(255, 255, 255, 0.1);
  color: #cbd5e1;
}

.inv-auth-canvas--dark .inv-auth-pill-link:hover {
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.18);
}

.inv-auth-theme-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  border-radius: 999px;
  color: var(--inv-ink-secondary);
  background: rgba(255, 255, 255, 0.72);
  border: 1px solid rgba(15, 23, 42, 0.08);
  backdrop-filter: blur(10px);
  transition:
    background-color 0.16s ease,
    border-color 0.16s ease;
}

.inv-auth-theme-btn:hover {
  background: #ffffff;
  border-color: rgba(15, 23, 42, 0.15);
}

.inv-auth-canvas--dark .inv-auth-theme-btn {
  background: rgba(255, 255, 255, 0.045);
  border-color: rgba(255, 255, 255, 0.1);
  color: #cbd5e1;
}

.inv-auth-canvas--dark .inv-auth-theme-btn:hover {
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.18);
}

.inv-auth-main {
  position: relative;
  z-index: 10;
  flex: 1 1 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0.75rem 1.25rem;
}

/* 双层精工外框（Double-Bezel Machined Architecture） */
.inv-auth-bezel {
  width: 100%;
  max-width: 424px;
  padding: 6px;
  border-radius: 24px;
  background: rgba(255, 255, 255, 0.56);
  border: 1px solid rgba(15, 23, 42, 0.065);
  box-shadow:
    0 24px 60px -18px rgba(15, 23, 42, 0.1),
    0 2px 6px rgba(15, 23, 42, 0.03);
  backdrop-filter: blur(16px);
}

.inv-auth-canvas--dark .inv-auth-bezel {
  background: rgba(255, 255, 255, 0.03);
  border-color: rgba(255, 255, 255, 0.08);
  box-shadow:
    0 32px 72px -20px rgba(0, 0, 0, 0.82),
    inset 0 1px 0 rgba(255, 255, 255, 0.05);
}

.inv-auth-card {
  border-radius: 19px;
  padding: 1.875rem 2rem 1.75rem;
  background: #ffffff;
  border: 1px solid rgba(15, 23, 42, 0.055);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.025);
}

.inv-auth-canvas--dark .inv-auth-card {
  background: linear-gradient(180deg, #131622 0%, #0c0e15 100%);
  border-color: rgba(255, 255, 255, 0.085);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.075);
}

.inv-auth-crown {
  display: flex;
  justify-content: center;
  margin-bottom: 1.125rem;
}

.inv-auth-jewel {
  width: 46px;
  height: 46px;
  border-radius: 13px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(180deg, #ffffff 0%, #f4f6fb 100%);
  border: 1px solid rgba(67, 56, 202, 0.14);
  box-shadow:
    0 6px 16px -4px rgba(67, 56, 202, 0.14),
    inset 0 1px 0 #ffffff;
}

.inv-auth-canvas--dark .inv-auth-jewel {
  background: linear-gradient(180deg, rgba(99, 102, 241, 0.2) 0%, rgba(17, 20, 29, 0.94) 100%);
  border-color: rgba(129, 140, 248, 0.3);
  box-shadow:
    0 8px 22px -4px rgba(99, 102, 241, 0.32),
    inset 0 1px 0 rgba(255, 255, 255, 0.14);
}

.inv-auth-card-footer {
  margin-top: 1.375rem;
  padding-top: 1.125rem;
  border-top: 1px solid var(--inv-hairline);
  text-align: center;
  font-size: 0.8125rem;
}

/* 精细接管上游认证视图排版与表单质感 */
.inv-auth-slot :deep(h2) {
  text-align: center;
  font-size: 1.375rem;
  font-weight: 650;
  letter-spacing: -0.025em;
  line-height: 1.25;
  color: var(--inv-ink);
}

.inv-auth-slot :deep(h2 + p) {
  text-align: center;
  font-size: 0.8125rem;
  margin-top: 0.35rem;
  color: var(--inv-muted);
}

.inv-auth-slot :deep(.input-label) {
  display: block;
  font-size: 0.78125rem;
  font-weight: 550;
  margin-bottom: 0.375rem;
  color: var(--inv-ink-secondary);
}

.inv-auth-slot :deep(.input) {
  height: 2.6875rem;
  border-radius: 0.6875rem;
  font-size: 0.875rem;
  background-color: #f8f9fc;
  border: 1px solid rgba(15, 23, 42, 0.11);
  color: #090d16;
  box-shadow: inset 0 1px 1px rgba(15, 23, 42, 0.02);
  transition:
    background-color 0.16s ease,
    border-color 0.16s ease,
    box-shadow 0.16s ease;
}

.inv-auth-slot :deep(.input::placeholder) {
  color: #94a3b8;
}

.inv-auth-slot :deep(.input:focus) {
  background-color: #ffffff;
  border-color: #4338ca !important;
  box-shadow: 0 0 0 3.5px rgba(67, 56, 202, 0.11) !important;
}

.inv-auth-canvas--dark .inv-auth-slot :deep(.input) {
  background-color: rgba(255, 255, 255, 0.042);
  border-color: rgba(255, 255, 255, 0.1);
  color: #f4f6fb;
  box-shadow: inset 0 1px 1px rgba(0, 0, 0, 0.3);
}

.inv-auth-canvas--dark .inv-auth-slot :deep(.input::placeholder) {
  color: #647084;
}

.inv-auth-canvas--dark .inv-auth-slot :deep(.input:focus) {
  background-color: rgba(255, 255, 255, 0.065);
  border-color: #818cf8 !important;
  box-shadow: 0 0 0 3.5px rgba(99, 102, 241, 0.2) !important;
}

.inv-auth-slot :deep(.btn-primary) {
  height: 2.6875rem;
  border-radius: 0.6875rem;
  font-size: 0.875rem;
  font-weight: 600;
  letter-spacing: -0.01em;
  background-image: linear-gradient(180deg, #171c2b 0%, #090d16 100%) !important;
  background-color: #090d16 !important;
  color: #ffffff !important;
  border: 1px solid #090d16 !important;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.16),
    0 6px 16px -4px rgba(9, 13, 22, 0.26) !important;
  transition:
    transform 0.12s ease,
    opacity 0.16s ease,
    box-shadow 0.16s ease;
}

.inv-auth-slot :deep(.btn-primary:hover:not(:disabled)) {
  opacity: 0.93;
  transform: translateY(-0.5px);
}

.inv-auth-canvas--dark .inv-auth-slot :deep(.btn-primary) {
  background-image: linear-gradient(180deg, #ffffff 0%, #e7ebf5 100%) !important;
  background-color: #f8fafc !important;
  color: #090d16 !important;
  border-color: rgba(255, 255, 255, 0.92) !important;
  box-shadow:
    inset 0 1px 0 #ffffff,
    0 6px 20px -4px rgba(255, 255, 255, 0.16) !important;
}

.inv-auth-canvas--dark .inv-auth-slot :deep(.btn-primary svg) {
  color: #090d16 !important;
}

.inv-auth-slot :deep(.btn-secondary) {
  height: 2.5rem;
  border-radius: 0.6875rem;
  font-size: 0.8125rem;
  background-color: #ffffff;
  border: 1px solid rgba(15, 23, 42, 0.1);
  color: var(--inv-ink);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.02);
}

.inv-auth-slot :deep(.btn-secondary:hover:not(:disabled)) {
  background-color: #f8fafc;
  border-color: rgba(15, 23, 42, 0.16);
}

.inv-auth-canvas--dark .inv-auth-slot :deep(.btn-secondary) {
  background-color: rgba(255, 255, 255, 0.045);
  border-color: rgba(255, 255, 255, 0.1);
  color: #e2e8f0;
  box-shadow: none;
}

.inv-auth-canvas--dark .inv-auth-slot :deep(.btn-secondary:hover:not(:disabled)) {
  background-color: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.16);
}

.inv-auth-canvas--dark .inv-auth-slot :deep(.h-px) {
  background-color: rgba(255, 255, 255, 0.08) !important;
}

.inv-auth-slot :deep([class~='text-primary-600']),
.inv-auth-slot :deep([class~='text-primary-500']),
.inv-auth-card-footer :deep([class~='text-primary-600']) {
  color: var(--inv-accent) !important;
}

.inv-auth-footer {
  position: relative;
  z-index: 10;
  display: flex;
  justify-content: center;
  padding: 0.75rem 1.5rem 1.375rem;
}

.inv-auth-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.75rem;
  color: var(--inv-muted);
}

.inv-auth-status-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background-color: #10b981;
  box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.14);
}

.inv-auth-sep {
  opacity: 0.45;
}
</style>
