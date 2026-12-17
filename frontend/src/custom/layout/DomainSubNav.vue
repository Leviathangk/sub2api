<template>
  <nav
    v-if="tabs.length > 1"
    class="inv-subnav"
    aria-label="当前业务域二级导航"
  >
    <div class="inv-subnav-inner">
      <router-link
        v-for="tab in tabs"
        :key="tab.path"
        :to="tab.query ? { path: tab.path, query: tab.query } : tab.path"
        class="inv-subnav-tab"
        :class="{ 'inv-subnav-tab--active': isTabActive(tab.path) }"
      >
        <span>{{ tab.label }}</span>
      </router-link>
    </div>
  </nav>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useAdminSettingsStore, useAuthStore } from '@/stores'
import { useBatchImageAccess } from '@/composables/useBatchImageAccess'
import { FeatureFlags, makeSidebarFlag } from '@/utils/featureFlags'
import {
  ADMIN_DOMAIN_GROUPS,
  USER_DOMAIN_GROUPS,
  findActiveDomainSubTabs,
  resolveResolvedGroups,
  type DomainFlagMap,
} from '@/custom/shared/domainNav'

const route = useRoute()
const authStore = useAuthStore()
const adminSettingsStore = useAdminSettingsStore()
const { canUseBatchImage } = useBatchImageAccess()

const flagChannelMonitor = makeSidebarFlag(FeatureFlags.channelMonitor)
const flagPayment = makeSidebarFlag(FeatureFlags.payment)
const flagAvailableChannels = makeSidebarFlag(FeatureFlags.availableChannels)
const flagSubscription = makeSidebarFlag(FeatureFlags.subscription)
const flagAffiliate = makeSidebarFlag(FeatureFlags.affiliate)
const flagRiskControl = makeSidebarFlag(FeatureFlags.riskControl)
const flagPluginManagement = makeSidebarFlag(FeatureFlags.pluginManagement)
const flagMCP = makeSidebarFlag(FeatureFlags.mcp)

const flags = computed<DomainFlagMap>(() => ({
  ops: adminSettingsStore.opsMonitoringEnabled !== false,
  channelMonitor: flagChannelMonitor() !== false,
  subscription: flagSubscription() !== false,
  riskControl: flagRiskControl() !== false,
  payment: authStore.isAdmin
    ? Boolean(adminSettingsStore.paymentEnabled)
    : flagPayment() !== false,
  affiliate: flagAffiliate() !== false,
  pluginManagement: flagPluginManagement() !== false,
  availableChannels: flagAvailableChannels() !== false,
  mcp: flagMCP() !== false,
  batchImage: Boolean(canUseBatchImage.value),
}))

const isAdminRoute = computed(() => authStore.isAdmin && route.path.startsWith('/admin'))

const resolvedGroups = computed(() =>
  resolveResolvedGroups(
    isAdminRoute.value ? ADMIN_DOMAIN_GROUPS : USER_DOMAIN_GROUPS,
    flags.value,
    authStore.isSimpleMode,
  ),
)

const tabs = computed(() => findActiveDomainSubTabs(route.path, resolvedGroups.value))

function isTabActive(tabPath: string): boolean {
  return route.path === tabPath
}
</script>

<style scoped>
.inv-subnav {
  padding: 0 1.5rem;
  border-bottom: 1px solid var(--inv-hairline);
}

@media (min-width: 768px) {
  .inv-subnav {
    padding: 0 2.5rem;
  }
}

@media (min-width: 1280px) {
  .inv-subnav {
    padding: 0 3rem;
  }
}

.inv-subnav-inner {
  max-width: 1480px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  gap: 1.75rem;
  overflow-x: auto;
  scrollbar-width: none;
}

.inv-subnav-inner::-webkit-scrollbar {
  display: none;
}

.inv-subnav-tab {
  position: relative;
  padding: 0.75rem 0.125rem 0.8125rem;
  font-size: 0.84375rem;
  font-weight: 480;
  color: var(--inv-muted);
  white-space: nowrap;
  transition: color 0.15s ease;
}

.inv-subnav-tab:hover {
  color: var(--inv-ink);
}

.inv-subnav-tab--active {
  color: var(--inv-ink);
  font-weight: 580;
}

.inv-subnav-tab--active::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 2px;
  border-radius: 2px;
  background-color: var(--inv-accent);
}
</style>
