<template>
  <section class="inv-pool-cockpit" aria-label="账号池容量与代理节点状态">
    <!-- 雕塑感 4 栏无框容量核心指标 -->
    <div class="inv-kpi-band">
      <div class="inv-kpi-item">
        <span class="inv-kpi-label">可用并发通道</span>
        <div class="inv-kpi-value">
          {{ summary.availableConcurrency }}
          <span class="inv-kpi-unit">/ {{ summary.configuredConcurrency }} 路</span>
        </div>
        <div class="inv-kpi-meta">
          <span class="inv-dot inv-dot--emerald"></span>
          <span>{{ summary.healthyAccounts }} 正常</span>
          <span>·</span>
          <span>{{ summary.cooldownAccounts }} 限流冷却 (429)</span>
          <template v-if="summary.errorAccounts > 0">
            <span>·</span>
            <span>{{ summary.errorAccounts }} 凭证失效 (401)</span>
          </template>
        </div>
      </div>

      <div class="inv-kpi-item">
        <span class="inv-kpi-label">5 小时剩余窗口配额</span>
        <div class="inv-kpi-value">{{ formatUsd(summary.remaining5hUsd) }}</div>
        <div class="inv-kpi-meta">
          <span>单账号基准 ${{ PLUS_5H_ANCHOR_USD.toFixed(0) }} / 5h</span>
        </div>
      </div>

      <div class="inv-kpi-item">
        <span class="inv-kpi-label">7 日剩余窗口配额</span>
        <div class="inv-kpi-value">{{ formatUsd(summary.remaining7dUsd) }}</div>
        <div class="inv-kpi-meta">
          <span>Plus ${{ PLUS_7D_ANCHOR_USD }} · Pro 100 ${{ PRO5X_7D_ANCHOR_USD }}</span>
        </div>
      </div>

      <div class="inv-kpi-item">
        <span class="inv-kpi-label">最近窗口重置恢复</span>
        <template v-if="nextRecovery">
          <div class="inv-kpi-value">
            {{ formatRelativeFuture(nextRecovery.resetAt, now) }}
          </div>
          <div class="inv-kpi-meta">
            <span class="inv-dot inv-dot--indigo"></span>
            <span>
              {{ nextRecovery.name }} 解封 {{ nextRecovery.slots }} 路 (+${{
                nextRecovery.unlockUsd.toFixed(0)
              }})
            </span>
          </div>
        </template>
        <template v-else>
          <div class="inv-kpi-value">全池畅通</div>
          <div class="inv-kpi-meta">
            <span>当前无限流排队恢复节点</span>
          </div>
        </template>
      </div>
    </div>

    <!-- 静态住宅代理风控健康条（仅当拉取到代理列表时静默呈现） -->
    <div v-if="proxyHealthItems.length > 0" class="inv-proxy-strip">
      <div class="inv-proxy-strip-head">
        <span class="text-xs font-medium" style="color: var(--inv-muted)">
          静态住宅代理关联态势 ({{ proxyHealthItems.length }})
        </span>
        <a href="/admin/proxies" class="inv-link-action">
          <span>管理代理节点</span>
          <span aria-hidden="true">→</span>
        </a>
      </div>

      <div class="inv-proxy-grid">
        <div
          v-for="px in proxyHealthItems"
          :key="px.id"
          class="inv-proxy-chip"
          :class="{ 'inv-proxy-chip--warn': px.errorCount > 0 }"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="inline-flex items-center gap-1.5 font-medium text-xs truncate">
              <span
                class="inv-dot"
                :class="
                  px.errorCount > 0
                    ? 'inv-dot--amber'
                    : px.activeCount > 0
                      ? 'inv-dot--emerald'
                      : ''
                "
              ></span>
              <span>{{ px.name }}</span>
            </span>
            <span
              v-if="px.latencyMs"
              class="text-[11px] tabular-nums"
              style="color: var(--inv-faint)"
            >
              {{ px.latencyMs }}ms
            </span>
          </div>
          <div class="mt-1 flex items-center justify-between text-[11px] tabular-nums" style="color: var(--inv-muted)">
            <span>绑定 {{ px.boundCount }} 号</span>
            <span v-if="px.errorCount > 0" style="color: var(--inv-amber)">
              {{ px.errorCount }} 个 401 异常
            </span>
            <span v-else-if="px.cooldownCount > 0" style="color: var(--inv-faint)">
              {{ px.cooldownCount }} 冷却
            </span>
            <span v-else style="color: var(--inv-faint)">健康</span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { AccountListItem, AccountUsageInfo, Proxy } from '@/types'
import {
  PLUS_5H_ANCHOR_USD,
  PLUS_7D_ANCHOR_USD,
  PRO5X_7D_ANCHOR_USD,
  estimateAccountHeadroom,
  summarizePoolHeadroom,
} from '@/custom/shared/costEngine'
import { formatRelativeFuture, formatUsd } from '@/custom/shared/formatters'

const props = defineProps<{
  accounts: AccountListItem[]
  usageByAccountId: Record<string, AccountUsageInfo>
  proxies: Proxy[]
  now: number
}>()

const summary = computed(() =>
  summarizePoolHeadroom(props.accounts, props.usageByAccountId, props.now),
)

const nextRecovery = computed(() => summary.value.upcomingRecoveries[0] ?? null)

const proxyHealthItems = computed(() => {
  if (!props.proxies.length) return []
  const byProxy = new Map<
    number,
    { boundCount: number; activeCount: number; cooldownCount: number; errorCount: number }
  >()
  for (const acc of props.accounts) {
    if (typeof acc.proxy_id !== 'number') continue
    const slot = byProxy.get(acc.proxy_id) ?? {
      boundCount: 0,
      activeCount: 0,
      cooldownCount: 0,
      errorCount: 0,
    }
    const est = estimateAccountHeadroom(
      acc,
      props.usageByAccountId[String(acc.id)],
      props.now,
    )
    slot.boundCount += 1
    if (est.isError) slot.errorCount += 1
    else if (est.isCooldown) slot.cooldownCount += 1
    else if (est.healthy) slot.activeCount += 1
    byProxy.set(acc.proxy_id, slot)
  }

  return [...props.proxies]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((p) => {
      const stat = byProxy.get(p.id) ?? {
        boundCount: p.account_count ?? 0,
        activeCount: 0,
        cooldownCount: 0,
        errorCount: 0,
      }
      return {
        id: p.id,
        name: p.name,
        latencyMs: p.latency_ms,
        ...stat,
      }
    })
})
</script>

<style scoped>
.inv-pool-cockpit {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.inv-proxy-strip {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.inv-proxy-strip-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.inv-proxy-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(156px, 1fr));
  gap: 0.625rem;
}

.inv-proxy-chip {
  padding: 0.65rem 0.85rem;
  border-radius: 11px;
  background: var(--inv-surface-subtle);
  border: 1px solid var(--inv-border);
  transition: border-color 0.14s ease;
}

.inv-proxy-chip--warn {
  border-color: rgba(245, 158, 11, 0.38);
}
</style>
