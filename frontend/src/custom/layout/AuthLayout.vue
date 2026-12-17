<template>
  <div class="inv-auth-shell">
    <!-- 左侧桌面端建筑感品牌叙事舱 -->
    <aside class="inv-auth-aside hidden lg:flex">
      <div class="inv-auth-aside-glow" aria-hidden="true"></div>
      <div class="inv-auth-aside-grid" aria-hidden="true"></div>

      <div class="relative z-10 flex items-center justify-between">
        <router-link to="/home" class="inline-flex items-center gap-3 group">
          <InvergeLogo :size="28" :show-wordmark="false" />
          <div class="flex items-baseline gap-1.5">
            <span class="text-lg font-semibold tracking-tight text-white">Inverge</span>
            <span class="text-lg font-bold tracking-tight text-indigo-400">AI</span>
            <span class="ml-1.5 text-xs text-slate-400">转反智能</span>
          </div>
        </router-link>
      </div>

      <div class="relative z-10 my-auto max-w-md py-12">
        <div class="inline-flex items-center gap-2 text-[11px] font-mono tracking-[0.16em] uppercase text-indigo-300/90">
          <span class="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400"></span>
          <span>ENTERPRISE COMPUTE GATEWAY</span>
        </div>
        <h1 class="mt-4 text-3xl xl:text-[2.15rem] font-semibold tracking-[-0.03em] leading-[1.22] text-white">
          高可用 GPT 与 Codex<br />算力调度基础设施
        </h1>
        <p class="mt-4 text-sm leading-relaxed text-slate-400">
          官方多账号池智能负载均衡、独立静态住宅代理隔离、毫秒级无感故障切换，面向研发团队提供透明可审计的按量算力服务。
        </p>

        <div class="mt-10 grid grid-cols-3 gap-6 border-t border-white/10 pt-7">
          <div>
            <div class="text-2xl font-semibold tracking-tight text-white tabular-nums">0.30x</div>
            <div class="mt-1 text-xs text-slate-400">透明分组倍率</div>
          </div>
          <div>
            <div class="text-2xl font-semibold tracking-tight text-white tabular-nums">95.1%</div>
            <div class="mt-1 text-xs text-slate-400">实测缓存命中</div>
          </div>
          <div>
            <div class="text-2xl font-semibold tracking-tight text-white tabular-nums">99.9%</div>
            <div class="mt-1 text-xs text-slate-400">无感切号可用率</div>
          </div>
        </div>
      </div>

      <div class="relative z-10 flex items-center justify-between text-xs text-slate-500">
        <span>&copy; {{ currentYear }} {{ brandName }} · 转反智能</span>
        <span>OpenAI Responses &amp; Chat Compatible</span>
      </div>
    </aside>

    <!-- 右侧极简高留白登录主舞台 -->
    <main class="inv-auth-stage">
      <!-- 顶部轻量快捷栏 -->
      <header class="inv-auth-topbar">
        <router-link to="/home" class="lg:hidden inline-flex items-center">
          <InvergeLogo :size="24" subtitle="转反智能" />
        </router-link>
        <div class="hidden lg:block"></div>

        <nav class="flex items-center gap-5 text-xs" style="color: var(--inv-muted)">
          <router-link to="/home" class="hover:opacity-80 transition-opacity">首页</router-link>
          <router-link to="/model-plaza" class="hover:opacity-80 transition-opacity">模型广场</router-link>
          <router-link to="/key-usage" class="hover:opacity-80 transition-opacity">查额度</router-link>
          <button
            type="button"
            class="p-1.5 rounded-lg border transition-colors"
            style="border-color: var(--inv-border); color: var(--inv-ink-secondary)"
            :title="isDark ? '切换浅色模式' : '切换深色模式'"
            @click="toggleTheme"
          >
            <svg v-if="isDark" class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
            </svg>
            <svg v-else class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
              <path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />
            </svg>
          </button>
        </nav>
      </header>

      <!-- 居中认证卡片区 -->
      <div class="inv-auth-center">
        <div class="inv-auth-box">
          <div class="mb-7 flex flex-col items-center lg:items-start">
            <div class="mb-4 hidden lg:inline-flex items-center gap-2.5">
              <InvergeLogo :size="26" :show-wordmark="false" />
              <span class="text-xs font-mono uppercase tracking-[0.14em]" style="color: var(--inv-muted)">
                {{ brandName }} Console
              </span>
            </div>
            <p v-if="siteSubtitle" class="text-xs" style="color: var(--inv-faint)">
              {{ siteSubtitle }}
            </p>
          </div>

          <div class="inv-auth-slot">
            <slot />
          </div>

          <div v-if="$slots.footer" class="mt-6 pt-5 border-t text-center text-sm" style="border-color: var(--inv-hairline)">
            <slot name="footer" />
          </div>
        </div>
      </div>

      <footer class="lg:hidden py-4 text-center text-xs" style="color: var(--inv-faint)">
        &copy; {{ currentYear }} {{ brandName }} · 转反智能
      </footer>
    </main>
  </div>
</template>

<script setup lang="ts">
import '@/custom/shared/executive.css'
import { computed, onMounted, ref } from 'vue'
import { useAppStore } from '@/stores'
import InvergeLogo from '@/custom/shared/InvergeLogo.vue'
import { INVERGE_BRAND, resolveBrandDisplayName } from '@/custom/shared/brand'

const appStore = useAppStore()
const isDark = ref(document.documentElement.classList.contains('dark'))

const brandName = computed(() => resolveBrandDisplayName(appStore.siteName))
const siteSubtitle = computed(() => {
  const raw = appStore.cachedPublicSettings?.site_subtitle?.trim()
  if (!raw || raw.includes('Subscription to API')) return INVERGE_BRAND.tagline
  return raw
})

const currentYear = computed(() => new Date().getFullYear())

function toggleTheme() {
  isDark.value = !isDark.value
  document.documentElement.classList.toggle('dark', isDark.value)
  localStorage.setItem('theme', isDark.value ? 'dark' : 'light')
}

onMounted(() => {
  appStore.fetchPublicSettings()
})
</script>

<style scoped>
.inv-auth-shell {
  min-height: 100vh;
  display: grid;
  grid-template-columns: 1fr;
  background-color: var(--inv-stage-bg);
  color: var(--inv-ink);
  font-family: var(--inv-font-sans);
}

@media (min-width: 1024px) {
  .inv-auth-shell {
    grid-template-columns: minmax(420px, 46%) 1fr;
  }
}

.inv-auth-aside {
  position: relative;
  flex-direction: column;
  justify-content: space-between;
  padding: 2.5rem 3.25rem;
  background-color: #090b11;
  overflow: hidden;
  border-right: 1px solid rgba(255, 255, 255, 0.06);
}

.inv-auth-aside-glow {
  pointer-events: none;
  position: absolute;
  inset: 0;
  background:
    radial-gradient(640px 420px at 18% 16%, rgba(79, 70, 229, 0.24), transparent 70%),
    radial-gradient(520px 380px at 85% 88%, rgba(67, 56, 202, 0.18), transparent 72%);
}

.inv-auth-aside-grid {
  pointer-events: none;
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(255, 255, 255, 0.03) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 255, 255, 0.03) 1px, transparent 1px);
  background-size: 56px 56px;
  mask-image: radial-gradient(ellipse at center, black 35%, transparent 85%);
}

.inv-auth-stage {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  background-color: var(--inv-stage-bg);
}

.inv-auth-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1.5rem 2rem;
}

.inv-auth-center {
  flex: 1 1 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.5rem 1.75rem 3rem;
}

.inv-auth-box {
  width: 100%;
  max-width: 400px;
}

/* 覆写上游 LoginView 内部的青色按钮、输入框焦点与标题层级 */
.inv-auth-slot :deep(h2) {
  text-align: left;
  font-size: 1.625rem;
  font-weight: 620;
  letter-spacing: -0.025em;
  color: var(--inv-ink);
}

.inv-auth-slot :deep(.text-center) {
  text-align: left;
}

.inv-auth-slot :deep(.btn-primary) {
  background-image: none !important;
  background-color: var(--inv-ink) !important;
  color: var(--inv-stage-bg) !important;
  border-color: transparent !important;
  border-radius: 0.65rem;
  height: 2.75rem;
  font-weight: 560;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08) !important;
}

.inv-auth-slot :deep(.btn-primary:hover:not(:disabled)) {
  opacity: 0.88;
}

.inv-auth-slot :deep(.input) {
  background-color: var(--inv-stage-bg);
  border-color: var(--inv-border-strong);
  color: var(--inv-ink);
  border-radius: 0.65rem;
  height: 2.75rem;
}

.inv-auth-slot :deep(.input:focus) {
  border-color: var(--inv-accent) !important;
  box-shadow: 0 0 0 3px var(--inv-accent-soft) !important;
}

.inv-auth-slot :deep([class~='text-primary-600']),
.inv-auth-slot :deep([class~='text-primary-500']) {
  color: var(--inv-accent) !important;
}
</style>
