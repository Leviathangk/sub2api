<template>
  <!-- 卡片视图（默认）：按当前可见列渲染全部字段，点击卡片触发编辑 -->
  <div v-if="accountViewMode === 'card'" class="account-card-view">
    <div class="account-card-tools">
      <label v-if="$slots['header-select']" class="account-card-select-all">
        <slot name="header-select"></slot>
        <span>{{ t('common.selectAll') }}</span>
      </label>
      <div class="account-card-sort">
        <span class="account-card-sort-label">排序</span>
        <Select
          class="account-card-sort-select"
          :model-value="sortKey"
          :options="sortOptions"
          @update:model-value="handleSortSelect"
        />
        <button
          type="button"
          class="account-card-sort-order"
          :title="sortOrder === 'asc' ? '升序' : '降序'"
          :aria-label="sortOrder === 'asc' ? '升序' : '降序'"
          @click="toggleSortOrder"
        >
          {{ sortOrder === 'asc' ? '↑' : '↓' }}
        </button>
      </div>
    </div>

    <div class="account-card-scroll">
      <div v-if="loading" class="account-card-grid">
        <div v-for="i in 4" :key="i" class="account-card account-card-skeleton">
          <div class="h-4 w-1/2 animate-pulse rounded bg-gray-200 dark:bg-dark-700"></div>
          <div class="h-3 w-2/3 animate-pulse rounded bg-gray-200 dark:bg-dark-700"></div>
          <div class="h-16 w-full animate-pulse rounded bg-gray-200 dark:bg-dark-700"></div>
          <div class="h-12 w-full animate-pulse rounded bg-gray-200 dark:bg-dark-700"></div>
        </div>
      </div>

      <div v-else-if="!data || data.length === 0" class="account-card-empty">
        <slot name="empty">
          <Icon name="inbox" size="xl" class="mb-4 h-12 w-12 text-gray-400 dark:text-dark-500" />
          <p class="text-lg font-medium text-gray-900 dark:text-gray-100">{{ t('empty.noData') }}</p>
        </slot>
      </div>

      <div v-else class="account-card-grid">
        <article
          v-for="(row, index) in data"
          :key="resolveRowKey(row, index)"
          class="account-card"
          tabindex="0"
          :data-row-id="row[rowKey || 'id']"
          @click="handleCardClick"
          @keydown.enter.self.prevent="triggerCardEdit"
          @keydown.space.self.prevent="triggerCardEdit"
        >
          <div class="account-card-head">
            <div class="account-card-head-main">
              <span v-if="selectCol" class="account-card-select" @click.stop>
                <slot name="cell-select" :row="row" :value="row[selectCol.key]" :expanded="false" />
              </span>
              <div class="account-card-identity">
                <slot
                  v-if="nameCol"
                  name="cell-name"
                  :row="row"
                  :value="row[nameCol.key]"
                  :expanded="false"
                />
              </div>
            </div>
            <div v-if="actionsCol" class="account-card-actions" @click.stop>
              <slot name="cell-actions" :row="row" :value="row[actionsCol.key]" :expanded="false" />
            </div>
          </div>

          <div
            v-if="statusCol || schedulableCol || badgeColumns.length"
            class="account-card-badges"
          >
            <span v-if="statusCol" class="account-card-status">
              <slot name="cell-status" :row="row" :value="row[statusCol.key]" :expanded="false" />
            </span>
            <span v-if="schedulableCol" class="account-card-sched">
              <span>{{ schedulableCol.label }}</span>
              <slot
                name="cell-schedulable"
                :row="row"
                :value="row[schedulableCol.key]"
                :expanded="false"
              />
            </span>
            <template v-for="col in badgeColumns" :key="col.key">
              <slot :name="`cell-${col.key}`" :row="row" :value="row[col.key]" :expanded="false">
                {{ col.formatter ? col.formatter(row[col.key], row) : row[col.key] }}
              </slot>
            </template>
          </div>

          <div v-if="usageCol" class="account-card-usage">
            <div class="account-card-usage-title">
              <slot :name="`header-${usageCol.key}`" :column="usageCol">
                <span>{{ usageCol.label }}</span>
              </slot>
            </div>
            <div class="account-card-usage-body">
              <slot name="cell-usage" :row="row" :value="row[usageCol.key]" :expanded="false" />
            </div>
          </div>

          <dl v-if="metaColumns.length" class="account-card-meta">
            <div
              v-for="col in metaColumns"
              :key="col.key"
              class="account-card-meta-item"
              :class="`is-${col.key}`"
            >
              <dt>
                <slot :name="`header-${col.key}`" :column="col">
                  <span>{{ col.label }}</span>
                </slot>
              </dt>
              <dd>
                <slot :name="`cell-${col.key}`" :row="row" :value="row[col.key]" :expanded="false">
                  {{ col.formatter ? col.formatter(row[col.key], row) : row[col.key] }}
                </slot>
              </dd>
            </div>
          </dl>
        </article>
      </div>
    </div>
  </div>

  <!-- 表格视图：继续复用上游 DataTable，保持原有虚拟滚动、排序、列设置与批量选择 -->
  <DataTable
    v-else
    ref="innerTableRef"
    :columns="columns"
    :data="data || []"
    :loading="loading"
    :row-key="rowKey || 'id'"
    :default-sort-key="defaultSortKey"
    :default-sort-order="defaultSortOrder"
    :sort-storage-key="sortStorageKey"
    v-bind="$attrs"
    @sort="handleInnerSort"
  >
    <template v-for="(_, slotName) in $slots" #[slotName]="slotProps">
      <slot :name="slotName" v-bind="slotProps || {}" />
    </template>
  </DataTable>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import DataTable from '../../components/common/DataTable.vue'
import Select from '@/components/common/Select.vue'
import Icon from '@/components/icons/Icon.vue'
import { accountViewMode } from './viewMode'

defineOptions({ inheritAttrs: false })

interface AccountColumn {
  key: string
  label: string
  sortable?: boolean
  formatter?: (value: any, row: any) => any
  class?: string
}

const props = defineProps<{
  columns: AccountColumn[]
  data?: any[]
  loading?: boolean
  rowKey?: string
  defaultSortKey?: string
  defaultSortOrder?: 'asc' | 'desc'
  sortStorageKey?: string
}>()

const emit = defineEmits<{
  (e: 'sort', key: string, order: 'asc' | 'desc'): void
}>()

const { t } = useI18n()
const innerTableRef = ref<any>(null)

const HIDDEN_SPECIAL_KEYS = new Set([
  'select',
  'name',
  'status',
  'schedulable',
  'actions',
  'usage',
  'platform_type',
  'groups'
])

const columnByKey = (key: string) => props.columns.find((col) => col.key === key)
const selectCol = computed(() => columnByKey('select'))
const nameCol = computed(() => columnByKey('name'))
const statusCol = computed(() => columnByKey('status'))
const schedulableCol = computed(() => columnByKey('schedulable'))
const usageCol = computed(() => columnByKey('usage'))
const actionsCol = computed(() => columnByKey('actions'))
const badgeColumns = computed(() =>
  ['platform_type', 'groups'].map(columnByKey).filter((col): col is AccountColumn => !!col)
)
const metaColumns = computed(() =>
  props.columns.filter((col) => !HIDDEN_SPECIAL_KEYS.has(col.key))
)

const resolveRowKey = (row: any, index: number) => row[props.rowKey || 'id'] ?? index

// ==================== 卡片视图排序 ====================
interface SortState {
  key: string
  order: 'asc' | 'desc'
}

const sortableColumns = computed(() => props.columns.filter((col) => col.sortable))
const sortOptions = computed(() =>
  sortableColumns.value.map((col) => ({ value: col.key, label: col.label }))
)
const sortKey = ref('')
const sortOrder = ref<'asc' | 'desc'>('asc')

function normalizeOrder(value: unknown): 'asc' | 'desc' {
  return value === 'desc' ? 'desc' : 'asc'
}

function readStoredSort(): SortState | null {
  if (!props.sortStorageKey) return null
  try {
    const raw = localStorage.getItem(props.sortStorageKey)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<SortState>
    const key = typeof parsed.key === 'string' ? parsed.key : ''
    if (!key) return null
    return { key, order: normalizeOrder(parsed.order) }
  } catch {
    return null
  }
}

function writeStoredSort() {
  if (!props.sortStorageKey) return
  try {
    localStorage.setItem(
      props.sortStorageKey,
      JSON.stringify({ key: sortKey.value, order: sortOrder.value })
    )
  } catch {
    // 忽略存储失败
  }
}

function initCardSort() {
  const validKeys = new Set(sortableColumns.value.map((col) => col.key))
  const stored = readStoredSort()
  if (stored && validKeys.has(stored.key)) {
    sortKey.value = stored.key
    sortOrder.value = stored.order
    return
  }
  if (props.defaultSortKey && validKeys.has(props.defaultSortKey)) {
    sortKey.value = props.defaultSortKey
    sortOrder.value = normalizeOrder(props.defaultSortOrder)
    return
  }
  sortKey.value = sortableColumns.value[0]?.key || ''
  sortOrder.value = normalizeOrder(props.defaultSortOrder)
}

function applySort(key: string, order: 'asc' | 'desc') {
  sortKey.value = key
  sortOrder.value = order
  writeStoredSort()
  emit('sort', key, order)
}

function handleSortSelect(value: string | number | boolean | null) {
  if (typeof value !== 'string' || !value) return
  // 切换排序列时与表格视图保持一致，默认先升序
  applySort(value, value === sortKey.value ? sortOrder.value : 'asc')
}

function toggleSortOrder() {
  if (!sortKey.value) return
  applySort(sortKey.value, sortOrder.value === 'asc' ? 'desc' : 'asc')
}

function handleInnerSort(key: string, order: 'asc' | 'desc') {
  emit('sort', key, order)
}

// ==================== 卡片交互 ====================
function triggerCardEdit(event: Event) {
  const card = event.currentTarget as HTMLElement
  const editBtn = card.querySelector<HTMLButtonElement>('.account-card-actions button')
  editBtn?.click()
}

function handleCardClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null
  if (
    target?.closest(
      'button, a, input, select, textarea, label, [role="switch"], [role="button"], [role="menuitem"]'
    )
  ) {
    return
  }
  if (window.getSelection()?.toString()) return
  triggerCardEdit(event)
}

watch(accountViewMode, (mode) => {
  if (mode === 'card') initCardSort()
})

onMounted(initCardSort)

defineExpose({
  virtualizer: computed(() => innerTableRef.value?.virtualizer ?? null),
  sortedData: computed(() => innerTableRef.value?.sortedData ?? props.data ?? [])
})
</script>

<style>
.account-card-view {
  display: flex;
  flex-direction: column;
  flex: 1 1 0%;
  min-height: 0;
  overflow: hidden;
}

.account-card-tools {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-shrink: 0;
  padding: 0.35rem 0.875rem;
  border-bottom: 1px solid var(--app-border, #e5e7eb);
}

.account-card-select-all {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.75rem;
  color: var(--app-muted, #6b7280);
  cursor: pointer;
}

.account-card-sort {
  display: flex;
  align-items: center;
  gap: 0.375rem;
}

.account-card-sort-label {
  font-size: 0.75rem;
  color: var(--app-muted, #6b7280);
}

.account-card-sort-select {
  width: 8.5rem;
}

.account-card-sort-select .select-trigger {
  height: 1.75rem;
  padding: 0 0.5rem;
  border-radius: 0.5rem;
  font-size: 0.75rem;
  gap: 0.25rem;
}

.account-card-sort-order {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.75rem;
  height: 1.75rem;
  border: 1px solid var(--app-border, #e5e7eb);
  border-radius: 0.5rem;
  background: var(--app-surface, #fff);
  color: var(--app-muted, #6b7280);
  font-size: 0.875rem;
  line-height: 1;
}

.account-card-sort-order:hover {
  color: var(--app-fg, #111827);
  border-color: var(--app-border-strong, #d1d5db);
}

.account-card-scroll {
  flex: 1 1 0%;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 0.625rem;
}

.account-card-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.75rem;
  align-items: start;
}

@media (min-width: 1280px) {
  .account-card-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (min-width: 1680px) {
  .account-card-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

.account-card {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  min-width: 0;
  padding: 0.625rem;
  border: 1px solid var(--app-border, #e5e7eb);
  border-radius: 0.75rem;
  background: var(--app-surface, #fff);
  cursor: pointer;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.account-card:hover {
  border-color: var(--app-border-strong, #d1d5db);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.06);
}

html.dark .account-card:hover {
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35);
}

.account-card:focus-visible {
  outline: 2px solid #14b8a6;
  outline-offset: 2px;
}

.account-card:has(.account-card-select input:checked) {
  border-color: #14b8a6;
  box-shadow: 0 0 0 1px rgba(20, 184, 166, 0.4);
}

.account-card-skeleton {
  cursor: default;
  pointer-events: none;
}

.account-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.5rem;
  min-width: 0;
}

.account-card-head-main {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  min-width: 0;
  flex: 1 1 auto;
}

.account-card-select {
  display: inline-flex;
  align-items: center;
  padding-top: 0.125rem;
  flex-shrink: 0;
}

.account-card-identity {
  min-width: 0;
  flex: 1 1 auto;
}

.account-card-identity .truncate {
  max-width: 100%;
}

/* 名称与邮箱在空间够时同行显示，空间不足时自然换行，不截断信息 */
.account-card-identity > div.flex.flex-col {
  flex-direction: row;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: 0.375rem;
  min-width: 0;
}

.account-card-identity > div.flex.flex-col > div {
  min-width: 0;
}

.account-card-identity > div.flex.flex-col > span {
  max-width: none !important;
  min-width: 0;
}

.account-card-sched {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  font-size: 0.6875rem;
  color: var(--app-muted, #6b7280);
}

.account-card-actions {
  flex-shrink: 0;
}

.account-card-actions > div {
  display: flex;
  align-items: center;
  gap: 0.125rem;
}

/* 卡片点击即可编辑，外部只保留删除和更多按钮 */
.account-card-actions > div > button:first-child {
  display: none !important;
}

.account-card-actions > div > button {
  flex-direction: row;
  gap: 0.25rem;
  padding: 0.25rem 0.375rem;
  border-radius: 0.5rem;
}

.account-card-actions > div > button span {
  font-size: 0.6875rem;
}

.account-card-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.375rem;
  min-width: 0;
}

.account-card-badges > * {
  min-width: 0;
}

/* 卡片里把平台标签的多层竖排压成横向流式排列，并放在首行避免多占行 */
.account-card-badges .flex-col {
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.2rem 0.25rem;
}

.account-card-badges > .flex-col {
  order: -1;
  gap: 0.15rem 0.125rem;
}

.account-card-badges > .flex-col > .inline-flex {
  gap: 0.25rem;
  padding-left: 0;
}

.account-card-usage {
  min-width: 0;
  padding: 0.375rem 0.5rem;
  border: 1px solid var(--app-border, #e5e7eb);
  border-radius: 0.5rem;
  background: color-mix(in oklab, var(--app-surface-2, #f9fafb) 65%, transparent);
}

.account-card-usage-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.125rem;
  font-size: 0.6875rem;
  color: var(--app-muted, #6b7280);
}

.account-card-usage-body {
  min-width: 0;
}

/* 用量区横向流式排布：窗口统计与进度条同行，采样时间和操作按钮紧随其后，信息不删减 */
.account-card-usage-body .space-y-1 {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.2rem 0.25rem;
}

.account-card-usage-body .space-y-1 > * {
  margin-top: 0 !important;
  margin-bottom: 0 !important;
}

.account-card-usage-body .space-y-1 > div {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.1rem 0.35rem;
}

.account-card-usage-body .space-y-1 > div > div {
  margin-top: 0;
  margin-bottom: 0;
}

/* 缩小统计标签内边距与间距，让窗口统计和进度条保持在同一行 */
.account-card-usage-body .space-y-1 > div > div:first-child > div {
  flex-wrap: nowrap;
  gap: 0.2rem;
}

.account-card-usage-body .space-y-1 > div > div:first-child > div > span {
  padding-left: 0.2rem;
  padding-right: 0.2rem;
}

.account-card-usage-body .space-y-1 > .space-y-1 > div {
  gap: 0.125rem 0.25rem;
}

.account-card-usage-body .space-y-1 > .space-y-1 > div > div {
  gap: 0.25rem;
}

.account-card-usage-body .space-y-1 > .space-y-1 button {
  padding-left: 0.2rem;
  padding-right: 0.2rem;
}

.account-card-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.2rem 0.75rem;
  margin: 0;
  font-size: 0.6875rem;
  line-height: 1.35;
}

.account-card-meta-item {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  min-width: 0;
  max-width: 100%;
}

.account-card-meta dt {
  display: inline-flex;
  align-items: center;
  gap: 0.1rem;
  flex-shrink: 0;
  color: var(--app-muted, #6b7280);
  line-height: 1.35;
  white-space: nowrap;
}

.account-card-meta dt::after {
  content: '：';
}

.account-card-meta dd {
  display: inline-flex;
  align-items: center;
  margin: 0;
  min-width: 0;
  color: var(--app-fg, #111827);
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.account-card-meta dd .text-sm {
  font-size: 0.75rem;
}

.account-card-meta dd > div,
.account-card-meta dd > .inline-flex {
  min-width: 0;
}

.account-card-meta-item.is-capacity dd > div,
.account-card-meta-item.is-today_stats dd > div,
.account-card-meta-item.is-proxy dd > div,
.account-card-meta-item.is-expires_at dd > div,
.account-card-meta-item.is-scheduler_score dd > div {
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.5rem;
}

.account-card-meta-item.is-today_stats dd > div > div {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
}

.account-card-meta-item.is-today_stats dd .space-y-0\.5 > * {
  margin-top: 0;
  margin-bottom: 0;
}

.account-card-meta-item.is-notes dd {
  white-space: normal;
}

.account-card-meta-item.is-notes dd span {
  display: inline;
  max-width: none;
  overflow: visible;
  text-overflow: clip;
  white-space: normal;
}

.account-card-meta-item.is-priority [data-testid='account-priority-cell'] {
  height: 1.375rem;
}

.account-card-meta-item.is-priority button[data-testid$='-decrement'],
.account-card-meta-item.is-priority button[data-testid$='-increment'] {
  width: 1.125rem;
  min-width: 1.125rem;
}

.account-card-meta-item.is-priority button[data-testid$='-value'] {
  width: auto;
  min-width: 1.625rem;
  padding: 0 0.25rem;
  white-space: nowrap;
}

.account-card-meta dt > div {
  flex-wrap: nowrap;
  white-space: nowrap;
}

.account-card-meta dt svg {
  width: 0.75rem;
  height: 0.75rem;
}

.account-card-meta dt .ml-1 {
  margin-left: 0;
}

.account-card-meta dd {
  flex-shrink: 0;
}

.account-card-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 3rem 1rem;
  text-align: center;
}
</style>
