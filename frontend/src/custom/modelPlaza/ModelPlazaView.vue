<template>
  <component :is="isEmbedded ? AppLayout : 'div'">
    <div class="inv-plaza inv-cockpit w-full max-w-none" :class="{ 'plaza-public': !isEmbedded, 'mplaza-embedded': isEmbedded }">
      <PlazaHeader
        v-if="!isEmbedded" v-model:theme="theme" :is-logged-in="isLoggedIn"
        :dashboard-path="dashboardPath" :user-email="userEmail"
      />
      <header class="inv-cockpit-head">
        <div>
          <div class="inv-cockpit-title-row">
            <h1 class="inv-cockpit-title">模型广场</h1>
            <span v-if="!status.loading && !status.error && !status.authRequired" class="inv-status">
              <span v-if="models.length" class="inv-dot inv-dot--emerald"></span>
              {{ models.length }} 个在线模型{{ primaryGroupSummary ? ` · ${primaryGroupSummary}` : '' }}
            </span>
          </div>
          <p class="inv-cockpit-desc mt-1">实时展示网关在线模型、分组折扣实付价、272K 上下文阶梯与 Service Tier 档位。</p>
        </div>
        <div class="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <EndpointPill v-if="!isEmbedded" />
          <RouterLink v-else to="/keys" class="inv-btn-ghost">管理密钥</RouterLink>
          <PlazaUnitControl v-model:token-unit="tokenUnit" />
          <div class="inv-segmented" role="group" aria-label="模型视图">
            <button v-for="mode in views" :key="mode.key" type="button" class="inv-segmented-btn"
              :aria-pressed="viewMode === mode.key" :class="{ 'inv-segmented-btn--active': viewMode === mode.key }"
              @click="viewMode = mode.key"
            >{{ mode.label }}</button>
          </div>
        </div>
      </header>
      <PlazaLoadingView v-if="status.loading" />
      <div v-else-if="status.authRequired" class="mplaza-root" :class="{ dark: isDark }">
        <PlazaAuthGate :site-name="siteName" :redirect="route.fullPath" />
      </div>
      <div v-else-if="status.error" role="alert" class="inv-bento-card items-center gap-3">
        {{ status.error }}
        <button type="button" class="inv-btn-ghost" @click="loadPlaza">重新加载</button>
      </div>
      <template v-else>
        <section class="inv-bento-card gap-3" aria-label="模型筛选">
          <div class="flex flex-wrap items-center gap-3">
            <PlazaSearchBar v-model="searchInput" :disabled="!!selectedModel" />
            <div class="flex flex-wrap gap-1.5" role="group" aria-label="模型能力">
              <button
                v-for="facet in facets" :key="facet.key" type="button" class="plaza-facet"
                :aria-pressed="category === facet.key"
                @click="category = category === facet.key ? 'all' : facet.key"
              >{{ facet.label }} <span>{{ facet.count }}</span></button>
            </div>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="inv-cockpit-desc mr-1">分组</span>
              <template v-if="plaza.groups.length > 1">
                <button class="plaza-facet" type="button" :aria-pressed="groupId === null" @click="groupId = null">全部分组</button>
                <button v-for="group in plaza.groups" :key="group.id" type="button" class="plaza-facet"
                  :aria-pressed="groupId === group.id" @click="groupId = groupId === group.id ? null : group.id"
                >{{ groupSummary(group) }}</button>
              </template>
              <span v-else-if="plaza.groups.length" class="inv-status">{{ groupSummary(plaza.groups[0]) }}</span>
              <span v-else>—</span>
            </div>
            <div class="flex items-center gap-3">
              <button v-if="hasActiveFilters" class="inv-link-action" type="button" @click="reset">重置</button>
              <span class="inv-cockpit-desc" aria-live="polite">{{ filteredModels.length }} 项</span>
              <Select v-model="sortBy" :options="sortOptions" aria-label="模型排序" class="plaza-sort" />
            </div>
          </div>
        </section>
        <div v-if="!filteredModels.length" class="inv-bento-card items-center gap-3 text-sm" role="status">
          {{ models.length ? '没有匹配的模型，请调整搜索词或筛选条件。' : '暂无在线模型' }}
          <button v-if="hasActiveFilters" type="button" class="inv-btn-ghost" @click="reset">清空筛选</button>
        </div>
        <PlazaModelTable v-else-if="viewMode === 'table'" :models="pagedModels" :token-unit="tokenUnit" @select="selectedKey = $event.key" />
        <div v-else class="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          <PlazaModelCard v-for="model in pagedModels" :key="model.key"
            :model="model" :token-unit="tokenUnit" @select="selectedKey = model.key"
          />
        </div>
        <nav v-if="totalPages > 1" class="flex items-center justify-end gap-3 text-sm" aria-label="模型分页">
          <button type="button" class="inv-btn-ghost" :disabled="page <= 1" @click="page--">上一页</button>
          {{ page }} / {{ totalPages }}
          <button type="button" class="inv-btn-ghost" :disabled="page >= totalPages" @click="page++">下一页</button>
        </nav>
      </template>
      <Teleport to="body">
        <div v-if="selectedModel" class="mplaza-root" :class="{ dark: isDark }">
          <PlazaModelDetailDrawer v-model:token-unit="tokenUnit" :model="selectedModel" @close="selectedKey = null" />
        </div>
      </Teleport>
    </div>
  </component>
</template>

<script setup lang="ts">
import Select from '@/components/common/Select.vue'
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import { getModelPlaza } from '@/api/modelPlaza'
import { useAppStore } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'
import catalogJson from './data/modelCatalog.json'
import './styles/plaza.css'
import {
  adaptPlazaResponse,
  firstTier,
  type AdaptedModel,
  type Catalog
} from './lib/adapter'
import type { ModelPlazaGroup } from '@/api/modelPlaza'
import type { PlazaTheme, TokenUnit, ViewMode } from './lib/types'
import { formatRate } from './lib/format'
import { categories } from './lib/categories'
import EndpointPill from '@/custom/shared/EndpointPill.vue'
import PlazaUnitControl from './components/PlazaUnitControl.vue'
import PlazaAuthGate from './components/PlazaAuthGate.vue'
import PlazaHeader from './components/PlazaHeader.vue'
import PlazaLoadingView from './components/PlazaLoadingView.vue'
import PlazaModelCard from './components/PlazaModelCard.vue'
import PlazaModelDetailDrawer from './components/PlazaModelDetailDrawer.vue'
import PlazaModelTable from './components/PlazaModelTable.vue'
import PlazaSearchBar from './components/PlazaSearchBar.vue'
import { brandText, resolveBrandDisplayName } from '@/custom/shared/brand'

const PAGE_SIZE = 48
const catalog = catalogJson as Catalog
const views = [{ key: 'table', label: '列表' }, { key: 'card', label: '卡片' }] as const
const route = useRoute()
const appStore = useAppStore()
const authStore = useAuthStore()

const isLoggedIn = computed(() => authStore.isAuthenticated)
const isEmbedded = computed(() => isLoggedIn.value && route.query.standalone !== '1')
const siteName = computed(
  () => resolveBrandDisplayName(appStore.cachedPublicSettings?.site_name || appStore.siteName)
)
const userEmail = computed(() => authStore.user?.email || undefined)
const dashboardPath = computed(() =>
  authStore.isAdmin ? '/admin/dashboard' : '/dashboard'
)

// ==================== 主题 ====================
function readInitialTheme(): PlazaTheme {
  const saved = localStorage.getItem('theme')
  return saved === 'light' || saved === 'dark' ? saved : 'system'
}

const theme = ref<PlazaTheme>(readInitialTheme())
const systemDark = ref(false)
const documentDark = ref(document.documentElement.classList.contains('dark'))
let mediaQuery: MediaQueryList | null = null
let themeObserver: MutationObserver | null = null

const isDark = computed(() => {
  // 嵌入后台时直接跟随主站主题，避免与侧边栏主题切换不同步
  if (isEmbedded.value) return documentDark.value
  return theme.value === 'dark' || (theme.value === 'system' && systemDark.value)
})

function syncTheme() {
  if (isEmbedded.value) {
    documentDark.value = document.documentElement.classList.contains('dark')
    return
  }
  const dark = isDark.value
  document.documentElement.classList.toggle('dark', dark)
  document.documentElement.classList.toggle('light', !dark)
  if (theme.value === 'system') localStorage.removeItem('theme')
  else localStorage.setItem('theme', theme.value)
}

function onSystemThemeChange(event: MediaQueryListEvent) {
  systemDark.value = event.matches
  syncTheme()
}

watch([theme, isEmbedded], syncTheme)

// ==================== 数据 ====================
const status = reactive({
  loading: true,
  error: null as string | null,
  authRequired: false
})

const plaza = ref<{
  description: string
  groups: ReturnType<typeof adaptPlazaResponse>['groups']
  models: AdaptedModel[]
}>({ description: '', groups: [], models: [] })

async function loadPlaza() {
  status.loading = true
  status.error = null
  status.authRequired = false
  try {
    const data = await getModelPlaza()
    plaza.value = adaptPlazaResponse(data, catalog)
  } catch (error: any) {
    if (error?.status === 401) {
      status.authRequired = true
    } else {
      status.error = brandText(error?.message || '模型广场加载失败，请稍后重试')
    }
  } finally {
    status.loading = false
  }
}

const models = computed(() => plaza.value.models)

// ==================== 搜索 / 筛选 / 排序 / 分页 ====================
const searchInput = ref('')
const category = ref('all')
const groupId = ref<number | null>(null)
const sortOptions = [
  { value: 'default', label: '推荐排序' },
  { value: 'price_asc', label: '输入价格 ↑' },
  { value: 'price_desc', label: '输入价格 ↓' },
  { value: 'context_desc', label: '上下文长度' },
  { value: 'name', label: '名称 A-Z' },
]
const sortBy = ref('default')
const tokenUnit = ref<TokenUnit>('M')
const viewMode = ref<ViewMode>(typeof window === 'undefined' || window.innerWidth >= 768 ? 'table' : 'card')
const page = ref(1)
const selectedKey = ref<string | null>(null)
const selectedModel = computed(() => models.value.find(model => model.key === selectedKey.value))
const hasActiveFilters = computed(() => !!searchInput.value || groupId.value !== null || category.value !== 'all' || sortBy.value !== 'default')

function groupSummary(group: ModelPlazaGroup) {
  return `${group.name} · ${formatRate(group.user_rate_multiplier ?? group.rate_multiplier)}`
}
const primaryGroupSummary = computed(() => {
  const groups = plaza.value.groups
  const selected = groups.find(group => group.id === groupId.value)
  if (selected) return groupSummary(selected)
  if (!groups.length) return ''
  if (groups.length === 1) return groupSummary(groups[0])
  const rates = groups.map(group => group.user_rate_multiplier ?? group.rate_multiplier)
  const min = Math.min(...rates)
  const max = Math.max(...rates)
  return `${groups.length} 个分组 · ${formatRate(min)}${max === min ? '' : ` – ${formatRate(max)}`}`
})

const candidates = computed(() => {
  const query = searchInput.value.trim().toLowerCase()
  return models.value.filter(m => {
    if (groupId.value !== null && m.groupId !== groupId.value) return false
    return !query || m.searchText.includes(query) || m.capabilities.some(cap => cap.includes(query))
      || categories.some(facet => facet.label.includes(query) && facet.test(m))
  })
})
const facets = computed(() => categories.map(facet => ({
  ...facet,
  count: candidates.value.filter(facet.test).length,
})))

function paidInput(model: AdaptedModel) {
  const price = firstTier(model).inputPrice
  return price == null ? null : price * model.rate
}
const filteredModels = computed(() => {
  const facet = categories.find(item => item.key === category.value) || categories[0]
  const list = candidates.value.filter(facet.test)
  if (sortBy.value === 'name') return list.sort((a, b) => a.name.localeCompare(b.name))
  if (sortBy.value === 'context_desc') return list.sort((a, b) => b.contextLength - a.contextLength)
  if (sortBy.value.startsWith('price_')) {
    const sign = sortBy.value === 'price_asc' ? 1 : -1
    return list.sort((a, b) => {
      const x = paidInput(a)
      const y = paidInput(b)
      if (x == null || y == null) return Number(x == null) - Number(y == null)
      return sign * (x - y)
    })
  }
  return list
})
const totalPages = computed(() => Math.ceil(filteredModels.value.length / PAGE_SIZE))
const pagedModels = computed(() => filteredModels.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE))
watch([searchInput, category, groupId, sortBy], () => { page.value = 1 })

function reset() {
  searchInput.value = ''
  category.value = 'all'
  groupId.value = null
  sortBy.value = 'default'
}

onMounted(() => {
  mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
  systemDark.value = mediaQuery.matches
  documentDark.value = document.documentElement.classList.contains('dark')
  themeObserver = new MutationObserver(() => {
    documentDark.value = document.documentElement.classList.contains('dark')
  })
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class']
  })
  syncTheme()
  mediaQuery.addEventListener('change', onSystemThemeChange)
  void appStore.fetchPublicSettings()
  void loadPlaza()
})

onBeforeUnmount(() => {
  mediaQuery?.removeEventListener('change', onSystemThemeChange)
  themeObserver?.disconnect()
  themeObserver = null
})
</script>

<style scoped>
.inv-plaza { font-family: var(--inv-font-sans); color: var(--inv-ink); }
.plaza-public {
  min-height: 100vh;
  background: var(--inv-stage-bg);
  padding: 0 var(--inv-stage-pad-x) 2rem;
}
.plaza-facet, .plaza-sort :deep(.select-trigger) {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 1px solid var(--inv-border);
  border-radius: 9px;
  background: var(--inv-stage-bg);
  color: var(--inv-ink-secondary);
  font-size: 12px;
  padding: 6px 9px;
}
.plaza-sort { min-width: 7rem; }
.plaza-facet span { font-size: 11px; font-variant-numeric: tabular-nums; opacity: .8; }
.plaza-facet:hover { background: var(--inv-surface-subtle); }
.plaza-facet[aria-pressed="true"] {
  color: var(--inv-accent);
  background: var(--inv-accent-soft);
  border-color: var(--inv-accent-border);
}
</style>
