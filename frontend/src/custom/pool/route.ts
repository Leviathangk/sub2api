import type { RouteRecordRaw } from 'vue-router'
import { TRANSPARENT_POOL_PATH } from './nav'

/**
 * 透明号池页面路由。
 * requiresAuth + requiresAdmin 会由全局路由守卫校验，非管理员访问会被重定向；
 * PoolView 内部还会再做一次管理员检查，确保不会发起管理员接口请求。
 */
export const transparentPoolRoute: RouteRecordRaw = {
  path: TRANSPARENT_POOL_PATH,
  name: 'AdminTransparentPool',
  component: () => import('./PoolView.vue'),
  meta: {
    requiresAuth: true,
    requiresAdmin: true,
    title: '透明号池',
    description: '查看账号池分组、实时并发与 5h/7d 用量窗口（仅管理员可见）',
  },
}
