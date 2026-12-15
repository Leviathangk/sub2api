<template>
  <section id="studio" class="relative py-24 lg:py-32 border-y border-foreground/10">
    <div class="max-w-[1400px] mx-auto px-6 lg:px-12">
      <div class="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-8 mb-16 lg:mb-24">
        <div>
          <span class="inline-flex items-center gap-3 text-sm font-mono text-muted-foreground mb-6">
            <span class="w-8 h-px bg-foreground/30" />
            服务概览
          </span>
          <h2 class="text-4xl lg:text-6xl font-display tracking-tight">
            看得见的
            <br />
            稳定与性能。
          </h2>
        </div>
        <div class="flex items-center gap-4 font-mono text-sm text-muted-foreground">
          <span class="flex items-center gap-2">
            <span class="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
            实时
          </span>
          <span class="text-foreground/30">|</span>
          <span>{{ clock }}</span>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-px bg-foreground/10">
        <div
          v-for="(stat, index) in overviewStats"
          :key="stat.label"
          class="bg-background p-8 lg:p-12"
          :style="{ transitionDelay: `${index * 100}ms` }"
        >
          <div class="text-6xl lg:text-8xl font-display tracking-tight">{{ stat.value }}</div>
          <div class="mt-4 text-lg text-muted-foreground">{{ stat.label }}</div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { overviewStats } from '../lib/content'

const clock = ref('00:00:00')
let timer: number | undefined

function updateClock() {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  clock.value = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
}

onMounted(() => {
  updateClock()
  timer = window.setInterval(updateClock, 1000)
})

onBeforeUnmount(() => {
  if (timer !== undefined) window.clearInterval(timer)
})
</script>
