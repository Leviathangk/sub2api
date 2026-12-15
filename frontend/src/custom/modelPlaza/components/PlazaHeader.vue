<template>
  <header class="pointer-events-none fixed inset-x-0 top-0 z-50">
    <div
      :class="
        cn(
          'pointer-events-auto mx-auto transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]',
          scrolled ? 'max-w-[52rem] px-3 pt-3' : 'max-w-7xl px-4 pt-0 md:px-6'
        )
      "
    >
      <nav
        :class="
          cn(
            'flex items-center justify-between gap-2 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]',
            scrolled
              ? 'bg-background/60 ring-border/50 h-12 rounded-2xl pr-1.5 pl-4 shadow-[0_2px_16px_-6px_rgba(0,0,0,0.08),0_0_0_0.02] ring-[0.5px] backdrop-blur-2xl dark:shadow-[0_2px_16px_-6px_rgba(0,0,0,0.4)]'
              : 'h-16 px-2'
          )
        "
      >
        <div class="@container/system-brand flex min-w-0 flex-1 items-center gap-1 lg:min-w-36">
          <RouterLink to="/" class="group flex min-w-0 items-center gap-2.5">
            <div
              class="bg-primary text-primary-foreground flex size-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold transition-all duration-300 group-hover:scale-105"
            >
              {{ logoLetter }}
            </div>
            <span
              class="max-w-48 truncate text-sm font-semibold tracking-tight"
              :title="siteName"
            >
              {{ siteName }}
            </span>
          </RouterLink>
        </div>

        <div class="hidden min-w-0 items-center gap-0.5 lg:flex">
          <RouterLink
            to="/"
            class="text-muted-foreground hover:text-foreground min-w-0 truncate rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-200"
          >
            首页
          </RouterLink>
          <RouterLink
            to="/model-plaza"
            class="text-foreground min-w-0 truncate rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-200"
          >
            模型广场
          </RouterLink>

          <div class="bg-border/40 mx-2 h-4 w-px" />
          <PlazaThemeMenu :theme="theme" @update:theme="emit('update:theme', $event)" />
          <div class="bg-border/40 mx-1 h-4 w-px" />
          <RouterLink
            :to="primaryTarget"
            :title="isLoggedIn && userEmail ? userEmail : undefined"
            class="bg-primary text-primary-foreground hover:bg-primary/80 inline-flex h-8 items-center rounded-lg px-3.5 text-xs font-medium transition-colors"
          >
            {{ isLoggedIn ? (userEmail ? userEmail.split('@')[0] : '控制台') : '登录' }}
          </RouterLink>
        </div>

        <div class="flex shrink-0 items-center gap-2 lg:hidden">
          <PlazaThemeMenu :theme="theme" @update:theme="emit('update:theme', $event)" />
          <button
            type="button"
            :class="MOBILE_MENU_BUTTON"
            aria-label="切换导航菜单"
            @click="mobileOpen = !mobileOpen"
          >
            <div class="relative size-4">
              <span
                :class="
                  cn(
                    'absolute inset-x-0 block h-[1.5px] origin-center rounded-full bg-current transition-all duration-300',
                    mobileOpen ? 'top-[7px] rotate-45' : 'top-[3px]'
                  )
                "
              />
              <span
                :class="
                  cn(
                    'absolute inset-x-0 top-[7px] block h-[1.5px] rounded-full bg-current transition-all duration-300',
                    mobileOpen ? 'scale-x-0 opacity-0' : 'opacity-100'
                  )
                "
              />
              <span
                :class="
                  cn(
                    'absolute inset-x-0 block h-[1.5px] origin-center rounded-full bg-current transition-all duration-300',
                    mobileOpen ? 'top-[7px] -rotate-45' : 'top-[11px]'
                  )
                "
              />
            </div>
          </button>
        </div>
      </nav>
    </div>
  </header>

  <div
    :class="
      cn(
        'bg-background/98 fixed inset-0 z-40 backdrop-blur-2xl transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] lg:pointer-events-none lg:hidden',
        mobileOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
      )
    "
  >
    <div class="flex h-full flex-col justify-between px-8 pt-20 pb-10">
      <nav class="flex flex-col gap-1">
        <RouterLink
          to="/"
          :class="
            cn(
              'flex items-center gap-3 py-3 text-base font-medium tracking-tight transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]',
              mobileOpen ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0',
              'text-muted-foreground'
            )
          "
          @click="mobileOpen = false"
        >
          首页
        </RouterLink>
        <RouterLink
          to="/model-plaza"
          :class="
            cn(
              'flex items-center gap-3 py-3 text-base font-medium tracking-tight transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]',
              mobileOpen ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0',
              'text-foreground'
            )
          "
          @click="mobileOpen = false"
        >
          模型广场
        </RouterLink>
      </nav>
      <RouterLink
        :to="primaryTarget"
        class="bg-foreground text-background inline-flex h-10 items-center justify-center rounded-lg text-sm font-medium transition-opacity hover:opacity-90 active:opacity-80"
        @click="mobileOpen = false"
      >
        {{ isLoggedIn ? '返回控制台' : '登录' }}
      </RouterLink>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { cn } from '../lib/cn'
import type { PlazaTheme } from '../lib/types'
import PlazaThemeMenu from './PlazaThemeMenu.vue'

const props = defineProps<{
  siteName: string
  isLoggedIn: boolean
  userEmail?: string
  theme: PlazaTheme
  dashboardPath: string
}>()

const emit = defineEmits<{
  (e: 'update:theme', value: PlazaTheme): void
}>()

const route = useRoute()
const scrolled = ref(false)
const mobileOpen = ref(false)

const MOBILE_MENU_BUTTON =
  "group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 hover:bg-muted hover:text-foreground dark:hover:bg-muted/50 size-9"

const logoLetter = computed(() => String(props.siteName || 'Z').charAt(0).toUpperCase())
const primaryTarget = computed(() => {
  if (props.isLoggedIn) return props.dashboardPath
  return { path: '/login', query: { redirect: route.fullPath } }
})

function onScroll() {
  scrolled.value = window.scrollY > 20
}

watch(mobileOpen, (open) => {
  document.body.style.overflow = open ? 'hidden' : ''
})

onMounted(() => {
  onScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  document.body.style.overflow = ''
})
</script>
