<template>
  <AppLayout>
    <div v-if="isAdmin" class="inv-page">
      <!-- 大气页眉 -->
      <header class="inv-masthead">
        <div>
          <div class="inv-eyebrow">
            <span class="inv-dot inv-dot--indigo"></span>
            <span>UNIT ECONOMICS &amp; POD SIZING · 实测锚点对账引擎</span>
          </div>
          <h1 class="inv-title">成本与沙盘</h1>
          <p class="inv-subtitle">
            锚定 Plus ${{ PLUS_5H_ANCHOR_USD }}/5h · ${{ PLUS_7D_ANCHOR_USD }}/7d 与 Pro 5x ${{
              PRO5X_7D_ANCHOR_USD
            }}/7d 实测额度，实时核算分批 ROI 与团队扩容 BOM。
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <div class="inv-segmented" role="tablist" aria-label="核算口径">
            <button
              type="button"
              class="inv-segmented-btn"
              :class="{ 'inv-segmented-btn--active': accountingMode === 'accrued' }"
              @click="accountingMode = 'accrued'"
            >
              权责摊销
            </button>
            <button
              type="button"
              class="inv-segmented-btn"
              :class="{ 'inv-segmented-btn--active': accountingMode === 'cash' }"
              @click="accountingMode = 'cash'"
            >
              现金回本
            </button>
          </div>

          <button type="button" class="inv-btn-ghost" @click="exportLedgerCsv">
            <span>导出 CSV</span>
          </button>

          <button type="button" class="inv-btn-primary" @click="openAddModal">
            <span>+ 记录支出</span>
          </button>
        </div>
      </header>

      <!-- 页内极简下划线二级 Tab -->
      <div class="inv-inner-tabs" role="tablist">
        <button
          type="button"
          class="inv-inner-tab"
          :class="{ 'inv-inner-tab--active': activeTab === 'ledger' }"
          @click="activeTab = 'ledger'"
        >
          采购损益台账
        </button>
        <button
          type="button"
          class="inv-inner-tab"
          :class="{ 'inv-inner-tab--active': activeTab === 'sandbox' }"
          @click="activeTab = 'sandbox'"
        >
          ToB 扩容与报价沙盘
        </button>
      </div>

      <!-- 4 栏雕塑感财务指标带 -->
      <section class="inv-kpi-band" aria-label="成本损益核心指标">
        <div class="inv-kpi-item">
          <span class="inv-kpi-label">累计采购现金总支出</span>
          <div class="inv-kpi-value">{{ formatCny(report.totalCashCny) }}</div>
          <div class="inv-kpi-meta">
            <span>账号 {{ formatCny(report.accountCashCny, 0) }}</span>
            <span>·</span>
            <span>基建 {{ formatCny(report.infraCashCny, 0) }}</span>
          </div>
        </div>

        <div class="inv-kpi-item">
          <span class="inv-kpi-label">
            {{ accountingMode === 'accrued' ? '权责单刀真实净成本' : '现金沉没单刀成本' }}
          </span>
          <div class="inv-kpi-value">
            ¥{{
              (accountingMode === 'accrued'
                ? report.accruedUnitCnyPerUsd
                : report.cashUnitCnyPerUsd
              ).toFixed(3)
            }}<span class="inv-kpi-unit">/ $</span>
          </div>
          <div class="inv-kpi-meta">
            <span>
              折合官方价
              {{
                (accountingMode === 'accrued'
                  ? report.accruedEffectiveMultiplier
                  : report.cashEffectiveMultiplier
                ).toFixed(3)
              }}x
            </span>
            <span>·</span>
            <span>汇率 {{ ledgerStore.fxCnyPerUsd.toFixed(3) }}</span>
          </div>
        </div>

        <div class="inv-kpi-item">
          <span class="inv-kpi-label">累计实扣产值与回本进度</span>
          <div class="inv-kpi-value">{{ formatCny(report.totalBilledCny, 0) }}</div>
          <div class="inv-kpi-meta">
            <span class="inv-dot inv-dot--emerald"></span>
            <span>已回本 {{ report.cashPaybackMultiple.toFixed(2) }}×</span>
            <span>·</span>
            <span>官方等价 {{ formatUsd(report.totalOfficialUsd, 0) }}</span>
          </div>
        </div>

        <div class="inv-kpi-item">
          <span class="inv-kpi-label">号池战损与剩余周池</span>
          <div class="inv-kpi-value">{{ formatUsd(poolHeadroom.remaining7dUsd, 0) }}</div>
          <div class="inv-kpi-meta">
            <span
              class="inv-dot"
              :class="poolHeadroom.errorAccounts > 0 ? 'inv-dot--amber' : 'inv-dot--emerald'"
            ></span>
            <span>{{ poolHeadroom.errorAccounts }} 号 401 战损</span>
            <span>·</span>
            <span>{{ poolHeadroom.cooldownAccounts }} 号冷却中</span>
          </div>
        </div>
      </section>

      <!-- Tab 1：分批采购台账 + 快速扩容测算双栏 -->
      <section v-if="activeTab === 'ledger'" class="inv-cost-split">
        <!-- 左 62%：单行不折行清爽台账表 -->
        <div>
          <div class="inv-section-header">
            <div>
              <h2 class="inv-section-title">分批采购损益台账</h2>
              <p class="text-xs mt-0.5" style="color: var(--inv-faint)">
                共 {{ report.rows.length }} 笔支出 · 关联账号区间自动同步在线存活与 401 状态
              </p>
            </div>
            <button
              type="button"
              class="text-xs transition-opacity hover:opacity-80"
              style="color: var(--inv-muted)"
              @click="resetDefaultLedger"
            >
              恢复初始校准台账
            </button>
          </div>

          <div class="inv-table-wrap">
            <table class="inv-table">
              <thead>
                <tr>
                  <th>采购项目</th>
                  <th>实付 (¥)</th>
                  <th>关联存活</th>
                  <th>估算产出</th>
                  <th>单刀成本</th>
                  <th class="text-right">ROI / 操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in report.rows" :key="row.item.id">
                  <td>
                    <div class="font-medium">{{ row.item.name }}</div>
                    <div v-if="row.item.detail" class="text-xs mt-0.5" style="color: var(--inv-faint)">
                      {{ row.item.detail }}
                    </div>
                  </td>
                  <td class="font-medium">{{ formatCny(row.item.amountCny) }}</td>
                  <td>
                    <template v-if="row.matchedTotal > 0">
                      <span class="inline-flex items-center gap-1.5 text-xs">
                        <span
                          class="inv-dot"
                          :class="row.errorCount > 0 ? 'inv-dot--amber' : 'inv-dot--emerald'"
                        ></span>
                        <span>{{ row.aliveCount }} 活</span>
                        <span v-if="row.errorCount > 0" style="color: var(--inv-faint)">
                          / {{ row.errorCount }} 损
                        </span>
                      </span>
                    </template>
                    <span v-else class="text-xs" style="color: var(--inv-faint)">
                      {{ row.item.cycleDays >= 360 ? '年度分摊' : '月度基建' }}
                    </span>
                  </td>
                  <td>
                    <span v-if="row.estimatedProducedUsd > 0">
                      {{ formatUsd(row.estimatedProducedUsd) }}
                    </span>
                    <span v-else style="color: var(--inv-faint)">—</span>
                  </td>
                  <td>
                    <span v-if="row.unitCashCnyPerUsd !== null">
                      ¥{{ row.unitCashCnyPerUsd.toFixed(3) }}
                    </span>
                    <span v-else style="color: var(--inv-faint)">—</span>
                  </td>
                  <td class="text-right">
                    <span
                      v-if="row.roiMultiple !== null"
                      class="font-medium mr-3"
                      style="color: var(--inv-accent)"
                    >
                      {{ row.roiMultiple.toFixed(1) }}×
                    </span>
                    <button
                      type="button"
                      class="text-xs hover:underline"
                      style="color: var(--inv-faint)"
                      @click="removeItem(row.item.id)"
                    >
                      移除
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- 右 38%：极简扩容快速仿真卡 -->
        <aside class="inv-panel-subtle flex flex-col gap-5 self-start">
          <div class="flex items-center justify-between">
            <div>
              <h2 class="inv-section-title">团队接入快速配比</h2>
              <p class="text-xs mt-0.5" style="color: var(--inv-faint)">
                含 {{ simInput.attritionPct }}% 战损冗余与 ≤ {{ MAX_ACCOUNTS_PER_PROXY }} 号/IP 红线
              </p>
            </div>
            <button
              type="button"
              class="inv-link-action"
              @click="activeTab = 'sandbox'"
            >
              <span>完整沙盘</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>

          <div class="flex flex-col gap-4">
            <label class="inv-slider-group">
              <div class="flex justify-between text-xs">
                <span style="color: var(--inv-muted)">接入研发席位数</span>
                <span class="font-semibold tabular-nums">{{ simInput.seats }} 人</span>
              </div>
              <input
                v-model.number="simInput.seats"
                type="range"
                min="5"
                max="300"
                step="5"
                class="inv-range"
              />
            </label>

            <label class="inv-slider-group">
              <div class="flex justify-between text-xs">
                <span style="color: var(--inv-muted)">Prompt 缓存命中率</span>
                <span class="font-semibold tabular-nums">{{ simInput.cacheHitPct }}%</span>
              </div>
              <input
                v-model.number="simInput.cacheHitPct"
                type="range"
                min="20"
                max="98"
                step="1"
                class="inv-range"
              />
            </label>

            <label class="inv-slider-group">
              <div class="flex justify-between text-xs">
                <span style="color: var(--inv-muted)">对外计费倍率</span>
                <span class="font-semibold tabular-nums">{{ simInput.sellMultiplier.toFixed(2) }}x</span>
              </div>
              <input
                v-model.number="simInput.sellMultiplier"
                type="range"
                min="0.08"
                max="0.8"
                step="0.02"
                class="inv-range"
              />
            </label>
          </div>

          <div class="inv-sim-divider"></div>

          <div class="flex flex-col gap-2.5 text-sm tabular-nums">
            <div class="flex justify-between">
              <span style="color: var(--inv-muted)">建议资源配比</span>
              <span class="font-semibold">
                {{ simResult.recommendedPlusAccounts }} Plus +
                {{ simResult.recommendedResidentialIps }} 住宅 IP
              </span>
            </div>
            <div class="flex justify-between">
              <span style="color: var(--inv-muted)">交付并发 / 5H 峰值池</span>
              <span>
                {{ simResult.concurrencySlots }} 路 · ${{ simResult.peak5hCapacityUsd }}
              </span>
            </div>
            <div class="flex justify-between">
              <span style="color: var(--inv-muted)">预估月度总成本</span>
              <span>{{ formatCny(simResult.totalMonthlyCostCny) }} / 月</span>
            </div>
            <div class="flex justify-between pt-1">
              <span class="font-medium" style="color: var(--inv-accent)">
                预估 {{ simInput.sellMultiplier.toFixed(2) }}x 月净毛利
              </span>
              <span class="font-semibold" style="color: var(--inv-accent)">
                {{ formatCny(simResult.monthlyProfitCny, 0) }} ({{ simResult.grossMarginPct }}%)
              </span>
            </div>
          </div>
        </aside>
      </section>

      <!-- Tab 2：完整 ToB 扩容与阶梯报价压力测试沙盘 -->
      <section v-else class="inv-cost-split inv-cost-split--sandbox">
        <div class="inv-panel-subtle flex flex-col gap-5">
          <h2 class="inv-section-title">团队负载与采购单价参数</h2>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <label class="inv-slider-group">
              <div class="flex justify-between text-xs">
                <span style="color: var(--inv-muted)">目标席位数</span>
                <span class="font-semibold">{{ simInput.seats }} 人</span>
              </div>
              <input v-model.number="simInput.seats" type="range" min="5" max="500" step="5" class="inv-range" />
            </label>

            <label class="inv-slider-group">
              <div class="flex justify-between text-xs">
                <span style="color: var(--inv-muted)">人均日调用次数</span>
                <span class="font-semibold">{{ simInput.dailyReqsPerSeat }} 次/日</span>
              </div>
              <input v-model.number="simInput.dailyReqsPerSeat" type="range" min="30" max="600" step="10" class="inv-range" />
            </label>

            <label class="inv-slider-group">
              <div class="flex justify-between text-xs">
                <span style="color: var(--inv-muted)">Prompt 缓存命中率</span>
                <span class="font-semibold">{{ simInput.cacheHitPct }}%</span>
              </div>
              <input v-model.number="simInput.cacheHitPct" type="range" min="15" max="98" step="1" class="inv-range" />
            </label>

            <label class="inv-slider-group">
              <div class="flex justify-between text-xs">
                <span style="color: var(--inv-muted)">&gt;272K 长上下文请求占比</span>
                <span class="font-semibold">{{ simInput.longContextPct }}%</span>
              </div>
              <input v-model.number="simInput.longContextPct" type="range" min="0" max="50" step="1" class="inv-range" />
            </label>

            <label class="inv-slider-group">
              <div class="flex justify-between text-xs">
                <span style="color: var(--inv-muted)">401 战损冗余预留</span>
                <span class="font-semibold">{{ simInput.attritionPct }}%</span>
              </div>
              <input v-model.number="simInput.attritionPct" type="range" min="0" max="40" step="2" class="inv-range" />
            </label>

            <label class="inv-slider-group">
              <div class="flex justify-between text-xs">
                <span style="color: var(--inv-muted)">单 Plus 号采购均价</span>
                <span class="font-semibold">¥{{ simInput.plusUnitCostCny.toFixed(2) }}</span>
              </div>
              <input v-model.number="simInput.plusUnitCostCny" type="range" min="4" max="45" step="0.5" class="inv-range" />
            </label>
          </div>
        </div>

        <div>
          <div class="inv-section-header">
            <div>
              <h2 class="inv-section-title">不同定价倍率下的月度毛利矩阵</h2>
              <p class="text-xs mt-0.5" style="color: var(--inv-faint)">
                保本底线倍率：{{ simResult.breakevenMultiplier }}x · 单笔官方消耗 ${{
                  simResult.costPerReqUsd
                }}
              </p>
            </div>
          </div>

          <div class="inv-table-wrap">
            <table class="inv-table">
              <thead>
                <tr>
                  <th>售卖倍率</th>
                  <th>折合包月单席</th>
                  <th>月度总营收</th>
                  <th>硬件与号源总成本</th>
                  <th class="text-right">净毛利 / 毛利率</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="tier in tierMatrix"
                  :key="tier.mult"
                  :style="
                    Math.abs(tier.mult - simInput.sellMultiplier) < 0.015
                      ? 'background: var(--inv-accent-soft)'
                      : undefined
                  "
                >
                  <td class="font-semibold">{{ tier.mult.toFixed(2) }}x</td>
                  <td>¥{{ tier.res.monthlySeatEquivalentCny }} / 席 / 月</td>
                  <td>{{ formatCny(tier.res.monthlyRevenueCny, 0) }}</td>
                  <td style="color: var(--inv-muted)">
                    {{ formatCny(tier.res.totalMonthlyCostCny, 0) }}
                  </td>
                  <td class="text-right font-medium" style="color: var(--inv-accent)">
                    {{ formatCny(tier.res.monthlyProfitCny, 0) }} ({{ tier.res.grossMarginPct }}%)
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- 新增采购支出极简弹窗 -->
      <div
        v-if="showAddModal"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
        @click.self="showAddModal = false"
      >
        <form
          class="w-full max-w-md rounded-2xl p-6 flex flex-col gap-4"
          style="
            background: var(--inv-stage-bg);
            border: 1px solid var(--inv-border-strong);
            box-shadow: var(--inv-stage-shadow);
          "
          @submit.prevent="submitNewItem"
        >
          <div class="flex items-center justify-between">
            <h3 class="text-base font-semibold">记录新采购支出</h3>
            <button
              type="button"
              class="text-sm"
              style="color: var(--inv-muted)"
              @click="showAddModal = false"
            >
              ✕
            </button>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <label class="flex flex-col gap-1 text-xs">
              <span style="color: var(--inv-muted)">类别</span>
              <select v-model="draft.category" class="input py-2 text-sm">
                <option value="account">账号批次</option>
                <option value="proxy">住宅代理 IP</option>
                <option value="server">服务器</option>
                <option value="domain">域名</option>
                <option value="other">其他</option>
              </select>
            </label>

            <label class="flex flex-col gap-1 text-xs">
              <span style="color: var(--inv-muted)">实付金额 (¥)</span>
              <input
                v-model.number="draft.amountCny"
                type="number"
                step="0.01"
                min="0.01"
                required
                class="input py-2 text-sm"
              />
            </label>
          </div>

          <label class="flex flex-col gap-1 text-xs">
            <span style="color: var(--inv-muted)">项目名称</span>
            <input
              v-model.trim="draft.name"
              type="text"
              required
              placeholder="例如：Plus 补仓批次 × 12"
              class="input py-2 text-sm"
            />
          </label>

          <label class="flex flex-col gap-1 text-xs">
            <span style="color: var(--inv-muted)">明细备注</span>
            <input
              v-model.trim="draft.detail"
              type="text"
              placeholder="例如：单价 ¥10.1 + 接码"
              class="input py-2 text-sm"
            />
          </label>

          <div v-if="draft.category === 'account'" class="grid grid-cols-3 gap-3">
            <label class="flex flex-col gap-1 text-xs">
              <span style="color: var(--inv-muted)">套餐类型</span>
              <select v-model="draft.planType" class="input py-2 text-sm">
                <option value="plus">Plus</option>
                <option value="prolite">Pro 5x</option>
              </select>
            </label>
            <label class="flex flex-col gap-1 text-xs">
              <span style="color: var(--inv-muted)">起始账号 ID</span>
              <input v-model.number="draft.accountIdStart" type="number" min="1" class="input py-2 text-sm" />
            </label>
            <label class="flex flex-col gap-1 text-xs">
              <span style="color: var(--inv-muted)">结束账号 ID</span>
              <input v-model.number="draft.accountIdEnd" type="number" min="1" class="input py-2 text-sm" />
            </label>
          </div>

          <div class="flex justify-end gap-2.5 pt-2">
            <button type="button" class="inv-btn-ghost" @click="showAddModal = false">
              取消
            </button>
            <button type="submit" class="inv-btn-primary">保存入账</button>
          </div>
        </form>
      </div>
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import { adminAPI } from '@/api/admin'
import { useAuthStore } from '@/stores/auth'
import type { AccountListItem, AccountUsageInfo, DashboardStats } from '@/types'
import {
  DEFAULT_FX_CNY_PER_USD,
  DEFAULT_SELL_MULTIPLIER,
  MAX_ACCOUNTS_PER_PROXY,
  PLUS_5H_ANCHOR_USD,
  PLUS_7D_ANCHOR_USD,
  PRO5X_7D_ANCHOR_USD,
  createDefaultCostLedger,
  evaluateLedgerWithTelemetry,
  loadCostLedgerFromStorage,
  saveCostLedgerToStorage,
  simulatePodSizing,
  summarizePoolHeadroom,
  type CostAccountingMode,
  type LedgerCategory,
} from '@/custom/shared/costEngine'
import { formatCny, formatUsd } from '@/custom/shared/formatters'

const authStore = useAuthStore()
const router = useRouter()
const isAdmin = computed(() => authStore.isAdmin)

const activeTab = ref<'ledger' | 'sandbox'>('ledger')
const accountingMode = ref<CostAccountingMode>('accrued')
const showAddModal = ref(false)

const ledgerStore = ref(loadCostLedgerFromStorage())
const stats = ref<DashboardStats | null>(null)
const accounts = ref<AccountListItem[]>([])
const usageMap = ref<Record<string, AccountUsageInfo>>({})

const simInput = reactive({
  seats: 50,
  dailyReqsPerSeat: 180,
  cacheHitPct: 95,
  longContextPct: 10,
  attritionPct: 12,
  sellMultiplier: DEFAULT_SELL_MULTIPLIER,
  plusUnitCostCny: 10.1,
  proxyUnitCostCny: 19.8,
  serverMonthlyCny: 117,
  fxCnyPerUsd: DEFAULT_FX_CNY_PER_USD,
})

const draft = reactive<{
  category: LedgerCategory
  name: string
  detail: string
  amountCny: number
  quantity: number
  cycleDays: number
  planType: 'plus' | 'prolite'
  accountIdStart: number | null
  accountIdEnd: number | null
}>({
  category: 'account',
  name: '',
  detail: '',
  amountCny: 101,
  quantity: 10,
  cycleDays: 30,
  planType: 'plus',
  accountIdStart: null,
  accountIdEnd: null,
})

const poolHeadroom = computed(() =>
  summarizePoolHeadroom(accounts.value, usageMap.value),
)

const report = computed(() =>
  evaluateLedgerWithTelemetry(ledgerStore.value, {
    totalOfficialUsd: stats.value?.total_cost ?? 2816.15,
    totalBilledUsd: stats.value?.total_actual_cost ?? 844.84,
    uptimeSeconds: stats.value?.uptime,
    accounts: accounts.value,
    usageMap: usageMap.value,
  }),
)

const simResult = computed(() =>
  simulatePodSizing({
    ...simInput,
    fxCnyPerUsd: ledgerStore.value.fxCnyPerUsd || DEFAULT_FX_CNY_PER_USD,
  }),
)

const tierMatrix = computed(() =>
  [0.15, 0.2, 0.3, 0.4, 0.5].map((mult) => ({
    mult,
    res: simulatePodSizing({
      ...simInput,
      sellMultiplier: mult,
      fxCnyPerUsd: ledgerStore.value.fxCnyPerUsd || DEFAULT_FX_CNY_PER_USD,
    }),
  })),
)

function openAddModal() {
  draft.name = ''
  draft.detail = ''
  draft.amountCny = 101
  draft.accountIdStart = null
  draft.accountIdEnd = null
  showAddModal.value = true
}

function submitNewItem() {
  if (!draft.name || draft.amountCny <= 0) return
  const qty =
    draft.category === 'account' &&
    draft.accountIdStart &&
    draft.accountIdEnd &&
    draft.accountIdEnd >= draft.accountIdStart
      ? draft.accountIdEnd - draft.accountIdStart + 1
      : draft.quantity || 1

  ledgerStore.value.items.push({
    id: `item-${Date.now()}`,
    category: draft.category,
    name: draft.name,
    detail: draft.detail,
    amountCny: Number(draft.amountCny),
    quantity: qty,
    cycleDays: draft.category === 'domain' ? 365 : 30,
    planType: draft.category === 'account' ? draft.planType : '',
    accountIdStart: draft.category === 'account' ? draft.accountIdStart : null,
    accountIdEnd: draft.category === 'account' ? draft.accountIdEnd : null,
  })
  saveCostLedgerToStorage(ledgerStore.value)
  showAddModal.value = false
}

function removeItem(id: string) {
  ledgerStore.value.items = ledgerStore.value.items.filter((i) => i.id !== id)
  saveCostLedgerToStorage(ledgerStore.value)
}

function resetDefaultLedger() {
  ledgerStore.value = createDefaultCostLedger()
  saveCostLedgerToStorage(ledgerStore.value)
}

function exportLedgerCsv() {
  const header = ['项目名称', '类别', '实付金额(CNY)', '权责分摊(CNY)', '估算产出(USD)', '单刀成本(CNY/USD)', 'ROI倍数']
  const lines = report.value.rows.map((r) => [
    `"${r.item.name.replace(/"/g, '""')}"`,
    r.item.category,
    r.item.amountCny.toFixed(2),
    r.accruedCny.toFixed(2),
    r.estimatedProducedUsd.toFixed(2),
    r.unitCashCnyPerUsd !== null ? r.unitCashCnyPerUsd.toFixed(3) : '',
    r.roiMultiple !== null ? `${r.roiMultiple.toFixed(1)}x` : '',
  ])
  const csv = '\uFEFF' + [header.join(','), ...lines.map((l) => l.join(','))].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `inverge-cost-ledger-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

async function loadLiveTelemetry() {
  if (!authStore.isAdmin) return
  try {
    const [statsRes, accRes] = await Promise.allSettled([
      adminAPI.dashboard.getStats(),
      adminAPI.accounts.list(1, 200),
    ])
    if (statsRes.status === 'fulfilled') {
      stats.value = statsRes.value
    }
    if (accRes.status === 'fulfilled') {
      accounts.value = accRes.value.items ?? []
      const ids = accounts.value.map((a) => a.id)
      if (ids.length > 0) {
        const uRes = await adminAPI.accounts.getBatchUsage(ids, false)
        usageMap.value = uRes.usage ?? {}
      }
    }
  } catch (err) {
    console.warn('Failed to load telemetry for cost analytics:', err)
  }
}

onMounted(() => {
  if (!authStore.isAdmin) {
    void router.replace('/dashboard')
    return
  }
  void loadLiveTelemetry()
})
</script>

<style scoped>
.inv-inner-tabs {
  display: flex;
  align-items: center;
  gap: 1.75rem;
  border-bottom: 1px solid var(--inv-hairline);
  margin-top: -1rem;
}

.inv-inner-tab {
  position: relative;
  padding: 0.5rem 0.125rem 0.75rem;
  font-size: 0.875rem;
  font-weight: 480;
  color: var(--inv-muted);
  transition: color 0.15s ease;
}

.inv-inner-tab:hover {
  color: var(--inv-ink);
}

.inv-inner-tab--active {
  color: var(--inv-ink);
  font-weight: 580;
}

.inv-inner-tab--active::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 2px;
  border-radius: 2px;
  background: var(--inv-accent);
}

.inv-cost-split {
  display: grid;
  grid-template-columns: 1fr;
  gap: 2.75rem;
}

@media (min-width: 1120px) {
  .inv-cost-split {
    grid-template-columns: minmax(0, 1.62fr) minmax(310px, 0.98fr);
    gap: 2.5rem;
  }

  .inv-cost-split--sandbox {
    grid-template-columns: minmax(320px, 0.95fr) minmax(0, 1.35fr);
    gap: 2.5rem;
  }
}

.inv-cost-split .inv-table th,
.inv-cost-split .inv-table td {
  padding-left: 0.55rem;
  padding-right: 0.55rem;
  font-size: 0.8125rem;
}

.inv-cost-split .inv-table th:first-child,
.inv-cost-split .inv-table td:first-child {
  padding-left: 0;
}

.inv-cost-split .inv-table th:last-child,
.inv-cost-split .inv-table td:last-child {
  padding-right: 0;
}

.inv-slider-group {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.inv-range {
  width: 100%;
  height: 4px;
  border-radius: 9999px;
  accent-color: var(--inv-accent);
  cursor: pointer;
}

.inv-sim-divider {
  height: 1px;
  background: var(--inv-hairline);
}
</style>
