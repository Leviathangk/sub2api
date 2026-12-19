<template>
  <div
    class="inv-exec-page relative flex min-h-screen items-center justify-center px-4"
    style="background: var(--inv-canvas); color: var(--inv-ink)"
  >
    <div
      class="inv-bento-card w-full max-w-md p-8 text-center"
      style="background: var(--inv-surface)"
    >
      <div class="mx-auto mb-5 flex items-center justify-center">
        <InvergeLogoMark :size="40" />
      </div>

      <p
        class="mb-1 text-xs font-semibold tracking-widest uppercase"
        style="color: var(--inv-accent); font-family: var(--inv-font-mono)"
      >
        HTTP 404
      </p>
      <h1 class="mb-2 text-xl font-semibold" style="color: var(--inv-ink)">
        页面路径不存在或已迁移
      </h1>
      <p class="mb-6 text-xs leading-relaxed" style="color: var(--inv-muted)">
        当前访问的地址
        <code
          class="rounded px-1.5 py-0.5 text-[11px]"
          style="background: var(--inv-surface-2); font-family: var(--inv-font-mono); color: var(--inv-ink)"
        >{{ route.fullPath }}</code>
        未匹配到有效页面。若来自飞书旧文档链接，请前往新版控制台入口。
      </p>

      <div class="flex flex-col justify-center gap-2.5 sm:flex-row">
        <button type="button" class="btn btn-secondary text-xs" @click="goBack">
          返回上一页
        </button>
        <router-link :to="homeTarget" class="btn btn-primary text-xs">
          进入控制台
        </router-link>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeMount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import InvergeLogoMark from '@/custom/shared/InvergeLogoMark.vue'
import '@/custom/shared/executive.css'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const homeTarget = computed(() => (authStore.isAdmin ? '/admin/dashboard' : '/dashboard'))

function resolveLegacyRedirect(pathname: string): string | null {
  const clean = pathname.replace(/\/+$/, '') || '/'
  // 兼容旧版 New-API / 飞书历史书签路径
  if (clean === '/dashboard/overview' || clean.startsWith('/dashboard/')) {
    return homeTarget.value
  }
  if (clean === '/console/token' || clean === '/token') {
    return '/keys'
  }
  if (clean === '/console/log' || clean === '/log') {
    return '/usage'
  }
  if (clean === '/console/topup' || clean === '/topup') {
    return '/redeem'
  }
  if (clean === '/console' || clean.startsWith('/console/') || clean === '/panel') {
    return homeTarget.value
  }
  if (clean === '/admin/cost') {
    return '/admin/cost-analytics'
  }
  if (clean === '/admin/pool') {
    return '/admin/pool-analytics'
  }
  return null
}

onBeforeMount(() => {
  const target = resolveLegacyRedirect(route.path)
  if (target) {
    void router.replace(target)
  }
})

function goBack(): void {
  if (window.history.length > 1) {
    router.back()
  } else {
    void router.replace(homeTarget.value)
  }
}
</script>
