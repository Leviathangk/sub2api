<template>
  <div class="docs-page">
    <header class="docs-header">
      <div class="docs-header-inner">
        <RouterLink to="/docs/quickstart" class="docs-brand" aria-label="Inverge 文档">
          <InvergeLogo :size="26" subtitle="文档" />
        </RouterLink>

        <div class="docs-header-actions">
          <RouterLink to="/model-plaza" class="docs-top-link">模型广场</RouterLink>
          <RouterLink to="/keys" class="docs-top-link">API 密钥</RouterLink>
          <RouterLink to="/dashboard" class="docs-console-btn">
            <span>返回控制台</span>
            <Icon name="arrowRight" size="xs" />
          </RouterLink>
        </div>
      </div>
    </header>

    <div class="docs-layout">
      <aside class="docs-sidebar" aria-label="文档目录">
        <div v-for="group in groups" :key="group.title" class="docs-sidebar-group">
          <div class="docs-sidebar-title">
            <span v-if="group.icon" class="docs-sidebar-icon">
              <Icon :name="group.icon" size="xs" />
            </span>
            <span>{{ group.title }}</span>
          </div>
          <nav class="docs-side-links">
            <RouterLink
              v-for="item in group.items"
              :key="item.key"
              :to="item.to"
              class="docs-side-link"
              :class="{ 'docs-side-link--active': active === item.key }"
              :aria-current="active === item.key ? 'page' : undefined"
            >
              {{ item.label }}
            </RouterLink>
          </nav>
        </div>
      </aside>

      <main class="docs-main">
        <div class="docs-article">
          <slot />
        </div>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import '@/custom/shared/executive.css'
import '../docs.css'
import Icon from '@/components/icons/Icon.vue'
import InvergeLogo from '@/custom/shared/InvergeLogo.vue'

type DocsPageKey = 'quickstart' | 'nodejs' | 'install' | 'faq'

defineProps<{
  active: DocsPageKey
}>()

const groups: Array<{
  title: string
  icon?: 'bolt' | 'terminal'
  items: Array<{ key: DocsPageKey; to: string; label: string }>
}> = [
  {
    title: '快速开始',
    icon: 'bolt',
    items: [
      { key: 'quickstart', to: '/docs/quickstart', label: '快速开始' },
      { key: 'nodejs', to: '/docs/environment/setup', label: 'Node.js 环境配置' }
    ]
  },
  {
    title: 'Codex',
    icon: 'terminal',
    items: [
      { key: 'install', to: '/docs/codex', label: '安装与配置' },
      { key: 'faq', to: '/docs/codex/faq', label: '常见问题' }
    ]
  }
]
</script>
