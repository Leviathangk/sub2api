import type { RouteRecordRaw } from 'vue-router'
import { POOL_ANALYTICS_PATH } from '@/custom/shared/domainNav'

export const poolAnalyticsRoute: RouteRecordRaw = {
  path: POOL_ANALYTICS_PATH,
  name: 'AdminPoolAnalytics',
  component: () => import('./PoolAnalyticsView.vue'),
  meta: {
    requiresAuth: true,
    requiresAdmin: true,
    title: '容量与扩容预测',
  },
}
