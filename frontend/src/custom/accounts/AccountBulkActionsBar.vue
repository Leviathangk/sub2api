<template>
  <!-- 紧凑批量操作条：未选中时仅保留批量更新入口，选中后展开批量操作 -->
  <div class="account-bulk-bar">
    <div class="account-bulk-bar-left">
      <span v-if="allResultsSelected" class="account-bulk-title">
        {{ t('admin.accounts.bulkActions.selectedAll', { count: selectedIds.length }) }}
      </span>
      <span v-else-if="selectedIds.length > 0" class="account-bulk-title">
        {{ t('admin.accounts.bulkActions.selected', { count: selectedIds.length }) }}
      </span>
      <span v-else class="account-bulk-title">
        {{ t('admin.accounts.bulkEdit.title') }}
      </span>
      <template v-if="selectedIds.length > 0">
        <button class="account-bulk-link" @click="$emit('select-page')">
          {{ t('admin.accounts.bulkActions.selectCurrentPage') }}
        </button>
      </template>
      <template v-if="!allResultsSelected && totalResults > selectedIds.length">
        <span v-if="selectedIds.length > 0" class="account-bulk-sep">•</span>
        <button
          :disabled="selectingAll"
          class="account-bulk-link disabled:cursor-not-allowed disabled:opacity-60"
          @click="$emit('select-all-results')"
        >
          {{
            selectingAll
              ? t('admin.accounts.bulkActions.selectingAll')
              : t('admin.accounts.bulkActions.selectAllResults', { count: totalResults })
          }}
        </button>
      </template>
      <template v-if="selectedIds.length > 0">
        <span class="account-bulk-sep">•</span>
        <button class="account-bulk-link" @click="$emit('clear')">
          {{ t('admin.accounts.bulkActions.clear') }}
        </button>
      </template>
    </div>
    <div class="account-bulk-bar-actions">
      <template v-if="selectedIds.length > 0">
        <button class="btn btn-danger btn-sm" @click="$emit('delete')">
          {{ t('admin.accounts.bulkActions.delete') }}
        </button>
        <button class="btn btn-secondary btn-sm" @click="$emit('reset-status')">
          {{ t('admin.accounts.bulkActions.resetStatus') }}
        </button>
        <button class="btn btn-secondary btn-sm" @click="$emit('refresh-token')">
          {{ t('admin.accounts.bulkActions.refreshToken') }}
        </button>
        <button class="btn btn-secondary btn-sm" @click="$emit('probe-upstream-billing')">
          {{ t('admin.accounts.bulkActions.probeUpstreamBilling') }}
        </button>
        <button class="btn btn-success btn-sm" @click="$emit('toggle-schedulable', true)">
          {{ t('admin.accounts.bulkActions.enableScheduling') }}
        </button>
        <button class="btn btn-warning btn-sm" @click="$emit('toggle-schedulable', false)">
          {{ t('admin.accounts.bulkActions.disableScheduling') }}
        </button>
        <button class="btn btn-primary btn-sm" @click="$emit('edit-selected')">
          {{ t('admin.accounts.bulkActions.edit') }}
        </button>
      </template>
      <button class="btn btn-primary btn-sm" @click="$emit('edit-filtered')">
        {{ t('admin.accounts.bulkEdit.submit') }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineProps<{
  selectedIds: number[]
  totalResults: number
  selectingAll: boolean
  allResultsSelected: boolean
}>()

defineEmits([
  'delete',
  'edit-selected',
  'edit-filtered',
  'clear',
  'select-page',
  'select-all-results',
  'toggle-schedulable',
  'reset-status',
  'refresh-token',
  'probe-upstream-billing'
])

const { t } = useI18n()
</script>

<style>
.account-bulk-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin: 0.375rem 0.75rem 0.25rem;
  padding: 0.25rem 0.75rem;
  min-height: 2.125rem;
  border-radius: 0.625rem;
  background: #f0fdfa;
}

html.dark .account-bulk-bar {
  background: rgba(20, 184, 166, 0.12);
}

.account-bulk-bar-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
}

.account-bulk-bar-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 0.375rem;
  flex-shrink: 0;
}

.account-bulk-title {
  font-size: 0.75rem;
  font-weight: 600;
  color: #0f766e;
}

html.dark .account-bulk-title {
  color: #5eead4;
}

.account-bulk-link {
  font-size: 0.75rem;
  font-weight: 500;
  color: #0f766e;
  white-space: nowrap;
}

.account-bulk-link:hover {
  text-decoration: underline;
}

html.dark .account-bulk-link {
  color: #5eead4;
}

.account-bulk-sep {
  color: #99f6e4;
  font-size: 0.75rem;
}

html.dark .account-bulk-sep {
  color: #115e59;
}

.account-bulk-bar .btn {
  height: 1.75rem;
  padding: 0 0.55rem;
  border-radius: 0.5rem;
  font-size: 0.75rem;
  gap: 0.25rem;
}
</style>
