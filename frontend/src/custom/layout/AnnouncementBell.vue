<template>
  <button type="button" class="inv-bell" :aria-label="t('announcements.title')" @click="openListDialog">
    <Icon name="bell" size="md" />
    <span v-if="store.unreadCount" class="inv-dot inv-dot--indigo"></span>
  </button>
  <Teleport to="body">
    <dialog ref="list" class="inv-notifications" :aria-label="t('announcements.title')" @click.self="closeListDialog">
      <header class="flex flex-wrap items-center gap-3 p-5">
        <h2 class="inv-section-title mr-auto">{{ t('announcements.title') }}</h2>
        <button v-if="store.unreadCount" type="button" class="inv-link-action" :disabled="store.loading" @click="markAll">
          {{ t('announcements.markAllRead') }} · {{ store.unreadCount }}
        </button>
        <button type="button" :aria-label="t('common.close')" @click="closeListDialog"><Icon name="x" size="sm" /></button>
      </header>
      <p v-if="store.loading || !store.announcements.length" class="inv-cockpit-desc p-8 text-center">
        {{ store.loading ? t('common.loading') : t('announcements.empty') }}
      </p>
      <ul v-else>
        <li v-for="item in store.announcements" :key="item.id">
          <button type="button" class="flex w-full items-center gap-3 px-5 py-4 text-left text-sm" @click="open(item)">
            <span class="min-w-0 flex-1">
              <strong class="block truncate font-medium">{{ brandText(item.title) }}</strong>
              <time class="inv-cockpit-desc">{{ formatRelativeWithDateTime(item.created_at) }}</time>
            </span>
            <span v-if="!item.read_at" class="inv-status">{{ t('announcements.unread') }}</span>
          </button>
        </li>
      </ul>
    </dialog>
  </Teleport>
  <AnnouncementPopup v-if="selected" :announcement="selected" preview @close="selected = null" />
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAnnouncementStore } from '@/stores/announcements'
import { useAppStore } from '@/stores/app'
import { formatRelativeWithDateTime } from '@/utils/format'
import type { UserAnnouncement } from '@/types'
import Icon from '@/components/icons/Icon.vue'
import { brandText } from '@/custom/shared/brand'
import AnnouncementPopup from './AnnouncementPopup.vue'

const store = useAnnouncementStore()
const app = useAppStore()
const { t } = useI18n()
const list = ref<HTMLDialogElement>()
const selected = ref<UserAnnouncement | null>(null)

function openListDialog() {
  const el = list.value
  if (!el || el.open) return
  if (typeof el.showModal === 'function') el.showModal()
  else el.setAttribute('open', '')
}
function closeListDialog() {
  const el = list.value
  if (!el) return
  if (typeof el.close === 'function' && el.open) el.close()
  else el.removeAttribute('open')
}
async function open(item: UserAnnouncement) {
  selected.value = item
  if (!item.read_at && !await store.markAsRead(item.id)) app.showError(t('common.unknownError'))
}
async function markAll() {
  try {
    await store.markAllAsRead()
    app.showSuccess(t('announcements.allMarkedAsRead'))
  } catch {
    app.showError(t('common.unknownError'))
  }
}
</script>

<style scoped>
.inv-bell {
  position: relative;
  display: grid;
  place-items: center;
  height: 36px;
  width: 36px;
  border-radius: 10px;
  color: var(--inv-ink-secondary);
}
.inv-bell .inv-dot { position: absolute; top: 5px; right: 5px; }
.inv-notifications {
  margin: auto;
  padding: 0;
  width: min(36rem, calc(100% - 2rem));
  max-height: 78dvh;
  overflow: auto;
  overscroll-behavior: contain;
  border: 1px solid var(--inv-border);
  border-radius: 16px;
  color: var(--inv-ink);
  background: var(--inv-stage-bg);
  box-shadow: var(--inv-stage-shadow);
}
.inv-notifications::backdrop { background: rgb(7 12 22 / 45%); backdrop-filter: blur(4px); }
li { border-top: 1px solid var(--inv-border); }
.inv-bell:hover, li button:hover { background: var(--inv-surface-subtle); }
</style>
