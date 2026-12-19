<template>
  <div class="model-id">
    <code class="truncate" :title="name">{{ name }}</code>
    <PlazaCopyButton :value="name" :title="`复制模型 ID ${name}`" class-name="size-6" icon-class-name="size-3.5" />
  </div>
</template>

<script setup lang="ts">
import PlazaCopyButton from './PlazaCopyButton.vue'
defineProps<{ name: string }>()
</script>

<style scoped>
.model-id {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  padding: 1px 3px 1px 8px;
  border-radius: 7px;
  background: var(--inv-accent-soft);
  color: var(--inv-accent);
  vertical-align: middle;
}
.model-id code { font: 600 13px/1.4 var(--inv-font-mono); }
.model-id :deep(button:focus-visible) { outline: 2px solid var(--inv-accent); }
.model-id :deep(button:hover) { background: var(--inv-accent-muted); }
.model-id :deep(.text-success) { color: var(--inv-emerald); }
</style>
