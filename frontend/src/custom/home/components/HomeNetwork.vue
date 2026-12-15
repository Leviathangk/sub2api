<template>
  <section class="relative py-24 lg:py-32 overflow-hidden">
    <div class="max-w-[1400px] mx-auto px-6 lg:px-12">
      <div class="grid lg:grid-cols-2 gap-16 lg:gap-24 items-center">
        <div>
          <span class="inline-flex items-center gap-3 text-sm font-mono text-muted-foreground mb-6">
            <span class="w-8 h-px bg-foreground/30" />
            {{ statusHeading.eyebrow }}
          </span>
          <h2 class="text-4xl lg:text-6xl font-display tracking-tight mb-8">
            {{ statusHeading.title }}
            <br />
            {{ statusHeading.highlight }}
          </h2>
          <p class="text-xl text-muted-foreground leading-relaxed mb-12">
            {{ statusHeading.description }}
          </p>
          <div class="grid grid-cols-3 gap-8">
            <div v-for="metric in statusMetrics" :key="metric.label">
              <div class="text-4xl lg:text-5xl font-display mb-2">{{ metric.value }}</div>
              <div class="text-sm text-muted-foreground">{{ metric.label }}</div>
            </div>
          </div>
        </div>

        <div>
          <div class="border border-foreground/10 hm-lift">
            <div class="px-6 py-4 border-b border-foreground/10 flex items-center justify-between gap-4">
              <span class="text-sm font-mono text-muted-foreground">线路与防护状态</span>
              <span class="flex items-center gap-2 text-xs font-mono text-green-600 shrink-0">
                <span class="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                全部正常
              </span>
            </div>
            <div>
              <div
                v-for="row in statusRows"
                :key="row.title"
                class="px-6 py-5 border-b border-foreground/5 last:border-b-0 flex items-center justify-between gap-4 transition-all duration-300"
                :class="{ 'bg-foreground/[0.02]': row.active }"
              >
                <div class="flex items-center gap-4">
                  <span
                    class="w-2 h-2 rounded-full transition-colors duration-300"
                    :class="row.active ? 'bg-foreground' : 'bg-foreground/20'"
                  />
                  <div>
                    <div class="font-medium">{{ row.title }}</div>
                    <div class="text-sm text-muted-foreground">{{ row.description }}</div>
                  </div>
                </div>
                <span class="font-mono text-sm text-muted-foreground shrink-0">{{ row.state }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { statusHeading, statusMetrics, statusRows } from '../lib/content'
</script>
