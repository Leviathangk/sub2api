import type { RouteRecordRaw } from 'vue-router'

export const ACCOUNT_PAYBACK_PATH = '/admin/account-payback'

export const accountPaybackRoute: RouteRecordRaw = {
  path: ACCOUNT_PAYBACK_PATH,
  name: 'AdminAccountPayback',
  component: () => import('./AccountPaybackView.vue'),
  meta: {
    requiresAuth: true,
    requiresAdmin: true,
    title: '账号回本',
  },
}
