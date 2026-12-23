<template>
  <BaseDialog :show="true" :title="title" :z-index="200" @close="close">
    <form id="cost-expense" @submit.prevent="save">
      <p v-if="deleting" class="text-sm">
        确认删除「{{ item?.name }}」的 {{ formatCny(item?.amountCny) }} 支出？旧版台账也会删除这笔记录，无法撤销。
      </p>
      <fieldset v-else :disabled="saving" class="grid grid-cols-2 gap-4 text-sm">
        <div>
          <label for="expense-category" class="label">类别</label>
          <Select id="expense-category" v-model="draft.category" :options="categoryOptions" aria-label="支出类别" @update:model-value="setCycle" />
        </div>
        <label>支出日期<input v-model="draft.purchased_at" type="date" class="input mt-1" required /></label>
        <label class="col-span-2">项目名称<input v-model.trim="draft.name" class="input mt-1" maxlength="200" placeholder="只填名称，不含数量" required /></label>
        <label>数量<input v-model.number="draft.quantity" class="input mt-1" type="number" min="1" step="1" required /></label>
        <label>总支出（元）<input v-model.number="draft.amount_cny" class="input mt-1" type="number" min="0.01" step="0.01" required /></label>
        <label>摊销天数（旧版使用）<input v-model.number="draft.cycle_days" class="input mt-1" type="number" min="1" step="1" required /></label>
        <div>单价<p class="mt-3 font-semibold">{{ draft.quantity > 0 && draft.amount_cny > 0 ? formatCny(draft.amount_cny / draft.quantity, 4) : '—' }}</p></div>
        <label class="col-span-2">备注<textarea v-model.trim="draft.detail" rows="2" class="input mt-1" /></label>
        <p class="col-span-2 text-xs text-gray-500 dark:text-gray-400">与旧版共用此笔支出。账号买入和续费请到「账号回本」登记。</p>
      </fieldset>
      <p v-if="error" role="alert" class="mt-2 text-sm text-red-500">{{ error }}</p>
    </form>
    <template #footer>
      <div class="flex justify-end gap-3">
        <button class="inv-btn-ghost" :disabled="saving" @click="close">取消</button>
        <button type="submit" form="cost-expense" class="inv-btn-primary" :class="{ '!bg-red-600': deleting }" :disabled="saving">
          {{ saving ? '提交中…' : deleting ? '确认删除' : '保存支出' }}
        </button>
      </div>
    </template>
  </BaseDialog>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue'
import BaseDialog from '@/components/common/BaseDialog.vue'
import Select from '@/components/common/Select.vue'
import { formatCny } from '@/custom/shared/formatters'
import { normalizeCostLedgerBaseName } from '@/custom/shared/costEngine'
import { createCostLedgerItem, deleteCostLedgerItem, updateCostLedgerItem } from '@/custom/shared/costLedgerApi'
import { getCostLedgerErrorMessage } from '@/custom/shared/costLedgerStore'
import { categoryOptions, purchaseDay, type Expense } from './summary'

const props = defineProps<{ item?: Expense; deleting: boolean }>()
const emit = defineEmits<{ close: []; saved: [] }>()
const previous = props.item
const title = props.deleting ? '删除支出' : previous ? '编辑支出' : '新增支出'
const saving = ref(false)
const error = ref('')
const draft = reactive({
  category: previous?.category ?? 'proxy',
  name: normalizeCostLedgerBaseName(previous?.name ?? ''),
  detail: previous?.detail ?? '',
  quantity: previous?.quantity ?? 1,
  amount_cny: previous?.amountCny ?? 0,
  purchased_at: purchaseDay(previous?.purchasedAt ?? new Date().toISOString()),
  cycle_days: previous?.cycleDays ?? 30,
})

function setCycle(value: unknown) {
  if (!previous) draft.cycle_days = value === 'domain' ? 365 : 30
}
function close() {
  if (!saving.value) emit('close')
}
async function save() {
  if (saving.value) return
  if (!categoryOptions.some(option => option.value === draft.category) || (previous && !previous.dbId)) {
    error.value = '支出类别或记录编号无效'
    return
  }
  saving.value = true
  error.value = ''
  try {
    if (props.deleting) {
      if (!previous?.dbId) throw new Error('缺少记录编号')
      await deleteCostLedgerItem(previous.dbId)
    } else {
      const payload = { ...draft, name: normalizeCostLedgerBaseName(draft.name) }
      if (previous?.dbId) {
        // 只改金额、备注等字段时保留原始采购时刻。
        if (purchaseDay(previous.purchasedAt) === draft.purchased_at) payload.purchased_at = previous.purchasedAt!
        await updateCostLedgerItem(previous.dbId, payload)
      } else {
        await createCostLedgerItem(payload)
      }
    }
    emit('saved')
  } catch (err) {
    error.value = getCostLedgerErrorMessage(err, '提交失败，请刷新核对后再试')
  } finally {
    saving.value = false
  }
}
</script>
