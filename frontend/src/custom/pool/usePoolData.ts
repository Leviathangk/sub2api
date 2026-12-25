import { ref } from 'vue'
import { adminAPI } from '@/api/admin'
import type { AccountListItem, AccountUsageInfo, AdminGroup, Proxy } from '@/types'

const ACCOUNTS_PAGE_SIZE = 200
// 防御性上限，避免接口返回异常 pages 时无限翻页；正常账号量远小于此值。
const MAX_ACCOUNT_PAGES = 50

async function fetchAllAccounts(): Promise<AccountListItem[]> {
  const accounts: AccountListItem[] = []
  let page = 1
  let totalPages = 1

  do {
    const response = await adminAPI.accounts.list(page, ACCOUNTS_PAGE_SIZE, { exclude_invalidated: '1' })
    accounts.push(...(response.items ?? []))
    totalPages =
      typeof response.pages === 'number' && response.pages > 0 ? response.pages : 1
    page += 1
  } while (page <= totalPages && page <= MAX_ACCOUNT_PAGES)

  return accounts
}

/**
 * 透明号池数据层：一次拉齐全部账号、分组和批量用量。
 * 只有管理员才允许触发请求；页面卸载或重复刷新由请求序号防止旧响应覆盖新数据。
 */
export function usePoolData(isAllowed: () => boolean) {
  const accounts = ref<AccountListItem[]>([])
  const groups = ref<AdminGroup[]>([])
  const proxies = ref<Proxy[]>([])
  const usageByAccountId = ref<Record<string, AccountUsageInfo>>({})
  const loading = ref(false)
  const usageLoading = ref(false)
  const errorMessage = ref('')
  const updatedAt = ref<Date | null>(null)

  let requestSeq = 0

  async function refresh(options: { silent?: boolean } = {}): Promise<void> {
    if (!isAllowed()) return

    const seq = ++requestSeq
    if (!options.silent) loading.value = true
    errorMessage.value = ''

    try {
      const fetchProxies =
        typeof adminAPI.proxies?.getAll === 'function'
          ? adminAPI.proxies.getAll()
          : Promise.resolve([] as Proxy[])

      const [groupsResult, accountsResult, proxiesResult] = await Promise.allSettled([
        adminAPI.groups.getAllIncludingInactive(),
        fetchAllAccounts(),
        fetchProxies,
      ])
      if (seq !== requestSeq) return
      if (accountsResult.status === 'rejected') {
        throw accountsResult.reason
      }

      accounts.value = accountsResult.value
      if (groupsResult.status === 'fulfilled') {
        groups.value = groupsResult.value
      } else {
        console.error('Failed to load pool groups:', groupsResult.reason)
      }
      if (proxiesResult.status === 'fulfilled' && Array.isArray(proxiesResult.value)) {
        proxies.value = proxiesResult.value
      }

      const accountIds = accounts.value.map((account) => account.id)
      if (accountIds.length === 0) {
        usageByAccountId.value = {}
        usageLoading.value = false
      } else {
        usageLoading.value = true
        try {
          const usageResult = await adminAPI.accounts.getBatchUsage(accountIds, false)
          if (seq !== requestSeq) return
          usageByAccountId.value = usageResult.usage ?? {}
        } catch (error) {
          if (seq !== requestSeq) return
          console.error('Failed to load pool usage:', error)
        } finally {
          if (seq === requestSeq) usageLoading.value = false
        }
      }

      if (seq === requestSeq) {
        updatedAt.value = new Date()
      }
    } catch (error) {
      if (seq !== requestSeq) return
      console.error('Failed to load transparent pool:', error)
      errorMessage.value =
        error instanceof Error && error.message ? error.message : '加载透明号池数据失败'
      usageLoading.value = false
    } finally {
      if (seq === requestSeq) loading.value = false
    }
  }

  return {
    accounts,
    groups,
    proxies,
    usageByAccountId,
    loading,
    usageLoading,
    errorMessage,
    updatedAt,
    refresh,
  }
}
