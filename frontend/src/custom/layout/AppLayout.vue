<template>
  <div class="app-shell inv-shell">
    <!-- 外层分组导航 -->
    <AppSidebar />

    <!-- 右侧悬浮内嵌纯白/黑曜石工作舞台（Inset Stage Architecture） -->
    <div
      class="inv-stage-outer"
      :class="[sidebarCollapsed ? 'lg:pl-[72px]' : 'lg:pl-[236px]']"
    >
      <div class="inv-stage-surface">
        <!-- 顶部环境柔光层 -->
        <div class="inv-stage-sheen" aria-hidden="true"></div>

        <!-- 静默极简顶栏 -->
        <AppHeader />

        <!-- 当前业务域二级 Tab 条（多子模块域自动显现） -->
        <DomainSubNav />

        <!-- 宽幅大留白主内容舞台 -->
        <main class="inv-stage-main">
          <div v-if="hasMasthead" :ref="setMastheadRef" class="inv-stage-masthead-slot"></div>
          <slot />
        </main>
      </div>
    </div>

    <!-- 全局图表一键全屏宿主页（支持 Esc / 点击遮罩退出） -->
    <ChartFullscreenHost />
  </div>
</template>

<script setup lang="ts">
import '@/custom/shared/executive.css'
import './styles/admin-tone.css'
import { computed, inject } from 'vue'
import { useAppStore } from '@/stores'
import AppSidebar from '@/components/layout/AppSidebar.vue'
import AppHeader from '@/components/layout/AppHeader.vue'
import { INV_STAGE_MASTHEAD_KEY } from './stageSlot'
import DomainSubNav from './DomainSubNav.vue'
import ChartFullscreenHost from '@/custom/shared/ChartFullscreenHost.vue'

const appStore = useAppStore()
const sidebarCollapsed = computed(() => appStore.sidebarCollapsed)
const mastheadSlotRef = inject(INV_STAGE_MASTHEAD_KEY, null)
// Check the injection itself before template ref unwrapping. Its initial value is null.
const hasMasthead = mastheadSlotRef !== null
function setMastheadRef(el: unknown) {
  if (mastheadSlotRef) mastheadSlotRef.value = el instanceof HTMLElement ? el : null
}
</script>

<style scoped>
.inv-shell {
  min-height: 100vh;
  background-color: var(--inv-outer-bg);
  color: var(--inv-ink);
  font-family: var(--inv-font-sans);
}

.inv-stage-outer {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  transition: padding-left 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}

@media (min-width: 1024px) {
  .inv-stage-outer {
    padding-top: 0.625rem;
    padding-right: 0.75rem;
    padding-bottom: 0.75rem;
  }
}

.inv-stage-surface {
  position: relative;
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  min-width: 0;
  background-color: var(--inv-stage-bg);
  overflow-x: clip;
}

@media (min-width: 1024px) {
  .inv-stage-surface {
    border-radius: 20px;
    border: 1px solid var(--inv-border);
    box-shadow: var(--inv-stage-shadow);
  }
}

.inv-stage-sheen {
  pointer-events: none;
  position: absolute;
  inset: 0 0 auto 0;
  height: 240px;
  background: radial-gradient(
    960px 220px at 16% 0%,
    var(--inv-accent-soft),
    transparent 72%
  );
  opacity: 0.7;
}

.inv-stage-main {
  position: relative;
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 1.05rem var(--inv-stage-pad-x) 1.35rem;
}

@media (min-width: 1280px) {
  .inv-stage-main {
    padding: 1.2rem var(--inv-stage-pad-x) 1.45rem;
  }
}
</style>
