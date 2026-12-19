<template>
  <header class="mb-3 flex items-center justify-between gap-3 border-b py-4" style="border-color: var(--inv-border)">
    <RouterLink class="flex items-center gap-2" to="/">
      <InvergeLogoMark :size="30" />
      <span class="font-semibold tracking-tight">{{ INVERGE_BRAND.namePrefix }}</span>
      <span class="inv-cockpit-desc hidden sm:block">{{ INVERGE_BRAND.nameZh }}</span>
    </RouterLink>
    <nav class="flex items-center gap-3">
      <div class="mplaza-root"><PlazaThemeMenu v-model:theme="theme" /></div>
      <RouterLink
        class="inv-btn-primary" :title="userEmail"
        :to="isLoggedIn ? dashboardPath : { path: '/login', query: { redirect: '/model-plaza' } }"
      >{{ isLoggedIn ? '返回控制台' : '登录' }}</RouterLink>
    </nav>
  </header>
</template>

<script setup lang="ts">
import { INVERGE_BRAND } from '@/custom/shared/brand'
import InvergeLogoMark from '@/custom/shared/InvergeLogoMark.vue'
import type { PlazaTheme } from '../lib/types'
import PlazaThemeMenu from './PlazaThemeMenu.vue'
defineProps<{ isLoggedIn: boolean; userEmail?: string; dashboardPath: string }>()
const theme = defineModel<PlazaTheme>('theme', { required: true })
</script>
