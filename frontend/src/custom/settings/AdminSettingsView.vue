<template>
  <div ref="root" class="inv-settings" :class="{ 'is-essential': essential }" @keydown.capture="navigateTabs">
    <Teleport :to="target || 'body'" :disabled="!target">
      <header class="inv-cockpit-head">
        <div>
          <div class="inv-cockpit-title-row">
            <h1 class="inv-cockpit-title">系统设置</h1>
            <span class="inv-status">{{
              query
                ? '全局搜索'
                : essential
                  ? `核心运维精简模式${hiddenInActiveTabCount ? ` · 当前已折叠 ${hiddenInActiveTabCount} 项` : ''}`
                  : '全部底层参数模式'
            }}</span>
          </div>
          <p class="inv-cockpit-desc mt-1">聚焦站点、认证安全与 OpenAI / Codex 号池网关核心参数；低频第三方扩展默认折叠。</p>
        </div>
        <div class="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <div class="inv-search">
            <Icon name="search" size="sm" />
            <input v-model="searchQuery" aria-label="搜索设置" placeholder="搜索当前或全局设置项，如 429、SMTP、Turnstile、并发…" @keydown.esc="searchQuery = ''" />
            <button v-if="searchQuery" type="button" aria-label="清空搜索" @click="searchQuery = ''">×</button>
          </div>
          <div class="inv-segmented" role="group" aria-label="显示参数">
            <button
              v-for="level in levels" :key="level.key" type="button"
              class="inv-segmented-btn" :class="{ 'inv-segmented-btn--active': viewLevel === level.key }"
              :aria-pressed="viewLevel === level.key" @click="viewLevel = level.key"
            >{{ level.label }}</button>
          </div>
        </div>
        <div v-if="query" class="flex w-full flex-wrap items-center gap-2 text-xs" aria-live="polite">
          <span class="inv-cockpit-desc">{{ matches.length ? '匹配分类' : '没有匹配的设置项' }}</span>
          <button
            v-for="item in matches" :key="item.key" type="button" class="inv-status"
            :aria-pressed="item.key === activeTab" @click="selectTab(item.key)"
          >{{ item.label }} · {{ item.count }}</button>
          <span v-if="matches.length && !matches.some(item => item.key === activeTab)">当前分类无匹配，请选择其他分类</span>
        </div>
      </header>
    </Teleport>
    <UpstreamSettingsView />
    <Teleport v-if="noticeTarget && essential && hiddenInActiveTabCount" :to="noticeTarget">
      <div class="inv-settings-notice">
        <span>当前分类已为您折叠 {{ hiddenInActiveTabCount }} 项低频第三方/非 OpenAI 扩展配置</span>
        <button type="button" class="inv-link-action" @click="viewLevel = 'all'">展开查看全部</button>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import UpstreamSettingsView from '../../views/admin/SettingsView.vue'
import { brandText } from '@/custom/shared/brand'
import Icon from '@/components/icons/Icon.vue'
import { useStageMasthead } from '@/custom/layout/stageSlot'

const root = shallowRef<HTMLElement | null>(null)
const target = useStageMasthead()
const noticeTarget = shallowRef<HTMLElement | null>(null)
const levels = [
  { key: 'essential', label: '核心运维 (精简)' },
  { key: 'all', label: '全部参数' },
] as const
const viewLevel = ref<'essential' | 'all'>('essential')
const searchQuery = ref('')
const query = computed(() => searchQuery.value.trim().toLowerCase())
const essential = computed(() => viewLevel.value === 'essential' && !query.value)
const activeTab = ref('general')
const hiddenInActiveTabCount = ref(0)
const matches = ref<Array<{ key: string; label: string; count: number }>>([])

// Upstream uses v-show and splits security and gateway across two panels each.
// Ordinals are one-based within the panel, excluding dialogs and the save dock.
const panels: Array<{ key: string; advanced?: number[] }> = [
  { key: 'security' },
  { key: 'gateway', advanced: [4, 5] },
  { key: 'security', advanced: [5, 7, 8, 9] },
  { key: 'users', advanced: [2] },
  { key: 'gateway', advanced: [1, 3, 4, 5, 8] },
  { key: 'general', advanced: [2] },
  { key: 'agreement' },
  { key: 'features', advanced: [5, 7] },
  { key: 'payment' },
  { key: 'email' },
  { key: 'backup' },
]
const advancedTabs = new Set(['agreement', 'payment'])
const tabKey = (tab: HTMLElement) => tab.id.slice('settings-tab-'.length)
function selectTab(key: string) {
  root.value?.querySelector<HTMLButtonElement>(`#settings-tab-${key}`)?.click()
}

// Skip hidden tabs in the upstream roving-tabindex keyboard navigation.
function navigateTabs(event: KeyboardEvent) {
  if (!essential.value || !(event.target instanceof HTMLElement) || !event.target.matches('.settings-tab')) return
  const tabs = Array.from(root.value!.querySelectorAll<HTMLElement>('.settings-tab')).filter(el => !advancedTabs.has(tabKey(el)))
  const i = tabs.indexOf(event.target)
  const next: Record<string, number> = {
    ArrowLeft: i - 1, ArrowUp: i - 1, ArrowRight: i + 1, ArrowDown: i + 1, Home: 0, End: tabs.length - 1,
  }
  if (!(event.key in next)) return
  event.preventDefault()
  event.stopPropagation()
  const tab = tabs[(next[event.key] + tabs.length) % tabs.length]
  tab.click()
  tab.focus()
}

// Only rebrand static guidance, never inputs, saved settings, URLs or editable content.
function brandGuidance(form: HTMLFormElement) {
  for (const input of form.querySelectorAll<HTMLInputElement>('input[placeholder]')) {
    const text = brandText(input.placeholder)
    if (text !== input.placeholder) input.placeholder = text
  }
  for (const element of form.querySelectorAll('p, label, .rounded-lg.border.bg-gray-50')) {
    for (const node of element.childNodes) {
      if (node.nodeType !== Node.TEXT_NODE || !node.textContent) continue
      const text = brandText(node.textContent.replace(/SUB2API_CLAUDE_CLI_VERSION/g, 'CLI version'))
      if (text !== node.textContent) node.textContent = text
    }
  }
}

function classify() {
  const form = root.value?.querySelector('.settings-tabs-shell')?.closest('form')
  if (!form) {
    noticeTarget.value = null
    return
  }
  if (noticeTarget.value !== form.parentElement) brandGuidance(form)
  noticeTarget.value = form.parentElement
  const tabs = Array.from(form.querySelectorAll<HTMLElement>('[id^="settings-tab-"]'))
  const current = tabs.find(tab => tab.getAttribute('aria-selected') === 'true' || tab.classList.contains('settings-tab-active'))
  activeTab.value = current ? tabKey(current) : 'general'
  if (essential.value && advancedTabs.has(activeTab.value)) selectTab('general')

  const counts = new Map<string, number>()
  let hidden = 0
  const sections = form.querySelectorAll<HTMLElement>(':scope > div:not(.settings-tabs-shell, .settings-save-dock)')
  sections.forEach((section, index) => {
    const panel = panels[index]
    if (!panel) return
    const { key, advanced } = panel
    // Backup and email may render cards through an extra component root.
    const selector = key === 'backup' || key === 'email' || key === 'payment' ? '.card' : ':scope > .card'
    const cards = Array.from(section.querySelectorAll<HTMLElement>(selector))
      .filter(card => !card.parentElement?.closest('.card'))
    cards.forEach((card, i) => {
      const extra = advancedTabs.has(key) || advanced?.includes(i + 1)
      card.dataset.invTier = extra ? 'advanced' : 'essential'
      if (extra && key === activeTab.value) hidden++
      const found = !query.value || (card.textContent || '').toLowerCase().includes(query.value)
      card.toggleAttribute('data-inv-unmatched', !found)
      if (query.value && found) counts.set(key, (counts.get(key) || 0) + 1)
    })
  })
  hiddenInActiveTabCount.value = hidden
  matches.value = tabs.flatMap(tab => {
    const key = tabKey(tab)
    const count = counts.get(key)
    return count ? [{ key, count, label: tab.textContent?.trim() || key }] : []
  })
}

let observer: MutationObserver | undefined
onMounted(() => {
  classify()
  observer = new MutationObserver(records => {
    const updates = records.filter(({ target }) => {
      const el = target instanceof Element ? target : target.parentElement
      return el?.closest('form') || el?.querySelector('.settings-tabs-shell')
    })
    if (!updates.length) return
    const form = root.value?.querySelector('.settings-tabs-shell')?.closest('form')
    if (form && noticeTarget.value === form.parentElement && updates.some(record => record.type !== 'attributes')) brandGuidance(form)
    classify()
  })
  observer.observe(root.value!, {
    subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['aria-selected'],
  })
})
watch([viewLevel, query], classify, { flush: 'post' })
onBeforeUnmount(() => observer?.disconnect())
</script>

<style scoped>
.inv-settings :deep(.max-w-6xl) {
  width: 100%;
  max-width: none !important;
  margin: 0 !important;
}
.inv-settings.is-essential :deep(:is(#settings-tab-agreement, #settings-tab-payment, [data-inv-tier="advanced"])),
.inv-settings :deep([data-inv-unmatched]) {
  display: none !important;
}
.inv-settings :deep(.settings-tabs-shell) {
  top: 8px;
  margin-inline: 0;
  background: var(--inv-surface-subtle) !important;
  border: 1px solid var(--inv-border) !important;
  border-radius: 13px;
  padding: 4px;
  box-shadow: none !important;
}
.inv-settings :deep(.settings-tabs) { width: 100%; gap: 3px; }
.inv-settings :deep(.settings-tab) {
  min-width: max-content;
  height: 36px;
  border-radius: 9px;
  color: var(--inv-muted);
}
.inv-settings :deep(.settings-tab::before) { background: var(--inv-surface-hover); }
.inv-settings :deep(.settings-tab-active) {
  background: var(--inv-stage-bg) !important;
  color: var(--inv-accent) !important;
  box-shadow: 0 1px 3px var(--inv-border) !important;
  border-color: var(--inv-accent-border) !important;
}
.inv-settings :deep(.settings-tab-active::after) { background: var(--inv-accent); bottom: 0; }
.inv-settings :deep(.settings-tab-active .settings-tab-icon) { background: transparent; color: inherit; }
.inv-settings :deep(form > .space-y-6) {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.inv-settings :deep(form > .space-y-6 > .card) { margin: 0; }
.inv-settings-notice {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px;
  padding: 12px 16px;
  border: 1px solid var(--inv-border);
  border-radius: 12px;
  background: var(--inv-surface-subtle);
  color: var(--inv-muted);
  font-size: 13px;
}
.inv-status[aria-pressed="true"] { border-color: var(--inv-accent); }
</style>
