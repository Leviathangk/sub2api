<template>
  <section v-if="model.capabilities.length > 0 || model.inputModalities.length > 0">
      <PlazaSectionTitle>能力 / 支持模态</PlazaSectionTitle>
      <div
        class="grid gap-3 rounded-xl border p-3 @2xl/details:grid-cols-[minmax(0,1.5fr)_minmax(260px,1fr)]"
      >
        <div v-if="model.capabilityLabels.length > 0" class="flex flex-wrap gap-1.5">
          <PlazaTag v-for="cap in model.capabilityLabels" :key="cap">
            {{ cap }}
          </PlazaTag>
        </div>
        <div v-else />
        <div class="grid gap-2 sm:grid-cols-2">
          <div
            v-if="model.modalityLabels.input.length > 0"
            class="flex items-center justify-between gap-3 rounded-lg border px-3 py-2"
          >
            <span class="text-muted-foreground text-xs font-medium">输入</span>
            <span class="text-foreground text-sm font-medium">
              {{ model.modalityLabels.input.join(' / ') }}
            </span>
          </div>
          <div
            v-if="model.modalityLabels.output.length > 0"
            class="flex items-center justify-between gap-3 rounded-lg border px-3 py-2"
          >
            <span class="text-muted-foreground text-xs font-medium">输出</span>
            <span class="text-foreground text-sm font-medium">
              {{ model.modalityLabels.output.join(' / ') }}
            </span>
          </div>
        </div>
      </div>
  </section>

  <section>
    <PlazaSectionTitle>模型</PlazaSectionTitle>
    <div
      class="border-border/60 bg-border/60 grid grid-cols-1 gap-px overflow-hidden rounded-lg border sm:grid-cols-2"
    >
      <div class="bg-card flex min-w-0 flex-col gap-1 px-3 py-2.5">
        <span class="text-muted-foreground text-[10px] font-medium tracking-wider uppercase">
          厂商
        </span>
        <span class="text-foreground text-sm font-medium">{{ model.vendor.name }}</span>
      </div>
      <div class="bg-card flex min-w-0 flex-col gap-1 px-3 py-2.5">
        <span class="text-muted-foreground text-[10px] font-medium tracking-wider uppercase">
          计费方式
        </span>
        <span>
          <PlazaBillingBadge :model="model" />
        </span>
      </div>
      <div class="bg-card flex min-w-0 flex-col gap-1 px-3 py-2.5">
        <span class="text-muted-foreground text-[10px] font-medium tracking-wider uppercase">
          分组
        </span>
        <span class="flex flex-wrap gap-1">
          <PlazaGroupBadge :group-name="model.groupName" :rate="model.rate" />
        </span>
      </div>
      <div class="bg-card flex min-w-0 flex-col gap-1 px-3 py-2.5">
        <span class="text-muted-foreground text-[10px] font-medium tracking-wider uppercase">
          标签
        </span>
        <span class="flex flex-wrap gap-1">
          <PlazaTag v-for="tag in model.tags" :key="tag">{{ tag }}</PlazaTag>
        </span>
      </div>
      <div v-if="model.family" class="bg-card flex min-w-0 flex-col gap-1 px-3 py-2.5">
        <span class="text-muted-foreground text-[10px] font-medium tracking-wider uppercase">
          模型家族
        </span>
        <span class="text-foreground font-mono text-sm">{{ model.family }}</span>
      </div>
      <div v-if="model.maxInput > 0" class="bg-card flex min-w-0 flex-col gap-1 px-3 py-2.5">
        <span class="text-muted-foreground text-[10px] font-medium tracking-wider uppercase">
          最大输入
        </span>
        <span class="text-foreground font-mono text-sm">{{ formatNumber(model.maxInput) }}</span>
      </div>
      <div v-if="model.reasoningLevels.length > 0" class="bg-card flex min-w-0 flex-col gap-1 px-3 py-2.5">
        <span class="text-muted-foreground text-[10px] font-medium tracking-wider uppercase">
          推理强度
        </span>
        <span class="text-foreground font-mono text-xs">
          {{ model.reasoningLevels.join(' / ') }}
        </span>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { AdaptedModel } from '../lib/adapter'
import { formatNumber } from '../lib/format'
import PlazaBillingBadge from './PlazaBillingBadge.vue'
import PlazaGroupBadge from './PlazaGroupBadge.vue'
import PlazaSectionTitle from './PlazaSectionTitle.vue'
import PlazaTag from './PlazaTag.vue'

defineProps<{
  model: AdaptedModel
}>()
</script>
