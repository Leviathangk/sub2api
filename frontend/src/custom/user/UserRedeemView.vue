<template>
  <AppLayout>
    <div class="inv-cockpit">
      <header class="inv-cockpit-head">
        <h1 class="inv-cockpit-title">兑换码充值</h1>
      </header>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div v-for="item in metrics" :key="item.label" class="inv-kpi-card">
          <span class="inv-kpi-card-top">{{ item.label }}</span>
          <strong class="inv-kpi-card-val">{{ item.value }}</strong>
        </div>
      </div>
      <div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <div class="min-w-0 space-y-4 lg:col-span-5">
          <form class="inv-bento-card gap-4" @submit.prevent="handleRedeem">
            <label class="inv-bento-title" for="code">输入兑换码</label>
            <input id="code" v-model="redeemCode" class="input w-full font-mono" placeholder="粘贴完整兑换码" :disabled="submitting" autocomplete="off" spellcheck="false" />
            <button type="submit" class="inv-btn-primary justify-center disabled:opacity-50" :disabled="submitting || !redeemCode.trim()">
              {{ submitting ? '正在兑换…' : '确认兑换' }}
            </button>
            <div v-if="redeemResult" class="result rounded-xl p-3 text-sm" role="status">
              <p class="font-semibold">{{ redeemResult.message }}</p>
              <p v-if="redeemResult.type === 'balance'">余额增加 ${{ redeemResult.value.toFixed(2) }}</p>
              <p v-else-if="redeemResult.type === 'concurrency'">并发配额增加 {{ redeemResult.value }}</p>
              <p v-else-if="redeemResult.type === 'subscription'">
                已开通订阅 {{ redeemResult.group_name }}
                <span v-if="redeemResult.validity_days"> · {{ redeemResult.validity_days }} 天</span>
              </p>
              <p v-if="redeemResult.new_balance != null">可用余额 ${{ redeemResult.new_balance.toFixed(2) }}</p>
              <p v-if="redeemResult.new_concurrency != null">并发配额 {{ redeemResult.new_concurrency }}</p>
            </div>
            <p v-if="errorMessage" role="alert" class="text-sm" style="color: var(--inv-rose)">{{ errorMessage }}</p>
          </form>
          <section class="inv-bento-card gap-3">
            <h2 class="inv-bento-title">使用规则与支持</h2>
            <ol class="inv-cockpit-desc list-decimal space-y-2 pl-4">
              <li>每个兑换码仅可使用一次，请先确认当前登录账户。</li>
              <li>兑换后，余额、并发配额或订阅将按兑换码类型更新。</li>
              <li>如遇问题，请提供兑换时间和错误提示，勿公开完整兑换码。</li>
            </ol>
            <p v-if="contactInfo" class="whitespace-pre-line break-words text-sm" style="color: var(--inv-accent)">{{ contactInfo }}</p>
          </section>
        </div>
        <section class="inv-bento-card lg:col-span-7" :aria-busy="loadingHistory">
          <div class="inv-bento-head">
            <h2 class="inv-bento-title">近期变动记录</h2>
            <button class="inv-link-action" type="button" :disabled="loadingHistory || submitting" @click="fetchHistory(historyPage)">刷新</button>
          </div>
          <div v-if="history.length" class="overflow-x-auto">
            <table class="inv-table">
              <thead><tr><th>变动类型 / 时间</th><th>兑换码 / 备注</th><th class="text-right">变动值</th></tr></thead>
              <tbody>
                <tr v-for="item in history" :key="item.id">
                  <td>
                    <span class="inv-status" :class="{ credit: isBalanceType(item.type) && item.value >= 0, neutral: item.value < 0 || isAdminAdjustment(item.type) }">
                      {{ getHistoryItemTitle(item) }}
                    </span>
                    <time class="mt-1 block text-xs">{{ formatDateTime(item.used_at) }}</time>
                  </td>
                  <td>
                    <code v-if="!isAdminAdjustment(item.type)" class="text-xs">{{ item.code.slice(0, 8) }}…</code>
                    <span v-else-if="!item.notes">—</span>
                    <p v-if="item.notes" class="max-w-48 whitespace-normal break-words text-xs">{{ item.notes }}</p>
                  </td>
                  <td class="text-right font-mono font-semibold">{{ formatHistoryValue(item) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else class="inv-cockpit-desc py-12 text-center" role="status">
            {{ loadingHistory ? t('common.loading') : historyFailed ? t('redeem.historyLoadFailed') : t('redeem.historyWillAppear') }}
          </p>
          <footer class="inv-cockpit-desc mt-4 flex flex-wrap items-center justify-end gap-2">
            <span class="mr-auto">共 {{ historyTotal }} 条 · 第 {{ historyPage }} 页</span>
            <Select v-model="historyPageSize" class="w-24" aria-label="每页条数"
              :options="pageSizeOptions" :disabled="loadingHistory || submitting" @change="fetchHistory(1)" />
            <button class="inv-btn-ghost" :disabled="loadingHistory || submitting || historyPage <= 1" @click="fetchHistory(historyPage - 1)">{{ t('pagination.previous') }}</button>
            <button class="inv-btn-ghost" :disabled="loadingHistory || submitting || historyPage * historyPageSize >= historyTotal" @click="fetchHistory(historyPage + 1)">{{ t('pagination.next') }}</button>
          </footer>
        </section>
      </div>
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
import Select from '@/components/common/Select.vue'
import { ref, computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { useAppStore } from '@/stores/app'
import { useSubscriptionStore } from '@/stores/subscriptions'
import { redeemAPI, type RedeemHistoryItem } from '@/api'
import AppLayout from '@/components/layout/AppLayout.vue'
import { formatDateTime } from '@/utils/format'

const { t } = useI18n()
const authStore = useAuthStore()
const appStore = useAppStore()
const subscriptionStore = useSubscriptionStore()

const user = computed(() => authStore.user)

const redeemCode = ref('')
const submitting = ref(false)
const redeemResult = ref<{
  message: string
  type: string
  value: number
  new_balance?: number
  new_concurrency?: number
  group_name?: string
  validity_days?: number
} | null>(null)
const errorMessage = ref('')

// History data
const history = ref<RedeemHistoryItem[]>([])
const loadingHistory = ref(false)
const historyFailed = ref(false)
const historyPage = ref(1)
const pageSizeOptions = [20, 50, 100].map(value => ({ value, label: String(value) }))
const historyPageSize = ref(20)
const historyTotal = ref(0)
let historyRequest = 0
let loadedHistoryPageSize = 20
const contactInfo = ref('')

const metrics = computed(() => [
  { label: '当前可用余额', value: user.value ? `$${user.value.balance.toFixed(2)}` : '—' },
  { label: '并发配额上限', value: user.value?.concurrency ?? '—' },
  { label: '近期变动记录', value: `${historyTotal.value} 条` },
])

const isBalanceType = (type: string) => {
  return type === 'balance' || type === 'admin_balance'
}

const isSubscriptionType = (type: string) => {
  return type === 'subscription'
}

const isAdminAdjustment = (type: string) => {
  return type === 'admin_balance' || type === 'admin_concurrency'
}

const getHistoryItemTitle = (item: RedeemHistoryItem) => {
  if (item.type === 'balance') {
    return t('redeem.balanceAddedRedeem')
  } else if (item.type === 'admin_balance') {
    return item.value >= 0 ? t('redeem.balanceAddedAdmin') : t('redeem.balanceDeductedAdmin')
  } else if (item.type === 'concurrency') {
    return t('redeem.concurrencyAddedRedeem')
  } else if (item.type === 'admin_concurrency') {
    return item.value >= 0 ? t('redeem.concurrencyAddedAdmin') : t('redeem.concurrencyReducedAdmin')
  } else if (item.type === 'subscription') {
    return t('redeem.subscriptionAssigned')
  }
  return t('common.unknown')
}

const formatHistoryValue = (item: RedeemHistoryItem) => {
  if (isBalanceType(item.type)) {
    const sign = item.value >= 0 ? '+' : ''
    return `${sign}$${item.value.toFixed(2)}`
  } else if (isSubscriptionType(item.type)) {
    // 订阅类型显示有效天数和分组名称
    const days = item.validity_days || Math.round(item.value)
    const groupName = item.group?.name || ''
    return groupName ? `${days}${t('redeem.days')} - ${groupName}` : `${days}${t('redeem.days')}`
  } else {
    const sign = item.value >= 0 ? '+' : ''
    return `${sign}${item.value} ${t('redeem.requests')}`
  }
}

const fetchHistory = async (page = 1) => {
  const request = ++historyRequest
  const pageSize = historyPageSize.value
  loadingHistory.value = true
  try {
    const result = await redeemAPI.getHistory(page, pageSize)
    if (request !== historyRequest) return
    historyFailed.value = false
    history.value = result.items
    historyTotal.value = result.total
    historyPage.value = page
    historyPageSize.value = pageSize
    loadedHistoryPageSize = pageSize
  } catch (error) {
    if (request !== historyRequest) return
    historyFailed.value = true
    historyPageSize.value = loadedHistoryPageSize
    appStore.showError(t('redeem.historyLoadFailed'))
    console.error('Failed to fetch history:', error)
  } finally {
    if (request === historyRequest) loadingHistory.value = false
  }
}

const handleRedeem = async () => {
  if (submitting.value) return
  if (!redeemCode.value.trim()) {
    appStore.showError(t('redeem.pleaseEnterCode'))
    return
  }

  submitting.value = true
  errorMessage.value = ''
  redeemResult.value = null

  try {
    const result = await redeemAPI.redeem(redeemCode.value.trim())

    redeemResult.value = result

    // Refresh user data to get updated balance/concurrency
    try {
      await authStore.refreshUser()
    } catch (error) {
      console.error('Failed to refresh user after redeem:', error)
      appStore.showWarning(t('redeem.userRefreshFailed'))
    }

    // If subscription type, immediately refresh subscription status
    if (result.type === 'subscription') {
      try {
        await subscriptionStore.fetchActiveSubscriptions(true) // force refresh
      } catch (error) {
        console.error('Failed to refresh subscriptions after redeem:', error)
        appStore.showWarning(t('redeem.subscriptionRefreshFailed'))
      }
    }

    // Clear the input
    redeemCode.value = ''

    // Refresh history
    await fetchHistory()

    // Show success toast
    appStore.showSuccess(t('redeem.codeRedeemSuccess'))
  } catch (error: any) {
    errorMessage.value = error.response?.data?.detail || t('redeem.failedToRedeem')

    appStore.showError(t('redeem.redeemFailed'))
  } finally {
    submitting.value = false
  }
}

onMounted(async () => {
  fetchHistory()
  try {
    const settings = await appStore.fetchPublicSettings()
    contactInfo.value = settings?.contact_info || ''
  } catch (error) {
    console.error('Failed to load contact info:', error)
  }
})
</script>

<style scoped>
.credit, .result { background: var(--inv-emerald-soft); color: var(--inv-emerald); border-color: var(--inv-emerald-border); }
.neutral { background: var(--inv-surface-subtle); color: var(--inv-ink-secondary); border-color: var(--inv-border); }
time, td p { color: var(--inv-muted); }
button:disabled { opacity: 0.45; cursor: not-allowed; }
</style>
