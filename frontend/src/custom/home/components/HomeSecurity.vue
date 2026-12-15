<template>
  <section id="security" class="relative py-24 lg:py-32 bg-foreground/[0.02] overflow-hidden">
    <div class="max-w-[1400px] mx-auto px-6 lg:px-12">
      <div class="grid lg:grid-cols-2 gap-16 lg:gap-24">
        <div>
          <span class="inline-flex items-center gap-3 text-sm font-mono text-muted-foreground mb-6">
            <span class="w-8 h-px bg-foreground/30" />
            {{ securityHeading.eyebrow }}
          </span>
          <h2 class="text-4xl lg:text-6xl font-display tracking-tight mb-8">
            {{ securityHeading.title }}
            <br />
            {{ securityHeading.highlight }}
          </h2>
          <p class="text-xl text-muted-foreground leading-relaxed mb-12">
            {{ securityHeading.description }}
          </p>
          <div class="flex flex-wrap gap-3">
            <span
              v-for="(tag, index) in securityHeading.tags"
              :key="tag"
              class="px-4 py-2 border border-foreground/10 text-sm font-mono transition-all duration-500"
              :style="{ transitionDelay: `${200 + index * 50}ms` }"
            >
              {{ tag }}
            </span>
          </div>
        </div>

        <div class="grid gap-6">
          <div
            v-for="(card, index) in securityCards"
            :key="card.title"
            class="p-6 border border-foreground/10 hover:border-foreground/20 transition-all duration-500 group hm-lift"
            :style="{ transitionDelay: `${index * 100}ms` }"
          >
            <div class="flex items-start gap-4">
              <div
                class="shrink-0 w-10 h-10 flex items-center justify-center border border-foreground/10 group-hover:bg-foreground group-hover:text-background transition-colors duration-300"
              >
                <svg
                  v-if="card.icon === 'lock'"
                  class="w-5 h-5"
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
                  <rect height="11" rx="2" ry="2" width="18" x="3" y="11" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                <svg
                  v-else-if="card.icon === 'key'"
                  class="w-5 h-5"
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
                  <path
                    d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z"
                  />
                  <circle cx="16.5" cy="7.5" r=".5" fill="currentColor" />
                </svg>
                <svg
                  v-else-if="card.icon === 'shield'"
                  class="w-5 h-5"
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
                  <path
                    d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"
                  />
                </svg>
                <svg
                  v-else
                  class="w-5 h-5"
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
                  <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
                  <path d="M14 2v4a2 2 0 0 0 2 2h4" />
                  <path d="m9 15 2 2 4-4" />
                </svg>
              </div>
              <div>
                <h3 class="text-lg font-medium mb-1 group-hover:translate-x-1 transition-transform duration-300">
                  {{ card.title }}
                </h3>
                <p class="text-muted-foreground">{{ card.description }}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { securityCards, securityHeading } from '../lib/content'
</script>
