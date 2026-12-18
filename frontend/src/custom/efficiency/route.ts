import type { RouteRecordRaw } from 'vue-router'
import { EFFICIENCY_ANALYTICS_PATH } from '@/custom/shared/domainNav'

export const efficiencyAnalyticsRoute: RouteRecordRaw = {
  path: EFFICIENCY_ANALYTICS_PATH,
  name: 'AdminEfficiencyAnalytics',
  component: () => import('./EfficiencyAnalyticsView.vue'),
  meta: {
    requiresAuth: true,
    requiresAdmin: true,
    title: '性能与缓存分析',
  },
}
