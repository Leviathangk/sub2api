<template>
  <section>
    <PlazaSectionTitle>基础价格</PlazaSectionTitle>
    <div v-if="!isToken" class="flex items-baseline justify-between">
      <span class="text-muted-foreground text-sm">按次</span>
      <span class="text-foreground font-mono text-sm font-semibold tabular-nums">
        {{ formatRequestPrice(tier.perRequestPrice ?? model.pricing?.per_request_price) }}
      </span>
    </div>
    <template v-else>
      <div class="grid grid-cols-2 gap-2">
        <div
          v-for="item in baseItems"
          :key="item.label"
          class="bg-muted/20 rounded-lg border p-3"
        >
          <div class="text-muted-foreground text-xs">{{ item.label }}</div>
          <div class="text-foreground mt-1 font-mono text-base font-semibold tabular-nums">
            {{ paidPerUnit(item.value, 1, tokenUnit) }}
            <span class="text-muted-foreground/40 ml-1 text-xs font-normal">
              / {{ tokenUnitLabel }}
            </span>
          </div>
        </div>
      </div>
      <div v-if="cacheItems.length > 0" class="bg-muted/20 mt-3 rounded-lg border px-3 py-2.5">
        <div class="space-y-1.5">
          <div
            v-for="item in cacheItems"
            :key="item.label"
            class="flex items-baseline justify-between gap-4"
          >
            <span class="text-muted-foreground/70 text-sm">{{ item.label }}</span>
            <span class="text-muted-foreground font-mono text-sm tabular-nums">
              {{ paidPerUnit(item.value, 1, tokenUnit) }}
              <span class="text-muted-foreground/40 ml-1 text-xs font-normal">
                / {{ tokenUnitLabel }}
              </span>
            </span>
          </div>
        </div>
      </div>
    </template>
  </section>

  <section>
    <PlazaSectionTitle>分组定价</PlazaSectionTitle>
    <div class="overflow-hidden rounded-md border">
      <div class="relative w-full overflow-x-auto">
        <table class="w-full caption-bottom text-sm tabular-nums">
          <thead class="[background-color:var(--table-header)]">
            <tr class="border-b">
              <th :class="cn(TH, 'px-3 text-left')">分组</th>
              <th :class="cn(TH, 'px-3 text-left')">倍率</th>
              <template v-if="isToken">
                <th :class="cn(TH_RIGHT, 'px-3')">输入 / {{ tokenUnitLabel }}</th>
                <th :class="cn(TH_RIGHT, 'px-3')">输出 / {{ tokenUnitLabel }}</th>
                <th :class="cn(TH_RIGHT, 'px-3')">缓存读取</th>
                <th :class="cn(TH_RIGHT, 'px-3')">缓存写入</th>
              </template>
              <th v-else :class="cn(TH_RIGHT, 'px-3')">按次</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="p-3 py-2.5 align-middle">
                <PlazaGroupBadge :group-name="model.groupName" />
              </td>
              <td class="text-muted-foreground p-3 py-2.5 align-middle font-mono">
                {{ formatRate(model.rate) }}
                <span
                  v-if="model.userRate != null && model.userRate !== model.baseRate"
                  class="text-muted-foreground/50 ml-1 text-xs"
                >
                  专属
                </span>
              </td>
              <template v-if="isToken">
                <td class="p-3 py-2.5 text-right align-middle">
                  <PlazaPriceCell :value="tiers[0]?.inputPrice" :rate="model.rate" :token-unit="tokenUnit" />
                </td>
                <td class="p-3 py-2.5 text-right align-middle">
                  <PlazaPriceCell :value="tiers[0]?.outputPrice" :rate="model.rate" :token-unit="tokenUnit" />
                </td>
                <td class="p-3 py-2.5 text-right align-middle">
                  <PlazaPriceCell :value="tiers[0]?.cacheReadPrice" :rate="model.rate" :token-unit="tokenUnit" />
                </td>
                <td class="p-3 py-2.5 text-right align-middle">
                  <PlazaCacheWriteCell :tier="tiers[0]" :rate="model.rate" :token-unit="tokenUnit" />
                </td>
              </template>
              <td v-else class="p-3 py-2.5 text-right align-middle font-mono text-sm">
                {{ formatRequestPrice(tiers[0]?.perRequestPrice ?? model.pricing?.per_request_price, model.rate) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
    <p class="text-muted-foreground/40 mt-1.5 text-[10px]">
      {{ isToken ? `实付价按 / ${tokenUnitLabel} tokens 展示，已乘分组倍率。` : '实付价已乘分组倍率。' }}
    </p>

    <div v-if="isToken && (tiers.length > 1 || officialTiers.length > 0)" class="mt-5">
      <PlazaSectionTitle>上下文阶梯</PlazaSectionTitle>
      <div class="overflow-hidden rounded-md border">
        <div class="relative w-full overflow-x-auto">
          <table class="w-full caption-bottom text-sm tabular-nums">
            <thead class="[background-color:var(--table-header)]">
              <tr class="border-b">
                <th :class="cn(TH, 'px-3 text-left')">档位</th>
                <th :class="cn(TH_RIGHT, 'px-3')">实付输入</th>
                <th :class="cn(TH_RIGHT, 'px-3')">实付输出</th>
                <th :class="cn(TH_RIGHT, 'px-3')">实付缓存读</th>
                <th :class="cn(TH_RIGHT, 'px-3')">实付缓存写</th>
                <th :class="cn(TH_RIGHT, 'px-3')">官方输入</th>
                <th :class="cn(TH_RIGHT, 'px-3')">官方输出</th>
                <th :class="cn(TH_RIGHT, 'px-3')">官方缓存读</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in tierRows"
                :key="row.tier.tierLabel"
                class="border-b last:border-0"
              >
                <td class="text-muted-foreground px-3 py-2.5 align-middle text-xs">
                  {{ row.tier.tierLabel }}
                </td>
                <td class="px-3 py-2.5 text-right align-middle">
                  <PlazaPriceCell :value="row.tier.inputPrice" :rate="model.rate" :token-unit="tokenUnit" />
                </td>
                <td class="px-3 py-2.5 text-right align-middle">
                  <PlazaPriceCell :value="row.tier.outputPrice" :rate="model.rate" :token-unit="tokenUnit" />
                </td>
                <td class="px-3 py-2.5 text-right align-middle">
                  <PlazaPriceCell :value="row.tier.cacheReadPrice" :rate="model.rate" :token-unit="tokenUnit" />
                </td>
                <td class="px-3 py-2.5 text-right align-middle">
                  <PlazaCacheWriteCell :tier="row.tier" :rate="model.rate" :token-unit="tokenUnit" />
                </td>
                <td class="px-3 py-2.5 text-right align-middle">
                  <PlazaPriceCell :value="row.official.inputPrice" :rate="1" :token-unit="tokenUnit" />
                </td>
                <td class="px-3 py-2.5 text-right align-middle">
                  <PlazaPriceCell :value="row.official.outputPrice" :rate="1" :token-unit="tokenUnit" />
                </td>
                <td class="px-3 py-2.5 text-right align-middle">
                  <PlazaPriceCell :value="row.official.cacheReadPrice" :rate="1" :token-unit="tokenUnit" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <p class="text-muted-foreground/40 mt-1.5 text-[10px]">
        {{
          model.longContextBasis === 'marginal'
            ? '超出阈值的部分按对应档位单价计价。'
            : '超过档位阈值后，整个请求按该档单价计价。'
        }}
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { firstOfficialTier, firstTier, type AdaptedModel, type PricingTier } from '../lib/adapter'
import { cn } from '../lib/cn'
import { formatRate, formatRequestPrice, formatTokenUnit, paidPerUnit } from '../lib/format'
import type { TokenUnit } from '../lib/types'
import PlazaCacheWriteCell from './PlazaCacheWriteCell.vue'
import PlazaGroupBadge from './PlazaGroupBadge.vue'
import PlazaPriceCell from './PlazaPriceCell.vue'
import PlazaSectionTitle from './PlazaSectionTitle.vue'

const props = withDefaults(
  defineProps<{
    model: AdaptedModel
    tokenUnit?: TokenUnit
  }>(),
  { tokenUnit: 'M' }
)

const TH =
  'text-muted-foreground py-2 text-[10px] font-medium tracking-wider uppercase'
const TH_RIGHT = `${TH} text-right`

const tier = computed(() => firstTier(props.model))
const tokenUnitLabel = computed(() => formatTokenUnit(props.tokenUnit))
const isToken = computed(() => (props.model.billingMode || 'token') === 'token')
const tiers = computed(() => props.model.intervals)
const officialTiers = computed(() => props.model.officialIntervals)

const baseItems = computed(() => [
  { label: '输入', value: tier.value.inputPrice },
  { label: '输出', value: tier.value.outputPrice }
])

const cacheItems = computed(() =>
  [
    { label: '缓存读取', value: tier.value.cacheReadPrice },
    { label: '缓存写入 30m', value: tier.value.cacheWritePrice },
    { label: '缓存写入 1h', value: tier.value.cacheWrite1hPrice },
    { label: '缓存写入 12h', value: tier.value.cacheWrite12hPrice }
  ].filter((item) => item.value != null)
)

const tierMap = computed(() => {
  const map = new Map<string, PricingTier>()
  for (const item of officialTiers.value) map.set(item.tierLabel, item)
  return map
})

const tierRows = computed(() => {
  const list = tiers.value.length > 0 ? tiers.value : officialTiers.value
  return list.map((item) => ({
    tier: item,
    official: tierMap.value.get(item.tierLabel) || firstOfficialTier(props.model)
  }))
})
</script>
