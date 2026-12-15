import { ref, watch } from 'vue'

export type AccountViewMode = 'card' | 'table'

const STORAGE_KEY = 'account-management-view-mode'

function loadViewMode(): AccountViewMode {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'table') return 'table'
  } catch {
    // localStorage 不可用时默认卡片视图
  }
  return 'card'
}

/** 账号管理视图模式，卡片为默认，切换结果写入本地存储 */
export const accountViewMode = ref<AccountViewMode>(loadViewMode())

watch(accountViewMode, (mode) => {
  try {
    localStorage.setItem(STORAGE_KEY, mode)
  } catch {
    // 忽略存储失败
  }
})
