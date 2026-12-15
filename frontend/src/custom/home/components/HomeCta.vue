<template>
  <section class="relative py-24 lg:py-32 overflow-hidden">
    <div class="max-w-[1400px] mx-auto px-6 lg:px-12">
      <div class="relative border border-foreground hm-lift">
        <div
          class="absolute inset-0 opacity-10 pointer-events-none"
          style="background: radial-gradient(600px at 0% 0%, color-mix(in oklab, var(--foreground) 15%, transparent), transparent 40%)"
          aria-hidden="true"
        />
        <div class="relative z-10 px-8 lg:px-16 py-16 lg:py-24">
          <div class="flex flex-col lg:flex-row items-center justify-between gap-12">
            <div class="flex-1">
              <h2 class="text-4xl lg:text-7xl font-display tracking-tight mb-8 leading-[0.95]">
                {{ ctaContent.titleLine1 }}
                <br />
                {{ ctaContent.titleLine2 }}
              </h2>
              <p class="text-xl text-muted-foreground mb-12 leading-relaxed max-w-xl">
                {{ ctaContent.description }}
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
                  class="inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-all border h-14 px-8 text-base rounded-full border-foreground/20 hover:bg-foreground/5 bg-background text-foreground"
                >
                  {{ ctaContent.secondaryLabel }}
                </RouterLink>
              </div>
              <p class="text-sm text-muted-foreground mt-8 font-mono">{{ ctaContent.footnote }}</p>
            </div>
            <div class="hidden lg:flex items-center justify-center w-[500px] h-[500px] -mr-16 shrink-0">
              <HomeOrbitCanvas :dark="dark" variant="cta" />
            </div>
          </div>
        </div>
        <div class="absolute top-0 right-0 w-32 h-32 border-b border-l border-foreground/10" aria-hidden="true" />
        <div class="absolute bottom-0 left-0 w-32 h-32 border-t border-r border-foreground/10" aria-hidden="true" />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import HomeOrbitCanvas from './HomeOrbitCanvas.vue'
import { ctaContent } from '../lib/content'

defineProps<{
  dark: boolean
  authTarget: string
  authLabel: string
}>()
</script>
