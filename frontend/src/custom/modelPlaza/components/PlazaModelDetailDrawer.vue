<template>
  <div class="fixed inset-0 z-[110]">
    <button
      type="button"
      class="fixed inset-0 bg-black/30 backdrop-blur-xs transition-opacity"
      aria-label="关闭模型详情"
      @click="emit('close')"
    />
    <aside
      ref="drawer"
      tabindex="-1"
      role="dialog"
      aria-modal="true"
      :aria-label="`${model.name} 模型详情`"
      class="bg-background text-foreground fixed inset-y-0 right-0 z-50 flex h-dvh w-full flex-col gap-0 overflow-hidden border-l p-0 shadow-xl transition duration-200 ease-in-out lg:max-w-3xl xl:max-w-4xl 2xl:max-w-5xl"
    >
      <PlazaButton
        variant="ghost"
        size="icon-sm"
        class-name="absolute top-3 right-3 z-10"
        aria-label="关闭"
        title="关闭"
        @click="emit('close')"
      >
        <PlazaIcon name="X" class="size-4" />
      </PlazaButton>

      <div class="flex-1 overflow-y-auto px-4 pt-11 pb-5 sm:px-6 sm:pt-12 sm:pb-6">
        <div class="@container/details space-y-4">
          <header class="pb-4">
            <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span class="text-muted-foreground text-xs">模型详情与接入</span>
              <PlazaUnitControl :token-unit="tokenUnit" @update:token-unit="emit('update:tokenUnit', $event)" />
            </div>
            <div class="flex items-center gap-2.5">
              <PlazaVendorIcon
                :icon="model.vendor.icon"
                :name="model.vendor.name"
                :size="22"
              />
              <h1 class="min-w-0 break-all font-mono text-lg font-bold tracking-tight sm:text-xl">
                {{ model.name }}
              </h1>
              <PlazaCopyButton
                :value="model.name"
                title="复制模型 ID"
                class-name="size-7"
                icon-class-name="size-4"
              />
            </div>
            <div class="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
              <span v-if="model.vendor.name" class="text-muted-foreground">
                {{ model.vendor.name }}
              </span>
              <span class="text-muted-foreground/30">·</span>
              <PlazaBillingBadge :model="model" />
              <template v-if="model.displayName !== model.name">
                <span class="text-muted-foreground/30">·</span>
                <span class="text-muted-foreground">{{ model.displayName }}</span>
              </template>
            </div>
            <p
              v-if="model.description"
              class="text-muted-foreground mt-2 text-sm leading-relaxed"
            >
              {{ model.description }}
            </p>
          </header>

          <div class="space-y-4">
            <div class="bg-muted/60 grid w-full grid-cols-2 gap-1 rounded-lg p-1">
              <button
                v-for="item in tabs"
                :key="item.value"
                type="button"
                :class="
                  cn(
                    'inline-flex h-8 min-w-0 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors sm:text-sm',
                    tab === item.value
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  )
                "
                @click="tab = item.value"
              >
                <PlazaIcon :name="item.icon" class="size-3.5" />
                <span class="truncate">{{ item.label }}</span>
              </button>
            </div>

            <div v-if="tab === 'overview'" class="space-y-6 outline-none">
              <PlazaDetailStats :model="model" />
              <section class="bg-card/60 space-y-5 rounded-xl border p-4 shadow-sm">
                <PlazaSectionTitle>计费</PlazaSectionTitle>
                <PlazaPricingPanel :model="model" :token-unit="tokenUnit" />
              </section>
              <section
                v-if="model.serviceTiers"
                class="bg-card/60 space-y-4 rounded-xl border p-4 shadow-sm"
              >
                <PlazaServiceTierPanel :model="model" />
              </section>
              <PlazaModelInfoPanel :model="model" />
            </div>

            <div v-else class="outline-none">
              <PlazaApiPanel :model="model" />
            </div>
          </div>
        </div>
      </div>
    </aside>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { AdaptedModel } from '../lib/adapter'
import { cn } from '../lib/cn'
import type { TokenUnit } from '../lib/types'
import PlazaUnitControl from './PlazaUnitControl.vue'
import PlazaApiPanel from './PlazaApiPanel.vue'
import PlazaBillingBadge from './PlazaBillingBadge.vue'
import PlazaButton from './PlazaButton.vue'
import PlazaCopyButton from './PlazaCopyButton.vue'
import PlazaDetailStats from './PlazaDetailStats.vue'
import PlazaIcon from './PlazaIcon.vue'
import PlazaModelInfoPanel from './PlazaModelInfoPanel.vue'
import PlazaPricingPanel from './PlazaPricingPanel.vue'
import PlazaSectionTitle from './PlazaSectionTitle.vue'
import PlazaServiceTierPanel from './PlazaServiceTierPanel.vue'
import PlazaVendorIcon from './PlazaVendorIcon.vue'

const props = withDefaults(
  defineProps<{
    model: AdaptedModel
    tokenUnit?: TokenUnit
  }>(),
  { tokenUnit: 'M' }
)

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'update:tokenUnit', unit: TokenUnit): void
}>()

const tabs: Array<{ value: 'overview' | 'api'; label: string; icon: string }> = [
  { value: 'overview', label: '概览', icon: 'Info' },
  { value: 'api', label: 'API', icon: 'Code2' }
]

const tab = ref<'overview' | 'api'>('overview')

watch(
  () => props.model.key,
  () => {
    tab.value = 'overview'
  }
)

const drawer = ref<HTMLElement>()
let previousFocus: HTMLElement | null = null
function onKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close')
  if (event.key !== 'Tab' || !drawer.value) return
  const elements = drawer.value.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]')
  const first = elements[0]
  const last = elements[elements.length - 1]
  if (event.shiftKey && (document.activeElement === first || document.activeElement === drawer.value)) {
    event.preventDefault()
    last?.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first?.focus()
  }
}

let previousOverflow = ''

onMounted(() => {
  previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  drawer.value?.focus()
  previousOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  document.addEventListener('keydown', onKeyDown)
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeyDown)
  document.body.style.overflow = previousOverflow
  previousFocus?.focus()
})
</script>
