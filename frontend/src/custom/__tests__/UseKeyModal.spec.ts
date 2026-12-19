import { DOMWrapper, flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import UseKeyModal from '../user/UseKeyModal.vue'

const copy = vi.hoisted(() => vi.fn().mockResolvedValue(true))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))
vi.mock('@/composables/useClipboard', () => ({ useClipboard: () => ({ copyToClipboard: copy }) }))
vi.mock('@/api/codex', () => ({ buildCodexModelCatalogUrl: (url: string) => url + '/models', fetchCodexModelsManifest: vi.fn() }))

afterEach(() => {
  document.body.innerHTML = ''
  vi.clearAllMocks()
})

describe('key setup guide', () => {
  it('keeps the upstream shell tabs and copies the same branded examples that are displayed', async () => {
    const wrapper = mount(UseKeyModal, {
      props: { show: false, platform: 'grok', apiKey: 'test-placeholder', baseUrl: 'https://gateway.example' },
      global: { stubs: {
        BaseDialog: {
          props: ['show', 'title', 'width'],
          emits: ['close'],
          template: `<Teleport to="body"><div v-if="show" class="modal-content">
            <h3 class="modal-title">{{ title }}</h3><slot />
          </div></Teleport>`,
        },
      } },
    })
    await wrapper.setProps({ show: true })
    await flushPromises()
    const dialog = new DOMWrapper(document.querySelector<HTMLElement>('.modal-content')!)
    expect(dialog.text()).not.toMatch(/sub2api/i)
    await dialog.findAll('nav[aria-label="Client"] button')[2].trigger('click')
    await flushPromises()
    expect(dialog.text()).not.toMatch(/sub2api/i)
    expect(dialog.text()).toContain('INVERGE_API_KEY')
    expect(dialog.text()).toContain('[model_providers.inverge]')
    const files = dialog.findAll('pre > code')
    for (const file of files) {
      const button = file.element.parentElement!.previousElementSibling!.querySelector('button')!
      button.click()
      expect(copy).toHaveBeenLastCalledWith(file.element.textContent, 'keys.copied')
    }
    await wrapper.setProps({ show: false })
    wrapper.unmount()
  })
})
