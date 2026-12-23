import i18n from '@/i18n'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import ModelPlazaView from '../ModelPlazaView.vue'

const state = vi.hoisted(() => ({
  loggedIn: true,
  query: {} as Record<string, string>,
  apiBase: 'https://gateway.example/custom/v1/',
  copy: vi.fn().mockResolvedValue(undefined),
  get: vi.fn(),
}))
vi.mock('@/stores/app', () => ({
  useAppStore: () => ({ fetchPublicSettings: vi.fn(), cachedPublicSettings: { api_base_url: state.apiBase } }),
}))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ isAuthenticated: state.loggedIn }) }))
vi.mock('@/api/modelPlaza', () => ({ getModelPlaza: state.get }))
vi.mock('vue-router', () => ({ useRoute: () => ({ query: state.query, fullPath: '/model-plaza' }) }))
vi.mock('@/components/layout/AppLayout.vue', () => ({ default: { template: '<main class="console"><slot /></main>' } }))

const group = {
  name: 'Pro', id: 1, rate_multiplier: 0.3, long_context_pricing_enabled: true,
  models: [
    {
      name: 'gpt-6.3-astra', platform: 'openai',
      pricing: {
        input_price: 2.5e-6, output_price: 1e-5, cache_read_price: 2.5e-7,
        intervals: [{ min_tokens: 0, max_tokens: 272000 }, { min_tokens: 272000, input_price: 5e-6 }],
      },
      official_pricing: { input_price: 2.5e-6, output_price: 1e-5 },
      service_tiers: { fast_supported: true, fast_multiplier: 2, flex_supported: true, flex_multiplier: 0.5 },
    },
    { name: 'gpt-image-2', platform: 'openai', pricing: { billing_mode: 'image', per_request_price: 0.2 } },
    { name: 'unknown-model', platform: 'openai', pricing: { input_price: 4e-6 } },
  ],
}

let view: VueWrapper
async function render() {
  view = mount(ModelPlazaView, { global: { plugins: [i18n], stubs: { RouterLink: { template: '<a><slot /></a>' } } } })
  await flushPromises()
}
function button(label: string) {
  return view.findAll('button').find(el => el.text() === label)!
}

beforeEach(() => {
  vi.stubGlobal('innerWidth', 1440)
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: state.copy } })
  state.loggedIn = true
  state.query = {}
  state.apiBase = 'https://gateway.example/custom/v1/'
  state.get.mockResolvedValue({ groups: [group] })
})
afterEach(() => {
  view?.unmount()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('模型广场', () => {
  it('embeds a direct logged-in visit with a desktop price table and live facet counts', async () => {
    await render()
    expect(view.get('main.console').findAll('tbody tr')).toHaveLength(3)
    expect(view.text()).not.toMatch(/sub2api/i)
    expect(view.text()).toContain('1.05M / 128K')
    expect(view.text()).toContain('$0.75')
    expect(view.get('s').text()).toBe('$2.50')
    expect(view.text()).toContain('$0.075')
    expect(view.text()).toContain('$0.06 /次')
    expect(view.text()).toContain('Fast/Flex')
    await button('深度推理 1').trigger('click')
    expect(view.findAll('tbody tr')).toHaveLength(1)
    await button('图像生成 1').trigger('click')
    expect(view.get('tbody').text()).toContain('gpt-image-2')
    await button('重置').trigger('click')
    await view.get('input').setValue('ASTRA')
    expect(button('图像生成 0')).toBeTruthy()
    await view.get('button[aria-label="清空搜索"]').trigger('click')
    await button('长上下文阶梯 1').trigger('click')
    expect(view.findAll('tbody tr')).toHaveLength(1)
  })

  it('copies model IDs without opening a drawer and syncs the pricing unit in both directions', async () => {
    await render()
    await view.get('button[title="复制模型 ID gpt-6.3-astra"]').trigger('click')
    await flushPromises()
    expect(state.copy).toHaveBeenCalledWith('gpt-6.3-astra')
    expect(view.find('button[title="已复制"]').exists()).toBe(true)
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    await button('详情与接入 →').trigger('click')
    const drawer = new DOMWrapper(document.querySelector<HTMLElement>('[role="dialog"]')!)
    const drawerButton = (label: string) => drawer.findAll('button').find(el => el.text() === label)!
    expect(drawer.text()).toContain('≤272K')
    expect(drawer.text()).toContain('>272K')
    expect(drawer.text()).toContain('本站网关兜底')
    await drawer.findAll('.inv-segmented-btn')[1].trigger('click')
    expect(view.get('.model-table').text()).toContain('$0.00075')
    expect(document.querySelector('[role="dialog"]')).toBe(drawer.element)
    await drawerButton('API').trigger('click')
    expect(drawer.find('pre').exists()).toBe(true)
    for (const language of ['cURL', 'Python', 'TypeScript']) {
      await drawerButton(language).trigger('click')
      const code = drawer.get('pre').text()
      expect(code).toContain('https://gateway.example/custom/v1')
      expect(code).toContain('INVERGE_API_KEY')
      expect(code).not.toMatch(/sub2api|v1\/v1/i)
      await drawer.get(`button[title="复制 ${language} 示例"]`).trigger('click')
      expect(state.copy).toHaveBeenLastCalledWith(code)
    }
    await drawer.get('[aria-label="关闭"]').trigger('click')
    await button('卡片').trigger('click')
    await view.get('.model-card .model-id button').trigger('click')
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })

  it('uses a compact public header for guests and explicit standalone mode', async () => {
    state.loggedIn = false
    vi.stubGlobal('innerWidth', 390)
    await render()
    expect(view.find('main.console').exists()).toBe(false)
    expect(view.text()).toContain('Inverge')
    expect(view.findAll('.model-card')).toHaveLength(3)
    view.unmount()
    state.loggedIn = true
    state.query = { standalone: '1' }
    await render()
    expect(view.find('.plaza-public').exists()).toBe(true)
    expect(view.text()).toContain('返回控制台')
  })

  it('supports multiple groups, preserves zero image rates and puts unknown prices last', async () => {
    state.get.mockResolvedValue({ groups: [group, {
      ...group, id: 2, name: 'Studio', user_rate_multiplier: 0.5,
      image_rate_independent: true, image_rate_multiplier: 0,
    }] })
    await render()
    await button('Studio · 0.5x').trigger('click')
    expect(view.findAll('tbody tr')).toHaveLength(3)
    await view.get('button[aria-label="模型排序"]').trigger('click')
    const menu = new DOMWrapper(document.querySelector<HTMLElement>('[role="listbox"]')!)
    await menu.findAll('[role="option"]').find(o => o.text() === '输入价格 ↓')!.trigger('click')
    const rows = view.findAll('tbody tr')
    expect(rows[0].text()).toContain('unknown-model')
    expect(rows[2].text()).toContain('$0.00 /次')
  })

  it('paginates after 48 entries and resets to page one on search', async () => {
    state.get.mockResolvedValue({ groups: [{ ...group, models: Array.from({ length: 49 }, (_, i) => ({
      name: `model-${i}`, platform: 'openai',
    })) }] })
    await render()
    expect(view.findAll('tbody tr')).toHaveLength(48)
    await button('下一页').trigger('click')
    expect(view.get('tbody').text()).toContain('model-48')
    await view.get('input').setValue('model-2')
    expect(view.get('tbody').text()).toContain('model-20')
  })
})
