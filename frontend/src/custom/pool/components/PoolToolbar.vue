<template>
  <section class="pool-card pool-toolbar">
    <div class="pool-toolbar-row">
      <label class="pool-search-box">
        <span class="pool-search-icon" aria-hidden="true">
          <Icon name="search" size="sm" />
        </span>
        <input
          :value="search"
          type="search"
          class="pool-input pool-search-input"
          placeholder="搜索账号邮箱、名称或编号"
          aria-label="搜索账号"
          autocomplete="off"
          @input="handleSearchInput"
        />
      </label>

      <Select
        :model-value="plan"
        :options="planOptions"
        class="pool-select"
        aria-label="账号类型"
        @update:model-value="emit('update:plan', String($event))"
      />

      <Select
        :model-value="status"
        :options="statusOptions"
        class="pool-select"
        aria-label="账号状态"
        @update:model-value="emit('update:status', String($event))"
      />

      <Select
        :model-value="group"
        :options="groupOptions"
        class="pool-select"
        aria-label="所属分组"
        @update:model-value="emit('update:group', String($event))"
      />

      <button
        type="button"
        class="pool-refresh-btn"
        :disabled="loading || usageLoading"
        @click="emit('refresh')"
      >
        <Icon
          name="refresh"
          size="sm"
          class="pool-refresh-icon"
          :class="{ 'pool-spin': loading || usageLoading }"
        />
        <span>刷新</span>
      </button>
    </div>

    <div class="pool-toolbar-meta">
      <span>数据更新时间：{{ updatedLabel }}</span>
      <span v-if="loading || usageLoading" class="pool-meta-loading">正在同步账号与用量…</span>
      <span>每 30 秒自动刷新</span>
      <span class="pool-meta-count">筛选后 {{ filtered }} / 共 {{ total }} 个账号</span>
      <button
        v-if="showReset"
        type="button"
        class="pool-reset-btn"
        @click="emit('reset')"
      >
        重置筛选
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import Select from '@/components/common/Select.vue'
import { computed } from 'vue'
import Icon from '@/components/icons/Icon.vue'
import {
  formatDateTime,
  type PoolFilterOption,
  type PoolStatusOption,
} from '../poolModel'

const props = defineProps<{
  search: string
  plan: string
  status: string
  group: string
  planOptions: PoolFilterOption[]
  statusOptions: PoolStatusOption[]
  groupOptions: PoolFilterOption[]
  loading: boolean
  usageLoading: boolean
  updatedAt: Date | null
  total: number
  filtered: number
  showReset: boolean
}>()

const emit = defineEmits<{
  (e: 'update:search', value: string): void
  (e: 'update:plan', value: string): void
  (e: 'update:status', value: string): void
  (e: 'update:group', value: string): void
  (e: 'refresh'): void
  (e: 'reset'): void
}>()

const updatedLabel = computed(() => formatDateTime(props.updatedAt))

function handleSearchInput(event: Event) {
  emit('update:search', (event.target as HTMLInputElement).value)
}
</script>
