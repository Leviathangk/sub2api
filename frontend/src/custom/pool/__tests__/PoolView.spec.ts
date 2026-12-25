import i18n from '@/i18n'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { AccountListItem, AdminGroup } from '@/types'

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  getBatchUsage: vi.fn(),
  getAllIncludingInactive: vi.fn(),
  replace: vi.fn(),
  auth: { isAdmin: true },
}))

vi.mock('@/api/admin', () => ({
  adminAPI: {
    accounts: {
      list: mocks.list,
      getBatchUsage: mocks.getBatchUsage,
    },
    groups: {
      getAllIncludingInactive: mocks.getAllIncludingInactive,
    },
  },
}))

vi.mock('@/stores/auth', () => ({
  useAuthStore: () => mocks.auth,
}))

vi.mock('vue-router', () => ({
  useRouter: () => ({ replace: mocks.replace }),
}))

vi.mock('@/components/layout/AppLayout.vue', () => ({
  default: {
    name: 'AppLayout',
    template: '<div class="app-layout-stub"><slot /></div>',
  },
}))

import PoolView from '../PoolView.vue'
import { transparentPoolRoute } from '../route'

function makeAccount(overrides: Record<string, unknown> = {}): AccountListItem {
  return {
    id: 1,
    name: 'codex-plus',
    platform: 'openai',
    type: 'oauth',
    status: 'active',
    schedulable: true,
    concurrency: 3,
    current_concurrency: 1,
    priority: 50,
    rate_multiplier: 1,
    group_ids: [2],
    extra: { email_address: 'plus@example.com' },
    credentials: { plan_type: 'plus' },
    last_used_at: '2026-12-15T11:50:00Z',
    ...overrides,
  } as unknown as AccountListItem
}

function setupAdminMocks() {
  mocks.list.mockResolvedValue({
    items: [
      makeAccount(),
      makeAccount({
        id: 2,
        name: 'codex-pro',
        concurrency: 20,
        current_concurrency: 4,
        group_ids: [2],
        extra: { email_address: 'pro@example.com' },
        credentials: { plan_type: 'prolite' },
        last_used_at: null,
      }),
    ],
    total: 2,
    page: 1,
    page_size: 200,
    pages: 1,
  })
  mocks.getAllIncludingInactive.mockResolvedValue([
    {
      id: 2,
      name: 'Codex-Pro',
      platform: 'openai',
      rate_multiplier: 0.3,
      sort_order: 0,
    } as AdminGroup,
  ])
  mocks.getBatchUsage.mockResolvedValue({
    usage: {
      '1': {
        updated_at: '2026-12-15T12:00:00Z',
        five_hour: {
          utilization: 42,
          resets_at: '2026-12-15T15:00:00Z',
          remaining_seconds: 3600,
        },
        seven_day: {
          utilization: 88,
          resets_at: '2026-12-20T00:00:00Z',
          remaining_seconds: 86400,
        },
        seven_day_sonnet: null,
      },
    },
    errors: {},
  })
}

async function mountPool() {
  const wrapper = mount(PoolView, { global: { plugins: [i18n], stubs: { teleport: true } } })
  await flushPromises()
  await flushPromises()
  return wrapper
}

describe('透明号池页面', () => {
  beforeEach(() => {
    mocks.auth.isAdmin = true
    mocks.list.mockReset()
    mocks.getBatchUsage.mockReset()
    mocks.getAllIncludingInactive.mockReset()
    mocks.replace.mockReset()
    setupAdminMocks()
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it('路由只允许管理员访问', () => {
    expect(transparentPoolRoute.path).toBe('/admin/transparent-pool')
    expect(transparentPoolRoute.meta?.requiresAuth).toBe(true)
    expect(transparentPoolRoute.meta?.requiresAdmin).toBe(true)
  })

  it('管理员加载账号、分组和批量用量并展示清晰明细', async () => {
    const wrapper = await mountPool()

    expect(mocks.list).toHaveBeenCalledWith(1, 200, { exclude_invalidated: '1' })
    expect(mocks.getAllIncludingInactive).toHaveBeenCalled()
    expect(mocks.getBatchUsage).toHaveBeenCalledWith([1, 2], false)

    const text = wrapper.text()
    expect(text).toContain('分组统计')
    expect(text).toContain('不含已下架')
    expect(mocks.list).toHaveBeenCalledWith(1, 200, { exclude_invalidated: '1' })
    expect(text).toContain('Codex-Pro')
    expect(text).toContain('0.3x')
    expect(text).toContain('plus@example.com')
    expect(text).toContain('pro@example.com')
    expect(text).toContain('Pro 100')
    expect(text).toContain('42%')
    expect(text).toContain('88%')
    expect(text).toContain('筛选后 2 / 共 2 个账号')

    wrapper.unmount()
  })

  it('类型、状态和分组菜单使用站内选项，类型选择后更新筛选结果', async () => {
    const wrapper = await mountPool()
    expect(wrapper.findAll('.pool-toolbar .select-trigger')).toHaveLength(3)
    await wrapper.get('button[aria-label="账号类型"]').trigger('click')
    await wrapper.findAll('[role=option]').find(o => o.text().includes('Pro 100'))!.trigger('click')
    expect(wrapper.text()).toContain('筛选后 1 / 共 2 个账号')
    expect(wrapper.text()).not.toContain('plus@example.com')
    wrapper.unmount()
  })

  it('搜索筛选只保留匹配账号并支持重置', async () => {
    const wrapper = await mountPool()
    const searchInput = wrapper.find('input[type="search"]')

    await searchInput.setValue('pro@example')
    expect(wrapper.text()).toContain('pro@example.com')
    expect(wrapper.text()).not.toContain('plus@example.com')
    expect(wrapper.text()).toContain('筛选后 1 / 共 2 个账号')

    await wrapper.find('.pool-reset-btn').trigger('click')
    expect(wrapper.text()).toContain('plus@example.com')
    expect(wrapper.text()).toContain('筛选后 2 / 共 2 个账号')

    wrapper.unmount()
  })

  it('非管理员不发起任何管理接口请求并跳转用户仪表盘', async () => {
    mocks.auth.isAdmin = false
    const wrapper = await mountPool()

    expect(mocks.list).not.toHaveBeenCalled()
    expect(mocks.getAllIncludingInactive).not.toHaveBeenCalled()
    expect(mocks.getBatchUsage).not.toHaveBeenCalled()
    expect(mocks.replace).toHaveBeenCalledWith('/dashboard')
    expect(wrapper.find('.pool-page').exists()).toBe(false)

    wrapper.unmount()
  })
})
