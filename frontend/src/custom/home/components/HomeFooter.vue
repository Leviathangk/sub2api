<template>
  <footer class="relative border-t border-foreground/10">
    <div class="absolute inset-0 h-64 opacity-30 pointer-events-none overflow-hidden hm-footer-grid" aria-hidden="true" />
    <div class="relative z-10 max-w-[1400px] mx-auto px-6 lg:px-12">
      <div class="py-16 lg:py-24">
        <div class="max-w-md">
          <RouterLink to="/home" class="inline-flex items-center gap-2.5 mb-6">
            <img :src="logoUrl" alt="ZhuanFan API" class="hm-logo hm-logo-lg" />
            <span class="text-2xl font-display">{{ brandName }}</span>
          </RouterLink>
          <p class="text-muted-foreground leading-relaxed mb-8 max-w-xs">
            {{ BRAND_DESCRIPTION }}
          </p>
          <div class="flex flex-wrap gap-6">
            <RouterLink
              to="/model-plaza"
              class="text-sm text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1 group"
            >
              模型广场
              <svg
                class="w-3 h-3 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all"
                fill="none"
                height="24"
                stroke="currentColor"
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                viewBox="0 0 24 24"
                width="24"
                aria-hidden="true"
              >
                <path d="M7 7h10v10" />
                <path d="M7 17 17 7" />
              </svg>
            </RouterLink>
            <RouterLink
              :to="authTarget"
              class="text-sm text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1 group"
            >
              {{ authLabel }}
              <svg
                class="w-3 h-3 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all"
                fill="none"
                height="24"
                stroke="currentColor"
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                viewBox="0 0 24 24"
                width="24"
                aria-hidden="true"
              >
                <path d="M7 7h10v10" />
                <path d="M7 17 17 7" />
              </svg>
            </RouterLink>
            <a
              v-if="contactInfo"
              :href="contactLink"
              class="text-sm text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1 group"
              rel="noopener noreferrer"
            >
              {{ contactInfo }}
            </a>
          </div>
        </div>
      </div>

      <div class="py-8 border-t border-foreground/10 flex flex-col md:flex-row items-center justify-between gap-4">
        <p class="text-sm text-muted-foreground">
          © {{ year }} {{ brandName }}. 保留所有权利。
        </p>
        <div class="flex items-center gap-4 text-sm text-muted-foreground">
          <span class="flex items-center gap-2">
            <span class="w-2 h-2 rounded-full bg-green-500" />
            API 网关 · 安全接入
          </span>
        </div>
      </div>
    </div>
  </footer>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import logoUrl from '../assets/zhuanfan-zf-graffiti.png'
import { BRAND_DESCRIPTION, BRAND_NAME } from '../lib/content'

const props = withDefaults(
  defineProps<{
    authTarget: string
    authLabel: string
    brandName?: string
    contactInfo?: string
  }>(),
  { brandName: BRAND_NAME, contactInfo: '' }
)

const brandName = computed(() => props.brandName || BRAND_NAME)
const year = new Date().getFullYear()
const contactLink = computed(() => {
  const value = props.contactInfo.trim()
  if (!value) return '#'
  return /^https?:\/\//i.test(value) ? value : `mailto:${value}`
})
</script>
