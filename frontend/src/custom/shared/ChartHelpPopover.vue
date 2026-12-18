<template>
  <span
    ref="rootRef"
    class="inv-help-wrap"
    @mouseenter="onHoverEnter"
    @mouseleave="onHoverLeave"
  >
    <button
      type="button"
      class="inv-help-trigger"
      :class="{ 'inv-help-trigger--active': open }"
      :aria-expanded="open"
      :aria-label="`查看说明：${title}`"
      @click.stop="togglePin"
    >
      ?
    </button>

    <transition name="inv-pop">
      <div
        v-if="open"
        class="inv-help-popover"
        :class="align === 'right' ? 'inv-help-popover--right' : 'inv-help-popover--left'"
        role="tooltip"
        @click.stop
      >
        <div class="inv-help-title">{{ title }}</div>
        <p class="inv-help-what">{{ what }}</p>

        <ul v-if="how && how.length" class="inv-help-list">
          <li v-for="(line, idx) in how" :key="idx">{{ line }}</li>
        </ul>

        <div v-if="note" class="inv-help-note">
          {{ note }}
        </div>
      </div>
    </transition>
  </span>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

withDefaults(
  defineProps<{
    title: string
    what: string
    how?: string[]
    note?: string
    align?: 'left' | 'right'
  }>(),
  {
    how: () => [],
    note: '',
    align: 'left',
  },
)

const open = ref(false)
const pinned = ref(false)
const rootRef = ref<HTMLElement | null>(null)
let hoverTimer: ReturnType<typeof setTimeout> | null = null

function onHoverEnter() {
  if (hoverTimer) clearTimeout(hoverTimer)
  open.value = true
}

function onHoverLeave() {
  if (pinned.value) return
  hoverTimer = setTimeout(() => {
    open.value = false
  }, 140)
}

function togglePin() {
  if (open.value && pinned.value) {
    pinned.value = false
    open.value = false
  } else {
    pinned.value = true
    open.value = true
  }
}

function handleOutsideClick(ev: MouseEvent) {
  if (!open.value) return
  const el = rootRef.value
  if (el && !el.contains(ev.target as Node)) {
    pinned.value = false
    open.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', handleOutsideClick)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleOutsideClick)
  if (hoverTimer) clearTimeout(hoverTimer)
})
</script>

<style scoped>
.inv-help-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
  vertical-align: middle;
}

.inv-help-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 17px;
  height: 17px;
  border-radius: 9999px;
  border: 1px solid var(--inv-border-strong);
  background: var(--inv-surface-subtle);
  color: var(--inv-muted);
  font-size: 10.5px;
  font-weight: 650;
  line-height: 1;
  cursor: pointer;
  transition:
    background-color 0.14s ease,
    color 0.14s ease,
    border-color 0.14s ease;
}

.inv-help-trigger:hover,
.inv-help-trigger--active {
  background: var(--inv-accent);
  border-color: var(--inv-accent);
  color: #ffffff;
}

.inv-help-popover {
  position: absolute;
  top: calc(100% + 8px);
  z-index: 60;
  width: 288px;
  padding: 0.8rem 0.9rem;
  border-radius: 12px;
  background: var(--inv-stage-bg);
  border: 1px solid var(--inv-border-strong);
  box-shadow:
    0 12px 32px -8px rgba(15, 23, 42, 0.18),
    0 2px 6px rgba(15, 23, 42, 0.06);
  text-align: left;
  white-space: normal;
  font-weight: 400;
}

.inv-help-popover--left {
  left: -6px;
}

.inv-help-popover--right {
  right: -6px;
}

.inv-help-title {
  font-size: 0.78125rem;
  font-weight: 620;
  color: var(--inv-ink);
  margin-bottom: 0.3rem;
}

.inv-help-what {
  font-size: 0.75rem;
  line-height: 1.48;
  color: var(--inv-ink-secondary);
}

.inv-help-list {
  margin-top: 0.45rem;
  padding-left: 0.95rem;
  list-style: disc;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-size: 0.72rem;
  line-height: 1.45;
  color: var(--inv-muted);
}

.inv-help-note {
  margin-top: 0.5rem;
  padding-top: 0.42rem;
  border-top: 1px solid var(--inv-hairline);
  font-size: 0.6875rem;
  line-height: 1.42;
  color: var(--inv-faint);
}

.inv-pop-enter-active,
.inv-pop-leave-active {
  transition:
    opacity 0.14s ease,
    transform 0.14s ease;
}

.inv-pop-enter-from,
.inv-pop-leave-to {
  opacity: 0;
  transform: translateY(-3px);
}
</style>
