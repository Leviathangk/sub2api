import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import AdminSettingsView from '../settings/AdminSettingsView.vue'
import upstreamSource from '../../views/admin/SettingsView.vue?raw'

// Mirror v-show and asynchronous form mounting, with inert local inputs for checking persistence.
vi.mock('../../views/admin/SettingsView.vue', () => ({
  default: {
    data: () => ({
      ready: false, active: 'general',
      tabs: ['general', 'agreement', 'features', 'security', 'users', 'gateway', 'payment', 'email', 'backup'],
      sections: [
        ['security', 2], ['gateway', 6], ['security', 9], ['users', 2], ['gateway', 9],
        ['general', 2], ['agreement', 1], ['features', 7], ['payment', 1], ['email', 2], ['backup', 1],
      ],
    }),
    mounted() { this.ready = true },
    template: `<main><div class="max-w-6xl"><form v-if="ready">
      <div class="settings-tabs-shell">
        <button v-for="tab in tabs" :key="tab" class="settings-tab" type="button"
          :id="'settings-tab-' + tab" :aria-selected="active === tab" @click="active = tab">{{ tab }}</button>
      </div>
      <div v-for="([tab, count], i) in sections" :key="i" v-show="active === tab" class="space-y-6">
        <component :is="i === 0 ? 'details' : 'div'" v-for="n in count" :key="n" class="card">
          {{ tab }} {{ i }}-{{ n }} {{ (i === 1 && n === 4) || (i === 9 && n === 1) ? 'SMTP' : '' }}
          <p v-if="i === 5">Sub2API</p>
          <input placeholder="Sub2API" />
        </component>
      </div>
      <div class="settings-save-dock"><button>Save</button></div>
    </form></div></main>`,
  },
}))

describe('settings curation', () => {
  it('checks the panel order against the upstream source', () => {
    const panels = [...upstreamSource.matchAll(/<div v-show="activeTab === '(\w+)'"/g)]
    expect(panels.map(match => match[1])).toEqual([
      'security', 'gateway', 'security', 'users', 'gateway', 'general', 'agreement', 'features', 'payment', 'email', 'backup',
    ])
    for (const [i, count] of [[1, 6], [2, 9], [3, 2], [4, 9], [5, 2], [7, 7]]) {
      const source = upstreamSource.slice(panels[i].index, panels[i + 1].index)
      expect(source.match(/<div class="card"/g)).toHaveLength(count)
    }
  })

  it('classifies cards without unmounting inputs and restores general on leaving advanced tabs', async () => {
    const view = mount(AdminSettingsView)
    await flushPromises()
    expect(view.classes()).toContain('is-essential')
    expect(view.get('form p').text()).toBe('Inverge AI')
    expect(view.get('form input').attributes('placeholder')).toBe('Inverge AI')
    const sections = view.findAll('form > .space-y-6')
    expect(sections.map(section => section.findAll('.card').flatMap((card, i) =>
      card.attributes('data-inv-tier') === 'advanced' ? [i + 1] : []
    ))).toEqual([[], [4, 5], [5, 7, 8, 9], [2], [1, 3, 4, 5, 8], [2], [1], [5, 7], [1], [], []])
    expect(view.get('details').attributes('data-inv-tier')).toBe('essential')
    await view.get('#settings-tab-gateway').trigger('click')
    await flushPromises()
    expect(view.get('.inv-settings-notice').text()).toContain('7 项')
    await view.get('.inv-settings-notice button').trigger('click')
    expect(view.classes()).not.toContain('is-essential')
    const input = view.get('[data-inv-tier="advanced"] input')
    await input.setValue('retained')
    for (const key of ['agreement', 'payment']) {
      await view.findAll('.inv-segmented-btn')[1].trigger('click')
      await view.get(`#settings-tab-${key}`).trigger('click')
      await view.findAll('.inv-segmented-btn')[0].trigger('click')
      await flushPromises()
      expect(view.get('#settings-tab-general').attributes('aria-selected')).toBe('true')
    }
    expect(view.get('[data-inv-tier="advanced"] input').element).toBe(input.element)
    expect((input.element as HTMLInputElement).value).toBe('retained')
    view.unmount()
  })

  it('reveals all tabs during trimmed case-insensitive search and jumps to matches', async () => {
    const view = mount(AdminSettingsView)
    await flushPromises()
    await view.get('.inv-search input').setValue(' sMtP ')
    await flushPromises()
    expect(view.classes()).not.toContain('is-essential')
    expect(view.findAll('.card:not([data-inv-unmatched])')).toHaveLength(2)
    const chips = view.findAll('button.inv-status')
    expect(chips.map(chip => chip.text())).toEqual(['gateway · 1', 'email · 1'])
    await chips[1].trigger('click')
    expect(view.get('#settings-tab-email').attributes('aria-selected')).toBe('true')
    await view.get('.inv-search button').trigger('click')
    expect(view.findAll('[data-inv-unmatched]')).toHaveLength(0)
    expect(view.classes()).toContain('is-essential')
    view.unmount()
  })
})
