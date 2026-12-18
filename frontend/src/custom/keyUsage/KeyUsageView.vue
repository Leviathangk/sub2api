<template>
  <div class="inv-key-usage-wrap">
    <UpstreamKeyUsageView />
  </div>
</template>

<script setup lang="ts">
import '@/custom/shared/executive.css'
import UpstreamKeyUsageView from '../../views/KeyUsageView.vue'
</script>

<style scoped>
.inv-key-usage-wrap :deep(.bg-primary-500) {
  background-color: var(--inv-ink) !important;
  color: var(--inv-stage-bg) !important;
}

.inv-key-usage-wrap :deep(.hover\:bg-primary-600:hover) {
  opacity: 0.88;
}

.inv-key-usage-wrap :deep(.border-primary-500) {
  border-color: var(--inv-accent) !important;
}

.inv-key-usage-wrap :deep(.text-primary-600),
.inv-key-usage-wrap :deep(.text-primary-500) {
  color: var(--inv-accent) !important;
}
</style>
