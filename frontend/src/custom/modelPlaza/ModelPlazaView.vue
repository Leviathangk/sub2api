<template>
  <component :is="isEmbedded ? AppLayout : 'div'">
    <div
      class="mplaza-root bg-background text-foreground relative min-h-svh overflow-x-clip"
      :class="{ dark: isDark, 'mplaza-embedded': isEmbedded }"
    >
      <PlazaHeader
        v-if="!isEmbedded"
        :site-name="siteName"
        :is-logged-in="isLoggedIn"
        :user-email="userEmail"
        :theme="theme"
        :dashboard-path="dashboardPath"
        @update:theme="theme = $event"
      />

      <div class="relative">
        <div
          v-if="!isEmbedded"
          aria-hidden="true"
          class="pointer-events-none absolute inset-x-0 top-0 h-[600px] opacity-20 dark:opacity-[0.10]"
          :style="backgroundStyle"
        />
        <main
          :class="
            cn(
              'relative mx-auto w-full max-w-[1800px]',
              isEmbedded ? 'pt-0' : 'px-3 pb-8 pt-16 sm:px-6 sm:pb-10 sm:pt-20 xl:px-8'
            )
          "
        >
          <PlazaLoadingView v-if="status.loading" :view-mode="viewMode" />

          <div
            v-else-if="status.error"
            class="flex min-h-[360px] flex-col items-center justify-center gap-4 text-center"
          >
            <div
              class="border-destructive/30 bg-destructive/10 text-destructive rounded-xl border px-6 py-8 text-sm"
            >
              {{ status.error }}
            </div>
            <PlazaButton variant="outline" size="sm" @click="loadPlaza">
              重新加载
            </PlazaButton>
          </div>

          <template v-else>
            <header
              v-if="!isEmbedded"
              class="mx-auto mb-5 max-w-3xl pt-5 text-center sm:mb-10 sm:pt-10"
            >
              <h1 class="text-[clamp(2rem,5.5vw,3.5rem)] leading-[1.15] font-bold tracking-tight">
                模型广场
              </h1>
              <template v-if="status.authRequired">
                <p class="text-muted-foreground/80 mt-3 text-sm sm:mt-4 sm:text-base">
                  登录后查看模型价格与分组倍率
                </p>
              </template>
              <template v-else>
                <p class="text-muted-foreground/80 mt-3 text-sm sm:mt-4 sm:text-base">
                  本站当前已启用 {{ models.length }} 个模型
                </p>
                <p
                  class="text-muted-foreground/60 mx-auto mt-2 max-w-2xl text-xs leading-relaxed sm:text-sm"
                >
                  发现精选 AI 模型，对比价格与能力，选择最适合每个场景的模型。
                </p>
                <PlazaSearchBar
                  v-model="searchInput"
                  placeholder="搜索模型名称、厂商、能力或标签..."
                  class-name="mplaza-searchbar mx-auto mt-4 max-w-2xl sm:mt-6"
                />
              </template>
            </header>
            <div v-else-if="!status.authRequired" class="mplaza-topbar mb-4">
              <PlazaSearchBar
                v-model="searchInput"
                placeholder="搜索模型名称、厂商、能力..."
                class-name="mplaza-searchbar mplaza-topbar-search"
              />
              <div class="mplaza-topbar-toolbar">
                <PlazaToolbar
                  :filtered-count="filteredModels.length"
                  :total-count="models.length"
                  :sort-by="sortBy"
                  :token-unit="tokenUnit"
                  :view-mode="viewMode"
                  :active-filter-count="activeFilterCount"
                  @update:sort-by="sortBy = $event"
                  @update:token-unit="tokenUnit = $event"
                  @update:view-mode="viewMode = $event"
                  @open-filters="mobileFiltersOpen = true"
                />
              </div>
            </div>

            <PlazaAuthGate
              v-if="status.authRequired"
              :site-name="siteName"
              :redirect="route.fullPath"
            />

            <template v-else>
              <div class="grid gap-4 xl:grid-cols-[280px_minmax(0,1fr)]">
                <PlazaFilterSidebar
                  :models="models"
                  :groups="plaza.groups"
                  :filters="filters"
                  :has-active-filters="hasActiveFilters"
                  class-name="hover-scrollbar sticky top-20 hidden max-h-[calc(100dvh-6rem)] self-start overflow-y-auto xl:block"
                  @filter-change="changeFilter"
                  @clear-filters="clearFilters"
                />

                <div class="min-w-0 space-y-4">
                  <PlazaToolbar
                    v-if="!isEmbedded"
                    :filtered-count="filteredModels.length"
                    :total-count="models.length"
                    :sort-by="sortBy"
                    :token-unit="tokenUnit"
                    :view-mode="viewMode"
                    :active-filter-count="activeFilterCount"
                    @update:sort-by="sortBy = $event"
                    @update:token-unit="tokenUnit = $event"
                    @update:view-mode="viewMode = $event"
                    @open-filters="mobileFiltersOpen = true"
                  />

                  <div
                    v-if="filteredModels.length === 0"
                    class="flex min-h-[320px] flex-col items-center justify-center rounded-lg border border-dashed px-6 py-12 text-center"
                  >
                    <PlazaIcon name="Search" class="text-muted-foreground/40 mb-3 size-10" />
                    <h3 class="text-foreground mb-1 text-base font-semibold">没有找到模型</h3>
                    <p class="text-muted-foreground mb-5 max-w-xs text-sm">
                      {{ emptyMessage }}
                    </p>
                    <PlazaButton
                      v-if="hasActiveFilters || searchInput.trim()"
                      variant="outline"
                      size="sm"
                      @click="clearAll"
                    >
                      清除全部筛选
                    </PlazaButton>
                  </div>

                  <div
                    v-else-if="viewMode === 'card'"
                    class="flex flex-col gap-4 sm:gap-5"
                  >
                    <div class="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-3">
                      <PlazaModelCard
                        v-for="model in pagedModels"
                        :key="model.key"
                        :model="model"
                        :token-unit="tokenUnit"
                        @select="selectedKey = $event.key"
                      />
                    </div>
                    <div
                      v-if="totalPages > 1"
                      class="text-muted-foreground flex flex-col items-center justify-between gap-3 border-t px-4 py-3 text-sm sm:flex-row"
                    >
                      <p>第 {{ currentPage }} 页 / 共 {{ totalPages }} 页</p>
                      <div class="flex items-center gap-2">
                        <PlazaButton
                          variant="outline"
                          size="sm"
                          :raw-class="PAGINATION_BUTTON"
                          :disabled="currentPage <= 1"
                          @click="goToPage(currentPage - 1)"
                        >
                          <PlazaIcon name="ChevronLeft" class="size-4" />
                          上一页
                        </PlazaButton>
                        <PlazaButton
                          variant="outline"
                          size="sm"
                          :raw-class="PAGINATION_BUTTON"
                          :disabled="currentPage >= totalPages"
                          @click="goToPage(currentPage + 1)"
                        >
                          下一页
                          <PlazaIcon name="ChevronRight" class="size-4" />
                        </PlazaButton>
                      </div>
                    </div>
                  </div>

                  <div v-else class="space-y-4">
                    <PlazaModelTable
                      :models="filteredModels"
                      :token-unit="tokenUnit"
                      :page="currentPage"
                      :page-size="PAGE_SIZE"
                      @select="selectedKey = $event.key"
                    />
                    <div
                      v-if="totalPages > 1"
                      class="text-muted-foreground flex items-center justify-between gap-3 border-t px-1 py-3 text-sm"
                    >
                      <p>第 {{ currentPage }} 页 / 共 {{ totalPages }} 页</p>
                      <div class="flex items-center gap-2">
                        <PlazaButton
                          variant="outline"
                          size="sm"
                          :raw-class="PAGINATION_BUTTON"
                          :disabled="currentPage <= 1"
                          @click="goToPage(currentPage - 1)"
                        >
                          <PlazaIcon name="ChevronLeft" class="size-4" />
                          上一页
                        </PlazaButton>
                        <PlazaButton
                          variant="outline"
                          size="sm"
                          :raw-class="PAGINATION_BUTTON"
                          :disabled="currentPage >= totalPages"
                          @click="goToPage(currentPage + 1)"
                        >
                          下一页
                          <PlazaIcon name="ChevronRight" class="size-4" />
                        </PlazaButton>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </template>
          </template>
        </main>
      </div>

      <div v-if="mobileFiltersOpen" class="fixed inset-0 z-50 xl:hidden">
        <button
          type="button"
          class="fixed inset-0 bg-black/10 backdrop-blur-xs"
          aria-label="关闭筛选"
          @click="mobileFiltersOpen = false"
        />
        <aside
          class="bg-background text-foreground fixed inset-y-0 left-0 z-50 flex h-dvh w-full flex-col gap-0 overflow-hidden border-r p-0 shadow-none sm:max-w-md"
        >
          <div
            class="border-border/70 bg-background/95 flex items-start justify-between gap-3 border-b px-4 py-3 backdrop-blur sm:px-6 sm:py-4"
          >
            <div>
              <h2 class="text-base font-medium">筛选</h2>
              <p class="text-muted-foreground text-sm">
                按分组、厂商、能力、计费方式和上下文档位筛选模型。
              </p>
            </div>
            <div class="flex shrink-0 items-center gap-1">
              <PlazaButton
                variant="ghost"
                size="sm"
                :disabled="!hasActiveFilters"
                @click="clearFilters"
              >
                <PlazaIcon name="RotateCcw" class="size-3.5" />
                重置
              </PlazaButton>
              <PlazaButton
                variant="ghost"
                size="icon-sm"
                aria-label="关闭筛选"
                @click="mobileFiltersOpen = false"
              >
                <PlazaIcon name="X" class="size-4" />
              </PlazaButton>
            </div>
          </div>
          <div
            class="flex min-h-0 flex-1 flex-col gap-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5"
          >
            <PlazaFilterSidebar
              :models="models"
              :groups="plaza.groups"
              :filters="filters"
              :has-active-filters="hasActiveFilters"
              :show-header="false"
              raw-class="rounded-xl border-0 bg-transparent p-0 shadow-none"
              @filter-change="changeFilter"
              @clear-filters="clearFilters"
            />
          </div>
        </aside>
      </div>

      <PlazaModelDetailDrawer
        v-if="selectedModel"
        :model="selectedModel"
        :token-unit="tokenUnit"
        @close="selectedKey = null"
      />
    </div>
  </component>
</template>

<script setup lang="ts">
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
import { cn } from './lib/cn'
import type {
  PlazaFilters,
  PlazaTheme,
  TokenUnit,
  ViewMode
} from './lib/types'
import PlazaAuthGate from './components/PlazaAuthGate.vue'
import PlazaButton from './components/PlazaButton.vue'
import PlazaFilterSidebar from './components/PlazaFilterSidebar.vue'
import PlazaHeader from './components/PlazaHeader.vue'
import PlazaIcon from './components/PlazaIcon.vue'
import PlazaLoadingView from './components/PlazaLoadingView.vue'
import PlazaModelCard from './components/PlazaModelCard.vue'
import PlazaModelDetailDrawer from './components/PlazaModelDetailDrawer.vue'
import PlazaModelTable from './components/PlazaModelTable.vue'
import PlazaSearchBar from './components/PlazaSearchBar.vue'
import PlazaToolbar from './components/PlazaToolbar.vue'
import { resolveBrandDisplayName } from '@/custom/shared/brand'

const PAGE_SIZE = 12
const catalog = catalogJson as Catalog
const EMPTY_FILTERS: PlazaFilters = {
  group: 'all',
  vendor: 'all',
  tag: 'all',
  pricing: 'all',
  context: 'all'
}

const PAGINATION_BUTTON =
  "group/button inline-flex shrink-0 items-center justify-center border bg-clip-padding font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 border-border bg-background hover:bg-muted hover:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50 h-7 rounded-md px-2.5 text-[0.8rem] [&_svg:not([class*='size-'])]:size-3.5 gap-1.5"

const route = useRoute()
const appStore = useAppStore()
const authStore = useAuthStore()

const isEmbedded = computed(
  () => route.query.embedded === '1' && authStore.isAuthenticated
)
const siteName = computed(
  () => resolveBrandDisplayName(appStore.cachedPublicSettings?.site_name || appStore.siteName)
)
const isLoggedIn = computed(() => authStore.isAuthenticated)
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

watch(theme, syncTheme)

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
      status.error = error?.message || '模型广场加载失败，请稍后重试'
    }
  } finally {
    status.loading = false
  }
}

const models = computed(() => plaza.value.models)

// ==================== 搜索 / 筛选 / 排序 / 分页 ====================
const searchInput = ref('')
const filters = reactive<PlazaFilters>({ ...EMPTY_FILTERS })
const sortBy = ref('default')
const tokenUnit = ref<TokenUnit>('M')
const viewMode = ref<ViewMode>('card')
const page = ref(1)
const selectedKey = ref<string | null>(null)
const mobileFiltersOpen = ref(false)

const hasActiveFilters = computed(() =>
  Object.values(filters).some((value) => value !== 'all')
)
const activeFilterCount = computed(
  () => Object.values(filters).filter((value) => value !== 'all').length
)

const filteredModels = computed<AdaptedModel[]>(() => {
  const query = searchInput.value.trim().toLowerCase()
  let list = models.value.filter((model) => {
    if (query && !model.searchText.includes(query)) return false
    if (filters.group !== 'all' && model.groupName !== filters.group) return false
    if (filters.vendor !== 'all' && model.vendor.name !== filters.vendor) return false
    if (filters.tag !== 'all' && !model.tags.includes(filters.tag)) return false
    if (filters.pricing !== 'all') {
      const mode = (model.billingMode || 'token') === 'token' ? 'token' : 'request'
      if (mode !== filters.pricing) return false
    }
    if (filters.context !== 'all') {
      const tiered = model.intervals.length > 1
      if (filters.context === 'tiered' && !tiered) return false
      if (filters.context === 'fixed' && tiered) return false
    }
    return true
  })

  const priceOf = (model: AdaptedModel) => {
    const price = firstTier(model)?.inputPrice
    if (price == null) return Number.POSITIVE_INFINITY
    return Number(price) * Number(model.rate || 1)
  }

  if (sortBy.value === 'name') {
    list = [...list].sort((a, b) => a.name.localeCompare(b.name))
  } else if (sortBy.value === 'price_asc') {
    list = [...list].sort(
      (a, b) => priceOf(a) - priceOf(b) || a.name.localeCompare(b.name)
    )
  } else if (sortBy.value === 'price_desc') {
    list = [...list].sort(
      (a, b) => priceOf(b) - priceOf(a) || a.name.localeCompare(b.name)
    )
  } else if (sortBy.value === 'context_desc') {
    list = [...list].sort(
      (a, b) => b.contextLength - a.contextLength || a.name.localeCompare(b.name)
    )
  }
  return list
})

watch(
  [
    searchInput,
    () => filters.group,
    () => filters.vendor,
    () => filters.tag,
    () => filters.pricing,
    () => filters.context,
    sortBy
  ],
  () => {
    page.value = 1
  }
)

const totalPages = computed(() =>
  Math.max(1, Math.ceil(filteredModels.value.length / PAGE_SIZE))
)
const currentPage = computed(() => Math.min(page.value, totalPages.value))
const pagedModels = computed(() => {
  const start = (currentPage.value - 1) * PAGE_SIZE
  return filteredModels.value.slice(start, start + PAGE_SIZE)
})

const selectedModel = computed(
  () => models.value.find((model) => model.key === selectedKey.value) || null
)

const emptyMessage = computed(() => {
  const query = searchInput.value.trim()
  return query
    ? `没有与“${query}”匹配的模型，请调整搜索词或筛选条件。`
    : '当前筛选条件下没有模型。'
})

function changeFilter(key: keyof PlazaFilters, value: string) {
  filters[key] = value
}

function clearFilters() {
  Object.assign(filters, EMPTY_FILTERS)
}

function clearAll() {
  Object.assign(filters, EMPTY_FILTERS)
  searchInput.value = ''
}

function goToPage(next: number) {
  page.value = Math.min(totalPages.value, Math.max(1, next))
}

const backgroundStyle = {
  background: [
    'radial-gradient(ellipse 60% 50% at 20% 20%, oklch(0.72 0.18 250 / 80%) 0%, transparent 70%)',
    'radial-gradient(ellipse 50% 40% at 80% 15%, oklch(0.65 0.15 200 / 60%) 0%, transparent 70%)',
    'radial-gradient(ellipse 40% 35% at 50% 70%, oklch(0.70 0.12 280 / 40%) 0%, transparent 70%)'
  ].join(', '),
  maskImage: 'linear-gradient(to bottom, black 40%, transparent 100%)',
  WebkitMaskImage: 'linear-gradient(to bottom, black 40%, transparent 100%)'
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

<style>
/* 嵌入后台主区域时透明承载，避免出现嵌套背景块、顶部贴边和双重内边距 */
.mplaza-root.mplaza-embedded {
  min-height: 0;
  overflow-x: clip;
  background-color: transparent;
}

/* 嵌入模式：搜索框与工具栏同排单行显示，桌面端搜索框不再占满整行 */
.mplaza-topbar {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.mplaza-topbar-search {
  width: 100%;
}

.mplaza-root .mplaza-topbar-search input {
  padding-right: 3rem;
}

/* 避免主站 Tailwind 3 的 transform 与模型广场 Tailwind 4 的 translate 叠加导致图标上下跑偏 */
.mplaza-root .mplaza-searchbar > svg,
.mplaza-root .mplaza-searchbar > div {
  transform: none;
}

@media (min-width: 1280px) {
  .mplaza-topbar {
    flex-direction: row;
    align-items: center;
    gap: 1rem;
  }

  .mplaza-topbar-search {
    width: 280px;
    flex-shrink: 0;
  }

  .mplaza-topbar-toolbar {
    min-width: 0;
    flex: 1 1 0%;
  }

  /* 工具栏与搜索框统一高度为 40px，内部控件保持单行居中 */
  .mplaza-root .mplaza-topbar-toolbar > .bg-card {
    display: flex;
    align-items: center;
    height: 2.5rem;
    padding: 0 0.75rem;
  }

  .mplaza-root .mplaza-topbar-toolbar > .bg-card > div {
    flex: 1 1 auto;
    flex-wrap: nowrap;
    min-width: 0;
  }
}

/* 统一模型广场主色调为 Inverge AI 钴靛蓝体系，替换旧版天蓝色 */
.mplaza-root.mplaza-root {
  --primary: #4338ca;
  --primary-foreground: #ffffff;
  --ring: #4338ca;
  --info: #4338ca;
}

.mplaza-root.mplaza-root.dark {
  --primary: #6366f1;
  --primary-foreground: #ffffff;
  --ring: #6366f1;
  --info: #818cf8;
}
</style>
