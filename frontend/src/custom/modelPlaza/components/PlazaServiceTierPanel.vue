<template>
  <div v-if="tiers" class="space-y-4">
    <div class="space-y-2">
      <PlazaSectionTitle>服务档位</PlazaSectionTitle>
      <p class="text-muted-foreground/60 -mt-2 text-[10px] leading-relaxed">
        倍率与支持关系来自 OpenAI 官方；不支持档位的降级 / 按 Standard 结算为本站 sub2api 兜底（非官方规则）。
      </p>
    </div>
    <div class="overflow-hidden rounded-md border">
      <div class="relative w-full overflow-x-auto">
        <table class="w-full caption-bottom text-sm tabular-nums">
          <thead class="[background-color:var(--table-header)]">
            <tr class="border-b">
              <th :class="cn(TH, 'px-3 text-left')">档位</th>
              <th :class="cn(TH, 'px-3 text-left')">请求参数</th>
              <th :class="cn(TH_RIGHT, 'px-3')">倍率</th>
              <th :class="cn(TH, 'px-3 text-left')">说明</th>
            </tr>
          </thead>
          <tbody>
            <tr class="border-b last:border-0">
              <td class="px-3 py-2.5 align-middle font-medium">Standard</td>
              <td class="text-muted-foreground px-3 py-2.5 align-middle font-mono text-xs">
                不传 service_tier
              </td>
              <td class="px-3 py-2.5 text-right align-middle font-mono">1×</td>
              <td class="text-muted-foreground px-3 py-2.5 align-middle text-xs">
                默认同步处理，按上方 Standard 单价计费。
              </td>
            </tr>
            <tr class="border-b last:border-0">
              <td class="px-3 py-2.5 align-middle font-medium">Fast</td>
              <td class="text-muted-foreground px-3 py-2.5 align-middle font-mono text-xs">
                priority / fast
              </td>
              <td class="px-3 py-2.5 text-right align-middle font-mono">
                {{ tiers.fast_supported ? formatMultiplier(tiers.fast_multiplier) : '—' }}
              </td>
              <td class="text-muted-foreground px-3 py-2.5 align-middle text-xs">
                <template v-if="tiers.fast_supported">
                  可用；按同上下文档位的 Standard 单价乘
                  {{ formatMultiplier(tiers.fast_multiplier) }}。
                </template>
                <template v-else>未开放；该模型没有公开 Fast 价。</template>
              </td>
            </tr>
            <tr class="border-b last:border-0">
              <td class="px-3 py-2.5 align-middle font-medium">Ultrafast</td>
              <td class="text-muted-foreground px-3 py-2.5 align-middle font-mono text-xs">
                ultrafast
              </td>
              <td class="px-3 py-2.5 text-right align-middle font-mono">
                {{
                  tiers.ultrafast_supported
                    ? formatMultiplier(tiers.ultrafast_multiplier)
                    : '—'
                }}
              </td>
              <td class="text-muted-foreground px-3 py-2.5 align-middle text-xs">
                <template v-if="tiers.ultrafast_supported">
                  可用；按 Standard 单价乘 {{ formatMultiplier(tiers.ultrafast_multiplier) }}。
                  <template v-if="tiers.ultrafast_promo">
                    当前为促销价，之后恢复
                    {{ formatMultiplier(tiers.ultrafast_regular_multiplier) }}。
                  </template>
                </template>
                <template v-else>
                  官方不支持；本站兜底：请求 ultrafast 会自动按
                  {{ tiers.ultrafast_fallback === 'priority' ? 'Fast（priority）' : 'Standard' }}
                  结算。
                </template>
              </td>
            </tr>
            <tr class="border-b last:border-0">
              <td class="px-3 py-2.5 align-middle font-medium">Flex</td>
              <td class="text-muted-foreground px-3 py-2.5 align-middle font-mono text-xs">
                flex
              </td>
              <td class="px-3 py-2.5 text-right align-middle font-mono">
                {{ tiers.flex_supported ? formatMultiplier(tiers.flex_multiplier) : '—' }}
              </td>
              <td class="text-muted-foreground px-3 py-2.5 align-middle text-xs">
                <template v-if="tiers.flex_supported">
                  可用；按同上下文档位的 Standard 单价乘
                  {{ formatMultiplier(tiers.flex_multiplier) }}，处理速度更慢。
                </template>
                <template v-else>官方不支持；本站兜底：请求 flex 会自动按 Standard 结算。</template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
    <p class="text-muted-foreground/50 mt-1.5 text-[10px] leading-relaxed">
      Batch 50% 是 OpenAI 官方 Batch API 价格，本站未开放 /v1/batches；
      以上倍率作用于官方单价，分组倍率另外乘以实收价。
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { AdaptedModel } from '../lib/adapter'
import { cn } from '../lib/cn'
import PlazaSectionTitle from './PlazaSectionTitle.vue'

const props = defineProps<{
  model: AdaptedModel
}>()

const tiers = computed(() => props.model.serviceTiers)

const TH =
  'text-muted-foreground py-2 text-[10px] font-medium tracking-wider uppercase'
const TH_RIGHT = `${TH} text-right`

/** 倍率展示：整数不补小数，其余最多两位。 */
function formatMultiplier(value: number | undefined | null): string {
  if (value == null) return '—'
  return `${Number.isInteger(value) ? value : Number(value.toFixed(2))}×`
}
</script>
