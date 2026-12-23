import type { RouteRecordRaw } from 'vue-router'
import { RATE_SIMULATOR_PATH } from '@/custom/shared/domainNav'

export const rateSimulatorRoute: RouteRecordRaw = {
  path: RATE_SIMULATOR_PATH,
  name: 'AdminRateSimulator',
  component: () => import('./RateSimulatorView.vue'),
  meta: { requiresAuth: true, requiresAdmin: true, title: '倍率试算' },
}
