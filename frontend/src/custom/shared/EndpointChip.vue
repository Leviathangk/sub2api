<template>
  <div class="inv-endpoint-chip">
    <span v-if="dot" class="inv-dot inv-dot--emerald" aria-hidden="true"></span>
    <span class="inv-endpoint-name">{{ name }}</span>
    <span v-if="badge" class="inv-endpoint-badge">{{ badge }}</span>
    <span class="inv-endpoint-divider" aria-hidden="true">|</span>
    <code class="inv-endpoint-url">{{ endpoint }}</code>
    <button
      type="button"
      class="inv-endpoint-action"
      :class="{ 'inv-endpoint-action--done': copiedEndpoint === endpoint }"
      :aria-label="copiedEndpoint === endpoint ? `${name} 地址已复制` : `复制 ${name} 地址`"
      :title="copiedEndpoint === endpoint ? '已复制' : '复制地址'"
      @click="copyEndpoint"
    >
      <Icon :name="copiedEndpoint === endpoint ? 'check' : 'copy'" size="xs" />
    </button>
    <a
      class="inv-endpoint-speed"
      :href="speedTestUrl"
      target="_blank"
      rel="noopener noreferrer"
      :title="`测速 ${name}`"
      :aria-label="`测速 ${name}`"
    >
      <Icon name="bolt" size="xs" />
    </a>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import Icon from '@/components/icons/Icon.vue'

const props = withDefaults(defineProps<{
  name: string
  endpoint: string
  badge?: string
  dot?: boolean
}>(), {
  badge: '',
  dot: false,
})

const copiedEndpoint = ref('')
let copiedTimer: ReturnType<typeof setTimeout> | undefined

const speedTestUrl = computed(() =>
  `https://www.tcptest.cn/http/${encodeURIComponent(props.endpoint)}`,
)

async function copyEndpoint() {
  const endpoint = props.endpoint
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(endpoint)
    } else {
      const textarea = document.createElement('textarea')
      textarea.value = endpoint
      textarea.setAttribute('readonly', '')
      textarea.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none'
      document.body.appendChild(textarea)
      textarea.select()
      textarea.setSelectionRange(0, endpoint.length)
      const copied = document.execCommand('copy')
      document.body.removeChild(textarea)
      if (!copied) return
    }
    copiedEndpoint.value = endpoint
  } catch {
    return
  }
  if (copiedTimer) clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => { copiedEndpoint.value = '' }, 1800)
}

onBeforeUnmount(() => {
  if (copiedTimer) clearTimeout(copiedTimer)
})
</script>

<style scoped>
.inv-endpoint-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  min-width: 0;
  max-width: 100%;
  padding: 0.34rem 0.5rem 0.34rem 0.7rem;
  border: 1px solid var(--inv-border);
  border-radius: 10px;
  background: var(--inv-surface-subtle);
  font-size: 0.75rem;
  line-height: 1.35;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}
.inv-endpoint-chip:hover {
  border-color: var(--inv-accent-border);
  background: var(--inv-surface-hover);
}
.inv-endpoint-name {
  flex-shrink: 0;
  font-weight: 560;
  color: var(--inv-ink-secondary);
  white-space: nowrap;
}
.inv-endpoint-badge {
  flex-shrink: 0;
  padding: 0.05rem 0.32rem;
  border-radius: 5px;
  background: var(--inv-accent-soft);
  color: var(--inv-accent);
  font-size: 0.625rem;
  font-weight: 600;
  line-height: 1.3;
}
.inv-endpoint-divider {
  flex-shrink: 0;
  color: var(--inv-faint);
  opacity: 0.55;
}
.inv-endpoint-url {
  min-width: 0;
  max-width: 15rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--inv-font-mono);
  font-size: 0.72rem;
  color: var(--inv-muted);
}
.inv-endpoint-action,
.inv-endpoint-speed {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 1.25rem;
  height: 1.25rem;
  border-radius: 6px;
  color: var(--inv-faint);
  transition: color 0.14s ease, background-color 0.14s ease;
}
.inv-endpoint-action:hover {
  background: var(--inv-accent-soft);
  color: var(--inv-accent);
}
.inv-endpoint-action--done,
.inv-endpoint-action--done:hover {
  background: var(--inv-emerald-soft);
  color: var(--inv-emerald);
}
.inv-endpoint-speed:hover {
  background: var(--inv-amber-soft);
  color: var(--inv-amber);
}
</style>
