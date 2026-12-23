import type { RouteRecordRaw } from 'vue-router'
import { COST_OVERVIEW_PATH } from '@/custom/shared/domainNav'

export const costOverviewRoute: RouteRecordRaw = {
  path: COST_OVERVIEW_PATH,
  name: 'AdminCostOverview',
  component: () => import('./CostOverviewView.vue'),
  meta: { requiresAuth: true, requiresAdmin: true, title: '成本总览' },
}
