<template>
  <section class="pool-stats-section" aria-label="分组统计">
    <div class="pool-section-head">
      <h2 class="pool-section-title">分组统计</h2>
      <span class="pool-section-note">覆盖当前筛选的在池账号（不含已下架），共享账号在各分组分别统计</span>
    </div>

    <div v-if="stats.length > 0" class="pool-group-grid">
      <article v-for="stat in stats" :key="stat.key" class="pool-card pool-group-card">
        <div class="pool-group-head">
          <div class="pool-group-title">
            <span class="pool-group-icon" aria-hidden="true">
              <Icon name="server" size="sm" />
            </span>
            <span class="pool-group-name" :title="stat.name">{{ stat.name }}</span>
          </div>
          <span
            v-if="stat.rateMultiplier !== null"
            class="pool-rate-pill"
            :title="`分组倍率：${formatMultiplier(stat.rateMultiplier)}`"
          >
            <Icon name="bolt" size="xs" />
            {{ formatMultiplier(stat.rateMultiplier) }}
          </span>
        </div>

        <div class="pool-group-metrics">
          <div class="pool-metric">
            <div class="pool-metric-label">{{ availableLabel }}</div>
            <div class="pool-metric-value">
              <span class="pool-value-ok">{{ stat.available }}</span>
              <span class="pool-metric-sep">/</span>
              <span>{{ stat.total }}</span>
            </div>
          </div>
          <div class="pool-metric">
            <div class="pool-metric-label">当前并发 / 上限</div>
            <div class="pool-metric-value">
              <span class="pool-value-strong">{{ stat.currentConcurrency }}</span>
              <span class="pool-metric-sep">/</span>
              <span>{{ stat.maxConcurrency }}</span>
            </div>
          </div>
        </div>

        <div
          class="pool-progress"
          role="progressbar"
          :aria-label="`${stat.name} 并发占用`"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-valuenow="stat.concurrencyPercent"
        >
          <div
            class="pool-progress-fill pool-progress-fill-cyan"
            :style="{ width: `${stat.concurrencyPercent}%` }"
          ></div>
        </div>
      </article>
    </div>

    <div v-else class="pool-card pool-stats-empty">当前筛选条件下暂无分组统计</div>
  </section>
</template>

<script setup lang="ts">
import Icon from '@/components/icons/Icon.vue'
import { formatMultiplier, type PoolGroupStat } from '../poolModel'

defineProps<{
  stats: PoolGroupStat[]
  availableLabel?: string
}>()
</script>
