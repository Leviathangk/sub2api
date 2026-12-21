<template>
  <div class="docs-code">
    <div class="docs-code-head">
      <span v-if="filename" class="docs-code-filename">{{ filename }}</span>
      <button
        type="button"
        class="docs-code-copy"
        :class="{ 'docs-code-copy--done': copied }"
        :aria-label="copied ? '已复制' : '复制代码'"
        @click="copy"
      >
        <Icon :name="copied ? 'check' : 'copy'" size="xs" />
        <span>{{ copied ? '已复制' : '复制' }}</span>
      </button>
    </div>
    <pre><code>{{ code }}</code></pre>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import Icon from '@/components/icons/Icon.vue'

const props = withDefaults(defineProps<{
  code: string
  filename?: string
}>(), {
  filename: ''
})

const copied = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

async function copy() {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(props.code)
    } else {
      const textarea = document.createElement('textarea')
      textarea.value = props.code
      textarea.setAttribute('readonly', '')
      textarea.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none'
      document.body.appendChild(textarea)
      textarea.select()
      textarea.setSelectionRange(0, props.code.length)
      const ok = document.execCommand('copy')
      document.body.removeChild(textarea)
      if (!ok) return
    }
    copied.value = true
  } catch {
    return
  }
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => { copied.value = false }, 2000)
}

onBeforeUnmount(() => {
  if (timer) clearTimeout(timer)
})
</script>
