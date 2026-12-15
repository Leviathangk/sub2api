<template>
  <div class="mhome-root" :class="{ dark: isDark }">
    <main class="relative min-h-screen overflow-x-hidden noise-overlay">
      <HomeHeader
        :dark="isDark"
        :auth-target="authTarget"
        :auth-label="authLabel"
        :brand-name="brandName"
        @toggle-theme="toggleTheme"
      />

      <HomeHero :dark="isDark" :auth-target="authTarget" :auth-label="authLabel" />
      <HomeFeatures />
      <HomeSteps />
      <HomeNetwork />
      <HomeStats />
      <HomeModels />
      <HomeSecurity />
      <HomeCta :dark="isDark" :auth-target="authTarget" :auth-label="authLabel" />
      <HomeFooter
        :auth-target="authTarget"
        :auth-label="authLabel"
        :brand-name="brandName"
        :contact-info="contactInfo"
      />
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useAppStore, useAuthStore } from '@/stores'
import HomeHeader from './components/HomeHeader.vue'
import HomeHero from './components/HomeHero.vue'
import HomeFeatures from './components/HomeFeatures.vue'
import HomeSteps from './components/HomeSteps.vue'
import HomeNetwork from './components/HomeNetwork.vue'
import HomeStats from './components/HomeStats.vue'
import HomeModels from './components/HomeModels.vue'
import HomeSecurity from './components/HomeSecurity.vue'
import HomeCta from './components/HomeCta.vue'
import HomeFooter from './components/HomeFooter.vue'
import { BRAND_NAME } from './lib/content'
import './styles/home-plaza.css'
import './styles/home-overrides.css'

const authStore = useAuthStore()
const appStore = useAppStore()

const isDark = ref(document.documentElement.classList.contains('dark'))

const brandName = computed(
  () => appStore.cachedPublicSettings?.site_name || appStore.siteName || BRAND_NAME
)
const contactInfo = computed(() => appStore.cachedPublicSettings?.contact_info || appStore.contactInfo || '')
const isAuthenticated = computed(() => authStore.isAuthenticated)
const dashboardPath = computed(() => (authStore.isAdmin ? '/admin/dashboard' : '/dashboard'))
const authTarget = computed(() => (isAuthenticated.value ? dashboardPath.value : '/login'))
const authLabel = computed(() => (isAuthenticated.value ? '进入控制台' : '登录接入'))

function initTheme() {
  const savedTheme = localStorage.getItem('theme')
  isDark.value =
    savedTheme === 'dark' ||
    (!savedTheme && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', isDark.value)
}

function toggleTheme() {
  isDark.value = !isDark.value
  document.documentElement.classList.toggle('dark', isDark.value)
  localStorage.setItem('theme', isDark.value ? 'dark' : 'light')
}

onMounted(() => {
  initTheme()
  authStore.checkAuth()
  if (!appStore.publicSettingsLoaded) {
    appStore.fetchPublicSettings()
  }
})
</script>
