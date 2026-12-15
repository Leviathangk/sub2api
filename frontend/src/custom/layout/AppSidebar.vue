<template>
  <!-- 复用上游侧边栏，仅接管顶部 logo/名称点击，统一跳回首页 -->
  <UpstreamAppSidebar />
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAppStore } from '@/stores'
import UpstreamAppSidebar from '../../components/layout/AppSidebar.vue'

const router = useRouter()
const appStore = useAppStore()

/**
 * 上游侧边栏顶部 logo 和站点名称默认指向管理后台/用户后台；
 * 本站统一改为进入首页 /home，同时关闭移动端侧边栏。
 */
function handleHeaderClick(event: MouseEvent) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return
  }
  const target = event.target as HTMLElement | null
  if (!target?.closest('.sidebar-header a')) return
  event.preventDefault()
  event.stopPropagation()
  appStore.setMobileOpen(false)
  if (router.currentRoute.value.path !== '/home') {
    void router.push('/home')
  }
}

onMounted(() => {
  document.addEventListener('click', handleHeaderClick, true)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleHeaderClick, true)
})
</script>
