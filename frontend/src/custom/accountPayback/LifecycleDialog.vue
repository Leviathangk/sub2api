<template>
  <BaseDialog :show="!stepUp.visible.value" :title="undo ? '撤销无效标记' : '确认账号无效'" @close="close">
    <div class="space-y-3 text-sm">
      <p class="break-all font-medium">#{{ life.account_id }} · {{ row.account_email }}</p>
      <p>当前：{{ row.account_status }} · {{ row.schedulable ? '调度开启' : '调度关闭' }}</p>
      <p v-if="undo">撤销后仍暂停调度，需核验授权再手动启用。成本恢复按正常规则摊销。</p>
      <template v-else>
        <p>仅停用此账号，停止调度和自动恢复。保留历史采购、计费及异常记录，剩余成本一次计入，后续不再预估收益。</p>
        <Select v-model="reason" :options="reasons" :searchable="false" :disabled="busy" aria-label="无效原因" placeholder="请选择无效原因" />
      </template>
      <p v-if="message" role="alert" class="text-red-500">{{ message }}</p>
    </div>
    <template #footer>
      <button class="btn btn-secondary" :disabled="busy" @click="close">取消</button>
      <button class="btn btn-primary" :disabled="busy || (!undo && !reason)" @click="submit">
        {{ busy ? '提交中…' : undo ? '确认撤销，保持暂停' : '确认无效并停止调度' }}
      </button>
    </template>
  </BaseDialog>
  <Teleport to="body"><TotpStepUpDialog v-if="stepUp.visible.value" :controller="stepUp" /></Teleport>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { adminAPI } from '@/api/admin'
import type { AccountPaybackRow } from '@/api/admin/accountPayback'
import BaseDialog from '@/components/common/BaseDialog.vue'
import Select from '@/components/common/Select.vue'
import TotpStepUpDialog from '@/components/auth/TotpStepUpDialog.vue'
import { useStepUp, isStepUpCancelled, isStepUpBlocked } from '@/composables/useStepUp'
import { reasons } from './lifecycle'

const props = defineProps<{ row: AccountPaybackRow }>()
const emit = defineEmits<{ close: []; saved: [pending: boolean] }>()
const life = props.row.lifecycle!
const undo = !!life.invalidated_at
const stepUp = useStepUp()
const reason = ref('')
const busy = ref(false)
const message = ref('')
function close() { if (!busy.value) emit('close') }
async function submit() {
  if (busy.value || life.deleted || life.ambiguous || (!undo && !reason.value)) return
  const payload = {
    action: undo ? 'undo' as const : 'invalidate' as const, reason: undo ? '' : reason.value,
    revision: life.revision, email: props.row.account_email, status: props.row.account_status, schedulable: props.row.schedulable,
  }
  message.value = ''
  busy.value = true
  try {
    const result = await stepUp.run(() => adminAPI.accountPayback.changeLifecycle(life.account_id, payload))
    emit('saved', result.cache_pending)
  } catch (err) {
    if (!isStepUpCancelled(err)) {
      message.value = isStepUpBlocked(err) ? '请使用已配置二次验证的管理员账号登录。' :
        (err as { message?: string })?.message || '操作未确认，请刷新核对账号状态。'
    }
  } finally { busy.value = false }
}
</script>
