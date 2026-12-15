<template>
  <!-- 紧凑单行操作区：视图切换、刷新、自动刷新/更多（插槽）和添加账号 -->
  <div class="account-table-actions">
    <slot name="before"></slot>

    <div class="account-view-toggle" role="group" aria-label="视图模式">
      <button
        type="button"
        class="account-view-toggle-btn"
        :class="{ 'is-active': accountViewMode === 'card' }"
        :aria-pressed="accountViewMode === 'card'"
        title="卡片视图"
        aria-label="卡片视图"
        @click="accountViewMode = 'card'"
      >
        <Icon name="grid" size="sm" />
      </button>
      <button
        type="button"
        class="account-view-toggle-btn"
        :class="{ 'is-active': accountViewMode === 'table' }"
        :aria-pressed="accountViewMode === 'table'"
        title="表格视图"
        aria-label="表格视图"
        @click="accountViewMode = 'table'"
      >
        <Icon name="menu" size="sm" />
      </button>
    </div>

    <button
      type="button"
      @click="$emit('refresh')"
      :disabled="loading"
      class="btn btn-secondary account-icon-btn"
      :title="t('common.refresh')"
      :aria-label="t('common.refresh')"
    >
      <Icon name="refresh" size="sm" :class="[loading ? 'animate-spin' : '']" />
    </button>

    <slot name="after"></slot>
    <slot name="beforeCreate"></slot>
    <button type="button" @click="$emit('create')" class="btn btn-primary account-create-btn">
      {{ t('admin.accounts.createAccount') }}
    </button>
    <slot name="afterCreate"></slot>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import Icon from '@/components/icons/Icon.vue'
import { accountViewMode } from './viewMode'

defineProps<{ loading?: boolean }>()
defineEmits<{
  (e: 'refresh'): void
  (e: 'create'): void
}>()

const { t } = useI18n()
</script>

<style>
.account-table-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-shrink: 0;
  flex-wrap: nowrap;
}

.account-table-actions .btn {
  height: 2.25rem;
  padding: 0 0.625rem;
  border-radius: 0.5rem;
  font-size: 0.75rem;
  gap: 0.375rem;
}

.account-table-actions .account-icon-btn {
  width: 2.25rem;
  padding: 0;
}

.account-view-toggle {
  display: inline-flex;
  align-items: center;
  height: 2.25rem;
  padding: 0.125rem;
  border: 1px solid var(--app-border, #e5e7eb);
  border-radius: 0.5rem;
  background: var(--app-surface, #fff);
}

.account-view-toggle-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.75rem;
  height: 100%;
  border-radius: 0.375rem;
  color: var(--app-muted, #6b7280);
  transition: color 0.15s ease, background-color 0.15s ease;
}

.account-view-toggle-btn:hover {
  color: var(--app-fg, #111827);
  background: var(--app-surface-2, #f3f4f6);
}

.account-view-toggle-btn.is-active {
  color: #fff;
  background: #14b8a6;
}

.account-view-toggle-btn.is-active:hover {
  color: #fff;
  background: #0d9488;
}
</style>
