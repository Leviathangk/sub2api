<template>
  <div aria-busy="true">
    <div class="mx-auto mb-5 flex max-w-3xl flex-col items-center pt-5 sm:mb-10 sm:pt-10">
      <div data-slot="skeleton" class="bg-muted animate-pulse rounded-md h-[clamp(2.3rem,6.325vw,4.025rem)] w-48 max-w-full sm:w-64" />
      <div data-slot="skeleton" class="bg-muted animate-pulse rounded-md mt-3 h-5 w-56 max-w-full sm:mt-4 sm:h-6" />
      <div data-slot="skeleton" class="bg-muted animate-pulse rounded-md mt-2 h-5 w-full max-w-xl" />
      <div data-slot="skeleton" class="bg-muted animate-pulse rounded-md mt-4 h-10 w-full max-w-2xl sm:mt-6" />
    </div>
    <div class="grid gap-4 xl:grid-cols-[280px_minmax(0,1fr)]">
      <div class="hidden self-start rounded-xl border p-3 xl:block">
        <div data-slot="skeleton" class="bg-muted animate-pulse rounded-md mb-4 h-5 w-24" />
        <div
          v-for="i in 5"
          :key="i"
          class="flex flex-col gap-3 border-b py-4 last:border-0"
        >
          <div data-slot="skeleton" class="bg-muted animate-pulse rounded-md h-4 w-28" />
          <div class="flex flex-wrap gap-2">
            <div data-slot="skeleton" class="bg-muted animate-pulse rounded-md h-7 w-24" />
            <div data-slot="skeleton" class="bg-muted animate-pulse rounded-md h-7 w-20" />
            <div data-slot="skeleton" class="bg-muted animate-pulse rounded-md h-7 w-28" />
          </div>
        </div>
      </div>
      <div class="flex min-w-0 flex-col gap-4">
        <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3">
          <div data-slot="skeleton" class="bg-muted animate-pulse rounded-md h-7 w-20" />
          <div class="flex flex-wrap gap-2">
            <div data-slot="skeleton" class="bg-muted animate-pulse rounded-md h-7 w-32" />
            <div data-slot="skeleton" class="bg-muted animate-pulse rounded-md h-7 w-20" />
            <div data-slot="skeleton" class="bg-muted animate-pulse rounded-md h-7 w-24" />
          </div>
        </div>
        <div v-if="viewMode === 'table'" class="overflow-hidden rounded-xl border">
          <div
            v-for="i in 8"
            :key="i"
            class="flex gap-4 border-b p-4 last:border-0"
          >
            <div data-slot="skeleton" class="bg-muted animate-pulse rounded-md h-5 w-40 max-w-full" />
            <div data-slot="skeleton" class="bg-muted animate-pulse rounded-md h-5 flex-1" />
            <div data-slot="skeleton" class="bg-muted animate-pulse rounded-md h-5 w-20" />
          </div>
        </div>
        <div v-else class="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-3">
          <div
            v-for="i in 6"
            :key="i"
            data-slot="card"
            data-size="default"
            :class="CARD_SKELETON"
          >
            <div data-slot="card-header" :class="HEADER_SKELETON">
              <div data-slot="skeleton" class="bg-muted animate-pulse rounded-md size-10 shrink-0" />
              <div class="flex min-w-0 flex-1 flex-col gap-2">
                <div data-slot="skeleton" class="bg-muted animate-pulse rounded-md h-5 w-40 max-w-full" />
                <div data-slot="skeleton" class="bg-muted animate-pulse rounded-md h-3 w-20" />
              </div>
            </div>
            <div data-slot="card-content" :class="CONTENT_SKELETON">
              <div data-slot="skeleton" class="bg-muted animate-pulse rounded-md h-3.5 w-full" />
              <div data-slot="skeleton" class="bg-muted animate-pulse rounded-md h-3.5 w-4/5" />
              <div class="grid grid-cols-3 gap-3">
                <div data-slot="skeleton" class="bg-muted animate-pulse rounded-md h-10" />
                <div data-slot="skeleton" class="bg-muted animate-pulse rounded-md h-10" />
                <div data-slot="skeleton" class="bg-muted animate-pulse rounded-md h-10" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ViewMode } from '../lib/types'

defineProps<{
  viewMode: ViewMode
}>()

const CARD_SKELETON =
  'group/card bg-card text-card-foreground ring-foreground/10 flex flex-col overflow-hidden rounded-xl py-4 text-sm ring-1 has-data-[slot=card-footer]:pb-0 has-[>img:first-child]:pt-0 data-[size=sm]:gap-3 data-[size=sm]:py-3 data-[size=sm]:has-data-[slot=card-footer]:pb-0 *:[img:first-child]:rounded-t-xl *:[img:last-child]:rounded-b-xl gap-3'

const HEADER_SKELETON =
  'group/card-header @container/card-header auto-rows-min items-start rounded-t-xl px-4 group-data-[size=sm]/card:px-3 has-data-[slot=card-action]:grid-cols-[1fr_auto] has-data-[slot=card-description]:grid-rows-[auto_auto] [.border-b]:pb-4 group-data-[size=sm]/card:[.border-b]:pb-3 flex flex-row gap-3'

const CONTENT_SKELETON =
  'px-4 group-data-[size=sm]/card:px-3 flex flex-1 flex-col gap-3'
</script>
