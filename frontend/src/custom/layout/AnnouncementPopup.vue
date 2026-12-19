<template>
  <Teleport to="body">
    <dialog
      v-if="displayedAnnouncement"
      ref="dialog"
      class="inv-announcement rounded-2xl"
      :aria-label="brandText(displayedAnnouncement.title)"
      @cancel.prevent="handleDismiss"
    >
      <header class="space-y-3 p-5 sm:p-6">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="inv-status">{{ preview ? t('announcements.title') : t('announcements.unread') }}</span>
          <time class="inv-cockpit-desc">{{ formatRelativeWithDateTime(displayedAnnouncement.created_at) }}</time>
        </div>
        <h2 class="inv-cockpit-title break-words">{{ brandText(displayedAnnouncement.title) }}</h2>
      </header>
      <div class="max-h-[50vh] overflow-auto px-5 sm:px-6">
        <div class="markdown-body prose prose-sm max-w-none dark:prose-invert" v-html="renderedContent"></div>
      </div>
      <footer class="mt-6 flex justify-end border-t p-4 sm:px-6" style="border-color: var(--inv-border)">
        <button type="button" class="inv-btn-primary" data-testid="announcement-popup-dismiss" @click="handleDismiss">
          {{ preview ? t('common.close') : t('announcements.markRead') }}
        </button>
      </footer>
    </dialog>
  </Teleport>
</template>

<script setup lang="ts">
import '@/custom/shared/executive.css'
import { brandText } from '@/custom/shared/brand'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import { useAnnouncementStore } from '@/stores/announcements'
import { formatRelativeWithDateTime } from '@/utils/format'
import type { Announcement, UserAnnouncement } from '@/types'
import '@/styles/announcement-markdown.css'

type PreviewAnnouncement = Pick<Announcement | UserAnnouncement, 'title' | 'content' | 'created_at'>

const props = withDefaults(defineProps<{
  announcement?: PreviewAnnouncement | null
  preview?: boolean
}>(), {
  announcement: null,
  preview: false,
})

const emit = defineEmits<{
  close: []
}>()

const { t } = useI18n()
const announcementStore = useAnnouncementStore()
const displayedAnnouncement = computed(() => (
  props.preview ? props.announcement : announcementStore.currentPopup
))

const dialog = ref<HTMLDialogElement | null>(null)
watch(dialog, (el) => {
  if (!el || el.open) return
  if (typeof el.showModal === 'function') {
    el.showModal()
  } else {
    el.setAttribute('open', '')
  }
}, { flush: 'post' })

const renderedContent = computed(() => {
  const content = displayedAnnouncement.value?.content
  if (!content) return ''
  const html = marked.parse(content, { async: false, breaks: true, gfm: true })
  const body = DOMPurify.sanitize(html, { RETURN_DOM: true })
  if (!body) return ''
  // Rebrand visible text only, keeping link destinations intact.
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const node = walker.currentNode
    node.textContent = brandText(node.textContent || '')
  }
  return body.innerHTML
})

function handleDismiss() {
  if (props.preview) {
    emit('close')
    return
  }
  announcementStore.dismissPopup()
}

watch(displayedAnnouncement, (popup, _, onCleanup) => {
  if (!popup) return
  const overflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  onCleanup(() => { document.body.style.overflow = overflow })
}, { immediate: true })
</script>

<style scoped>
.inv-announcement {
  width: min(38rem, calc(100% - 2rem));
  max-height: 90dvh;
  margin: auto;
  padding: 0;
  border: 1px solid var(--inv-border);
  color: var(--inv-ink);
  background: var(--inv-stage-bg);
  box-shadow: var(--inv-stage-shadow);
}
.inv-announcement::backdrop {
  background: rgb(7 12 22 / 45%);
  backdrop-filter: blur(4px);
}
</style>
