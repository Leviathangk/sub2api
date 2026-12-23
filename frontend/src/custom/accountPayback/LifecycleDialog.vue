<template>
  <BaseDialog :show="!stepUp.visible.value" :title="title" width="wide" @close="close">
    <div class="space-y-3 text-sm">
      <p class="break-all font-medium">#{{ life.account_id }} · {{ row.account_email }}</p>
      <p>处理状态：{{ handlingLabel(life.handling) }} · {{ row.schedulable ? '调度开启' : '调度关闭' }}</p>

      <template v-if="currentAction === 'propose'">
        <p>主动提请待下架：仅停止调度，不解绑代理、不改分组，等待管理员确认正式下架。</p>
        <Select v-model="reason" :options="reasons" :searchable="false" :disabled="busy" aria-label="提请原因" placeholder="请选择提请原因" />
      </template>
      <template v-else-if="currentAction === 'invalidate'">
        <p>正式下架会停止调度并解绑该账号的代理 IP 名额，保留账号、财务流水和历史分组；不会删除代理或修改分组配置。</p>
        <Select v-model="reason" :options="reasons" :searchable="false" :disabled="busy" aria-label="下架原因" placeholder="请选择下架原因" />
      </template>
      <template v-else-if="currentAction === 'retry'">
        <p>撤回待处理决定并回到等待人工授权或任务处理。账号仍保持停调，不会自动登录或自动启用。</p>
      </template>
      <template v-else-if="currentAction === 'release'">
        <p>该账号已无效但仍绑定代理，仅补解绑并释放本账号名额；不会重复下架、结算、删除代理或修改分组。</p>
      </template>
      <template v-else-if="currentAction === 'undo'">
        <p>撤销无效标记后只进入“重新上架中”，仍保持停调。之后必须重新选择并测试代理，单独确认重新上架；原分组不变。</p>
      </template>
      <template v-else-if="currentAction === 'relist'">
        <p>重新上架会由后端测出口、核对容量、校验现有授权和套餐，通过后才启用；失败不占名额。原分组保持不变，页面不接收凭据。</p>
        <Select v-model="selectedProxy" :options="proxyOptions" :searchable="false" :disabled="busy" aria-label="重新上架代理" placeholder="请选择并测试代理" />
      </template>
      <template v-else>
        <p>缓存同步尚未确认，仅重试同步缓存，不会重复解绑或重新执行下架。</p>
      </template>

      <div v-if="life.proxy_id" class="rounded-lg bg-slate-100 px-3 py-2 text-xs dark:bg-slate-800">
        原代理：#{{ life.proxy_id }} · {{ life.proxy_label || '脱敏出口' }} · 当前占用 {{ life.proxy_used ?? '—' }} 个名额
      </div>
      <p v-if="message" role="alert" class="text-red-500">{{ message }}</p>
    </div>
    <template #footer>
      <button class="btn btn-ghost" :disabled="busy" @click="close">暂不处理</button>
      <button class="btn btn-secondary" :disabled="busy" @click="close">取消</button>
      <button class="btn btn-primary" :disabled="busy || !canSubmit" @click="submit">
        {{ busy ? '提交中…' : submitLabel }}
      </button>
    </template>
  </BaseDialog>
  <Teleport to="body"><TotpStepUpDialog v-if="stepUp.visible.value" :controller="stepUp" /></Teleport>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { adminAPI } from '@/api/admin'
import type { AccountPaybackRow, LifecycleAction, LifecycleChangePayload } from '@/api/admin/accountPayback'
import BaseDialog from '@/components/common/BaseDialog.vue'
import Select, { type SelectOption } from '@/components/common/Select.vue'
import TotpStepUpDialog from '@/components/auth/TotpStepUpDialog.vue'
import { useStepUp, isStepUpCancelled, isStepUpBlocked } from '@/composables/useStepUp'
import { handlingLabel, reasons } from './lifecycle'

type RelistProxy = { id: number; label: string; used: number }
const props = withDefaults(defineProps<{
  row: AccountPaybackRow
  action?: LifecycleAction
  relistProxies?: RelistProxy[]
}>(), { action: undefined, relistProxies: () => [] })
const emit = defineEmits<{ close: []; saved: [pending: boolean] }>()
const life = props.row.lifecycle!
const stepUp = useStepUp()
const reason = ref('')
const selectedProxy = ref<number | null>(null)
const busy = ref(false)
const message = ref('')

const currentAction = computed<LifecycleAction>(() => {
  if (props.action) return props.action
  if (life.cache_pending) return 'recheck'
  if (life.invalidated_at) return 'undo'
  return 'invalidate'
})
const title = computed(() => ({
  propose: '主动提请下架', invalidate: '确认正式下架', retry: '重新恢复处理', release: '旧号解绑',
  undo: '撤销无效标记', relist: '确认重新上架', recheck: '核验调度缓存',
}[currentAction.value]))
const submitLabel = computed(() => ({
  propose: '提请并停止调度', invalidate: '确认下架并解绑', retry: life.handling === 'pending' && !life.fault_code ? '撤回提请' : '确认重新恢复', release: '确认补解绑',
  undo: '撤销无效，进入重新上架', relist: '确认测试并重新上架', recheck: '重试同步缓存',
}[currentAction.value]))
const proxyOptions = computed<SelectOption[]>(() => props.relistProxies.map(proxy => ({
  value: proxy.id, label: `${proxy.label} · 已占 ${proxy.used} 个名额`,
})))
const canSubmit = computed(() => {
  if (life.deleted || life.ambiguous || life.has_shadows || !life.handling || !life.binding_version) return false
  if (currentAction.value === 'propose' || currentAction.value === 'invalidate') return !!reason.value
  if (currentAction.value === 'relist') return life.proxy_id == null && props.relistProxies.some(p => p.id === selectedProxy.value)
  return true
})
function close() { if (!busy.value) emit('close') }

async function submit() {
  if (busy.value || !canSubmit.value) return
  const action = currentAction.value
  if (action === 'invalidate' && life.handling !== undefined && life.handling !== 'pending') return
  if (action === 'retry' && life.handling !== undefined && !['manual', 'pending', 'retry'].includes(life.handling)) return
  if (action === 'release' && (!life.invalidated_at || life.proxy_id == null)) return
  if (action === 'recheck' && !life.cache_pending) return
  const base = {
    reason: action === 'propose' || action === 'invalidate' ? reason.value : '',
    revision: life.revision,
    email: props.row.account_email,
    status: props.row.account_status,
    schedulable: props.row.schedulable,
    binding_version: life.binding_version || '',
  }
  const payload: LifecycleChangePayload = action === 'relist'
    ? { ...base, action: 'relist', proxy_id: selectedProxy.value as number }
    : { ...base, action }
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
