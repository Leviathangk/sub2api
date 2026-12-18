<template>
  <aside
    class="inv-sidebar"
    :class="[
      sidebarCollapsed ? 'inv-sidebar--collapsed' : 'inv-sidebar--expanded',
      { '-translate-x-full lg:translate-x-0': !mobileOpen },
    ]"
  >
    <!-- 品牌头部：点击回到当前视角总览页 -->
    <div class="inv-sidebar-brand">
      <router-link
        :to="isAdminPerspective ? '/admin/dashboard' : '/dashboard'"
        class="inv-sidebar-brand-link"
        :title="brandTitle"
        @click="closeMobileIfOpen"
      >
        <InvergeLogo
          :size="24"
          :compact="sidebarCollapsed"
          :subtitle="brandSubtitle"
        />
      </router-link>
    </div>

    <!-- 分组主导航（管理态 4×2 域 / 开发者态 3 组 7 项） -->
    <nav
      v-if="!hideForBackendMode"
      ref="sidebarNavRef"
      class="inv-sidebar-nav"
      aria-label="主导航"
    >
      <div
        v-for="group in activeGroups"
        :key="group.key"
        class="inv-nav-group"
      >
        <div
          class="inv-nav-group-title"
          :class="{ 'inv-nav-group-title--collapsed': sidebarCollapsed }"
        >
          <span>{{ group.title }}</span>
        </div>

        <router-link
          v-for="item in group.items"
          :key="item.key"
          :to="
            item.defaultQuery
              ? { path: item.defaultPath, query: item.defaultQuery }
              : item.defaultPath
          "
          class="inv-nav-link"
          :class="{
            'inv-nav-link--active': isItemActive(item),
            'inv-nav-link--collapsed': sidebarCollapsed,
          }"
          :title="sidebarCollapsed ? item.label : undefined"
          :id="resolveTourId(item)"
          :data-tour="resolveDataTour(item)"
          @click="handleNavClick(item)"
        >
          <svg
            class="inv-nav-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.65"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path
              v-for="(d, idx) in getIconPaths(item.iconName)"
              :key="idx"
              :d="d"
            />
          </svg>
          <span v-if="!sidebarCollapsed" class="inv-nav-label">{{ item.label }}</span>
        </router-link>
      </div>

      <!-- 后台动态自定义菜单项（若配置） -->
      <div v-if="extraCustomItems.length > 0" class="inv-nav-group">
        <div
          class="inv-nav-group-title"
          :class="{ 'inv-nav-group-title--collapsed': sidebarCollapsed }"
        >
          <span>扩展</span>
        </div>
        <router-link
          v-for="cm in extraCustomItems"
          :key="cm.id"
          :to="`/custom/${cm.id}`"
          class="inv-nav-link"
          :class="{
            'inv-nav-link--active': route.path === `/custom/${cm.id}`,
            'inv-nav-link--collapsed': sidebarCollapsed,
          }"
          :title="sidebarCollapsed ? cm.label : undefined"
          @click="closeMobileIfOpen"
        >
          <span
            v-if="cm.icon_svg"
            class="inv-nav-icon inv-custom-svg"
            v-html="sanitizeSvg(cm.icon_svg)"
          ></span>
          <span v-else class="inv-dot inv-dot--indigo"></span>
          <span v-if="!sidebarCollapsed" class="inv-nav-label">{{ cm.label }}</span>
        </router-link>
      </div>
    </nav>

    <!-- 底部静默控制区：视角切换 / 公开查额度 + 主题与折叠 -->
    <div class="inv-sidebar-footer">
      <router-link
        v-if="isAdmin"
        :to="isAdminPerspective ? '/dashboard' : '/admin/dashboard'"
        class="inv-perspective-link"
        :class="{ 'inv-perspective-link--collapsed': sidebarCollapsed }"
        :title="isAdminPerspective ? '切换至开发者工作台' : '返回管理控制台'"
        @click="closeMobileIfOpen"
      >
        <span v-if="!sidebarCollapsed" class="inv-perspective-text">
          {{ isAdminPerspective ? '转反智能 · 切换开发者视图' : '返回管理控制台' }}
        </span>
        <span class="inv-perspective-arrow" aria-hidden="true">↗</span>
      </router-link>

      <router-link
        v-else
        to="/key-usage"
        class="inv-perspective-link"
        :class="{ 'inv-perspective-link--collapsed': sidebarCollapsed }"
        title="免登录密钥额度查询"
        @click="closeMobileIfOpen"
      >
        <span v-if="!sidebarCollapsed" class="inv-perspective-text">
          免登录额度查询
        </span>
        <span class="inv-perspective-arrow" aria-hidden="true">↗</span>
      </router-link>

      <div class="inv-footer-controls" :class="{ 'inv-footer-controls--collapsed': sidebarCollapsed }">
        <button
          type="button"
          class="inv-icon-btn"
          :title="isDark ? '切换浅色模式' : '切换深色模式'"
          @click="toggleTheme"
        >
          <svg
            v-if="isDark"
            class="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
          >
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
          </svg>
          <svg
            v-else
            class="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
          >
            <path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />
          </svg>
          <span v-if="!sidebarCollapsed" class="text-xs">{{ isDark ? '浅色' : '深色' }}</span>
        </button>

        <button
          type="button"
          class="inv-icon-btn"
          :title="sidebarCollapsed ? '展开导航栏' : '收起导航栏'"
          @click="toggleSidebar"
        >
          <svg
            class="h-4 w-4 transition-transform"
            :class="{ 'rotate-180': sidebarCollapsed }"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
          >
            <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7M19 5v14" />
          </svg>
          <span v-if="!sidebarCollapsed" class="text-xs">收起</span>
        </button>
      </div>
    </div>
  </aside>

  <!-- 移动端遮罩 -->
  <transition name="fade">
    <div
      v-if="mobileOpen"
      class="fixed inset-0 z-30 bg-slate-950/45 backdrop-blur-[2px] lg:hidden"
      @click="closeMobile"
    ></div>
  </transition>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import {
  useAdminSettingsStore,
  useAppStore,
  useAuthStore,
  useOnboardingStore,
} from '@/stores'
import { useBatchImageAccess } from '@/composables/useBatchImageAccess'
import { FeatureFlags, makeSidebarFlag } from '@/utils/featureFlags'
import { sanitizeSvg } from '@/utils/sanitize'
import InvergeLogo from '@/custom/shared/InvergeLogo.vue'
import { INVERGE_BRAND, resolveBrandDisplayName } from '@/custom/shared/brand'
import {
  ADMIN_DOMAIN_GROUPS,
  USER_DOMAIN_GROUPS,
  matchesDomainItem,
  resolveResolvedGroups,
  type DomainFlagMap,
  type DomainPrimaryNavItem,
} from '@/custom/shared/domainNav'

const route = useRoute()
const appStore = useAppStore()
const authStore = useAuthStore()
const onboardingStore = useOnboardingStore()
const adminSettingsStore = useAdminSettingsStore()
const { canUseBatchImage, refreshBatchImageAccess } = useBatchImageAccess()

const sidebarCollapsed = computed(() => appStore.sidebarCollapsed)
const mobileOpen = computed(() => appStore.mobileOpen)
const isAdmin = computed(() => authStore.isAdmin)
const hideForBackendMode = computed(() => !isAdmin.value && appStore.backendModeEnabled)

// 管理员处于 /admin/* 时展示 4×2 管理控制台；切到用户路由时展示开发者工作台菜单
const isAdminPerspective = computed(
  () => isAdmin.value && route.path.startsWith('/admin'),
)

const brandTitle = computed(() => resolveBrandDisplayName(appStore.siteName))
const brandSubtitle = computed(() =>
  isAdminPerspective.value ? `${INVERGE_BRAND.nameZh} · Console` : INVERGE_BRAND.nameZh,
)

const sidebarNavRef = ref<HTMLElement | null>(null)
const isDark = ref(document.documentElement.classList.contains('dark'))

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
  payment: isAdminPerspective.value
    ? Boolean(adminSettingsStore.paymentEnabled)
    : flagPayment() !== false,
  affiliate: flagAffiliate() !== false,
  pluginManagement: flagPluginManagement() !== false,
  availableChannels: flagAvailableChannels() !== false,
  mcp: flagMCP() !== false,
  batchImage: Boolean(canUseBatchImage.value),
}))

const activeGroups = computed(() =>
  resolveResolvedGroups(
    isAdminPerspective.value ? ADMIN_DOMAIN_GROUPS : USER_DOMAIN_GROUPS,
    flags.value,
    authStore.isSimpleMode,
  ),
)

const extraCustomItems = computed(() => {
  if (isAdminPerspective.value) {
    return adminSettingsStore.customMenuItems
      .filter((item) => item.visibility === 'admin')
      .sort((a, b) => a.sort_order - b.sort_order)
  }
  const items = appStore.cachedPublicSettings?.custom_menu_items ?? []
  return items
    .filter((item) => item.visibility === 'user')
    .sort((a, b) => a.sort_order - b.sort_order)
})

function isItemActive(item: DomainPrimaryNavItem): boolean {
  return matchesDomainItem(route.path, item)
}

function resolveTourId(item: DomainPrimaryNavItem): string | undefined {
  if (item.key === 'admin-pool') return 'sidebar-channel-manage'
  if (item.key === 'admin-routing') return 'sidebar-group-manage'
  if (item.key === 'admin-growth') return 'sidebar-wallet'
  return undefined
}

function resolveDataTour(item: DomainPrimaryNavItem): string | undefined {
  if (item.key === 'user-keys') return 'sidebar-my-keys'
  return undefined
}

const ICON_PATHS: Record<DomainPrimaryNavItem['iconName'], string[]> = {
  overview: ['M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5.5v-6h-5v6H4a1 1 0 01-1-1v-9.5z'],
  forecast: [
    'M3 17l5-5 4 3 9-9',
    'M16 6h5v5',
    'M3 20h18',
  ],
  cost: [
    'M12 3v18',
    'M16.5 7.5c0-1.93-2.01-3.5-4.5-3.5S7.5 5.57 7.5 7.5 9.51 11 12 11s4.5 1.57 4.5 3.5S14.49 18 12 18s-4.5-1.57-4.5-3.5',
  ],
  efficiency: [
    'M13 2L4 14h7l-1 8 9-12h-7l1-8z',
  ],
  pool: [
    'M4 6.5A2.5 2.5 0 016.5 4h11A2.5 2.5 0 0120 6.5v3A2.5 2.5 0 0117.5 12h-11A2.5 2.5 0 014 9.5v-3z',
    'M4 14.5A2.5 2.5 0 016.5 12h11a2.5 2.5 0 012.5 2.5v3a2.5 2.5 0 01-2.5 2.5h-11A2.5 2.5 0 014 17.5v-3z',
    'M8 8h.01M8 16h.01',
  ],
  routing: [
    'M6 5a2 2 0 100 4 2 2 0 000-4z',
    'M18 5a2 2 0 100 4 2 2 0 000-4z',
    'M12 15a2 2 0 100 4 2 2 0 000-4z',
    'M7.5 8.5l3.5 6.5M16.5 8.5L13 15',
  ],
  customers: [
    'M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2',
    'M9 11a4 4 0 100-8 4 4 0 000 8z',
    'M22 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75',
  ],
  growth: [
    'M4 8.5A1.5 1.5 0 015.5 7h13A1.5 1.5 0 0120 8.5v2a2 2 0 100 3v2a1.5 1.5 0 01-1.5 1.5h-13A1.5 1.5 0 014 15.5v-2a2 2 0 100-3v-2z',
    'M13 7v10',
  ],
  observability: ['M3 12h4l2.5-6 5 12 2.5-6H21'],
  settings: [
    'M12 15.5A3.5 3.5 0 1012 8.5a3.5 3.5 0 000 7z',
    'M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 01-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z',
  ],
  keys: [
    'M15.5 7.5a4 4 0 11-5.66 5.66L4 19v2h3v-2h2v-2l2.12-2.12A4 4 0 0115.5 7.5z',
    'M16.5 6.5h.01',
  ],
  usage: ['M4 19V5a2 2 0 012-2h12a2 2 0 012 2v14l-3-2-3 2-3-2-3 2-3-2z', 'M8 9h8M8 13h5'],
  plaza: ['M12 2L3 7l9 5 9-5-9-5z', 'M3 17l9 5 9-5', 'M3 12l9 5 9-5'],
  channel: ['M4 18v-5M9 18v-8M14 18V7M19 18V4'],
  wallet: [
    'M3 7.5A2.5 2.5 0 015.5 5h13A2.5 2.5 0 0121 7.5v9a2.5 2.5 0 01-2.5 2.5h-13A2.5 2.5 0 013 16.5v-9z',
    'M3 10h18',
  ],
  profile: [
    'M12 12a4 4 0 100-8 4 4 0 000 8z',
    'M4 20a8 8 0 0116 0',
  ],
}

function getIconPaths(name: DomainPrimaryNavItem['iconName']): string[] {
  return ICON_PATHS[name] || ICON_PATHS.overview
}

function toggleSidebar() {
  appStore.toggleSidebar()
}

function toggleTheme() {
  isDark.value = !isDark.value
  document.documentElement.classList.toggle('dark', isDark.value)
  localStorage.setItem('theme', isDark.value ? 'dark' : 'light')
}

function closeMobile() {
  appStore.setMobileOpen(false)
}

function closeMobileIfOpen() {
  if (mobileOpen.value) {
    setTimeout(() => appStore.setMobileOpen(false), 120)
  }
}

function handleNavClick(item: DomainPrimaryNavItem) {
  closeMobileIfOpen()
  const selector =
    item.key === 'admin-routing'
      ? '#sidebar-group-manage'
      : item.key === 'admin-pool'
        ? '#sidebar-channel-manage'
        : item.key === 'user-keys'
          ? '[data-tour="sidebar-my-keys"]'
          : ''
  if (selector && onboardingStore.isCurrentStep(selector)) {
    onboardingStore.nextStep(500)
  }
}

const savedTheme = localStorage.getItem('theme')
if (
  savedTheme === 'dark' ||
  (!savedTheme && window.matchMedia('(prefers-color-scheme: dark)').matches)
) {
  isDark.value = true
  document.documentElement.classList.add('dark')
}

watch(
  isAdmin,
  (v) => {
    if (v) adminSettingsStore.fetch()
  },
  { immediate: true },
)

onMounted(() => {
  void refreshBatchImageAccess()
  if (isAdmin.value) adminSettingsStore.fetch()
  if (appStore.sidebarScrollTop > 0 && sidebarNavRef.value) {
    void nextTick(() => {
      if (sidebarNavRef.value) sidebarNavRef.value.scrollTop = appStore.sidebarScrollTop
    })
  }
})

onBeforeUnmount(() => {
  if (sidebarNavRef.value) {
    appStore.sidebarScrollTop = sidebarNavRef.value.scrollTop
  }
})
</script>

<style scoped>
.inv-sidebar {
  position: fixed;
  inset: 0 auto 0 0;
  z-index: 40;
  display: flex;
  flex-direction: column;
  background-color: var(--inv-outer-bg);
  transition:
    width 0.22s cubic-bezier(0.22, 1, 0.36, 1),
    transform 0.25s ease;
}

.inv-sidebar--expanded {
  width: 236px;
}

.inv-sidebar--collapsed {
  width: 72px;
}

.inv-sidebar-brand {
  padding: 1.375rem 1.25rem 0.75rem;
}

.inv-sidebar--collapsed .inv-sidebar-brand {
  padding: 1.375rem 0.75rem 0.75rem;
  display: flex;
  justify-content: center;
}

.inv-sidebar-brand-link {
  display: inline-flex;
  align-items: center;
  text-decoration: none;
  transition: opacity 0.15s ease;
}

.inv-sidebar-brand-link:hover {
  opacity: 0.85;
}

.inv-sidebar-nav {
  flex: 1 1 auto;
  overflow-y: auto;
  padding: 0.75rem 0.875rem 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 1.375rem;
  scrollbar-width: none;
}

.inv-sidebar-nav::-webkit-scrollbar {
  display: none;
}

.inv-nav-group {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.inv-nav-group-title {
  padding: 0 0.75rem 0.3rem;
  font-size: 0.6875rem;
  font-weight: 560;
  letter-spacing: 0.08em;
  color: var(--inv-faint);
}

.inv-nav-group-title--collapsed {
  height: 1px;
  padding: 0;
  margin: 0.25rem 0.65rem;
  background: var(--inv-hairline);
  overflow: hidden;
}

.inv-nav-group-title--collapsed span {
  display: none;
}

.inv-nav-link {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.6875rem;
  padding: 0.525rem 0.75rem;
  border-radius: 10px;
  font-size: 0.84375rem;
  font-weight: 470;
  color: var(--inv-ink-secondary);
  border: 1px solid transparent;
  transition:
    background-color 0.14s ease,
    color 0.14s ease,
    border-color 0.14s ease,
    box-shadow 0.14s ease;
}

.inv-nav-link:hover {
  color: var(--inv-ink);
  background-color: color-mix(in oklab, var(--inv-stage-bg) 68%, transparent);
}

.inv-nav-link--active {
  background-color: var(--inv-stage-bg);
  color: var(--inv-accent);
  font-weight: 600;
  border-color: var(--inv-accent-border);
  box-shadow: 0 1px 3px rgba(29, 78, 216, 0.07);
}

.inv-nav-link--active::before {
  content: '';
  position: absolute;
  left: -1px;
  top: 50%;
  transform: translateY(-50%);
  width: 3px;
  height: 15px;
  border-radius: 999px;
  background-color: var(--inv-accent);
}

.inv-nav-link--active .inv-nav-icon {
  color: var(--inv-accent);
}

.inv-nav-link--collapsed {
  justify-content: center;
  padding: 0.6rem;
}

.inv-nav-icon {
  width: 1.0625rem;
  height: 1.0625rem;
  flex-shrink: 0;
  color: var(--inv-muted);
  transition: color 0.14s ease;
}

.inv-nav-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.inv-custom-svg :deep(svg) {
  width: 1.0625rem;
  height: 1.0625rem;
  display: block;
}

.inv-sidebar-footer {
  margin-top: auto;
  padding: 0.875rem 1rem 1.125rem;
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
}

.inv-perspective-link {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
  padding: 0.45rem 0.65rem;
  border-radius: 9px;
  font-size: 0.75rem;
  color: var(--inv-muted);
  border-top: 1px solid var(--inv-hairline);
  padding-top: 0.75rem;
  transition: color 0.14s ease;
}

.inv-perspective-link:hover {
  color: var(--inv-ink);
}

.inv-perspective-link--collapsed {
  justify-content: center;
  padding: 0.5rem 0;
}

.inv-perspective-arrow {
  font-size: 0.75rem;
  color: var(--inv-faint);
}

.inv-footer-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.375rem;
}

.inv-footer-controls--collapsed {
  flex-direction: column;
}

.inv-icon-btn {
  flex: 1 1 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  padding: 0.4rem 0.5rem;
  border-radius: 8px;
  color: var(--inv-muted);
  transition: background-color 0.14s ease, color 0.14s ease;
}

.inv-icon-btn:hover {
  color: var(--inv-ink);
  background-color: color-mix(in oklab, var(--inv-stage-bg) 65%, transparent);
}
</style>
