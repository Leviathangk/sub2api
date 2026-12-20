<template>
  <div class="card p-4" data-chart-card>
    <div class="mb-4 flex items-center justify-between gap-2">
      <div class="inline-flex items-center gap-1.5">
        <h3 class="text-sm font-semibold text-gray-900 dark:text-white">
          Token 用量与缓存命中趋势
        </h3>
        <ChartHelpPopover
          title="Token 用量与缓存命中趋势"
          what="按所选时间粒度展示新输入、生成输出、缓存写入、缓存命中读取的 Token 流量变化，以及右侧百分比轴上的缓存命中率走势。"
          :how="[
            '青蓝色面积代表命中上下文缓存的复用读取流量，越高说明单次请求消耗的新鲜配额越省；',
            '蓝色虚线（右轴 0%~100%）代表各时段的整体 Prompt 缓存命中率；',
            '点击右上角「放大」按钮或双击画布可全屏检视完整时间轴细节。',
          ]"
        />
      </div>
      <ChartFullscreenButton />
    </div>

    <div v-if="loading" class="flex h-56 items-center justify-center">
      <LoadingSpinner />
    </div>
    <div v-else-if="trendData.length > 0 && chartData" class="h-56 flex-1 min-h-[224px]">
      <Line :data="chartData" :options="lineOptions" />
    </div>
    <div
      v-else
      class="flex h-56 items-center justify-center text-sm text-gray-500 dark:text-gray-400"
    >
      {{ t('admin.dashboard.noDataAvailable') }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, watchEffect } from 'vue'
import { routeLocationKey } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js'
import { Line } from 'vue-chartjs'
import LoadingSpinner from '@/components/common/LoadingSpinner.vue'
import ChartHelpPopover from '@/custom/shared/ChartHelpPopover.vue'
import ChartFullscreenButton from '@/custom/shared/ChartFullscreenButton.vue'
import { adminUsageBridge } from './usageBridge'
import { formatCompactTokens } from '@/custom/shared/formatters'
import type { TrendDataPoint } from '@/types'

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
)

const { t } = useI18n()
const route = inject(routeLocationKey, null)

const props = defineProps<{
  trendData: TrendDataPoint[]
  loading?: boolean
}>()

watchEffect(() => {
  if (!route || route.path.startsWith('/admin')) {
    adminUsageBridge.trendData = props.trendData || []
    adminUsageBridge.trendLoading = Boolean(props.loading)
  }
})

const isDarkMode = computed(() => document.documentElement.classList.contains('dark'))

// 严格对齐 Inverge 深海皇家蓝 + 翡翠青绿语义色盘（零模板紫色）
const chartColors = computed(() => ({
  text: isDarkMode.value ? '#e2e8f0' : '#334155',
  grid: isDarkMode.value ? 'rgba(255,255,255,0.08)' : '#e5e9f0',
  input: '#2563eb',
  output: '#059669',
  cacheCreation: '#d97706',
  cacheRead: '#0284c7',
  cacheHitRate: isDarkMode.value ? '#60a5fa' : '#1d4ed8',
}))

const chartData = computed(() => {
  if (!props.trendData?.length) return null

  return {
    labels: props.trendData.map((d) => d.date),
    datasets: [
      {
        label: '新输入',
        data: props.trendData.map((d) => d.input_tokens),
        borderColor: chartColors.value.input,
        backgroundColor: `${chartColors.value.input}1f`,
        fill: true,
        tension: 0.3,
      },
      {
        label: '生成输出',
        data: props.trendData.map((d) => d.output_tokens),
        borderColor: chartColors.value.output,
        backgroundColor: `${chartColors.value.output}1f`,
        fill: true,
        tension: 0.3,
      },
      {
        label: '缓存写入',
        data: props.trendData.map((d) => d.cache_creation_tokens),
        borderColor: chartColors.value.cacheCreation,
        backgroundColor: `${chartColors.value.cacheCreation}1a`,
        fill: true,
        tension: 0.3,
      },
      {
        label: '缓存命中',
        data: props.trendData.map((d) => d.cache_read_tokens),
        borderColor: chartColors.value.cacheRead,
        backgroundColor: `${chartColors.value.cacheRead}1a`,
        fill: true,
        tension: 0.3,
      },
      {
        label: '缓存命中率 (%)',
        data: props.trendData.map((d) => {
          const totalPromptTokens = d.input_tokens + d.cache_read_tokens + d.cache_creation_tokens
          return totalPromptTokens > 0 ? (d.cache_read_tokens / totalPromptTokens) * 100 : 0
        }),
        borderColor: chartColors.value.cacheHitRate,
        backgroundColor: 'transparent',
        borderDash: [5, 4],
        fill: false,
        tension: 0.3,
        yAxisID: 'yPercent',
      },
    ],
  }
})

const lineOptions = computed(() => ({
  responsive: true,
  maintainAspectRatio: false,
  interaction: {
    intersect: false,
    mode: 'index' as const,
  },
  plugins: {
    legend: {
      position: 'top' as const,
      labels: {
        color: chartColors.value.text,
        usePointStyle: true,
        pointStyle: 'circle',
        padding: 14,
        font: { size: 11 },
      },
    },
    tooltip: {
      backgroundColor: isDarkMode.value ? '#0f172a' : '#ffffff',
      titleColor: isDarkMode.value ? '#f8fafc' : '#090d16',
      bodyColor: isDarkMode.value ? '#cbd5e1' : '#334155',
      borderColor: chartColors.value.grid,
      borderWidth: 1,
      padding: 10,
      callbacks: {
        label: (context: any) => {
          if (context.dataset.yAxisID === 'yPercent') {
            return `${context.dataset.label}: ${Number(context.raw || 0).toFixed(1)}%`
          }
          return `${context.dataset.label}: ${formatCompactTokens(Number(context.raw || 0))}`
        },
      },
    },
  },
  scales: {
    x: {
      grid: { color: chartColors.value.grid },
      ticks: { color: chartColors.value.text, font: { size: 10 } },
    },
    y: {
      type: 'linear' as const,
      display: true,
      position: 'left' as const,
      grid: { color: chartColors.value.grid },
      ticks: {
        color: chartColors.value.text,
        font: { size: 10 },
        callback: (value: string | number) => formatCompactTokens(Number(value)),
      },
    },
    yPercent: {
      type: 'linear' as const,
      display: true,
      position: 'right' as const,
      min: 0,
      max: 100,
      grid: { drawOnChartArea: false },
      ticks: {
        color: chartColors.value.cacheHitRate,
        font: { size: 10 },
        callback: (value: string | number) => `${Number(value)}%`,
      },
    },
  },
}))
</script>
