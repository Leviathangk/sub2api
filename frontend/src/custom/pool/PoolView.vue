<template>
  <AppLayout>
    <div v-if="isAdmin" class="pool-page inv-page">
      <header class="inv-masthead">
        <div>
          <div class="inv-eyebrow">
            <span class="inv-dot inv-dot--indigo"></span>
            <span>ACCOUNT POOL TELEMETRY · 账号池容量与风控概览</span>
          </div>
          <h1 class="inv-title">账号池实时态势</h1>
          <p class="inv-subtitle">
            按实测窗口锚点折算真实可用并发、5H 瞬时美金余量与住宅代理关联风控。
          </p>
        </div>
        <div class="flex items-center gap-2.5">
          <a
            href="/admin/pool-analytics"
            class="inv-btn-primary"
            @click.prevent="router.push?.('/admin/pool-analytics')"
          >
            <span>容量与扩容曲线 →</span>
          </a>
          <a
            href="/admin/accounts"
            class="inv-btn-ghost"
            @click.prevent="router.push?.('/admin/accounts')"
          >
            <span>账号管理 ({{ allRows.length }})</span>
          </a>
        </div>
      </header>

      <PoolCapacityCockpit
        :accounts="accounts"
        :usage-by-account-id="usageByAccountId"
        :proxies="proxies"
        :now="now"
      />

      <PoolToolbar
        v-model:search="filters.search"
        v-model:plan="filters.planLabel"
        v-model:status="filters.status"
        v-model:group="filters.groupId"
        :plan-options="planOptions"
        :status-options="POOL_STATUS_OPTIONS"
        :group-options="groupOptions"
        :loading="loading"
        :usage-loading="usageLoading"
        :updated-at="updatedAt"
        :total="allRows.length"
        :filtered="rows.length"
        :show-reset="showReset"
        @refresh="handleRefresh"
        @reset="resetFilters"
      />

      <div v-if="errorMessage" class="pool-error-banner" role="alert">
        <span>加载失败：{{ errorMessage }}</span>
        <button type="button" class="pool-retry-btn" @click="handleRefresh">重试</button>
      </div>

      <PoolGroupStats :stats="groupStats" :available-label="availableLabel" />

      <div v-if="loading && allRows.length === 0" class="pool-card pool-empty">
        正在加载号池数据…
      </div>
      <div v-else-if="allRows.length === 0 && !errorMessage" class="pool-card pool-empty">
        暂无账号数据
      </div>
      <div v-else-if="rows.length === 0 && !errorMessage" class="pool-card pool-empty">
        当前筛选条件下没有匹配的账号
      </div>
      <PoolTable v-else-if="rows.length > 0" :rows="rows" :now="now" />
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import { useAuthStore } from '@/stores/auth'
import PoolToolbar from './components/PoolToolbar.vue'
import PoolGroupStats from './components/PoolGroupStats.vue'
import PoolTable from './components/PoolTable.vue'
import PoolCapacityCockpit from './components/PoolCapacityCockpit.vue'
import { usePoolData } from './usePoolData'
import {
  ALL_FILTER_VALUE,
  IN_SERVICE_FILTER_VALUE,
  POOL_STATUS_OPTIONS,
  buildGroupFilterOptions,
  buildPlanFilterOptions,
  buildPoolGroupMap,
  buildPoolGroupStats,
  buildPoolRow,
  filterPoolRows,
  type PoolFilterState,
} from './poolModel'
import './pool.css'

const AUTO_REFRESH_INTERVAL_MS = 30_000

const authStore = useAuthStore()
const router = useRouter()
const isAdmin = computed(() => authStore.isAdmin)

const {
  accounts,
  groups,
  proxies,
  usageByAccountId,
  loading,
  usageLoading,
  errorMessage,
  updatedAt,
  refresh,
} = usePoolData(() => authStore.isAdmin)

const filters = reactive<PoolFilterState>({
  search: '',
  planLabel: ALL_FILTER_VALUE,
  status: IN_SERVICE_FILTER_VALUE,
  groupId: ALL_FILTER_VALUE,
})

const now = ref(Date.now())

const groupMap = computed(() => buildPoolGroupMap(groups.value))

const allRows = computed(() =>
  accounts.value.map((account) =>
    buildPoolRow(account, groupMap.value, usageByAccountId.value[String(account.id)]),
  ),
)

const planOptions = computed(() => buildPlanFilterOptions(allRows.value))
const groupOptions = computed(() => buildGroupFilterOptions(allRows.value))
const rows = computed(() => filterPoolRows(allRows.value, filters))
const groupStats = computed(() => buildPoolGroupStats(rows.value, groupMap.value, filters.status))
const availableLabel = computed(() =>
  filters.status === 'active' ? '可用 / 总账号' : '在役 / 总账号',
)

const showReset = computed(
  () =>
    filters.search.trim() !== '' ||
    filters.planLabel !== ALL_FILTER_VALUE ||
    filters.status !== IN_SERVICE_FILTER_VALUE ||
    filters.groupId !== ALL_FILTER_VALUE,
)

function resetFilters() {
  filters.search = ''
  filters.planLabel = ALL_FILTER_VALUE
  filters.status = IN_SERVICE_FILTER_VALUE
  filters.groupId = ALL_FILTER_VALUE
}

async function handleRefresh() {
  now.value = Date.now()
  await refresh()
  now.value = Date.now()
}

let refreshTimer: ReturnType<typeof setInterval> | null = null

function stopAutoRefresh() {
  if (refreshTimer !== null) {
    clearInterval(refreshTimer)
    refreshTimer = null
  }
}

function startAutoRefresh() {
  stopAutoRefresh()
  refreshTimer = setInterval(() => {
    now.value = Date.now()
    if (document.visibilityState === 'hidden') return
    if (loading.value || usageLoading.value) return
    void refresh({ silent: true })
  }, AUTO_REFRESH_INTERVAL_MS)
}

onMounted(() => {
  if (!authStore.isAdmin) {
    void router.replace('/dashboard')
    return
  }
  void handleRefresh()
  startAutoRefresh()
})

onBeforeUnmount(() => {
  stopAutoRefresh()
})
</script>
