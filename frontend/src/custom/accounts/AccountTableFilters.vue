<template>
  <!-- 紧凑单行工具栏：搜索 + 平台/状态保留，其余筛选收进弹层 -->
  <div ref="rootRef" class="account-table-filters">
    <div class="account-filter-search">
      <SearchInput
        :model-value="searchQuery"
        :placeholder="t('admin.accounts.searchAccounts')"
        @update:model-value="$emit('update:searchQuery', $event)"
        @search="$emit('change')"
      />
    </div>

    <Select
      :model-value="filters.platform"
      class="account-filter-select"
      :options="pOpts"
      @update:model-value="updatePlatform"
      @change="$emit('change')"
    />
    <Select
      :model-value="filters.status"
      class="account-filter-select"
      :options="sOpts"
      @update:model-value="updateStatus"
      @change="$emit('change')"
    />

    <div class="relative">
      <button
        type="button"
        class="btn btn-secondary account-more-filters-btn"
        :class="{ 'account-filter-active': moreFilterCount > 0 }"
        :aria-expanded="moreOpen"
        @click="moreOpen = !moreOpen"
      >
        <Icon name="filter" size="sm" />
        <span>筛选</span>
        <span v-if="moreFilterCount > 0" class="account-filter-count">{{ moreFilterCount }}</span>
        <Icon name="chevronDown" size="xs" />
      </button>
      <div
        v-if="moreOpen"
        class="account-filter-popover"
        role="dialog"
        aria-label="更多筛选"
        @click.stop
      >
        <div class="account-filter-popover-title">更多筛选</div>
        <label class="account-filter-field">
          <span>类型</span>
          <Select :model-value="filters.type" :options="tOpts" @update:model-value="updateType" @change="$emit('change')" />
        </label>
        <label class="account-filter-field">
          <span>分组</span>
          <Select :model-value="filters.group" :options="gOpts" @update:model-value="updateGroup" @change="$emit('change')" />
        </label>
        <label class="account-filter-field">
          <span>Privacy 状态</span>
          <Select :model-value="filters.privacy_mode" :options="privacyOpts" @update:model-value="updatePrivacyMode" @change="$emit('change')" />
        </label>
        <div class="account-filter-popover-footer">
          <button type="button" class="btn btn-secondary account-reset-more-btn" :disabled="moreFilterCount === 0" @click="resetMoreFilters">
            {{ t('common.reset') }}
          </button>
          <button type="button" class="btn btn-primary account-reset-more-btn" @click="moreOpen = false">完成</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import Icon from '@/components/icons/Icon.vue'
import Select from '@/components/common/Select.vue'
import SearchInput from '@/components/common/SearchInput.vue'
import { CONCRETE_PLATFORM_OPTIONS } from '@/constants/platforms'
import type { AdminGroup } from '@/types'

const props = defineProps<{
  searchQuery: string
  filters: Record<string, any>
  groups?: AdminGroup[]
}>()

const emit = defineEmits<{
  (e: 'update:searchQuery', value: string): void
  (e: 'update:filters', value: Record<string, any>): void
  (e: 'change'): void
}>()

const { t } = useI18n()
const rootRef = ref<HTMLElement | null>(null)
const moreOpen = ref(false)

const pOpts = computed(() => [
  { value: '', label: t('admin.accounts.allPlatforms') },
  ...CONCRETE_PLATFORM_OPTIONS
])
const tOpts = computed(() => [
  { value: '', label: t('admin.accounts.allTypes') },
  { value: 'oauth', label: t('admin.accounts.oauthType') },
  { value: 'setup-token', label: t('admin.accounts.setupToken') },
  { value: 'apikey', label: t('admin.accounts.apiKey') },
  { value: 'bedrock', label: 'AWS Bedrock' }
])
const sOpts = computed(() => [
  { value: '', label: t('admin.accounts.allStatus') },
  { value: 'active', label: t('admin.accounts.status.active') },
  { value: 'inactive', label: t('admin.accounts.status.inactive') },
  { value: 'error', label: t('admin.accounts.status.error') },
  { value: 'rate_limited', label: t('admin.accounts.status.rateLimited') },
  { value: 'temp_unschedulable', label: t('admin.accounts.status.tempUnschedulable') },
  { value: 'unschedulable', label: t('admin.accounts.status.unschedulable') }
])
const privacyOpts = computed(() => [
  { value: '', label: t('admin.accounts.allPrivacyModes') },
  { value: '__unset__', label: t('admin.accounts.privacyUnset') },
  { value: 'training_off', label: 'Privacy' },
  { value: 'training_set_cf_blocked', label: 'CF' },
  { value: 'training_set_failed', label: 'Fail' }
])
const gOpts = computed(() => [
  { value: '', label: t('admin.accounts.allGroups') },
  { value: 'ungrouped', label: t('admin.accounts.ungroupedGroup') },
  ...(props.groups || []).map((g) => ({ value: String(g.id), label: g.name }))
])

const moreFilterCount = computed(() => {
  let count = 0
  if (props.filters.type) count += 1
  if (props.filters.group) count += 1
  if (props.filters.privacy_mode) count += 1
  return count
})

const updatePlatform = (value: string | number | boolean | null) => {
  emit('update:filters', { ...props.filters, platform: value })
}
const updateType = (value: string | number | boolean | null) => {
  emit('update:filters', { ...props.filters, type: value })
}
const updateStatus = (value: string | number | boolean | null) => {
  emit('update:filters', { ...props.filters, status: value })
}
const updatePrivacyMode = (value: string | number | boolean | null) => {
  emit('update:filters', { ...props.filters, privacy_mode: value })
}
const updateGroup = (value: string | number | boolean | null) => {
  emit('update:filters', { ...props.filters, group: value })
}
const resetMoreFilters = () => {
  emit('update:filters', { ...props.filters, type: '', group: '', privacy_mode: '' })
  emit('change')
}

function handleOutsideClick(event: MouseEvent) {
  if (!moreOpen.value) return
  if (rootRef.value && !rootRef.value.contains(event.target as Node)) {
    moreOpen.value = false
  }
}
function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') moreOpen.value = false
}
onMounted(() => {
  document.addEventListener('mousedown', handleOutsideClick)
  document.addEventListener('keydown', handleKeydown)
})
onBeforeUnmount(() => {
  document.removeEventListener('mousedown', handleOutsideClick)
  document.removeEventListener('keydown', handleKeydown)
})
</script>

<style>
.account-table-filters {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
  min-width: 0;
}

.account-filter-search {
  width: 9.5rem;
  flex: 0 0 auto;
}

.account-filter-select {
  width: 7rem;
  flex: 0 0 auto;
}

.account-table-filters .input {
  height: 2.25rem;
  padding-top: 0;
  padding-bottom: 0;
  padding-left: 2rem;
  border-radius: 0.5rem;
  font-size: 0.8125rem;
}

.account-table-filters .select-trigger {
  height: 2.25rem;
  padding: 0 0.5rem;
  border-radius: 0.5rem;
  font-size: 0.75rem;
  gap: 0.25rem;
}

.account-table-filters .btn {
  height: 2.25rem;
  padding: 0 0.625rem;
  border-radius: 0.5rem;
  font-size: 0.75rem;
  gap: 0.375rem;
}

.account-more-filters-btn.account-filter-active {
  color: #0d9488;
  border-color: rgba(20, 184, 166, 0.45);
}

.account-filter-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.125rem;
  height: 1.125rem;
  padding: 0 0.25rem;
  border-radius: 9999px;
  background: #14b8a6;
  color: #fff;
  font-size: 0.625rem;
  line-height: 1;
}

.account-filter-popover {
  position: absolute;
  top: calc(100% + 0.5rem);
  left: 0;
  z-index: 60;
  width: 20rem;
  padding: 0.875rem;
  border: 1px solid var(--app-border, #e5e7eb);
  border-radius: 0.75rem;
  background: var(--app-surface, #fff);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.14);
}

.account-filter-popover-title {
  margin-bottom: 0.75rem;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--app-muted, #6b7280);
}

.account-filter-field {
  display: block;
  margin-bottom: 0.625rem;
}

.account-filter-field > span {
  display: block;
  margin-bottom: 0.25rem;
  font-size: 0.75rem;
  color: var(--app-muted, #6b7280);
}

.account-filter-popover .select-trigger {
  width: 100%;
  height: 2.25rem;
  padding: 0 0.625rem;
  border-radius: 0.5rem;
  font-size: 0.8125rem;
}

.account-filter-popover-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 0.75rem;
}

.account-reset-more-btn {
  height: 2rem;
  padding: 0 0.75rem;
  border-radius: 0.5rem;
  font-size: 0.75rem;
}
</style>
