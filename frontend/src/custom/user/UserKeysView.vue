<template>
  <div class="inv-keys">
    <Teleport :to="target || 'body'" :disabled="!target">
      <header class="inv-cockpit-head inv-keys-masthead">
        <div>
          <h1 class="inv-cockpit-title">API 密钥</h1>
          <p class="inv-cockpit-desc mt-1">管理接入凭证、分组路由与调用配额上限。</p>
        </div>
        <div class="inv-key-endpoints" aria-label="API 接入地址">
          <EndpointChip name="CF 优化线路" :endpoint="INVERGE_BRAND.cfEndpoint" />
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
import UpstreamKeysView from '../../views/user/KeysView.vue'
import EndpointChip from '@/custom/shared/EndpointChip.vue'
import { useStageMasthead } from '@/custom/layout/stageSlot'
import { INVERGE_BRAND } from '@/custom/shared/brand'

const target = useStageMasthead()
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

@media (max-width: 767px) {
  .inv-key-endpoints { justify-content: flex-start; }
}
</style>
