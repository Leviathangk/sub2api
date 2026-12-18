import type { RouteRecordRaw } from 'vue-router'
import { COST_ANALYTICS_PATH } from '@/custom/shared/costEngine'

export const costAnalyticsRoute: RouteRecordRaw = {
  path: COST_ANALYTICS_PATH,
  name: 'AdminCostAnalytics',
  component: () => import('@/custom/cost/CostAnalyticsView.vue'),
  meta: {
    requiresAuth: true,
    requiresAdmin: true,
    title: '成本与扩容沙盘',
  },
}
