<template>
  <div class="inv-keys">
    <Teleport :to="target || 'body'" :disabled="!target">
      <header class="inv-cockpit-head inv-keys-masthead">
        <div>
          <h1 class="inv-cockpit-title">API 密钥</h1>
          <p class="inv-cockpit-desc mt-1">管理接入凭证、分组路由与调用配额上限。</p>
        </div>
        <div class="inv-key-endpoints" aria-label="API 接入地址">
          <div v-for="item in endpoints" :key="item.name" class="inv-endpoint-chip">
            <span class="inv-endpoint-name">{{ item.name }}</span>
            <span v-if="item.badge" class="inv-endpoint-badge">{{ item.badge }}</span>
            <span class="inv-endpoint-divider" aria-hidden="true">|</span>
            <code class="inv-endpoint-url">{{ item.endpoint }}</code>
            <button
              type="button"
              class="inv-endpoint-action"
              :class="{ 'inv-endpoint-action--done': copiedEndpoint === item.endpoint }"
              :aria-label="copiedEndpoint === item.endpoint ? `${item.name} 地址已复制` : `复制 ${item.name} 地址`"
              :title="copiedEndpoint === item.endpoint ? '已复制' : '复制地址'"
              @click="copyEndpoint(item.endpoint)"
            >
              <Icon :name="copiedEndpoint === item.endpoint ? 'check' : 'copy'" size="xs" />
            </button>
            <a
              class="inv-endpoint-speed"
              :href="speedTestUrl(item.endpoint)"
              target="_blank"
              rel="noopener noreferrer"
              :title="`测速 ${item.name}`"
              :aria-label="`测速 ${item.name}`"
            >
              <Icon name="bolt" size="xs" />
            </a>
          </div>
        </div>
        <div class="flex max-w-full flex-wrap items-center gap-3">
          <RouterLink to="/model-plaza" class="inv-btn-ghost">浏览模型广场 →</RouterLink>
        </div>
      </header>
    </Teleport>
    <UpstreamKeysView />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import UpstreamKeysView from '../../views/user/KeysView.vue'
import Icon from '@/components/icons/Icon.vue'
import { useStageMasthead } from '@/custom/layout/stageSlot'
import { INVERGE_BRAND } from '@/custom/shared/brand'

const target = useStageMasthead()
const endpoints: Array<{ name: string; badge?: string; endpoint: string }> = [
  { name: 'API 端点', badge: '默认', endpoint: INVERGE_BRAND.defaultEndpoint },
  { name: 'CF 优化线路', endpoint: INVERGE_BRAND.cfEndpoint },
]
const copiedEndpoint = ref('')
let copiedTimer: ReturnType<typeof setTimeout> | undefined

function speedTestUrl(endpoint: string): string {
  return `https://www.tcptest.cn/http/${encodeURIComponent(endpoint)}`
}

async function copyEndpoint(endpoint: string) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(endpoint)
    } else {
      const textarea = document.createElement('textarea')
      textarea.value = endpoint
      textarea.setAttribute('readonly', '')
      textarea.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none'
      document.body.appendChild(textarea)
      textarea.select()
      textarea.setSelectionRange(0, endpoint.length)
      const copied = document.execCommand('copy')
      document.body.removeChild(textarea)
      if (!copied) return
    }
    copiedEndpoint.value = endpoint
  } catch {
    return
  }
  if (copiedTimer) clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => { copiedEndpoint.value = '' }, 1800)
}

onBeforeUnmount(() => {
  if (copiedTimer) clearTimeout(copiedTimer)
})
</script>

<style scoped>
.inv-keys-masthead { gap: 0.75rem 1.25rem; }
.inv-key-endpoints {
  display: flex;
  flex: 1 1 24rem;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 0.5rem;
  min-width: 0;
}
.inv-endpoint-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  min-width: 0;
  max-width: 100%;
  padding: 0.34rem 0.5rem 0.34rem 0.7rem;
  border: 1px solid var(--inv-border);
  border-radius: 10px;
  background: var(--inv-surface-subtle);
  font-size: 0.75rem;
  line-height: 1.35;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}
.inv-endpoint-chip:hover {
  border-color: var(--inv-accent-border);
  background: var(--inv-surface-hover);
}
.inv-endpoint-name {
  flex-shrink: 0;
  font-weight: 560;
  color: var(--inv-ink-secondary);
  white-space: nowrap;
}
.inv-endpoint-badge {
  flex-shrink: 0;
  padding: 0.05rem 0.32rem;
  border-radius: 5px;
  background: var(--inv-accent-soft);
  color: var(--inv-accent);
  font-size: 0.625rem;
  font-weight: 600;
  line-height: 1.3;
}
.inv-endpoint-divider {
  flex-shrink: 0;
  color: var(--inv-faint);
  opacity: 0.55;
}
.inv-endpoint-url {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--inv-font-mono);
  font-size: 0.72rem;
  color: var(--inv-muted);
}
.inv-endpoint-action,
.inv-endpoint-speed {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 1.25rem;
  height: 1.25rem;
  border-radius: 6px;
  color: var(--inv-faint);
  transition: color 0.14s ease, background-color 0.14s ease;
}
.inv-endpoint-action:hover {
  background: var(--inv-accent-soft);
  color: var(--inv-accent);
}
.inv-endpoint-action--done,
.inv-endpoint-action--done:hover {
  background: var(--inv-emerald-soft);
  color: var(--inv-emerald);
}
.inv-endpoint-speed:hover {
  background: var(--inv-amber-soft);
  color: var(--inv-amber);
}

@media (max-width: 767px) {
  .inv-key-endpoints { justify-content: flex-start; }
}

.inv-keys :deep(.table-page-layout) { gap: 12px; }
.inv-keys :deep(.table-page-layout:not(.mobile-mode)) { height: calc(100dvh - 13rem); }
.inv-keys :deep(.layout-toolbar) {
  padding: 12px;
  border-radius: 14px;
  border: 1px solid var(--inv-border);
  background: var(--inv-surface-subtle);
}
.inv-keys :deep(.layout-section-filters > div),
.inv-keys :deep(.layout-section-filters > div > .flex),
.inv-keys :deep(.layout-section-actions > div) {
  flex-flow: row wrap;
  align-items: center;
  gap: 8px;
}
.inv-keys :deep(.layout-section-filters > div > .flex:first-child) { flex: 1 1 auto; }
.inv-keys :deep(.layout-section-filters .w-40) { flex: 1 1 9rem; min-width: 0; }
</style>
