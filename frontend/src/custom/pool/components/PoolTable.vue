<template>
  <section class="pool-card pool-table-card" aria-label="账号明细">
    <div class="pool-table-head">
      <div>
        <h2 class="pool-section-title">账号明细</h2>
        <p class="pool-section-note">当前显示 {{ rows.length }} 个账号</p>
      </div>
    </div>

    <div class="pool-table-scroll">
      <table class="pool-table">
        <thead>
          <tr>
            <th scope="col">账号</th>
            <th scope="col">平台 / 账号类型</th>
            <th scope="col">并发占用</th>
            <th scope="col">状态</th>
            <th scope="col">所属分组</th>
            <th scope="col">倍率</th>
            <th scope="col">用量窗口</th>
            <th scope="col">最近使用</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.id">
            <td>
              <div class="pool-account-cell">
                <span class="pool-account-icon" aria-hidden="true">
                  <Icon name="server" size="sm" />
                </span>
                <div class="pool-account-text">
                  <div class="pool-account-name" :title="row.displayName">{{ row.displayName }}</div>
                  <div class="pool-account-sub" :title="row.secondaryLabel">
                    {{ row.secondaryLabel }}
                  </div>
                </div>
              </div>
            </td>

            <td>
              <div class="pool-platform-cell">
                <div class="pool-platform-line">
                  {{ row.platformLabel }} · {{ row.typeLabel }}
                </div>
                <span class="pool-plan-badge" :class="planBadgeClass(row.planLabel)">
                  {{ row.planLabel }}
                </span>
              </div>
            </td>

            <td>
              <div class="pool-concurrency-cell">
                <div class="pool-concurrency-values">
                  <span class="pool-concurrency-current">{{ row.concurrency.current }}</span>
                  <span class="pool-concurrency-sep">/</span>
                  <span>{{ row.concurrency.max }}</span>
                </div>
                <div
                  class="pool-progress pool-progress-compact"
                  role="progressbar"
                  :aria-label="`账号 #${row.id} 并发占用`"
                  aria-valuemin="0"
                  aria-valuemax="100"
                  :aria-valuenow="row.concurrency.percent"
                >
                  <div
                    class="pool-progress-fill"
                    :class="
                      row.concurrency.current >= row.concurrency.max && row.concurrency.max > 0
                        ? 'pool-progress-fill-warn'
                        : 'pool-progress-fill-cyan'
                    "
                    :style="{ width: `${row.concurrency.percent}%` }"
                  ></div>
                </div>
              </div>
            </td>

            <td>
              <span class="pool-status-badge" :class="`pool-status-${row.statusKind}`">
                <span class="pool-status-dot" aria-hidden="true"></span>
                {{ row.statusLabel }}
              </span>
            </td>

            <td>
              <div v-if="row.groups.length > 0" class="pool-group-pills">
                <span
                  v-for="group in row.groups"
                  :key="group.id"
                  class="pool-group-pill"
                  :title="`分组倍率：${formatMultiplier(group.rateMultiplier)}`"
                >
                  {{ group.name }}
                </span>
              </div>
              <span v-else class="pool-muted-text">未分组</span>
            </td>

            <td>
              <span
                class="pool-rate-pill pool-rate-pill-table"
                :title="getRowRateInfo(row).title"
              >
                <Icon name="bolt" size="xs" />
                {{ getRowRateInfo(row).text }}
              </span>
            </td>

            <td>
              <div class="pool-usage-cell">
                <PoolUsageMeter label="5h" :window="row.fiveHour" />
                <PoolUsageMeter label="7d" :window="row.sevenDay" />
              </div>
            </td>

            <td>
              <span
                class="pool-last-used"
                :title="row.lastUsedAt ? formatDateTime(row.lastUsedAt) : '尚无使用记录'"
              >
                {{ formatRelativeTime(row.lastUsedAt, now) }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<script setup lang="ts">
import Icon from '@/components/icons/Icon.vue'
import PoolUsageMeter from './PoolUsageMeter.vue'
import {
  formatDateTime,
  formatMultiplier,
  formatRelativeTime,
  getRowRateInfo,
  type PoolRow,
} from '../poolModel'

defineProps<{
  rows: PoolRow[]
  now: number
}>()

function planBadgeClass(planLabel: string): string {
  if (planLabel.includes('Pro')) return 'pool-plan-pro'
  if (planLabel === 'Plus') return 'pool-plan-plus'
  return 'pool-plan-default'
}
</script>
