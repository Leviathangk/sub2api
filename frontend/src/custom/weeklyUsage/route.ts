import type { RouteRecordRaw } from 'vue-router'
import { WEEKLY_USAGE_PATH } from '../shared/domainNav'

/** 周实际用量台账路由（仅管理员可见）。 */
export const weeklyUsageRoute: RouteRecordRaw = {
  path: WEEKLY_USAGE_PATH,
  name: 'AdminWeeklyUsage',
  component: () => import('./WeeklyUsageView.vue'),
  meta: {
    requiresAuth: true,
    requiresAdmin: true,
    title: '周实际用量',
    description: '7d 周满后按实际用量结算的一周台账（仅管理员可见）',
  },
}
