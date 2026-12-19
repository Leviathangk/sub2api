<template>
  <div class="inv-search">
    <PlazaIcon name="Search" class="size-4 shrink-0" />
    <input ref="input" v-model="query" placeholder="搜索模型 ID（如 gpt-6.3-astra）、能力或场景…" aria-label="搜索模型" @keydown.esc="query = ''" />
    <button v-if="query" type="button" aria-label="清空搜索" @click="query = ''">×</button>
    <kbd v-else class="hidden text-xs sm:block">⌘K</kbd>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import PlazaIcon from './PlazaIcon.vue'

const query = defineModel<string>({ required: true })
const props = defineProps<{ disabled: boolean }>()
const input = ref<HTMLInputElement>()
function focus(event: KeyboardEvent) {
  if (!props.disabled && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    input.value?.focus()
  }
}
onMounted(() => document.addEventListener('keydown', focus))
onBeforeUnmount(() => document.removeEventListener('keydown', focus))
</script>
