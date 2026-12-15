<template>
  <section class="relative min-h-screen flex flex-col justify-center overflow-hidden">
    <div
      class="absolute right-0 top-1/2 -translate-y-1/2 w-[600px] h-[600px] lg:w-[800px] lg:h-[800px] opacity-40 pointer-events-none"
    >
      <HomeOrbitCanvas :dark="dark" variant="hero" />
    </div>

    <div class="absolute inset-0 overflow-hidden pointer-events-none opacity-30" aria-hidden="true">
      <div
        v-for="line in horizontalLines"
        :key="`h-${line}`"
        class="absolute h-px bg-foreground/10"
        :style="{ top: `${line}%`, left: '0px', right: '0px' }"
      />
      <div
        v-for="line in verticalLines"
        :key="`v-${line}`"
        class="absolute w-px bg-foreground/10"
        :style="{ left: `${line}%`, top: '0px', bottom: '0px' }"
      />
    </div>

    <div class="relative z-10 max-w-[1400px] mx-auto px-6 lg:px-12 py-32 lg:py-40 w-full">
      <div class="mb-8">
        <span class="inline-flex items-center gap-3 text-sm font-mono text-muted-foreground">
          <span class="w-8 h-px bg-foreground/30" />
          {{ BRAND_SUBTITLE }}
        </span>
      </div>

      <div class="mb-12">
        <h1 class="text-[clamp(3rem,12vw,10rem)] font-display leading-[1.08] tracking-tight">
          <span class="block">让调用大模型</span>
          <span class="block">
            更{{ ' ' }}
            <span class="relative inline-block">
              <span class="inline-flex">
                <span class="hm-char" :style="{ animationDelay: '0ms' }">便</span>
                <span class="hm-char" :style="{ animationDelay: '70ms' }">宜</span>
              </span>
              <span class="absolute -bottom-2 left-0 right-0 h-3 bg-foreground/10" />
            </span>
          </span>
        </h1>
      </div>

      <div class="grid lg:grid-cols-2 gap-12 lg:gap-24 items-end">
        <p class="text-xl lg:text-2xl text-muted-foreground leading-relaxed max-w-xl">
          一个 API Key 接入 Codex Plus 账号池。0.3x 分组倍率、按量计费，兼容 OpenAI 接口，改个地址即可使用。
        </p>
        <div class="flex flex-col sm:flex-row items-start gap-4">
          <RouterLink
            :to="authTarget"
            class="inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-all px-8 h-14 text-base rounded-full group bg-foreground hover:bg-foreground/90 text-background"
          >
            {{ authLabel }}
            <svg
              class="w-4 h-4 ml-1 transition-transform group-hover:translate-x-1"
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
              <path d="M5 12h14" />
              <path d="m12 5 7 7-7 7" />
            </svg>
          </RouterLink>
          <RouterLink
            to="/model-plaza"
            class="inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-all border bg-background shadow-xs hover:text-accent-foreground dark:bg-input/30 dark:border-input dark:hover:bg-input/50 h-14 px-8 text-base rounded-full border-foreground/20 hover:bg-foreground/5"
          >
            查看模型广场
          </RouterLink>
        </div>
      </div>
    </div>

    <div class="absolute bottom-24 left-0 right-0 hm-marquee">
      <div class="flex gap-16 marquee whitespace-nowrap">
        <div v-for="copy in 2" :key="copy" class="flex gap-16">
          <div v-for="(stat, index) in tickerItems" :key="`${copy}-${stat.value}-${index}`" class="flex items-baseline gap-4">
            <span class="text-4xl lg:text-5xl font-display">{{ stat.value }}</span>
            <span class="text-sm text-muted-foreground">
              {{ stat.label }}
              <span class="block font-mono text-xs mt-1">{{ stat.note }}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import HomeOrbitCanvas from './HomeOrbitCanvas.vue'
import { BRAND_SUBTITLE, heroStats } from '../lib/content'

defineProps<{
  dark: boolean
  authTarget: string
  authLabel: string
}>()

const horizontalLines = Array.from({ length: 8 }, (_, i) => (i + 1) * 12.5)
const verticalLines = Array.from({ length: 12 }, (_, i) => Math.round((i + 1) * 8.333 * 100) / 100)
const tickerItems = computed(() => [...heroStats, ...heroStats])
</script>
