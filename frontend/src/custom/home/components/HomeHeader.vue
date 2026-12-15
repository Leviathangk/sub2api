<template>
  <header class="fixed z-50 transition-all duration-500 top-0 left-0 right-0" :class="{ 'hm-nav-scrolled': scrolled }">
    <nav class="mx-auto transition-all duration-500 max-w-[1400px]">
      <div
        class="flex items-center justify-between transition-all duration-500 px-6 lg:px-8"
        :class="scrolled ? 'h-16' : 'h-20'"
      >
        <RouterLink to="/home" class="flex items-center gap-2.5 group" aria-label="返回首页">
          <img :src="logoUrl" alt="ZhuanFan API" class="hm-logo" />
          <span class="font-display tracking-tight transition-all duration-500 text-2xl">
            {{ brandName }}
          </span>
        </RouterLink>

        <div class="hidden md:flex items-center gap-12">
          <template v-for="item in homeNavItems" :key="item.label">
            <RouterLink
              v-if="item.route"
              :to="item.route"
              class="text-sm text-foreground/70 hover:text-foreground transition-colors duration-300 relative group"
            >
              {{ item.label }}
              <span class="absolute -bottom-1 left-0 w-0 h-px bg-foreground transition-all duration-300 group-hover:w-full" />
            </RouterLink>
            <a
              v-else
              :href="item.href"
              class="text-sm text-foreground/70 hover:text-foreground transition-colors duration-300 relative group"
            >
              {{ item.label }}
              <span class="absolute -bottom-1 left-0 w-0 h-px bg-foreground transition-all duration-300 group-hover:w-full" />
            </a>
          </template>
        </div>

        <div class="hidden md:flex items-center gap-4">
          <button
            type="button"
            class="inline-flex items-center justify-center rounded-full border border-foreground/15 text-foreground/70 hover:text-foreground hover:border-foreground/30 transition-all duration-500 h-9 w-9"
            :aria-label="dark ? '切换到浅色模式' : '切换深色模式'"
            :title="dark ? '切换到浅色模式' : '切换深色模式'"
            @click="emit('toggle-theme')"
          >
            <svg
              v-if="!dark"
              class="w-4 h-4"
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
              <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
            </svg>
            <svg
              v-else
              class="w-4 h-4"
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
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2" />
              <path d="M12 20v2" />
              <path d="m4.93 4.93 1.41 1.41" />
              <path d="m17.66 17.66 1.41 1.41" />
              <path d="M2 12h2" />
              <path d="M20 12h2" />
              <path d="m6.34 17.66-1.41 1.41" />
              <path d="m19.07 4.93-1.41 1.41" />
            </svg>
          </button>
          <RouterLink
            :to="authTarget"
            class="inline-flex items-center justify-center whitespace-nowrap text-sm font-medium bg-foreground hover:bg-foreground/90 text-background rounded-full transition-all duration-500 px-6 h-8"
          >
            {{ authLabel }}
          </RouterLink>
        </div>

        <div class="md:hidden flex items-center gap-2">
          <button
            type="button"
            class="inline-flex items-center justify-center rounded-full border border-foreground/15 text-foreground/70 hover:text-foreground hover:border-foreground/30 transition-colors h-9 w-9"
            :aria-label="dark ? '切换到浅色模式' : '切换深色模式'"
            @click="emit('toggle-theme')"
          >
            <svg
              v-if="!dark"
              class="w-4 h-4"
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
              <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
            </svg>
            <svg
              v-else
              class="w-4 h-4"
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
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2" />
              <path d="M12 20v2" />
              <path d="m4.93 4.93 1.41 1.41" />
              <path d="m17.66 17.66 1.41 1.41" />
              <path d="M2 12h2" />
              <path d="M20 12h2" />
              <path d="m6.34 17.66-1.41 1.41" />
              <path d="m19.07 4.93-1.41 1.41" />
            </svg>
          </button>
          <button
            type="button"
            class="p-2"
            :aria-label="mobileOpen ? '关闭菜单' : '打开菜单'"
            :aria-expanded="mobileOpen"
            @click="mobileOpen = !mobileOpen"
          >
            <svg
              v-if="!mobileOpen"
              class="w-6 h-6"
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
              <line x1="4" x2="20" y1="12" y2="12" />
              <line x1="4" x2="20" y1="6" y2="6" />
              <line x1="4" x2="20" y1="18" y2="18" />
            </svg>
            <svg
              v-else
              class="w-6 h-6"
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
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>
      </div>
    </nav>

    <Transition name="hm-menu">
      <div v-if="mobileOpen" class="md:hidden fixed inset-0 bg-background z-40 hm-mobile-panel" style="top: 0">
        <div class="flex flex-col h-full px-8 pt-28 pb-8 hm-mobile-open">
          <div class="flex-1 flex flex-col justify-center gap-8">
            <template v-for="(item, index) in homeNavItems" :key="item.label">
              <RouterLink
                v-if="item.route"
                :to="item.route"
                class="hm-mobile-link text-5xl font-display text-foreground hover:text-muted-foreground transition-all duration-500"
                :style="{ transitionDelay: `${index * 60}ms` }"
                @click="mobileOpen = false"
              >
                {{ item.label }}
              </RouterLink>
              <a
                v-else
                :href="item.href"
                class="hm-mobile-link text-5xl font-display text-foreground hover:text-muted-foreground transition-all duration-500"
                :style="{ transitionDelay: `${index * 60}ms` }"
                @click="mobileOpen = false"
              >
                {{ item.label }}
              </a>
            </template>
          </div>
          <div
            class="hm-mobile-link flex gap-4 pt-8 border-t border-foreground/10"
            :style="{ transitionDelay: `${homeNavItems.length * 60}ms` }"
          >
            <RouterLink
              :to="authTarget"
              class="inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium flex-1 bg-foreground text-background rounded-full h-14 text-base"
              @click="mobileOpen = false"
            >
              {{ authLabel }}
            </RouterLink>
          </div>
        </div>
      </div>
    </Transition>
  </header>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import logoUrl from '../assets/zhuanfan-zf-graffiti.png'
import { BRAND_NAME, homeNavItems } from '../lib/content'

const props = defineProps<{
  dark: boolean
  authTarget: string
  authLabel: string
  brandName?: string
}>()

const emit = defineEmits<{
  (e: 'toggle-theme'): void
}>()

const brandName = computed(() => props.brandName || BRAND_NAME)
const scrolled = ref(false)
const mobileOpen = ref(false)

const syncScrolled = () => {
  scrolled.value = window.scrollY > 12
}

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') mobileOpen.value = false
}

onMounted(() => {
  syncScrolled()
  window.addEventListener('scroll', syncScrolled, { passive: true })
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', syncScrolled)
  window.removeEventListener('keydown', onKeydown)
})
</script>
