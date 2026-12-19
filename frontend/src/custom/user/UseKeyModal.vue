<template>
  <UpstreamUseKeyModal v-bind="props" @close="emit('close')" />
</template>

<script setup lang="ts">
import { watchPostEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import UpstreamUseKeyModal from '../../components/keys/UseKeyModal.vue'
import { useClipboard } from '@/composables/useClipboard'
import { brandText } from '@/custom/shared/brand'
import type { GroupPlatform } from '@/types'

const props = defineProps<{
  show: boolean
  apiKey: string
  baseUrl: string
  platform: GroupPlatform | null
  claudeCodeOnly?: boolean
  allowMessagesDispatch?: boolean
}>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const { copyToClipboard } = useClipboard()

// The upstream dialog teleports to body. Bind only to its own client guide, and
// keep its original tabs, model catalog downloads and unmodified copy actions.
watchPostEffect(onCleanup => {
  if (!props.show || !props.platform) return
  let boundGuide: HTMLElement | null = null
  let guideObserver: MutationObserver | null = null
  let bodyObserver: MutationObserver | null = null

  function copyExample(event: MouseEvent) {
    const button = event.target instanceof Element ? event.target.closest('button') : null
    const code = button?.parentElement?.nextElementSibling?.querySelector<HTMLElement>('code')
    if (!code || !/INVERGE_API_KEY|Inverge AI|model_providers\.inverge/.test(code.textContent || '')) return
    event.stopPropagation()
    void copyToClipboard(code.textContent || '', t('keys.copied'))
  }

  const bindIfPresent = () => {
    if (boundGuide) return true
    const guide = Array.from(document.querySelectorAll<HTMLElement>('.modal-content'))
      .find(el => el.querySelector('.modal-title')?.textContent?.trim() === t('keys.useKeyModal.title') &&
        el.querySelector('nav[aria-label="Client"]'))
    if (!guide) return false
    boundGuide = guide
    bodyObserver?.disconnect()
    bodyObserver = null

    const updateText = () => {
      for (const el of guide.querySelectorAll<HTMLElement>('p, pre > code')) {
        const isCode = el.tagName === 'CODE'
        if (el.children.length) continue
        const raw = el.textContent || ''
        if (isCode && !/sub2api/i.test(raw)) continue
        const text = isCode ? formatExample(raw) : brandText(raw.replace(/SUB2API_API_KEY/g, 'INVERGE_API_KEY'))
        if (text !== raw) el.textContent = text
      }
    }

    guideObserver = new MutationObserver(updateText)
    guide.classList.add('inv-key-guide')
    updateText()
    guide.addEventListener('click', copyExample, true)
    guideObserver.observe(guide, { subtree: true, childList: true, characterData: true })
    return true
  }

  if (!bindIfPresent()) {
    bodyObserver = new MutationObserver(() => { bindIfPresent() })
    bodyObserver.observe(document.body, { childList: true, subtree: true })
  }

  onCleanup(() => {
    bodyObserver?.disconnect()
    guideObserver?.disconnect()
    if (boundGuide) {
      boundGuide.classList.remove('inv-key-guide')
      boundGuide.removeEventListener('click', copyExample, true)
    }
  })
})

// Replace only fixed templates. Never substitute inside keys, hostnames or paths.
function formatExample(raw: string) {
  return raw
    .replace(/^(export |set |\$env:)SUB2API_API_KEY=/gm, '$1INVERGE_API_KEY=')
    .replace(/^env_key = "SUB2API_API_KEY"/gm, 'env_key = "INVERGE_API_KEY"')
    .replace(/^model_provider = "sub2api"/gm, 'model_provider = "inverge"')
    .replace(/^\[model_providers\.sub2api\]/gm, '[model_providers.inverge]')
    .replace(/^(?:# |name = "|description = ").*$/gm, line => brandText(line))
    .replace(/"Grok via Sub2API"/g, '"Grok via Inverge AI"')
}
</script>

<style>
.inv-key-guide :is([class~="bg-amber-50"], [class~="bg-yellow-50"]) {
  background: var(--inv-surface-subtle);
  border-color: var(--inv-border-strong);
}
.inv-key-guide [class~="text-amber-600"] { color: var(--inv-muted); }
</style>
