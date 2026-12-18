<template>
  <header class="inv-header">
    <div class="inv-header-inner">
      <!-- 左侧：移动端菜单开关 + 克制面包屑上下文 -->
      <div class="flex min-w-0 items-center gap-3">
        <button
          type="button"
          class="inv-mobile-trigger lg:hidden"
          :aria-label="t('common.toggleMenu')"
          @click="toggleMobileSidebar"
        >
          <Icon name="menu" size="md" />
        </button>

        <div class="inv-breadcrumb">
          <span class="inv-breadcrumb-domain">{{ domainContext.groupTitle }}</span>
          <span class="inv-breadcrumb-sep">/</span>
          <span class="inv-breadcrumb-current">{{ domainContext.pageTitle }}</span>
        </div>
      </div>

      <!-- 右侧：一键复制网关地址 + 公告 + 语言 + 静默余额 + 用户头像菜单 -->
      <div class="flex shrink-0 items-center gap-2 sm:gap-3">
        <button
          v-if="user"
          type="button"
          class="inv-endpoint-pill hidden md:inline-flex"
          :title="`点击复制 API Base URL: ${gatewayEndpoint}`"
          @click="copyEndpoint"
        >
          <span class="inv-dot inv-dot--emerald"></span>
          <span class="inv-endpoint-text">{{ gatewayEndpoint }}</span>
          <span class="inv-endpoint-copy">{{ copied ? '已复制' : '⧉' }}</span>
        </button>

        <AnnouncementBell v-if="user" />

        <LocaleSwitcher />

        <SubscriptionProgressMini v-if="user && subscriptionFeatureEnabled" />

        <!-- 非管理员展示清爽等宽余额 -->
        <router-link
          v-if="user && !isAdmin"
          to="/redeem"
          class="inv-balance-link hidden sm:inline-flex"
          :title="frozenBalance > 0 ? `冻结 $${frozenBalance.toFixed(2)}` : '点击进入充值与订阅'"
        >
          <span class="inv-balance-label">余额</span>
          <span class="inv-balance-val">${{ availableBalance.toFixed(2) }}</span>
        </router-link>

        <!-- 用户菜单 -->
        <div v-if="user" ref="dropdownRef" class="relative">
          <button
            type="button"
            class="inv-user-trigger"
            :aria-label="t('common.userMenu')"
            @click="dropdownOpen = !dropdownOpen"
          >
            <span class="inv-avatar">
              <img
                v-if="avatarUrl"
                :src="avatarUrl"
                :alt="displayName"
                class="h-full w-full object-cover"
              />
              <span v-else>{{ userInitials }}</span>
            </span>
            <span class="inv-user-name hidden sm:inline">{{ displayName }}</span>
            <Icon name="chevronDown" size="xs" class="text-slate-400 hidden sm:block" />
          </button>

          <transition name="dropdown">
            <div v-if="dropdownOpen" class="inv-user-dropdown">
              <div class="inv-dropdown-head">
                <div class="font-medium text-sm truncate" style="color: var(--inv-ink)">
                  {{ displayName }}
                </div>
                <div class="text-xs truncate mt-0.5" style="color: var(--inv-muted)">
                  {{ user.email }}
                </div>
              </div>

              <div class="py-1.5">
                <router-link to="/profile" class="inv-dropdown-item" @click="dropdownOpen = false">
                  <Icon name="user" size="sm" />
                  <span>{{ t('nav.profile') }}</span>
                </router-link>
                <router-link to="/keys" class="inv-dropdown-item" @click="dropdownOpen = false">
                  <Icon name="key" size="sm" />
                  <span>{{ t('nav.apiKeys') }}</span>
                </router-link>
                <router-link
                  v-if="modelPlazaEnabled"
                  :to="{ path: '/model-plaza', query: { embedded: '1' } }"
                  class="inv-dropdown-item"
                  @click="dropdownOpen = false"
                >
                  <Icon name="grid" size="sm" />
                  <span>{{ t('nav.modelPlaza') }}</span>
                </router-link>
                <router-link
                  v-if="isAdmin"
                  :to="route.path.startsWith('/admin') ? '/dashboard' : '/admin/dashboard'"
                  class="inv-dropdown-item"
                  @click="dropdownOpen = false"
                >
                  <Icon name="sparkles" size="sm" />
                  <span>{{ route.path.startsWith('/admin') ? '开发者工作台' : '管理控制台' }}</span>
                </router-link>
                <a
                  v-if="docUrl"
                  :href="docUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="inv-dropdown-item"
                  @click="dropdownOpen = false"
                >
                  <Icon name="book" size="sm" />
                  <span>{{ t('nav.docs') }}</span>
                </a>
              </div>

              <div v-if="showOnboardingButton" class="border-t py-1" style="border-color: var(--inv-hairline)">
                <button type="button" class="inv-dropdown-item w-full" @click="handleReplayGuide">
                  <svg class="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.65">
                    <circle cx="12" cy="12" r="9" />
                    <path stroke-linecap="round" stroke-linejoin="round" d="M9.75 9.25a2.25 2.25 0 113.5 1.85c-.7.48-1.25.95-1.25 1.9M12 16.5h.01" />
                  </svg>
                  <span>{{ t('onboarding.restartTour') }}</span>
                </button>
              </div>

              <div class="border-t py-1" style="border-color: var(--inv-hairline)">
                <button
                  type="button"
                  class="inv-dropdown-item inv-dropdown-item--danger w-full"
                  @click="handleLogout"
                >
                  <svg class="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.65">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15M12 9l-3 3m0 0l3 3m-3-3h12.75" />
                  </svg>
                  <span>{{ t('nav.logout') }}</span>
                </button>
              </div>
            </div>
          </transition>
        </div>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAppStore, useAuthStore, useOnboardingStore } from '@/stores'
import Icon from '@/components/icons/Icon.vue'
import AnnouncementBell from '@/components/common/AnnouncementBell.vue'
import LocaleSwitcher from '@/components/common/LocaleSwitcher.vue'
import SubscriptionProgressMini from '@/components/common/SubscriptionProgressMini.vue'
import { FeatureFlags, isFeatureFlagEnabled } from '@/utils/featureFlags'
import { sanitizeUrl } from '@/utils/url'
import { INVERGE_BRAND } from '@/custom/shared/brand'
import {
  ADMIN_DOMAIN_GROUPS,
  USER_DOMAIN_GROUPS,
  matchesDomainItem,
} from '@/custom/shared/domainNav'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const appStore = useAppStore()
const authStore = useAuthStore()
const onboardingStore = useOnboardingStore()

const dropdownOpen = ref(false)
const dropdownRef = ref<HTMLElement | null>(null)
const copied = ref(false)

const user = computed(() => authStore.user)
const isAdmin = computed(() => authStore.isAdmin)
const availableBalance = computed(() => Number(user.value?.balance || 0))
const frozenBalance = computed(() => Number(user.value?.frozen_balance || 0))

const avatarUrl = computed(() =>
  sanitizeUrl(user.value?.avatar_url || '', { allowRelative: true, allowDataUrl: true }),
)

const displayName = computed(() => {
  if (!user.value) return ''
  return user.value.username || user.value.email?.split('@')[0] || 'User'
})

const userInitials = computed(() => {
  const name = displayName.value.trim()
  return name ? name.slice(0, 1).toUpperCase() : 'U'
})

const gatewayEndpoint = computed(() => {
  const configured = appStore.cachedPublicSettings?.api_base_url?.trim()
  if (!configured) return INVERGE_BRAND.defaultEndpoint
  return configured.endsWith('/v1') ? configured : `${configured.replace(/\/+$/, '')}/v1`
})

const docUrl = computed(() =>
  sanitizeUrl(appStore.docUrl || '', { allowRelative: true }),
)
const modelPlazaEnabled = computed(() => isFeatureFlagEnabled(FeatureFlags.modelPlaza))
const subscriptionFeatureEnabled = computed(() =>
  isFeatureFlagEnabled(FeatureFlags.subscription),
)
const showOnboardingButton = computed(
  () => !authStore.isSimpleMode && user.value?.role === 'admin',
)

const domainContext = computed(() => {
  const groups =
    isAdmin.value && route.path.startsWith('/admin')
      ? ADMIN_DOMAIN_GROUPS
      : USER_DOMAIN_GROUPS
  for (const g of groups) {
    for (const item of g.items) {
      if (matchesDomainItem(route.path, item)) {
        const sub = item.subTabs.find((s) => s.path === route.path)
        return {
          groupTitle: g.title,
          pageTitle: sub ? `${item.label} · ${sub.label}` : item.label,
        }
      }
    }
  }
  const titleKey = route.meta.titleKey as string | undefined
  return {
    groupTitle: isAdmin.value && route.path.startsWith('/admin') ? '控制台' : '工作台',
    pageTitle: titleKey ? t(titleKey) : ((route.meta.title as string) || INVERGE_BRAND.nameEn),
  }
})

async function copyEndpoint() {
  try {
    await navigator.clipboard.writeText(gatewayEndpoint.value)
    copied.value = true
    setTimeout(() => {
      copied.value = false
    }, 1800)
  } catch {
    // 忽略剪切板权限异常
  }
}

function toggleMobileSidebar() {
  appStore.toggleMobileSidebar()
}

function handleReplayGuide() {
  dropdownOpen.value = false
  setTimeout(() => onboardingStore.replay(), 120)
}

async function handleLogout() {
  dropdownOpen.value = false
  try {
    await authStore.logout()
  } finally {
    await router.push('/login')
  }
}

function handleClickOutside(event: MouseEvent) {
  if (dropdownRef.value && !dropdownRef.value.contains(event.target as Node)) {
    dropdownOpen.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', handleClickOutside)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleClickOutside)
})
</script>

<style scoped>
.inv-header {
  padding: 0 1.5rem;
  border-bottom: 1px solid var(--inv-hairline);
}

@media (min-width: 768px) {
  .inv-header {
    padding: 0 2.5rem;
  }
}

@media (min-width: 1280px) {
  .inv-header {
    padding: 0 3rem;
  }
}

.inv-header-inner {
  max-width: 1480px;
  margin: 0 auto;
  height: 3.75rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.inv-mobile-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0.45rem;
  border-radius: 9px;
  color: var(--inv-ink-secondary);
}

@media (min-width: 1024px) {
  .inv-mobile-trigger {
    display: none;
  }
}

.inv-breadcrumb {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
  font-size: 0.8125rem;
}

.inv-breadcrumb-domain {
  color: var(--inv-faint);
  white-space: nowrap;
}

.inv-breadcrumb-sep {
  color: var(--inv-faint);
  opacity: 0.5;
}

.inv-breadcrumb-current {
  color: var(--inv-ink);
  font-weight: 550;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.inv-endpoint-pill {
  align-items: center;
  gap: 0.5rem;
  padding: 0.35rem 0.7rem;
  border-radius: 9px;
  background: var(--inv-surface-subtle);
  border: 1px solid var(--inv-border);
  font-family: var(--inv-font-mono);
  font-size: 0.75rem;
  color: var(--inv-ink-secondary);
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.inv-endpoint-pill:hover {
  border-color: var(--inv-border-strong);
  background: var(--inv-surface-hover);
}

.inv-endpoint-text {
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.inv-endpoint-copy {
  color: var(--inv-accent);
  font-family: var(--inv-font-sans);
  font-size: 0.72rem;
  font-weight: 560;
}

.inv-balance-link {
  align-items: baseline;
  gap: 0.375rem;
  padding: 0.35rem 0.65rem;
  border-radius: 9px;
  background: var(--inv-surface-subtle);
  border: 1px solid var(--inv-border);
  font-variant-numeric: tabular-nums;
  transition: border-color 0.14s ease;
}

.inv-balance-link:hover {
  border-color: var(--inv-border-strong);
}

.inv-balance-label {
  font-size: 0.72rem;
  color: var(--inv-muted);
}

.inv-balance-val {
  font-size: 0.8125rem;
  font-weight: 620;
  color: var(--inv-ink);
}

.inv-user-trigger {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.28rem 0.5rem 0.28rem 0.28rem;
  border-radius: 9999px;
  border: 1px solid transparent;
  transition: background-color 0.14s ease, border-color 0.14s ease;
}

.inv-user-trigger:hover {
  background: var(--inv-surface-subtle);
  border-color: var(--inv-border);
}

.inv-avatar {
  width: 1.75rem;
  height: 1.75rem;
  border-radius: 9999px;
  overflow: hidden;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--inv-accent-soft);
  color: var(--inv-accent);
  font-size: 0.75rem;
  font-weight: 650;
}

.inv-user-name {
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.8125rem;
  font-weight: 520;
  color: var(--inv-ink);
}

.inv-user-dropdown {
  position: absolute;
  right: 0;
  top: calc(100% + 0.5rem);
  z-index: 50;
  width: 14rem;
  border-radius: 14px;
  background: var(--inv-stage-bg);
  border: 1px solid var(--inv-border-strong);
  box-shadow: var(--inv-stage-shadow);
  overflow: hidden;
}

.inv-dropdown-head {
  padding: 0.75rem 1rem;
  border-bottom: 1px solid var(--inv-hairline);
}

.inv-dropdown-item {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  padding: 0.5rem 1rem;
  font-size: 0.8125rem;
  color: var(--inv-ink-secondary);
  transition: background-color 0.12s ease, color 0.12s ease;
}

.inv-dropdown-item:hover {
  background: var(--inv-surface-subtle);
  color: var(--inv-ink);
}

.inv-dropdown-item--danger {
  color: var(--inv-coral);
}

.inv-dropdown-item--danger:hover {
  background: var(--inv-rose-soft);
  color: var(--inv-coral);
}

/* 隐藏顶栏语言切换器中的高饱和度国旗 Emoji，仅保留克制的单色 ZH / EN 字母缩写 */
.inv-header :deep(button > .text-base) {
  display: none;
}
</style>
