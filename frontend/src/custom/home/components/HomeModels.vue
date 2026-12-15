<template>
  <section id="models" class="relative py-24 lg:py-32 overflow-hidden">
    <div class="max-w-[1400px] mx-auto px-6 lg:px-12">
      <div class="text-center max-w-3xl mx-auto mb-16 lg:mb-20">
        <span class="inline-flex items-center gap-3 text-sm font-mono text-muted-foreground mb-6">
          <span class="w-8 h-px bg-foreground/30" />
          {{ modelsHeading.eyebrow }}
          <span class="w-8 h-px bg-foreground/30" />
        </span>
        <h2 class="text-4xl lg:text-6xl font-display tracking-tight mb-6">
          {{ modelsHeading.titleLine1 }}
          <br />
          {{ modelsHeading.titleLine2 }}
        </h2>
        <p class="text-xl text-muted-foreground mb-8">
          {{ modelsHeading.description }}
        </p>
        <RouterLink
          to="/model-plaza"
          class="inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium transition-all h-10 px-6 bg-foreground hover:bg-foreground/90 text-background rounded-full group"
        >
          查看完整模型与价格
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
      </div>
    </div>

    <div class="w-full mb-6 hm-marquee">
      <div class="flex gap-6 marquee">
        <div v-for="copy in 2" :key="`forward-${copy}`" class="flex gap-6 shrink-0">
          <div
            v-for="model in homeModels"
            :key="`forward-${copy}-${model.name}`"
            class="shrink-0 px-8 py-6 border border-foreground/10 hover:border-foreground/30 hover:bg-foreground/[0.02] transition-all duration-300 group hm-lift"
          >
            <div class="text-lg font-mono font-medium group-hover:translate-x-1 transition-transform">
              {{ model.name }}
            </div>
            <div class="text-sm text-muted-foreground">{{ model.tag }}</div>
          </div>
        </div>
      </div>
    </div>

    <div class="w-full hm-marquee">
      <div class="flex gap-6 marquee-reverse">
        <div v-for="copy in 2" :key="`reverse-${copy}`" class="flex gap-6 shrink-0">
          <div
            v-for="model in reversedModels"
            :key="`reverse-${copy}-${model.name}`"
            class="shrink-0 px-8 py-6 border border-foreground/10 hover:border-foreground/30 hover:bg-foreground/[0.02] transition-all duration-300 group hm-lift"
          >
            <div class="text-lg font-mono font-medium group-hover:translate-x-1 transition-transform">
              {{ model.name }}
            </div>
            <div class="text-sm text-muted-foreground">{{ model.tag }}</div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { homeModels, modelsHeading } from '../lib/content'

const reversedModels = [...homeModels].reverse()
</script>
