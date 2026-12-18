<template>
  <div class="inv-auth-canvas" :class="{ 'inv-auth-canvas--dark': isDark }">
    <!-- 美术馆级暖石/曜石环境光与 60° 彭罗斯几何坐标暗纹 -->
    <div class="inv-auth-ambient" aria-hidden="true"></div>
    <svg
      class="inv-auth-optics"
      viewBox="0 0 1200 800"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <circle cx="600" cy="400" r="250" stroke="currentColor" stroke-width="1" />
      <circle
        cx="600"
        cy="400"
        r="380"
        stroke="currentColor"
        stroke-width="1"
        stroke-dasharray="2 7"
      />
      <!-- 呼应彭罗斯折环的 60° 等轴几何辅助线 -->
      <line x1="160" y1="400" x2="1040" y2="400" stroke="currentColor" stroke-width="1" />
      <line x1="380" y1="19" x2="820" y2="781" stroke="currentColor" stroke-width="1" />
      <line x1="820" y1="19" x2="380" y2="781" stroke="currentColor" stroke-width="1" />
    </svg>

    <!-- 顶部极简悬浮栏 -->
    <header class="inv-auth-header">
      <router-link to="/login" class="inline-flex items-center transition-opacity hover:opacity-80">
        <InvergeLogo :size="24" subtitle="转反智能" />
      </router-link>

      <nav class="flex items-center gap-2">
        <router-link to="/key-usage" class="inv-auth-pill-link">
          <span>Key 额度查询</span>
          <span class="opacity-50">↗</span>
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
            stroke-width="1.7"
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
            stroke-width="1.7"
          >
            <path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />
          </svg>
        </button>
      </nav>
    </header>

    <!-- 居中精工认证主舱 -->
    <main class="inv-auth-main">
      <div class="inv-auth-bezel">
        <div class="inv-auth-card">
          <!-- 无外框束缚的独立雕塑感彭罗斯折环图腾 -->
          <div class="inv-auth-crown">
            <InvergeLogo :size="38" :show-wordmark="false" />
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

    <!-- 底部安静网关身份栏 -->
    <footer class="inv-auth-footer">
      <div class="inv-auth-status-pill">
        <span class="inv-auth-status-dot"></span>
        <span>{{ siteSubtitle }}</span>
        <span class="inv-auth-sep">·</span>
        <span>多模型标准协议统一路由</span>
        <span class="inv-auth-sep hidden sm:inline">·</span>
        <span class="hidden sm:inline">&copy; {{ currentYear }} Inverge</span>
      </div>
    </footer>
  </div>
</template>

<script setup lang="ts">
import '@/custom/shared/executive.css'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useAppStore } from '@/stores'
import InvergeLogo from '@/custom/shared/InvergeLogo.vue'
import { INVERGE_BRAND } from '@/custom/shared/brand'

const appStore = useAppStore()
const isDark = ref(document.documentElement.classList.contains('dark'))
let themeObserver: MutationObserver | null = null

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
  background-color: #f3f5f9;
  color: #090d16;
  font-family: var(--inv-font-sans);
  overflow: hidden;
}

.inv-auth-canvas--dark {
  background-color: #07090e;
  color: #f8fafc;
}

.inv-auth-ambient {
  pointer-events: none;
  position: absolute;
  inset: 0;
  background:
    radial-gradient(860px 380px at 50% -6%, rgba(37, 99, 235, 0.085), transparent 72%),
    radial-gradient(600px 340px at 50% 100%, rgba(15, 23, 42, 0.03), transparent 70%);
}

.inv-auth-canvas--dark .inv-auth-ambient {
  background:
    radial-gradient(860px 380px at 50% -8%, rgba(59, 130, 246, 0.14), transparent 72%),
    radial-gradient(560px 320px at 50% 105%, rgba(59, 130, 246, 0.05), transparent 72%);
}

.inv-auth-optics {
  pointer-events: none;
  position: absolute;
  left: 50%;
  top: 50%;
  width: 1140px;
  height: 760px;
  transform: translate(-50%, -50%);
  color: rgba(10, 10, 12, 0.055);
  mask-image: radial-gradient(circle at 50% 50%, black 26%, transparent 72%);
}

.inv-auth-canvas--dark .inv-auth-optics {
  color: rgba(255, 255, 255, 0.065);
}

.inv-auth-header {
  position: relative;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1.375rem 2.25rem;
}

.inv-auth-pill-link {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  height: 2rem;
  padding: 0 0.8rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 520;
  color: #3f3f46;
  background: rgba(255, 255, 255, 0.72);
  border: 1px solid rgba(10, 10, 12, 0.085);
  backdrop-filter: blur(10px);
  transition:
    background-color 0.15s ease,
    border-color 0.15s ease;
}

.inv-auth-pill-link:hover {
  background: #ffffff;
  border-color: rgba(10, 10, 12, 0.16);
}

.inv-auth-canvas--dark .inv-auth-pill-link {
  background: rgba(255, 255, 255, 0.045);
  border-color: rgba(255, 255, 255, 0.09);
  color: #d4d4d8;
}

.inv-auth-canvas--dark .inv-auth-pill-link:hover {
  background: rgba(255, 255, 255, 0.085);
  border-color: rgba(255, 255, 255, 0.18);
}

.inv-auth-theme-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  border-radius: 999px;
  color: #3f3f46;
  background: rgba(255, 255, 255, 0.72);
  border: 1px solid rgba(10, 10, 12, 0.085);
  backdrop-filter: blur(10px);
  transition:
    background-color 0.15s ease,
    border-color 0.15s ease;
}

.inv-auth-theme-btn:hover {
  background: #ffffff;
  border-color: rgba(10, 10, 12, 0.16);
}

.inv-auth-canvas--dark .inv-auth-theme-btn {
  background: rgba(255, 255, 255, 0.045);
  border-color: rgba(255, 255, 255, 0.09);
  color: #d4d4d8;
}

.inv-auth-canvas--dark .inv-auth-theme-btn:hover {
  background: rgba(255, 255, 255, 0.085);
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

/* 双层精工石质/曜石外框 */
.inv-auth-bezel {
  width: 100%;
  max-width: 408px;
  padding: 5px;
  border-radius: 22px;
  background: rgba(255, 255, 255, 0.58);
  border: 1px solid rgba(10, 10, 12, 0.075);
  box-shadow:
    0 24px 56px -20px rgba(10, 10, 12, 0.11),
    0 2px 6px rgba(10, 10, 12, 0.03);
  backdrop-filter: blur(16px);
}

.inv-auth-canvas--dark .inv-auth-bezel {
  background: rgba(255, 255, 255, 0.026);
  border-color: rgba(255, 255, 255, 0.075);
  box-shadow:
    0 32px 72px -20px rgba(0, 0, 0, 0.85),
    inset 0 1px 0 rgba(255, 255, 255, 0.04);
}

.inv-auth-card {
  border-radius: 17px;
  padding: 2.125rem 2rem 1.875rem;
  background: #ffffff;
  border: 1px solid rgba(15, 23, 42, 0.07);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.025);
}

.inv-auth-canvas--dark .inv-auth-card {
  background: linear-gradient(180deg, #111622 0%, #0c1018 100%);
  border-color: rgba(255, 255, 255, 0.085);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.065);
}

.inv-auth-crown {
  display: flex;
  justify-content: center;
  margin-bottom: 1.125rem;
}

.inv-auth-card-footer {
  margin-top: 1.375rem;
  padding-top: 1.125rem;
  border-top: 1px solid var(--inv-hairline);
  text-align: center;
  font-size: 0.8125rem;
}

/* 兼容其他上游 Auth 子页面（注册/找回密码/OAuth 回调）的单色质感统一样式 */
.inv-auth-slot :deep(h2) {
  text-align: center;
  font-size: 1.35rem;
  font-weight: 650;
  letter-spacing: -0.028em;
  line-height: 1.25;
  color: var(--inv-ink);
}

.inv-auth-slot :deep(h2 + p) {
  text-align: center;
  font-size: 0.8125rem;
  margin-top: 0.375rem;
  color: var(--inv-muted);
}

.inv-auth-slot :deep(.input-label) {
  display: block;
  font-size: 0.78125rem;
  font-weight: 540;
  margin-bottom: 0.375rem;
  color: var(--inv-ink-secondary);
}

.inv-auth-slot :deep(.input) {
  height: 2.625rem;
  border-radius: 0.625rem;
  font-size: 0.875rem;
  background-color: #ffffff;
  border: 1px solid rgba(10, 10, 12, 0.13);
  color: #0a0a0c;
  box-shadow: 0 1px 1px rgba(10, 10, 12, 0.02);
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}

.inv-auth-slot :deep(.input::placeholder) {
  color: #a1a1aa;
}

.inv-auth-slot :deep(.input:focus) {
  border-color: #1d4ed8 !important;
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.12) !important;
}

.inv-auth-canvas--dark .inv-auth-slot :deep(.input) {
  background-color: rgba(255, 255, 255, 0.04);
  border-color: rgba(255, 255, 255, 0.11);
  color: #f5f5f3;
  box-shadow: inset 0 1px 1px rgba(0, 0, 0, 0.3);
}

.inv-auth-canvas--dark .inv-auth-slot :deep(.input::placeholder) {
  color: #52525b;
}

.inv-auth-canvas--dark .inv-auth-slot :deep(.input:focus) {
  background-color: rgba(255, 255, 255, 0.06);
  border-color: #60a5fa !important;
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.18) !important;
}

.inv-auth-slot :deep(.btn-primary) {
  height: 2.625rem;
  border-radius: 0.625rem;
  font-size: 0.875rem;
  font-weight: 600;
  letter-spacing: -0.01em;
  background-image: none !important;
  background-color: #1d4ed8 !important;
  color: #ffffff !important;
  border: 1px solid #1d4ed8 !important;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.18),
    0 4px 14px -2px rgba(29, 78, 216, 0.28) !important;
  transition:
    filter 0.15s ease,
    transform 0.12s ease;
}

.inv-auth-slot :deep(.btn-primary:hover:not(:disabled)) {
  filter: brightness(1.07);
}

.inv-auth-canvas--dark .inv-auth-slot :deep(.btn-primary) {
  background-color: #2563eb !important;
  color: #ffffff !important;
  border-color: #3b82f6 !important;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.2),
    0 4px 16px -2px rgba(37, 99, 235, 0.38) !important;
}

.inv-auth-canvas--dark .inv-auth-slot :deep(.btn-primary svg) {
  color: #ffffff !important;
}

.inv-auth-slot :deep(.btn-secondary) {
  height: 2.5rem;
  border-radius: 0.625rem;
  font-size: 0.8125rem;
  background-color: #ffffff;
  border: 1px solid rgba(10, 10, 12, 0.11);
  color: #0a0a0c;
  box-shadow: 0 1px 2px rgba(10, 10, 12, 0.02);
}

.inv-auth-slot :deep(.btn-secondary:hover:not(:disabled)) {
  background-color: #f7f6f3;
  border-color: rgba(10, 10, 12, 0.18);
}

.inv-auth-canvas--dark .inv-auth-slot :deep(.btn-secondary) {
  background-color: rgba(255, 255, 255, 0.04);
  border-color: rgba(255, 255, 255, 0.1);
  color: #e4e4e7;
  box-shadow: none;
}

.inv-auth-canvas--dark .inv-auth-slot :deep(.btn-secondary:hover:not(:disabled)) {
  background-color: rgba(255, 255, 255, 0.075);
  border-color: rgba(255, 255, 255, 0.18);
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
  color: #71717a;
}

.inv-auth-canvas--dark .inv-auth-status-pill {
  color: #a1a1aa;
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
