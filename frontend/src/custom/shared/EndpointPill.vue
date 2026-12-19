<template>
  <button type="button" class="inv-btn-ghost max-w-full min-w-0" :title="gatewayEndpoint" aria-label="复制 API Base URL" @click="copy">
    <code class="truncate text-xs">{{ gatewayEndpoint }}</code>
    <span v-if="feedback" class="shrink-0 text-xs" role="status">{{ feedback }}</span>
    <Icon v-else name="copy" size="sm" />
  </button>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import Icon from '@/components/icons/Icon.vue'
import { useAppStore } from '@/stores/app'
import { apiEndpoint } from './brand'

const app = useAppStore()
const gatewayEndpoint = computed(() => apiEndpoint(app.cachedPublicSettings?.api_base_url))
const feedback = ref('')
let timer: ReturnType<typeof setTimeout>
async function copy() {
  try {
    await navigator.clipboard.writeText(gatewayEndpoint.value)
    feedback.value = '已复制'
  } catch {
    feedback.value = '复制失败'
  }
  clearTimeout(timer)
  timer = setTimeout(() => { feedback.value = '' }, 1800)
}
onBeforeUnmount(() => clearTimeout(timer))
</script>
