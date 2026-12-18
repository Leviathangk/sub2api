<template>
  <div class="table-page-layout" :class="{ 'mobile-mode': isMobile }">
    <!-- 顶部工具栏：筛选在左、操作按钮在右，避免左侧留空 -->
    <div v-if="$slots.actions || $slots.filters" class="layout-toolbar">
      <div v-if="$slots.filters" class="layout-section-filters">
        <slot name="filters" />
      </div>
      <div v-if="$slots.actions" class="layout-section-actions">
        <slot name="actions" />
      </div>
    </div>

    <!-- 滚动区域：表格与分页栏合并为同一张卡片 -->
    <div class="layout-section-scrollable">
      <div class="card table-scroll-container">
        <slot name="table" />
        <div v-if="$slots.pagination" class="table-pagination-footer">
          <slot name="pagination" />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'

const isMobile = ref(false)

const checkMobile = () => {
  isMobile.value = window.innerWidth < 1024
}

onMounted(() => {
  checkMobile()
  window.addEventListener('resize', checkMobile)
})

onUnmounted(() => {
  window.removeEventListener('resize', checkMobile)
})
</script>

<style scoped>
/* 桌面端：明确高度 + Flexbox 弹性内滚，既撑满宽屏舞台又确保表格滚动区不坍缩 */
.table-page-layout {
  @apply flex flex-col gap-4;
  flex: 1 1 auto;
  height: calc(100vh - 9.5rem);
  min-height: 480px;
}

.layout-toolbar {
  @apply flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between lg:gap-4;
}

.layout-section-filters {
  @apply min-w-0 flex-1;
}

.layout-section-actions {
  @apply w-full flex-shrink-0 lg:ml-auto lg:w-auto;
}

.layout-section-scrollable {
  @apply min-h-0 flex-1 flex flex-col;
}

/* 表格滚动容器 - 增强版表体滚动方案 */
.table-scroll-container {
  @apply flex flex-1 min-h-0 flex-col overflow-hidden h-full rounded-2xl border shadow-sm;
  background-color: var(--app-surface, #fff);
  border-color: var(--app-border, #e5e7eb);
}

.table-scroll-container :deep(.table-wrapper) {
  @apply flex-1 overflow-x-auto overflow-y-auto;
  /* 确保横向滚动条显示在最底部 */
  scrollbar-gutter: stable;
}

.table-scroll-container :deep(table) {
  @apply w-full;
  min-width: max-content; /* 关键：确保表格宽度根据内容撑开，从而触发横向滚动 */
  display: table; /* 使用标准 table 布局以支持 sticky 列 */
}

.table-scroll-container :deep(thead) {
  @apply bg-gray-50/80 backdrop-blur-sm;
}

.table-scroll-container :deep(tbody) {
  /* 保持默认 table-row-group 显示，不使用 block */
}

.table-scroll-container :deep(th) {
  @apply px-4 py-2 text-left text-xs leading-4 font-medium text-gray-600 dark:text-dark-300;
  border-bottom: 1px solid var(--app-border, #e5e7eb);
}

.table-scroll-container :deep(td) {
  @apply px-4 py-3 text-sm leading-5 text-gray-700 dark:text-gray-300;
  border-bottom: 1px solid var(--app-border, #f3f4f6);
}

/* 分页栏贴合表格卡片底部，沿用参考页的浅灰底和圆角底边 */
.table-pagination-footer {
  @apply flex-shrink-0 border-t;
  border-top-color: var(--app-border, #e5e7eb);
  background-color: rgba(249, 250, 251, 0.8);
}

html.dark .table-pagination-footer {
  background-color: var(--app-surface);
  border-top-color: var(--app-border);
}

.table-scroll-container .table-pagination-footer :deep(.pagination-root) {
  border-top-width: 0;
  background-color: transparent;
}

/* 移动端：操作按钮排最前，筛选在下方，恢复正常滚动 */
.table-page-layout.mobile-mode {
  height: auto;
  min-height: 0;
}

.table-page-layout.mobile-mode .layout-section-actions {
  order: -1;
}

.table-page-layout.mobile-mode .table-scroll-container {
  @apply h-auto overflow-visible border-none shadow-none bg-transparent;
}

.table-page-layout.mobile-mode .layout-section-scrollable {
  @apply flex-none min-h-fit;
}

.table-page-layout.mobile-mode .table-scroll-container :deep(table) {
  @apply flex-none;
  display: table;
  min-width: 100%;
}

.table-page-layout.mobile-mode .table-pagination-footer {
  @apply mt-3 overflow-hidden rounded-xl border;
  border-color: var(--app-border, #e5e7eb);
  background-color: var(--app-surface, #fff);
}
</style>
