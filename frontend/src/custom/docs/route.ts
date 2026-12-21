import type { RouteRecordRaw } from 'vue-router'

export const docsRedirectRoute: RouteRecordRaw = {
  path: '/docs',
  redirect: '/docs/quickstart'
}

export const docsQuickstartRoute: RouteRecordRaw = {
  path: '/docs/quickstart',
  name: 'DocsQuickstart',
  component: () => import('./DocsQuickstartView.vue'),
  meta: {
    requiresAuth: false,
    title: '快速开始'
  }
}

export const docsNodeSetupRoute: RouteRecordRaw = {
  path: '/docs/environment/setup',
  name: 'DocsNodeSetup',
  component: () => import('./DocsNodeSetupView.vue'),
  meta: {
    requiresAuth: false,
    title: 'Node.js 环境配置'
  }
}

export const docsCodexRoute: RouteRecordRaw = {
  path: '/docs/codex',
  name: 'DocsCodex',
  component: () => import('./DocsCodexView.vue'),
  meta: {
    requiresAuth: false,
    title: 'Codex 安装与配置'
  }
}

export const docsCodexFaqRoute: RouteRecordRaw = {
  path: '/docs/codex/faq',
  name: 'DocsCodexFaq',
  component: () => import('./DocsCodexFaqView.vue'),
  meta: {
    requiresAuth: false,
    title: 'Codex 常见问题'
  }
}
