import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'

import AccountsDataDisplay from '../AccountsDataDisplay.vue'
import { accountViewMode } from '../viewMode'

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string) => key
  })
}))

const columns = [
  { key: 'select', label: '', sortable: false },
  { key: 'name', label: '名称', sortable: true },
  { key: 'id', label: '账号ID', sortable: true },
  { key: 'status', label: '状态', sortable: true },
  { key: 'schedulable', label: '调度', sortable: true },
  { key: 'platform_type', label: '平台/类型', sortable: false },
  { key: 'groups', label: '分组', sortable: false },
  { key: 'usage', label: '用量窗口', sortable: false },
  { key: 'priority', label: '优先级', sortable: true },
  { key: 'notes', label: '备注', sortable: false },
  { key: 'actions', label: '操作', sortable: false }
]

const rows = [
  {
    id: 7,
    name: 'codex-test-plus',
    status: 'active',
    schedulable: true,
    platform_type: 'openai',
    groups: ['Codex-Pro'],
    usage: 'usage-data',
    priority: 12,
    notes: '主力号'
  }
]

function mountDisplay(slots: Record<string, any> = {}) {
  return mount(AccountsDataDisplay, {
    props: {
      columns,
      data: rows,
      rowKey: 'id',
      defaultSortKey: 'name',
      defaultSortOrder: 'asc',
      sortStorageKey: 'account-table-sort'
    },
    slots: {
      'header-select': '<input type="checkbox" class="select-all" />',
      'cell-select': '<input type="checkbox" class="row-select" />',
      'cell-name': '<span class="account-name">{{ params.row.name }}</span>',
      'cell-id': '<span class="account-id">#{{ params.row.id }}</span>',
      'cell-platform_type': '<span class="platform-type">{{ params.row.platform_type }}</span>',
      'cell-groups': '<span class="groups">{{ params.row.groups.join(",") }}</span>',
      'cell-usage': '<span class="usage">{{ params.row.usage }}</span>',
      'cell-actions': `
        <div>
          <button type="button" class="edit-btn">编辑</button>
          <button type="button" class="delete-btn">删除</button>
          <button type="button" class="more-btn">更多</button>
        </div>
      `,
      ...slots
    }
  })
}

describe('AccountsDataDisplay 卡片视图', () => {
  beforeEach(() => {
    accountViewMode.value = 'card'
    localStorage.clear()
  })

  it('渲染可见列的全部字段并保留用量与操作插槽', () => {
    const wrapper = mountDisplay()

    expect(wrapper.find('.account-card').exists()).toBe(true)
    expect(wrapper.find('.account-name').text()).toBe('codex-test-plus')
    expect(wrapper.find('.platform-type').text()).toBe('openai')
    expect(wrapper.find('.groups').text()).toBe('Codex-Pro')
    expect(wrapper.find('.usage').text()).toBe('usage-data')
    expect(wrapper.findAll('.account-card-sort-select').length).toBeGreaterThan(0)

    const metaText = wrapper.find('.account-card-meta').text()
    expect(metaText).toContain('账号ID')
    expect(metaText).toContain('#7')
    expect(metaText).toContain('优先级')
    expect(metaText).toContain('12')
    expect(metaText).toContain('备注')
    expect(metaText).toContain('主力号')

    expect(wrapper.find('.account-card-actions .edit-btn').exists()).toBe(true)
    expect(wrapper.find('.account-card-actions .delete-btn').exists()).toBe(true)
    expect(wrapper.find('.account-card-actions .more-btn').exists()).toBe(true)
  })

  it('点击卡片主体触发隐藏的编辑按钮，点击复选框或操作按钮不触发编辑', async () => {
    const wrapper = mountDisplay()
    const onEdit = vi.fn()
    // 直接监听隐藏编辑按钮的原生 click
    const editBtn = wrapper.find('.account-card-actions .edit-btn').element as HTMLButtonElement
    editBtn.addEventListener('click', onEdit)

    await wrapper.find('.account-card').trigger('click')
    expect(onEdit).toHaveBeenCalledTimes(1)

    onEdit.mockClear()
    await wrapper.find('.row-select').trigger('click')
    expect(onEdit).not.toHaveBeenCalled()

    await wrapper.find('.delete-btn').trigger('click')
    await wrapper.find('.more-btn').trigger('click')
    expect(onEdit).not.toHaveBeenCalled()
  })

  it('卡片视图排序与表格视图共用 storage 格式', async () => {
    const wrapper = mountDisplay()

    await wrapper.find('.account-card-sort-order').trigger('click')
    expect(wrapper.emitted('sort')).toEqual([['name', 'desc']])
    expect(JSON.parse(localStorage.getItem('account-table-sort') || '{}')).toEqual({
      key: 'name',
      order: 'desc'
    })
  })

  it('卡片视图初始化时从本地存储恢复排序状态', async () => {
    localStorage.setItem('account-table-sort', JSON.stringify({ key: 'priority', order: 'desc' }))
    const wrapper = mountDisplay()
    await nextTick()

    expect(wrapper.find('.account-card-sort-order').text()).toBe('↓')
  })
})
