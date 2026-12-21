import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import DocsCodexView from '../docs/DocsCodexView.vue'
import DocsCodexFaqView from '../docs/DocsCodexFaqView.vue'
import DocsNodeSetupView from '../docs/DocsNodeSetupView.vue'
import DocsQuickstartView from '../docs/DocsQuickstartView.vue'

const stubs = {
  RouterLink: { template: '<a><slot /></a>' }
}

afterEach(() => {
  document.body.innerHTML = ''
  vi.clearAllMocks()
})

describe('docs center', () => {
  it('shows the quickstart and Node.js pages in the sidebar and has no right TOC', async () => {
    const wrapper = mount(DocsQuickstartView, { global: { stubs } })
    await flushPromises()

    expect(wrapper.get('h1').text()).toBe('快速开始')
    expect(wrapper.text()).toContain('只需四步，就能让 Codex 通过 Inverge AI 调用模型')
    expect(wrapper.text()).toContain('创建 API Key')
    expect(wrapper.text()).toContain('OpenAI Responses')
    expect(wrapper.text()).toContain('https://apicf.zhuanfan.top')
    expect(wrapper.text()).toContain('from openai import OpenAI')

    const sideLinks = wrapper.findAll('.docs-side-link')
    expect(sideLinks.map((link) => link.text())).toEqual([
      '快速开始',
      'Node.js 环境配置',
      '安装与配置',
      '常见问题'
    ])
    expect(wrapper.find('.docs-side-link--active').text()).toBe('快速开始')
    expect(wrapper.find('.docs-toc').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('在此页面')

    wrapper.unmount()
  })

  it('renders the Node.js setup page with OS tabs and mirror instructions', async () => {
    const wrapper = mount(DocsNodeSetupView, { global: { stubs } })
    await flushPromises()

    expect(wrapper.get('h1').text()).toBe('Node.js 环境配置')
    expect(wrapper.text()).toContain('需要 Node.js 18 或更高版本')
    expect(wrapper.text()).toContain('brew install node')
    expect(wrapper.text()).toContain('npm config set registry https://registry.npmmirror.com')

    const tabs = wrapper.findAll('.docs-os-tab')
    expect(tabs.map((tab) => tab.text())).toEqual(['macOS', 'Windows', 'Linux'])
    await tabs[1].trigger('click')
    expect(wrapper.text()).toContain('winget install OpenJS.NodeJS.LTS')
    await tabs[2].trigger('click')
    expect(wrapper.text()).toContain('nvm install --lts')

    wrapper.unmount()
  })

  it('renders the install guide with the reference config.toml + auth.json scheme', async () => {
    const wrapper = mount(DocsCodexView, { global: { stubs } })
    await flushPromises()

    expect(wrapper.get('h1').text()).toBe('Codex 安装与配置')
    expect(wrapper.text()).toContain('安装 Codex，并配置为使用 Inverge AI')
    expect(wrapper.text()).toContain('https://chatgpt.com/codex/install.sh')
    expect(wrapper.text()).toContain('brew install --cask codex')
    expect(wrapper.text()).toContain('model_provider = "custom"')
    expect(wrapper.text()).toContain('[model_providers.custom]')
    expect(wrapper.text()).toContain('name = "custom"')
    expect(wrapper.text()).toContain('requires_openai_auth = true')
    expect(wrapper.text()).toContain('"OPENAI_API_KEY": "your-api-key-here"')
    expect(wrapper.text()).toContain('如果 config.toml 里已经有 model_provider')
    expect(wrapper.text()).not.toContain('experimental_bearer_token')
    expect(wrapper.text()).not.toContain('model = "gpt-6.1-sol"')
    expect(wrapper.text()).not.toContain('model_reasoning_effort = "xhigh"')
    expect(wrapper.text()).not.toContain('disable_response_storage')
    expect(wrapper.text()).not.toContain('windows_wsl_setup_acknowledged')

    const tabs = wrapper.findAll('.docs-os-tab')
    expect(tabs.map((tab) => tab.text())).toEqual(['macOS', 'Windows', 'Linux'])
    await tabs[1].trigger('click')
    expect(wrapper.text()).toContain('irm https://chatgpt.com/codex/install.ps1 | iex')
    expect(wrapper.text()).toContain('WSL')

    wrapper.unmount()
  })

  it('copies code blocks and shows the FAQ entry', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    const wrapper = mount(DocsCodexView, { global: { stubs } })
    await flushPromises()

    await wrapper.get('.docs-code-copy').trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith('curl -fsSL https://chatgpt.com/codex/install.sh | sh')

    expect(wrapper.find('.docs-cta-card').exists()).toBe(true)
    expect(wrapper.text()).toContain('Codex 常见问题')

    wrapper.unmount()
  })

  it('renders the Codex FAQ page only', async () => {
    const wrapper = mount(DocsCodexFaqView, { global: { stubs } })
    await flushPromises()

    expect(wrapper.get('h1').text()).toBe('Codex 常见问题')
    expect(wrapper.text()).toContain('提示命令未找到')
    expect(wrapper.text()).toContain('auth.json 怎么写')
    expect(wrapper.text()).toContain('401 Unauthorized')
    expect(wrapper.text()).toContain('https://api.zhuanfan.top/v1')
    expect(wrapper.text()).not.toContain('Claude Code')
    expect(wrapper.text()).not.toContain('Gemini CLI')

    expect(wrapper.find('.docs-side-link--active').text()).toBe('常见问题')

    wrapper.unmount()
  })
})
