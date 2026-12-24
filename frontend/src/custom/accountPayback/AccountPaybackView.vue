<template>
  <AppLayout>
    <div class="inv-cockpit !gap-4">
      <header class="inv-cockpit-head">
        <div>
          <div class="inv-cockpit-title-row">
            <h1 class="inv-cockpit-title">账号回本</h1>
            <span class="inv-status">{{ snapshot.preview ? '本地快照 · 非实时' : '仅核算账号成本' }}</span>
          </div>
          <p class="inv-cockpit-desc mt-1">
            按邮箱汇总用户计费金额，不等同于充值到账。成本为 ¥0 表示待补价，暂不计算利润与回本倍数。
          </p>
        </div>
        <button type="button" class="inv-btn-ghost !py-1.5 !px-3 !text-xs" :disabled="loading" @click="load">
          {{ loading ? '读取中...' : '刷新数据' }}
        </button>
      </header>

      <LifecycleDialog
        v-if="target && targetAction && !snapshot.preview"
        :row="target"
        :action="targetAction"
        :relist-proxies="snapshot.relist_proxies || []"
        @close="closeLifecycle"
        @saved="lifecycleSaved"
      />
      <p v-if="notice" role="status" class="text-xs">{{ notice }}</p>
      <div v-if="error" class="rounded-lg px-3 py-2 text-xs" style="background: var(--inv-rose-soft); color: var(--inv-rose)">
        {{ error }}
      </div>

      <BaseDialog :show="batchPreviewOpen && !batchStepUp.visible.value" :title="`确认下架 · ${batchTargets.length} 个账号`" width="extra-wide" @close="closeBatchPreview">
        <div class="space-y-3 text-sm">
          <p>确认后直接下架以下账号，解绑代理、结清剩余成本，保留原分组和历史计费。已恢复或换绑的账号会跳过。</p>
          <div class="rounded-lg bg-slate-100 px-3 py-2 text-xs dark:bg-slate-800">
            <strong>释放后须本机同步核验：</strong>缓存或本机同步未确认时，不能把名额分配给新号。
          </div>
          <p>下架原因：<strong>Token revoked (401)</strong></p>
          <div class="overflow-auto">
            <table class="w-full text-xs">
              <thead><tr><th class="text-left">出口</th><th class="text-left">现占用</th><th class="text-left">预计释放</th><th class="text-left">下架后占用</th></tr></thead>
              <tbody>
                <tr v-for="item in releasePreview" :key="item.key">
                  <td>{{ item.label }}</td><td>{{ item.used }} 个名额</td><td>{{ item.release }} 个</td><td>{{ Math.max(0, item.used - item.release) }} 个</td>
                </tr>
              </tbody>
            </table>
          </div>
          <ul class="space-y-2">
            <li v-for="row in batchTargets" :key="row.lifecycle?.account_id" class="rounded-lg border border-slate-200 p-2 dark:border-slate-700">
              <div class="font-medium">#{{ row.lifecycle?.account_id }} · {{ row.account_email }} · {{ handlingLabel(row.lifecycle?.handling) }}</div>
              <div class="secondary">原代理 #{{ row.lifecycle?.proxy_id ?? '—' }} {{ row.lifecycle?.proxy_label || '无绑定' }} · 原组 {{ groupNames(row) }}</div>
              <div class="secondary">全部采购 {{ row.cost_complete && row.cost_cny != null ? formatCny(row.cost_cny) : '待补价' }} · 累计计费 {{ formatCny(row.actual_cny) }} · 预计毛利 {{ row.profit_cny == null ? '待补价' : formatCny(row.profit_cny) }}</div>
              <div v-if="row.lifecycle">{{ faultLabel(row.lifecycle) }} · {{ recoveryLabel(row.lifecycle) }}</div>
            </li>
          </ul>
          <p v-if="batchResults.length" role="status">成功 {{ batchSummary.success }} · 未确认 {{ batchSummary.failed }} · 未提交 {{ batchTargets.length - batchResults.length }} · 缓存待核验 {{ batchSummary.pending }}</p>
          <div v-for="result in batchResults" :key="result.id" class="text-xs">#{{ result.id }} · {{ result.message || (result.pending ? '已提交，缓存待核验' : '下架已提交') }}</div>
          <p v-if="batchResults.length" class="secondary">成功项不会重放；失败项请刷新实时状态后单独处理。</p>
        </div>
        <template #footer>
          <button class="btn btn-secondary" :disabled="batchConfirming" @click="closeBatchPreview">{{ batchResults.length ? '关闭' : '暂不处理' }}</button>
          <button class="btn btn-primary" :disabled="batchConfirming || !!batchResults.length || !batchTargets.length" @click="confirmBatchOffboard">
            {{ batchConfirming ? '逐号提交中…' : batchResults.length ? '已结束，请核对结果' : '确认下架并解绑' }}
          </button>
        </template>
      </BaseDialog>
      <Teleport to="body"><TotpStepUpDialog v-if="batchStepUp.visible.value" :controller="batchStepUp" /></Teleport>

      <section class="inv-kpi-strip" aria-label="账号回本概览">
        <div class="inv-kpi-card"><div class="inv-kpi-card-top"><span>账号数</span></div><div class="inv-kpi-card-val">{{ filteredRows.length }}</div><div class="inv-kpi-card-sub">按邮箱去重</div></div>
        <div class="inv-kpi-card"><div class="inv-kpi-card-top"><span>{{ purchaseRange.startDate ? '区间账号成本' : '已录入成本' }}</span></div><div class="inv-kpi-card-val">{{ formatCny(totalCost) }}</div><div class="inv-kpi-card-sub">待补价：{{ missingCostCount }} 个账号</div></div>
        <div class="inv-kpi-card"><div class="inv-kpi-card-top"><span>累计计费金额</span></div><div class="inv-kpi-card-val">{{ formatCny(totalActualCny) }}</div><div class="inv-kpi-card-sub">用户实际计费 · 已含倍率</div></div>
        <div class="inv-kpi-card"><div class="inv-kpi-card-top"><span>已盈利账号</span></div><div class="inv-kpi-card-val" style="color: var(--inv-emerald)">{{ profitableCount }}</div><div class="inv-kpi-card-sub">已回本且收入超过成本</div></div>
      </section>

      <section class="inv-bento-card">
        <div class="inv-bento-head">
          <div class="inv-bento-title">逐账号回本明细</div>
          <div class="flex flex-wrap gap-2">
            <div class="purchase-filter flex items-center gap-2 text-xs" role="group" aria-label="买入或续费日期范围">
              <span>买入 / 续费</span>
              <DateRangePicker :start-date="purchaseRange.startDate" :end-date="purchaseRange.endDate" @change="applyPurchaseRange" />
              <button v-if="purchaseRange.startDate || rangeError" type="button" class="text-primary-600 dark:text-primary-400"
                aria-label="清除购入日期范围" @click="applyPurchaseRange({ startDate: '', endDate: '' })">清除</button>
            </div>
            <input v-model.trim="search" class="input !w-40 py-1.5 text-xs" placeholder="筛选邮箱或首购来源" />
            <Select v-model="typeFilter" :options="typeOptions" class="payback-filter" aria-label="账号类型筛选" />
            <Select v-model="groupFilter" :options="billedOptions" class="payback-filter" aria-label="计费分组筛选" />
            <Select v-model="lifeFilter" :options="lifecycleOptions" class="payback-filter" aria-label="生命周期筛选" />
            <Select v-model="handlingFilter" :options="handlingFilterOptions" class="payback-filter" aria-label="处理状态筛选" @change="syncHandlingQuery" />
            <Select v-model="statusFilter" :options="statusOptions" class="payback-filter" aria-label="回本状态筛选" />
            <button type="button" class="inv-btn-primary !py-1.5 !px-3 !text-xs" @click="openCreate()">+ 录入账号成本</button>
          </div>
        </div>
        <p v-if="!snapshot.preview" class="secondary">
          已无效 {{ invalidRows.length }} / {{ filteredRows.length }}，其中未回本 {{ invalidUnpaid }} 个。
        </p>
        <p v-if="rangeError" role="alert" class="text-xs text-red-500">{{ rangeError }}</p>
        <p v-if="purchaseRange.startDate" class="secondary">
          {{ purchaseRange.startDate }} 至 {{ purchaseRange.endDate }}（含首尾）买入或续费的账号。只扣所选日期内的成本，计费按账号累计，包含续费前的计费。
        </p>
        <p v-if="groupFilter" class="secondary">筛选在此组计费过的账号，金额仍为账号在全部分组的合计。</p>
        <div v-if="selectedRows.length" class="selection-actions">
          <span aria-live="polite">已选 {{ selectedRows.length }} 个账号</span>
          <button type="button" class="inv-btn-primary !py-1.5 !px-3 !text-xs" @click="openBatchPreview()">批量下架</button>
          <button type="button" class="inv-btn-ghost !py-1.5 !px-3 !text-xs" @click="selectedIds = []">清空选择</button>
        </div>
        <div class="inv-table-wrap">
          <table class="inv-table inv-table--compact payback-table">
            <thead>
              <tr>
                <th v-if="showSelection" class="select-cell">
                  <label class="row-check">
                    <input type="checkbox" aria-label="全选当前可下架账号" :checked="allSelected"
                      :indeterminate="selectedRows.length > 0 && !allSelected" @change="toggleAll" />
                    <span aria-hidden="true"></span>
                  </label>
                </th>
                <th>账号邮箱</th><th>账号类型</th><th>买入或续费日 / 到期日</th><th>分组收益</th><th>{{ purchaseRange.startDate ? '区间成本' : '累计成本' }}</th>
                <th>计费金额 / 官方原价</th><th>账号毛利 / 回本倍数</th><th>回本状态</th><th>操作</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="row in filteredRows" :key="row.account_email">
                <tr class="account-row" :class="{ 'row-selected': row.lifecycle && selectedIds.includes(row.lifecycle.account_id) }">
                  <td v-if="showSelection" class="select-cell">
                    <label v-if="row.lifecycle && canOffboard(row)" class="row-check">
                      <input type="checkbox" :aria-label="`选择账号 ${row.account_email}`"
                        :checked="selectedIds.includes(row.lifecycle.account_id)" @change="toggleRow(row)" />
                      <span aria-hidden="true"></span>
                    </label>
                  </td>
                  <td class="identity-cell">
                    <div class="account-identity">
                      <span class="font-medium">{{ row.account_email }}</span>
                      <span class="account-badge" :data-state="row.badge">{{ row.badge }}</span>
                    </div>
                    <div class="secondary max-w-xs truncate" :title="row.purchaseSource">首购来源：{{ row.purchaseSource || '—' }}</div>
                  </td>
                  <td>
                    <span class="font-medium">{{ planLabel(row.plan) }}</span>
                    <div class="secondary">{{ platformLabel(row.platform) }}</div>
                  </td>
                  <td>
                    <div>{{ row.firstDay || '—' }}</div>
                    <div class="secondary" :title="row.latest?.expires_at ? '本期套餐到期日' : '缺少本期到期日时，按本期购入或续费日加 30 天预计'">{{ row.expiry }}</div>
                  </td>
                  <td>
                    <div v-for="group in row.group_breakdown" :key="group.group_id ?? group.group_name">
                      {{ group.group_name || '未分组' }}
                      <div class="secondary">{{ group.rate_multiplier.toFixed(3) }}x · {{ formatCny(group.actual_cny) }}</div>
                    </div>
                    <span v-if="!row.group_breakdown.length">—</span>
                  </td>
                  <td>{{ row.cost_cny === null ? '—' : formatCny(row.cost_cny) }}</td>
                  <td>
                    {{ formatCny(row.actual_cny) }}
                    <div class="secondary">${{ row.official_usd.toFixed(2) }} · {{ row.requests }} 次请求</div>
                  </td>
                  <td>
                    <span :style="{ color: row.profit_cny == null ? 'var(--inv-faint)' : row.profit_cny >= 0 ? 'var(--inv-emerald)' : 'var(--inv-rose)' }">
                      {{ row.profit_cny === null ? '—' : formatCny(row.profit_cny) }}
                    </span>
                    <div class="secondary">{{ row.payback_multiple === null ? '—' : `${row.payback_multiple.toFixed(2)}x` }}</div>
                  </td>
                  <td>{{ statusLabel(row) }}</td>
                  <td>
                    <div class="actions">
                      <button v-if="row.pending" type="button" @click="openEdit(row.pending)">补价</button>
                      <button v-else-if="row.latest" type="button" @click="openEdit(row.latest)">编辑</button>
                      <button v-else type="button" @click="openCreate(row)">录入</button>
                      <button v-if="row.latest" type="button" @click="openCreate(row)">续费</button>
                      <template v-if="row.lifecycle && canManage(row)">
                        <button v-if="row.lifecycle.cache_pending" type="button" @click="openLifecycle(row, 'recheck')">核验缓存</button>
                        <template v-else-if="row.lifecycle.handling === 'offboarded' || row.lifecycle.handling === 'relisting'">
                          <button v-if="row.lifecycle.proxy_id != null && row.lifecycle.handling === 'offboarded'" type="button" @click="openLifecycle(row, 'release')">旧号解绑</button>
                          <template v-else-if="row.lifecycle.proxy_id == null">
                            <button v-if="row.lifecycle.handling === 'offboarded'" type="button" @click="openLifecycle(row, 'undo')">撤销无效</button>
                            <button v-if="snapshot.relist_proxies?.length" type="button" @click="openLifecycle(row, 'relist')">重新上架</button>
                            <span v-else class="secondary">暂无可用出口</span>
                          </template>
                        </template>
                        <template v-else>
                          <button v-if="canOffboard(row)" type="button" class="offboard" @click="openBatchPreview(row)">下架</button>
                          <button v-if="canRetry(row)" type="button" @click="openLifecycle(row, 'retry')">重新恢复</button>
                        </template>
                      </template>
                      <button v-if="row.lifecycle" type="button" :aria-expanded="detailsOpen(row.account_email)"
                        @click="togglePanel(row.account_email, 'details')">
                        {{ detailsOpen(row.account_email) ? '收起详情' : '详情' }}
                      </button>
                      <button v-if="row.history.length" type="button" :aria-expanded="historyOpen(row.account_email)"
                        @click="togglePanel(row.account_email, 'history')">
                        {{ historyOpen(row.account_email) ? '收起' : `流水 ${row.history.length}` }}
                      </button>
                    </div>
                  </td>
                </tr>
                <tr v-if="detailsOpen(row.account_email) && row.lifecycle" class="details-row">
                  <td :colspan="columnCount">
                    <dl aria-label="账号详情" class="account-details">
                      <div>
                        <dt>账号与调度</dt>
                        <dd v-if="row.lifecycle.ambiguous">同邮箱多号，需先核对身份</dd>
                        <template v-else>
                          <dd>#{{ row.lifecycle.account_id }} · {{ row.state }} · {{ row.schedulable ? '可调度' : '不可调度' }}</dd>
                          <dd v-if="row.lifecycle.handling">{{ handlingLabel(row.lifecycle.handling) }} · 分组 {{ groupNames(row) }}</dd>
                          <dd v-if="row.lifecycle.has_shadows">关联影子账号，需先核对</dd>
                          <dd v-if="row.lifecycle.cache_pending">缓存待核验</dd>
                        </template>
                      </div>
                      <template v-if="!row.lifecycle.ambiguous">
                        <div>
                          <dt>本轮故障与恢复</dt>
                          <dd>{{ faultLabel(row.lifecycle) }}</dd>
                          <dd>{{ recoveryLabel(row.lifecycle) }}</dd>
                          <dd v-if="row.lifecycle.fault_at">故障 {{ localTime(row.lifecycle.fault_at) }}</dd>
                          <dd v-if="row.lifecycle.last_refresh_at">刷新 {{ localTime(row.lifecycle.last_refresh_at) }}</dd>
                        </div>
                        <div>
                          <dt>累计记录</dt>
                          <dd>401 ×{{ row.lifecycle.error_401_count }} · 刷新 502 ×{{ row.lifecycle.refresh_502_count }}</dd>
                          <dd>Cyber ×{{ row.lifecycle.cyber_count }} · 恢复 ×{{ row.lifecycle.recovery_count }}</dd>
                          <dd v-if="row.lifecycle.last_error_at">最近异常 {{ localTime(row.lifecycle.last_error_at) }}</dd>
                        </div>
                        <div>
                          <dt>代理与出口</dt>
                          <template v-if="row.lifecycle.proxy_id != null">
                            <dd>代理 #{{ row.lifecycle.proxy_id }} · {{ row.lifecycle.proxy_label || '出口待核' }}</dd>
                            <dd>占用 {{ row.lifecycle.proxy_used ?? '—' }} 个名额</dd>
                          </template>
                          <dd v-else>{{ row.lifecycle.proxy_id === null ? '未绑定' : '暂无记录' }}</dd>
                        </div>
                        <div v-if="row.lifecycle.invalidated_at">
                          <dt>下架与结算</dt>
                          <dd>{{ localTime(row.lifecycle.invalidated_at) }} · {{ reasonLabel(row.lifecycle.invalid_reason) }}</dd>
                          <dd v-if="row.lived">存活 {{ row.lived }} 天</dd>
                          <dd>最终毛利（全部采购）{{ row.finalProfit == null ? '待补价' : formatCny(row.finalProfit) }}</dd>
                        </div>
                      </template>
                    </dl>
                  </td>
                </tr>
                <tr v-if="historyOpen(row.account_email) && row.history.length">
                  <td :colspan="columnCount">
                    <ul aria-label="账号成本流水">
                      <li v-for="entry in row.history" :key="entry.id" class="flex flex-wrap items-center gap-x-5 gap-y-1 py-2 text-xs">
                        <span>{{ calendarDay(entry.purchased_at) || '日期待补' }} → {{ expiryLabel(entry) }}</span>
                        <span>{{ platformLabel(entry.account_type) }} {{ planLabel(entry.plan_type) }}</span>
                        <strong>{{ entry.purchase_price_cny ? formatCny(entry.purchase_price_cny) : '待补价' }}</strong>
                        <span>购入时分组：{{ entry.group_name_snapshot || '—' }} {{ entry.rate_multiplier_snapshot == null ? '' : `${entry.rate_multiplier_snapshot}x` }}</span>
                        <span class="whitespace-normal break-all">购买来源：{{ entry.purchase_source?.trim() || '—' }}</span>
                        <span class="secondary whitespace-normal break-all">{{ entry.notes }}</span>
                        <div class="actions ml-auto">
                          <button type="button" @click="openEdit(entry)">编辑</button>
                          <button type="button" style="color: var(--inv-rose)" @click="removeEntry(entry.id)">删除</button>
                        </div>
                      </li>
                    </ul>
                  </td>
                </tr>
              </template>
              <tr v-if="!loading && filteredRows.length === 0"><td :colspan="columnCount" class="text-center secondary">暂无符合条件的账号</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <Teleport to="body">
        <div v-if="modalOpen" class="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/45 p-4" @click.self="modalOpen = false">
          <form class="w-full max-w-lg max-h-[90vh] overflow-auto rounded-2xl p-6 flex flex-col gap-4"
            style="background: var(--inv-stage-bg); border: 1px solid var(--inv-border-strong)" @submit.prevent="saveEntry">
            <div class="flex justify-between">
              <h3 class="text-base font-semibold">{{ editing ? '编辑账号成本' : renewing ? '账号续费' : '录入账号成本' }}</h3>
              <button type="button" @click="modalOpen = false">✕</button>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <label class="flex flex-col gap-1 text-xs">账号邮箱
                <input v-model.trim="draft.account_email" class="input py-2 text-sm" type="email" :readonly="renewing" required />
              </label>
              <label class="flex flex-col gap-1 text-xs">买入价格 (¥)
                <input v-model.number="draft.purchase_price_cny" class="input py-2 text-sm" type="number" min="0" step="0.0001" placeholder="0 表示待补价" />
              </label>
              <label class="flex min-w-0 flex-col gap-1 text-xs">账号平台
                <Select :model-value="draft.account_type" :options="platforms" aria-label="账号平台" @update:model-value="changePlatform" />
              </label>
              <label class="flex min-w-0 flex-col gap-1 text-xs">账号类型
                <Select v-model="draft.plan_type" :options="planOptions" aria-label="账号类型" />
              </label>
              <label class="flex flex-col gap-1 text-xs">{{ renewing ? '续费日期' : '购入日期' }}
                <input v-model="draft.purchased_at" :required="renewing" class="input py-2 text-sm" type="date" />
              </label>
              <label class="flex flex-col gap-1 text-xs">套餐到期日期（未知留空）
                <input v-model="draft.expires_at" class="input py-2 text-sm" type="date" />
              </label>
              <label class="col-span-2 flex min-w-0 flex-col gap-1 text-xs">购入时分组
                <Select v-model="draft.group_name_snapshot" :options="purchaseGroupOptions" aria-label="购入时分组" @change="syncGroupRate" />
                <span class="text-[11px]" style="color: var(--inv-faint)">分组倍率：{{ selectedGroupRateLabel }}</span>
              </label>
            </div>
            <label class="flex flex-col gap-1 text-xs">购买来源（选填，最多 100 个字符）
              <input v-model.trim="draft.purchase_source" name="purchase_source" type="text" class="input py-2 text-sm" placeholder="例如：店铺名、供应商" />
            </label>
            <label class="flex flex-col gap-1 text-xs">备注
              <input v-model.trim="draft.notes" class="input py-2 text-sm" placeholder="例如：卡密批次、续费说明" />
            </label>
            <div v-if="formError" role="alert" class="text-xs" style="color: var(--inv-rose)">{{ formError }}</div>
            <div class="flex justify-end gap-2">
              <button type="button" class="inv-btn-ghost" @click="modalOpen = false">取消</button>
              <button type="submit" class="inv-btn-primary" :disabled="saving">{{ saving ? '保存中...' : '保存' }}</button>
            </div>
          </form>
        </div>
      </Teleport>
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import DateRangePicker from '@/components/common/DateRangePicker.vue'
import Select, { type SelectOption } from '@/components/common/Select.vue'
import BaseDialog from '@/components/common/BaseDialog.vue'
import TotpStepUpDialog from '@/components/auth/TotpStepUpDialog.vue'
import AppLayout from '@/components/layout/AppLayout.vue'
import { adminAPI } from '@/api/admin'
import type { AccountCostEntry, AccountCostEntryPayload, AccountPaybackRow, AccountPaybackSnapshot, LifecycleAction } from '@/api/admin/accountPayback'
import { isStepUpBlocked, isStepUpCancelled, useStepUp } from '@/composables/useStepUp'
import type { AdminGroup } from '@/types'
import { attachHistory, calendarDay, expiryLabel } from './history'
import LifecycleDialog from './LifecycleDialog.vue'
import { lifecycleOptions, lifecycleState, localTime, reasonLabel, survivalDays, faultLabel, recoveryLabel, handlingLabel, handlingOptions, handlingState, accountBadge } from './lifecycle'
import { selectPayback } from '@/custom/shared/paybackRange'
const snapshot = ref<AccountPaybackSnapshot>({ first_purchase_supported: false, preview: false, entries: [], accounts: [] })
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const formError = ref('')
const search = ref('')
const statusFilter = ref('all')
const lifeFilter = ref('')
const linkedHandling = new URLSearchParams(window.location.search).get('handling')
// 兼容已发出的飞书链接，避免旧地址退回“全部”导致误选。
const initialHandling = linkedHandling === 'manual' ? 'pending' : linkedHandling === 'retry' ? 'recovering' : linkedHandling
const handlingFilter = ref<string>(handlingOptions.some(o => o.value === initialHandling) ? initialHandling || '' : '')
const target = ref<AccountPaybackRow | null>(null)
type DialogAction = Exclude<LifecycleAction, 'invalidate'>
const targetAction = ref<DialogAction>()
const notice = ref('')
const selectedIds = ref<number[]>([])
const batchPreviewOpen = ref(false)
const batchConfirming = ref(false)
const batchResults = ref<Array<{ id: number; ok: boolean; pending: boolean; message?: string }>>([])
const batchTargets = ref<AccountPaybackRow[]>([])
const batchStepUp = useStepUp()
async function lifecycleSaved(pending: boolean) {
  const action = targetAction.value
  closeLifecycle()
  await load()
  if (pending) notice.value = '状态已保存，调度缓存尚未确认同步；请核验缓存。'
  else if (action === 'relist') notice.value = '验证通过，已重新上架并开启调度。请同步本机。'
  else if (action === 'recheck') notice.value = '缓存已核验，请同步本机。'
  else if (action === 'release') notice.value = '原代理已解绑。重新分配前须完成本机同步核验。'
  else if (action === 'undo') notice.value = '撤销后仍停调；请重新选择并测试代理后单独确认上架。'
  else notice.value = '状态已保存，账号保持暂停调度。'
}
function closeLifecycle() {
  target.value = null
  targetAction.value = undefined
}
function openLifecycle(row: AccountPaybackRow, action: DialogAction) {
  target.value = row
  targetAction.value = action
}
function syncHandlingQuery(value: SelectOption['value']) {
  const next = typeof value === 'string' && handlingOptions.some(o => o.value === value) ? value : ''
  handlingFilter.value = next
  const url = new URL(window.location.href)
  if (next) url.searchParams.set('handling', next)
  else url.searchParams.delete('handling')
  window.history.replaceState(window.history.state, '', url)
}
const modalOpen = ref(false)
const editing = ref<AccountCostEntry | null>(null)
const groups = ref<AdminGroup[]>([])
const platforms = computed(() => {
  const names = new Set(groups.value.map(group => group.platform.toLowerCase()).filter(Boolean))
  names.add('openai')
  if (editing.value?.account_type) names.add(editing.value.account_type)
  return [...names].map(value => ({ value, label: platformLabel(value) }))
})
function emptyDraft(): AccountCostEntryPayload {
  return {
    account_email: '', purchase_price_cny: 0, purchase_source: '', purchased_at: '', expires_at: null,
    plan_type: '', account_type: 'openai', group_name_snapshot: '', rate_multiplier_snapshot: null, notes: '',
  }
}
const draft = reactive(emptyDraft())

const renewing = ref(false)
type Panel = 'details' | 'history'
const expanded = ref<{ email: string; panel: Panel } | null>(null)
const detailsOpen = (email: string) => expanded.value?.email === email && expanded.value.panel === 'details'
const historyOpen = (email: string) => expanded.value?.email === email && expanded.value.panel === 'history'
function togglePanel(email: string, panel: Panel) {
  expanded.value = expanded.value?.email === email && expanded.value.panel === panel ? null : { email, panel }
}
const groupFilter = ref('')
const purchaseRange = ref({ startDate: '', endDate: '' })
const rangeError = ref('')
function applyPurchaseRange({ startDate, endDate }: { startDate: string; endDate: string }) {
  if (Boolean(startDate) !== Boolean(endDate) || startDate > endDate) {
    rangeError.value = '请选择完整的起止日期，结束日不能早于开始日。当前筛选未变。'
    return
  }
  rangeError.value = ''
  purchaseRange.value = { startDate, endDate }
}
const typeFilter = ref('')
const selected = computed(() => selectPayback(snapshot.value, purchaseRange.value))
// 日期只改变参与核算和展示的流水，新增续费仍沿用最近一次真实记录。
const historyByEmail = computed(() => new Map(attachHistory(snapshot.value.accounts, snapshot.value.entries)
  .map(row => [row.account_email, row])))
const rows = computed(() => attachHistory(selected.value.accounts, selected.value.entries).map(row => {
  const platform = row.latest?.account_type?.trim().toLowerCase() || ''
  const plan = row.plan_type || row.latest?.plan_type || ''
  // 平台与套餐一起匹配，避免不同平台的同名套餐混在一起。
  const full = historyByEmail.value.get(row.account_email)
  const state = lifecycleState(row, full?.latest, snapshot.value.snapshot_day || undefined)
  return { ...row, renewalSource: full?.latest, purchaseSource: full?.firstPurchase?.purchase_source?.trim() || '',
    platform, plan, typeKey: JSON.stringify([platform, plan]),
    state, badge: accountBadge(row, state),
    lived: survivalDays(full?.firstDay || '', row.lifecycle?.invalidated_at), finalProfit: full?.profit_cny,
  }
}))
const statusOptions = [
  { value: 'all', label: '全部状态' },
  { value: 'profitable', label: '已盈利' },
  { value: 'paid_back', label: '已回本' },
  { value: 'unpaid', label: '未回本' },
  { value: 'failed_unpaid', label: '停调未回本' },
  { value: 'missing_cost', label: '待补价' },
]
// 可选项均为字符串，数字只用作不可选的分组标题，避免和真实分组名冲突。
function groupHeader(label: string, index: number): SelectOption {
  return { value: index, label, kind: 'group', disabled: true }
}
const typeOptions = computed(() => {
  const result = new Map<string, Map<string, { plan: string; count: number }>>()
  for (const { platform, plan, typeKey } of rows.value) {
    const types = result.get(platform) ?? new Map<string, { plan: string; count: number }>()
    types.set(typeKey, { plan, count: (types.get(typeKey)?.count ?? 0) + 1 })
    result.set(platform, types)
  }
  const options: SelectOption[] = [{ value: '', label: '全部账号类型' }]
  for (const [platform, types] of result) {
    const name = platformLabel(platform)
    options.push(groupHeader(name, options.length))
    for (const [value, type] of types) {
      const prefix = result.size > 1 ? `${name} · ` : ''
      options.push({ value, label: `${prefix}${planLabel(type.plan)} (${type.count})`, description: name })
    }
  }
  return options
})
const planOptions = computed(() => {
  const options = new Set(draft.account_type === 'openai' ? ['plus', 'prolite', 'pro'] : [])
  for (const row of rows.value) {
    if (row.platform === draft.account_type && row.plan) options.add(row.plan)
  }
  if (draft.plan_type) options.add(draft.plan_type)
  return [{ value: '', label: '请选择类型' }, ...[...options].map(value => ({ value, label: planLabel(value) }))]
})
const billedOptions = computed(() => {
  const names = new Set(rows.value.flatMap(row => row.group_breakdown.map(g => g.group_name)).filter(Boolean))
  return [{ value: '', label: '全部计费分组' }, ...[...names].map(value => ({ value, label: value }))]
})
const handlingFilterOptions = computed(() => handlingOptions.map(option => {
  if (!option.value) return { ...option, label: `${option.label} (${rows.value.length})` }
  const count = rows.value.filter(row => handlingState(row) === option.value).length
  return { ...option, label: `${option.label} (${count})` }
}))
const searchKey = computed(() => search.value.toLowerCase())
const filteredRows = computed(() => rows.value.filter(row =>
  (row.account_email.toLowerCase().includes(searchKey.value) || row.purchaseSource.toLowerCase().includes(searchKey.value)) &&
  (!typeFilter.value || row.typeKey === typeFilter.value) &&
  (!lifeFilter.value || row.state === lifeFilter.value) &&
  (!handlingFilter.value || handlingState(row) === handlingFilter.value) &&
  (statusFilter.value === 'all' || row.payback_status === statusFilter.value) &&
  (!groupFilter.value || row.group_breakdown.some(g => g.group_name === groupFilter.value))
))
const selectableRows = computed(() => filteredRows.value.filter(canOffboard))
const showSelection = computed(() => selectableRows.value.length > 0)
const columnCount = computed(() => showSelection.value ? 10 : 9)
const selectedRows = computed(() => selectableRows.value.filter(row => selectedIds.value.includes(row.lifecycle!.account_id)))
const allSelected = computed(() => showSelection.value && selectedRows.value.length === selectableRows.value.length)
watch(selectableRows, visible => {
  const ids = new Set(visible.map(row => row.lifecycle!.account_id))
  selectedIds.value = selectedIds.value.filter(id => ids.has(id))
})
const batchSummary = computed(() => ({
  success: batchResults.value.filter(result => result.ok && !result.pending).length,
  failed: batchResults.value.filter(result => !result.ok).length,
  pending: batchResults.value.filter(result => result.ok && result.pending).length,
}))
const releasePreview = computed(() => {
  const grouped = new Map<string, { key: string; label: string; used: number; release: number }>()
  for (const row of batchTargets.value) {
    const life = row.lifecycle!
    const key = life.proxy_id == null ? 'none' : life.proxy_label || `代理 #${life.proxy_id}`
    const item = grouped.get(key) || { key, label: key === 'none' ? '无绑定' : key, used: life.proxy_used ?? 0, release: 0 }
    if (life.proxy_id != null) item.release += 1
    grouped.set(key, item)
  }
  return [...grouped.values()]
})
const invalidRows = computed(() => filteredRows.value.filter(row => row.state === '已无效'))
const invalidUnpaid = computed(() => invalidRows.value.filter(row => row.profit_cny != null && row.profit_cny < 0).length)
const totalCost = computed(() => filteredRows.value.reduce((sum, row) => sum + Math.round((row.cost_cny ?? 0) * 10000), 0) / 10000)
const totalActualCny = computed(() => filteredRows.value.reduce((sum, row) => sum + row.actual_cny, 0))
const missingCostCount = computed(() => filteredRows.value.filter((row) => !row.cost_complete).length)
const profitableCount = computed(() => filteredRows.value.filter((row) => row.payback_status === 'profitable').length)

function platformLabel(value: string) {
  const labels: Record<string, string> = { openai: 'OpenAI', anthropic: 'Anthropic', gemini: 'Gemini', google: 'Google' }
  return value ? labels[value] || value.toUpperCase() : '平台未登记'
}
function groupsByPlatform(platform: string) {
  return groups.value.filter((group) => String(group.platform || '').toLowerCase() === platform)
}
const historicalGroup = computed(() => {
  const name = editing.value?.group_name_snapshot
  return name && editing.value?.account_type === draft.account_type && !groupsByPlatform(draft.account_type || '').some(g => g.name === name) ? name : ''
})
const purchaseGroupOptions = computed(() => {
  const options: SelectOption[] = [{ value: '', label: editing.value ? '购入时分组待确认' : '请选择分组' }]
  const platform = draft.account_type || ''
  const available = groupsByPlatform(platform)
  if (historicalGroup.value) options.push({ value: historicalGroup.value, label: `${historicalGroup.value}（历史）` })
  if (available.length) options.push(groupHeader(platformLabel(platform), 0))
  for (const group of available) {
    options.push({ value: group.name, label: `${group.name} · ${Number(group.rate_multiplier).toFixed(3)}x` })
  }
  return options
})
const selectedGroupRateLabel = computed(() => draft.rate_multiplier_snapshot == null
  ? '—' : `${draft.rate_multiplier_snapshot.toFixed(3)}x`)
function changePlatform(value: SelectOption['value']) {
  if (typeof value !== 'string' || !value || value === draft.account_type) return
  draft.account_type = value
  draft.group_name_snapshot = ''
  draft.rate_multiplier_snapshot = null
  draft.plan_type = ''
}
function syncGroupRate() {
  if (editing.value && editing.value.account_type === draft.account_type && editing.value.group_name_snapshot === draft.group_name_snapshot) {
    draft.rate_multiplier_snapshot = editing.value.rate_multiplier_snapshot
    return
  }
  const group = groups.value.find(g => g.name === draft.group_name_snapshot && g.platform === draft.account_type)
  draft.rate_multiplier_snapshot = group?.rate_multiplier ?? null
}
function planLabel(plan?: string) {
  const labels: Record<string, string> = { plus: 'Plus', prolite: 'Pro 100', pro: 'Pro' }
  return plan ? labels[plan] || plan : '未分类'
}
function formatCny(value: number) { return `¥${value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` }
function statusLabel(row: AccountPaybackRow) { const labels: Record<string, string> = { profitable: '已盈利', paid_back: '已回本', unpaid: '未回本', failed_unpaid: '停调未回本', missing_cost: '待补价', invalid_cost: '成本无效' }; return labels[row.payback_status] || row.payback_status }
function groupNames(row: AccountPaybackRow) { return row.lifecycle?.group_ids?.join(', ') || '未分组' }
function canManage(row: AccountPaybackRow) {
  const life = row.lifecycle
  return !loading.value && !error.value && !snapshot.value.preview && !!life?.handling && !!life.binding_version && !life.ambiguous && !life.deleted && !life.has_shadows
}
function canOffboard(row: AccountPaybackRow) {
  const life = row.lifecycle
  if (!life || !canManage(row) || life.cache_pending || row.schedulable !== false) return false
  return handlingState(row) === 'pending'
}
function canRetry(row: AccountPaybackRow) {
  const life = row.lifecycle
  return life?.fault_code === '401' && !!life.incident_id && row.account_status === 'error' && !row.schedulable &&
    (life.handling === 'recovering' || life.handling === 'retry')
}
function toggleRow(row: AccountPaybackRow) {
  const id = row.lifecycle?.account_id
  if (id == null || !canOffboard(row)) return
  selectedIds.value = selectedIds.value.includes(id) ? selectedIds.value.filter(item => item !== id) : [...selectedIds.value, id]
}
function toggleAll() {
  selectedIds.value = allSelected.value ? [] : selectableRows.value.map(row => row.lifecycle!.account_id)
}
function openBatchPreview(single?: AccountPaybackRow) {
  if (batchPreviewOpen.value || batchConfirming.value) return
  batchTargets.value = (single ? [single] : selectedRows.value).filter(canOffboard)
    .map(row => historyByEmail.value.get(row.account_email) || row)
  batchResults.value = []
  batchPreviewOpen.value = batchTargets.value.length > 0
}
function closeBatchPreview() {
  if (batchConfirming.value) return
  batchPreviewOpen.value = false
  batchTargets.value = []
  batchResults.value = []
}
async function confirmBatchOffboard() {
  if (!batchPreviewOpen.value || batchConfirming.value || batchResults.value.length || !batchTargets.value.length || !batchTargets.value.every(canOffboard)) return
  batchConfirming.value = true
  try {
    for (const row of batchTargets.value) {
      const life = row.lifecycle!
      try {
        const result = await batchStepUp.run(() => adminAPI.accountPayback.changeLifecycle(life.account_id, {
          action: 'invalidate', reason: 'revoked', email: row.account_email,
          revision: life.revision, status: row.account_status, schedulable: row.schedulable,
          binding_version: life.binding_version!,
        }))
        batchResults.value.push({ id: life.account_id, ok: true, pending: result.cache_pending,
          message: result.cache_pending ? '已提交，缓存待核验' : `已下架，解绑 ${result.released ?? 0} 个名额` })
      } catch (err) {
        const stop = isStepUpCancelled(err) || isStepUpBlocked(err)
        batchResults.value.push({ id: life.account_id, ok: false, pending: false,
          message: stop ? '二次验证未完成，已停止后续提交' : '未确认成功，请刷新核对状态和绑定' })
        if (stop) break
      }
    }
    await load()
  } finally {
    batchConfirming.value = false
  }
}
function openCreate(row?: (typeof rows.value)[number]) {
  const previous = row?.renewalSource
  editing.value = null
  renewing.value = !!previous
  Object.assign(draft, emptyDraft())
  formError.value = ''
  if (row) {
    draft.account_email = row.account_email
    draft.account_type = previous?.account_type || 'openai'
    draft.plan_type = row.plan_type || previous?.plan_type || ''
    draft.purchase_source = row.purchaseSource
  }
  if (previous) {
    draft.purchased_at = calendarDay(new Date().toISOString())
    const group = groupsByPlatform(draft.account_type || '').find(g => g.name === previous.group_name_snapshot)
    if (group) {
      draft.group_name_snapshot = group.name
      syncGroupRate()
    }
  }
  modalOpen.value = true
}
function openEdit(entry: AccountCostEntry) {
  editing.value = entry
  renewing.value = false
  Object.assign(draft, {
    account_email: entry.account_email, purchase_price_cny: entry.purchase_price_cny,
    purchased_at: calendarDay(entry.purchased_at), expires_at: calendarDay(entry.expires_at) || null,
    plan_type: entry.plan_type, account_type: entry.account_type || 'openai',
    group_name_snapshot: entry.group_name_snapshot, rate_multiplier_snapshot: entry.rate_multiplier_snapshot,
    purchase_source: entry.purchase_source?.trim() || '',
    notes: entry.notes,
  })
  formError.value = ''
  modalOpen.value = true
}
async function load() {
  selectedIds.value = []
  notice.value = ''
  loading.value = true
  error.value = ''
  try {
    const [payback, liveGroups] = await Promise.all([adminAPI.accountPayback.getAccountPayback(), adminAPI.groups.getAll()])
    // 旧卡片能导航，但不把旧版的人工待办或仅有 502 的账号升级为可下架。
    for (const row of payback.accounts) {
      const life = row.lifecycle
      if (life && (String(life.handling) === 'manual' || (life.handling === 'pending' && handlingState(row) !== 'pending'))) {
        life.handling = 'recovering'
      }
    }
    snapshot.value = payback
    if (!rows.value.some(row => row.typeKey === typeFilter.value)) typeFilter.value = ''
    groups.value = liveGroups.filter(group => group.status === 'active' && (!payback.preview || group.platform === 'openai'))
  } catch (err) {
    error.value = err instanceof Error ? err.message : '读取账号回本数据失败'
  } finally {
    loading.value = false
  }
}
async function saveEntry() {
  if (saving.value) return
  if (!draft.account_type || (!editing.value && !draft.group_name_snapshot)) {
    formError.value = !draft.account_type ? '请选择账号平台' : '请选择购入时分组'
    return
  }
  const purchaseSource = draft.purchase_source?.trim() || ''
  // 原生 maxlength 按 UTF-16 计数，会把部分 Unicode 字符算成两个。
  if (Array.from(purchaseSource).length > 100) {
    formError.value = '购买来源最多 100 个字符'
    return
  }
  saving.value = true
  formError.value = ''
  try {
    const payload = { ...draft, purchase_source: purchaseSource, expires_at: draft.expires_at || null, purchase_price_cny: Number(draft.purchase_price_cny || 0) }
    if (editing.value) await adminAPI.accountPayback.updateAccountCost(editing.value.id, payload)
    else await adminAPI.accountPayback.createAccountCost(payload)
    modalOpen.value = false
    await load()
  } catch (err) {
    formError.value = err instanceof Error ? err.message : '保存账号成本失败'
  } finally {
    saving.value = false
  }
}
async function removeEntry(id: number) { if (!window.confirm('确认删除这条账号成本记录？')) return; try { await adminAPI.accountPayback.deleteAccountCost(id); await load() } catch (err) { error.value = err instanceof Error ? err.message : '删除账号成本失败' } }
onMounted(() => {
  if (initialHandling && linkedHandling !== initialHandling) syncHandlingQuery(initialHandling)
  return load()
})
</script>

<style scoped>
.purchase-filter :deep(.date-picker-trigger) { height: 2rem; padding: 0 .625rem; font-size: .75rem; }
@media (max-width: 520px) {
  .purchase-filter { position: relative; width: 100%; flex-wrap: wrap; }
  .purchase-filter :deep(.relative) { position: static; }
  .purchase-filter :deep(.date-picker-dropdown) { width: 100%; min-width: 0; }
  .purchase-filter :deep(.date-picker-custom) { flex-direction: column; align-items: stretch; }
  .purchase-filter :deep(.date-picker-separator) { display: none; }
}
.payback-filter { max-width: 15rem; }
.payback-filter :deep(.select-trigger) { height: 2rem; padding: 0 0.625rem; font-size: 0.75rem; border-radius: 0.5rem; }
.inv-table-wrap { container-type: inline-size; }
.payback-table :is(th, td) { padding: 0.75rem 0.5rem; }
@container (max-width: 72rem) {
  .payback-table :is(th, td) { padding-inline: 0.32rem; }
}
@container (max-width: 67rem) {
  .payback-table .identity-cell {
    min-width: 14rem;
    max-width: 13rem;
    white-space: normal;
    overflow-wrap: anywhere;
  }
  .payback-table th { font-size: 0.72rem; }
  .payback-table .actions { gap: 0.4rem; }
}
.account-identity, .selection-actions { display: flex; align-items: center; gap: .5rem; }
.selection-actions { flex-wrap: wrap; font-size: .75rem; }
.account-identity > :first-child { min-width: 7rem; overflow-wrap: anywhere; white-space: normal; }
.account-badge {
  display: inline-flex; align-items: center; gap: .3rem; flex: none;
  font-size: .69rem; font-weight: 500; line-height: 1.25rem; padding: 0 .5rem; border-radius: 99px;
  color: var(--inv-muted); background: var(--inv-surface-subtle);
}
.account-badge::before { content: ''; background: currentColor; height: .34rem; width: .34rem; border-radius: 50%; }
.account-badge[data-state="正常"] { color: var(--inv-emerald); background: var(--inv-emerald-soft); }
.account-badge:is([data-state="异常"], [data-state="缓存待核验"]) { color: var(--inv-amber); background: var(--inv-amber-soft); }
.account-badge:is([data-state="待下架（Token revoked）"], [data-state="已到期"]) { color: var(--inv-rose); background: var(--inv-rose-soft); }
.account-badge:is([data-state="恢复中"], [data-state="重新上架中"]) { color: var(--inv-accent); background: var(--inv-accent-soft); }
.payback-table .select-cell { width: 2rem; padding-inline: .25rem; text-align: center; }
.row-check { display: inline-grid; place-items: center; width: 1.625rem; height: 1.625rem; vertical-align: middle; cursor: pointer; position: relative; }
.row-check input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.row-check span {
  width: 1rem; height: 1rem; display: grid; place-items: center; border-radius: 5px;
  border: 1.5px solid var(--inv-faint); background: var(--inv-stage-bg); transition: background-color .12s, border-color .12s;
}
.row-check:hover span { border-color: var(--inv-accent); box-shadow: 0 0 0 3px var(--inv-accent-soft); }
.row-check input:focus-visible + span { outline: 2px solid var(--inv-accent); outline-offset: 3px; }
.row-check input:is(:checked, :indeterminate) + span { background: var(--inv-accent-bright); border-color: transparent; }
.row-check input:checked + span::after { content: ''; width: 5px; height: 9px; border: solid white; border-width: 0 2px 2px 0; transform: translateY(-1px) rotate(45deg); }
.row-check input:indeterminate + span::after { content: ''; width: 8px; height: 2px; background: white; border-radius: 1px; }
@media (forced-colors: active) {
  .row-check input { position: static; opacity: 1; width: 1rem; height: 1rem; appearance: auto; }
  .row-check span { display: none; }
}
.payback-table .row-selected { background: var(--inv-accent-soft); }
.payback-table .details-row td { background: var(--inv-surface-subtle); white-space: normal; padding: 1rem; }
.account-details { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: 1rem; font-size: .75rem; line-height: 1.7; }
.account-details dt { color: var(--inv-muted); margin-bottom: .25rem; }
.actions .offboard { color: var(--inv-rose); }
.actions [aria-expanded=true] { font-weight: 600; }
.secondary { color: var(--inv-muted); font-size: 0.72rem; }
.actions { display: flex; gap: 0.6rem; font-size: 0.75rem; color: var(--inv-accent); }
.actions button:hover { text-decoration: underline; }
</style>
