/**
 * 双层信息架构（4×2 管理域 & 3 组开发者工作台）与页内二级 Tab 映射定义
 */

import { COST_ANALYTICS_PATH } from './costEngine'

export const TRANSPARENT_POOL_ROUTE_PATH = '/admin/transparent-pool'
export const POOL_ANALYTICS_PATH = '/admin/pool-analytics'
export const EFFICIENCY_ANALYTICS_PATH = '/admin/efficiency-analytics'
export const ACCOUNT_PAYBACK_PATH = '/admin/account-payback'
export const COST_OVERVIEW_PATH = '/admin/cost-overview'
export const RATE_SIMULATOR_PATH = '/admin/rate-simulator'
export const WEEKLY_USAGE_PATH = '/admin/weekly-usage'

export interface DomainSubTab {
  path: string
  label: string
  /** 匹配附加 query */
  query?: Record<string, string>
  /** 可选功能开关 key，false 时自动隐藏该二级 Tab */
  flagKey?:
    | 'ops'
    | 'channelMonitor'
    | 'subscription'
    | 'riskControl'
    | 'payment'
    | 'affiliate'
    | 'pluginManagement'
    | 'availableChannels'
    | 'mcp'
    | 'batchImage'
  hideInSimpleMode?: boolean
}

export interface DomainPrimaryNavItem {
  key: string
  label: string
  iconName:
    | 'overview'
    | 'forecast'
    | 'cost'
    | 'efficiency'
    | 'pool'
    | 'routing'
    | 'customers'
    | 'growth'
    | 'observability'
    | 'settings'
    | 'keys'
    | 'usage'
    | 'plaza'
    | 'channel'
    | 'wallet'
    | 'profile'
  defaultPath: string
  defaultQuery?: Record<string, string>
  subTabs: DomainSubTab[]
}

export interface DomainNavGroup {
  key: string
  title: string
  items: DomainPrimaryNavItem[]
}

export type DomainFlagMap = Partial<Record<NonNullable<DomainSubTab['flagKey']>, boolean>>

export const ADMIN_DOMAIN_GROUPS: DomainNavGroup[] = [
  {
    key: 'insights',
    title: '洞察',
    items: [
      {
        key: 'admin-overview',
        label: '全局总览',
        iconName: 'overview',
        defaultPath: '/admin/dashboard',
        subTabs: [],
      },
      {
        key: 'admin-usage',
        label: '用量与排行',
        iconName: 'usage',
        defaultPath: '/admin/usage',
        subTabs: [
          { path: '/admin/usage', label: '用量明细' },
          { path: WEEKLY_USAGE_PATH, label: '周实际用量' },
        ],
      },
      {
        key: 'admin-capacity',
        label: '容量与性能',
        iconName: 'forecast',
        defaultPath: POOL_ANALYTICS_PATH,
        subTabs: [
          { path: POOL_ANALYTICS_PATH, label: '号池容量与负载' },
          { path: EFFICIENCY_ANALYTICS_PATH, label: '缓存与响应性能' },
        ],
      },
      {
        key: 'admin-cost',
        label: '成本核算',
        iconName: 'cost',
        defaultPath: COST_ANALYTICS_PATH,
        subTabs: [
          { path: COST_ANALYTICS_PATH, label: '成本核算' },
          { path: COST_OVERVIEW_PATH, label: '成本总览' },
          { path: ACCOUNT_PAYBACK_PATH, label: '账号回本' },
          { path: RATE_SIMULATOR_PATH, label: '倍率试算' },
        ],
      },
    ],
  },
  {
    key: 'compute',
    title: '资源',
    items: [
      {
        key: 'admin-pool',
        label: '账号池',
        iconName: 'pool',
        defaultPath: TRANSPARENT_POOL_ROUTE_PATH,
        subTabs: [
          { path: TRANSPARENT_POOL_ROUTE_PATH, label: '号池态势' },
          { path: '/admin/accounts', label: '账号管理' },
          { path: '/admin/proxies', label: '静态代理' },
          { path: '/admin/plugins', label: '插件扩展', flagKey: 'pluginManagement' },
        ],
      },
      {
        key: 'admin-routing',
        label: '分组与渠道',
        iconName: 'routing',
        defaultPath: '/admin/groups',
        subTabs: [
          { path: '/admin/groups', label: '分组倍率' },
          { path: '/admin/channels/pricing', label: '模型与阶梯定价', hideInSimpleMode: true },
          {
            path: '/admin/channels/monitor',
            label: '渠道健康监控',
            flagKey: 'channelMonitor',
            hideInSimpleMode: true,
          },
        ],
      },
    ],
  },
  {
    key: 'commercial',
    title: '运营',
    items: [
      {
        key: 'admin-customers',
        label: '用户与订阅',
        iconName: 'customers',
        defaultPath: '/admin/users',
        subTabs: [
          { path: '/admin/users', label: '用户管理', hideInSimpleMode: true },
          {
            path: '/admin/subscriptions',
            label: '订阅管理',
            flagKey: 'subscription',
            hideInSimpleMode: true,
          },
          {
            path: '/admin/orders/dashboard',
            label: '支付概览',
            flagKey: 'payment',
            hideInSimpleMode: true,
          },
          {
            path: '/admin/orders',
            label: '订单列表',
            flagKey: 'payment',
            hideInSimpleMode: true,
          },
          {
            path: '/admin/orders/plans',
            label: '套餐方案',
            flagKey: 'payment',
            hideInSimpleMode: true,
          },
        ],
      },
      {
        key: 'admin-growth',
        label: '卡券与公告',
        iconName: 'growth',
        defaultPath: '/admin/redeem',
        subTabs: [
          { path: '/admin/redeem', label: '兑换码', hideInSimpleMode: true },
          { path: '/admin/promo-codes', label: '优惠码', hideInSimpleMode: true },
          { path: '/admin/announcements', label: '系统公告' },
          {
            path: '/admin/affiliates/invites',
            label: '邀请记录',
            flagKey: 'affiliate',
            hideInSimpleMode: true,
          },
          {
            path: '/admin/affiliates/rebates',
            label: '返利明细',
            flagKey: 'affiliate',
            hideInSimpleMode: true,
          },
        ],
      },
    ],
  },
  {
    key: 'governance',
    title: '治理',
    items: [
      {
        key: 'admin-observability',
        label: '监控与审计',
        iconName: 'observability',
        defaultPath: '/admin/ops',
        subTabs: [
          { path: '/admin/ops', label: '实时运维 Ops', flagKey: 'ops' },
          { path: '/admin/risk-control', label: '内容风控', flagKey: 'riskControl' },
          { path: '/admin/prompt-audit', label: '提示词审计', flagKey: 'riskControl' },
          { path: '/admin/audit-logs', label: '系统操作日志', hideInSimpleMode: true },
        ],
      },
      {
        key: 'admin-settings',
        label: '系统设置',
        iconName: 'settings',
        defaultPath: '/admin/settings',
        subTabs: [],
      },
    ],
  },
]

export const USER_DOMAIN_GROUPS: DomainNavGroup[] = [
  {
    key: 'workbench',
    title: '工作台',
    items: [
      {
        key: 'user-overview',
        label: '总览',
        iconName: 'overview',
        defaultPath: '/dashboard',
        subTabs: [],
      },
      {
        key: 'user-keys',
        label: 'API 密钥',
        iconName: 'keys',
        defaultPath: '/keys',
        subTabs: [
          { path: '/keys', label: 'API 密钥' },
          { path: '/settings/mcp', label: 'MCP 连接', flagKey: 'mcp' },
          {
            path: '/batch-image',
            label: '批量生图指南',
            flagKey: 'batchImage',
            hideInSimpleMode: true,
          },
        ],
      },
      {
        key: 'user-usage',
        label: '调用明细',
        iconName: 'usage',
        defaultPath: '/usage',
        subTabs: [],
      },
    ],
  },
  {
    key: 'services',
    title: '服务',
    items: [
      {
        key: 'user-plaza',
        label: '模型广场',
        iconName: 'plaza',
        defaultPath: '/model-plaza',
        subTabs: [],
      },
      {
        key: 'user-channels',
        label: '渠道状态',
        iconName: 'channel',
        defaultPath: '/monitor',
        subTabs: [
          { path: '/monitor', label: '实时状态', flagKey: 'channelMonitor' },
          {
            path: '/available-channels',
            label: '可用渠道',
            flagKey: 'availableChannels',
            hideInSimpleMode: true,
          },
        ],
      },
    ],
  },
  {
    key: 'account',
    title: '账户',
    items: [
      {
        key: 'user-billing',
        label: '充值与订阅',
        iconName: 'wallet',
        defaultPath: '/redeem',
        subTabs: [
          { path: '/redeem', label: '兑换码充值', hideInSimpleMode: true },
          {
            path: '/subscriptions',
            label: '我的订阅',
            flagKey: 'subscription',
            hideInSimpleMode: true,
          },
          {
            path: '/purchase',
            label: '购买套餐',
            flagKey: 'payment',
            hideInSimpleMode: true,
          },
          { path: '/orders', label: '我的订单', flagKey: 'payment', hideInSimpleMode: true },
          {
            path: '/affiliate',
            label: '推广返利',
            flagKey: 'affiliate',
            hideInSimpleMode: true,
          },
        ],
      },
      {
        key: 'user-profile',
        label: '个人设置',
        iconName: 'profile',
        defaultPath: '/profile',
        subTabs: [],
      },
    ],
  },
]

export function filterSubTabs(
  subTabs: DomainSubTab[],
  flags: DomainFlagMap,
  isSimpleMode = false,
): DomainSubTab[] {
  return subTabs.filter((tab) => {
    if (isSimpleMode && tab.hideInSimpleMode) return false
    if (tab.flagKey && flags[tab.flagKey] === false) return false
    return true
  })
}

export function resolveResolvedGroups(
  baseGroups: DomainNavGroup[],
  flags: DomainFlagMap,
  isSimpleMode = false,
): DomainNavGroup[] {
  const groups: DomainNavGroup[] = []
  for (const group of baseGroups) {
    const items: DomainPrimaryNavItem[] = []
    for (const item of group.items) {
      if (item.subTabs.length === 0) {
        if (isSimpleMode && item.defaultPath === '/usage') continue
        items.push(item)
        continue
      }
      const visibleTabs = filterSubTabs(item.subTabs, flags, isSimpleMode)
      if (visibleTabs.length === 0) continue
      items.push({
        ...item,
        defaultPath: visibleTabs[0].path,
        defaultQuery: visibleTabs[0].query,
        subTabs: visibleTabs,
      })
    }
    if (items.length > 0) {
      groups.push({ ...group, items })
    }
  }
  return groups
}

export function matchesDomainItem(currentPath: string, item: DomainPrimaryNavItem): boolean {
  if (currentPath === item.defaultPath) return true
  return item.subTabs.some((tab) => currentPath === tab.path)
}

export function findActiveDomainSubTabs(
  currentPath: string,
  groups: DomainNavGroup[],
): DomainSubTab[] {
  for (const group of groups) {
    for (const item of group.items) {
      if (matchesDomainItem(currentPath, item) && item.subTabs.length > 1) {
        return item.subTabs
      }
    }
  }
  return []
}
