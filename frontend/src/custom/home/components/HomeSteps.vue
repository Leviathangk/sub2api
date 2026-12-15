<template>
  <section id="how-it-works" class="relative py-24 lg:py-32 bg-foreground text-background overflow-hidden">
    <div class="absolute inset-0 opacity-[0.03] pointer-events-none" aria-hidden="true">
      <div
        class="absolute inset-0"
        style="background-image: repeating-linear-gradient(-45deg, transparent, transparent 40px, currentColor 40px, currentColor 41px)"
      />
    </div>

    <div class="relative z-10 max-w-[1400px] mx-auto px-6 lg:px-12">
      <div class="mb-16 lg:mb-24">
        <span class="inline-flex items-center gap-3 text-sm font-mono text-background/50 mb-6">
          <span class="w-8 h-px bg-background/30" />
          接入流程
        </span>
        <h2 class="text-4xl lg:text-6xl font-display tracking-tight">
          三步接入。
          <br />
          <span class="text-background/50">一分钟跑通。</span>
        </h2>
      </div>

      <div class="grid lg:grid-cols-2 gap-16 lg:gap-24">
        <div class="space-y-0">
          <button
            v-for="(step, index) in steps"
            :key="step.roman"
            type="button"
            class="w-full text-left py-8 border-b border-background/10 transition-all duration-500 group"
            :class="index === activeStep ? 'opacity-100' : 'opacity-40 hover:opacity-70'"
            :aria-pressed="index === activeStep"
            @click="selectStep(index)"
          >
            <div class="flex items-start gap-6">
              <span class="font-display text-3xl text-background/30">{{ step.roman }}</span>
              <div class="flex-1">
                <h3 class="text-2xl lg:text-3xl font-display mb-3 group-hover:translate-x-2 transition-transform duration-300">
                  {{ step.title }}
                </h3>
                <p class="text-background/60 leading-relaxed">{{ step.description }}</p>
                <div v-if="index === activeStep" class="mt-4 h-px bg-background/20 overflow-hidden">
                  <div :key="activeStep" class="h-full w-full bg-background hm-step-progress" />
                </div>
              </div>
            </div>
          </button>
        </div>

        <div class="lg:sticky lg:top-32 self-start">
          <div class="border border-background/10 overflow-hidden bg-foreground/40">
            <div class="px-6 py-4 border-b border-background/10 flex items-center justify-between">
              <div class="flex gap-2">
                <div class="w-3 h-3 rounded-full bg-background/20" />
                <div class="w-3 h-3 rounded-full bg-background/20" />
                <div class="w-3 h-3 rounded-full bg-background/20" />
              </div>
              <span class="text-xs font-mono text-background/40">quickstart.py</span>
            </div>

            <div class="p-6 sm:p-8 font-mono text-sm min-h-[280px] overflow-x-auto">
              <div class="text-background/70">
                <div
                  v-for="(line, index) in activeCodeLines"
                  :key="`${activeStep}-${index}`"
                  class="hm-code-line leading-loose"
                  :style="{ animationDelay: `${index * 50}ms` }"
                >
                  <span class="hm-code-line-no">{{ index + 1 }}</span>
                  <span class="hm-code-text">{{ line || ' ' }}</span>
                </div>
              </div>
            </div>

            <div class="px-6 py-4 border-t border-background/10 flex items-center gap-3">
              <span class="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
              <span class="text-xs font-mono text-background/40">已连接</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { buildStepCodeLines, steps } from '../lib/content'

const activeStep = ref(0)
let timer: number | undefined

const apiBase = typeof window !== 'undefined' ? `${window.location.origin}/v1` : '/v1'
const codeSets = buildStepCodeLines(apiBase)
const activeCodeLines = computed(() => codeSets[activeStep.value] ?? [])

function restartTimer() {
  if (timer !== undefined) window.clearInterval(timer)
  timer = window.setInterval(() => {
    activeStep.value = (activeStep.value + 1) % steps.length
  }, 7000)
}

function selectStep(index: number) {
  activeStep.value = index
  restartTimer()
}

onMounted(() => {
  restartTimer()
})

onBeforeUnmount(() => {
  if (timer !== undefined) window.clearInterval(timer)
})
</script>
