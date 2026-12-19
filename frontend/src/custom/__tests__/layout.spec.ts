import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent, shallowRef } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AppLayout from '../layout/AppLayout.vue'
import AnnouncementBell from '../layout/AnnouncementBell.vue'
import AnnouncementPopup from '../layout/AnnouncementPopup.vue'
import { INV_STAGE_MASTHEAD_KEY, useStageMasthead } from '../layout/stageSlot'
import { INVERGE_BRAND } from '../shared/brand'

const mocks = vi.hoisted(() => ({
  tour: vi.fn(),
  unreadCount: 1,
  markAsRead: vi.fn().mockResolvedValue(true),
  markAllAsRead: vi.fn(),
  announcements: [{ id: 42, title: 'Sub2API', content: '通知正文', created_at: '2026-07-24T07:30:00Z' }],
  dismissPopup: vi.fn(),
  currentPopup: {
    title: '欢迎使用 Sub2API',
    content: '## sub2api\n\n**通知** <script>bad()</script><img src="a" onerror="bad()">',
    created_at: '2026-07-24T07:30:00Z',
  },
}))
vi.mock('@/stores', () => ({ useAppStore: () => ({ sidebarCollapsed: false }) }))
vi.mock('@/stores/app', () => ({ useAppStore: () => ({ showSuccess: vi.fn(), showError: vi.fn() }) }))
vi.mock('@/stores/announcements', () => ({ useAnnouncementStore: () => mocks }))
vi.mock('@/composables/useOnboardingTour', () => ({ useOnboardingTour: mocks.tour }))
vi.mock('@/components/layout/AppHeader.vue', () => ({ default: { template: '<header />' } }))
vi.mock('@/components/layout/AppSidebar.vue', () => ({ default: { template: '<aside />' } }))
vi.mock('../layout/DomainSubNav.vue', () => ({ default: { template: '<nav />' } }))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))
vi.mock('@/utils/format', () => ({ formatRelativeWithDateTime: (value: string) => value }))

afterEach(() => {
  vi.clearAllMocks()
  document.body.innerHTML = ''
  document.body.style.overflow = ''
})

describe('Inverge console layout', () => {
  it('does not start onboarding or reserve a masthead when none is provided', () => {
    const wrapper = mount(AppLayout)
    expect(mocks.tour).not.toHaveBeenCalled()
    expect(wrapper.find('.inv-stage-masthead-slot').exists()).toBe(false)
    wrapper.unmount()
  })

  it('inserts a per-tree teleport before content and clears the ref on unmount', async () => {
    const host = defineComponent({
      components: { AppLayout },
      setup: () => ({ target: useStageMasthead() }),
      template: '<div><Teleport :to="target || \'body\'" :disabled="!target"><h1>标题</h1></Teleport><AppLayout><p>内容</p></AppLayout></div>',
    })
    const wrapper = mount(host)
    await flushPromises()
    expect(wrapper.get('main > :first-child h1').text()).toBe('标题')
    expect(wrapper.get('main > :last-child').text()).toBe('内容')
    const other = shallowRef<HTMLElement | null>(null)
    const second = mount(AppLayout, { global: { provide: { [INV_STAGE_MASTHEAD_KEY]: other } } })
    expect(other.value).toBe(second.get('.inv-stage-masthead-slot').element)
    expect(other.value?.textContent).toBe('')
    second.unmount()
    expect(other.value).toBeNull()
    wrapper.unmount()
  })

  it('sanitizes Markdown and legacy branding, and dismisses a live announcement once', async () => {
    const view = mount(AnnouncementPopup)
    await flushPromises()
    expect(document.body.textContent).toContain(INVERGE_BRAND.nameEn)
    expect(document.body.textContent).not.toMatch(/sub2api/i)
    expect(document.querySelector('.markdown-body strong')?.textContent).toBe('通知')
    expect(document.querySelector('script, [onerror]')).toBeNull()
    document.querySelector<HTMLButtonElement>('[data-testid="announcement-popup-dismiss"]')!.click()
    expect(mocks.dismissPopup).toHaveBeenCalledOnce()
    expect(view.emitted('close')).toBeUndefined()
    view.unmount()
    expect(document.body.style.overflow).toBe('')
  })

  it('uses the same sanitized detail in the bell without dismissing the popup queue', async () => {
    const wrapper = mount(AnnouncementBell)
    const list = document.querySelector('dialog')!
    expect(list.textContent).toContain(INVERGE_BRAND.nameEn)
    list.querySelector('li button')!.dispatchEvent(new MouseEvent('click'))
    await flushPromises()
    expect(document.querySelector('.markdown-body')?.textContent).toContain('通知正文')
    expect(mocks.markAsRead).toHaveBeenCalledWith(42)
    document.querySelector<HTMLButtonElement>('[data-testid="announcement-popup-dismiss"]')!.click()
    await flushPromises()
    expect(mocks.dismissPopup).not.toHaveBeenCalled()
    list.querySelector<HTMLButtonElement>('.inv-link-action')!.click()
    expect(mocks.markAllAsRead).toHaveBeenCalledOnce()
    wrapper.unmount()
  })

  it('closes a preview without acknowledging a live notification', () => {
    const view = mount(AnnouncementPopup, { props: { preview: true, announcement: mocks.currentPopup } })
    document.querySelector<HTMLButtonElement>('[data-testid="announcement-popup-dismiss"]')!.click()
    expect(view.emitted('close')).toHaveLength(1)
    expect(mocks.dismissPopup).not.toHaveBeenCalled()
    view.unmount()
  })
})
