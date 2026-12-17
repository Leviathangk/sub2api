import { describe, expect, it } from 'vitest'
import {
  ADMIN_DOMAIN_GROUPS,
  USER_DOMAIN_GROUPS,
  findActiveDomainSubTabs,
  matchesDomainItem,
  resolveResolvedGroups,
} from '../domainNav'

describe('双层信息架构分组导航 (domainNav)', () => {
  it('管理端默认收敛为 4 大业务域 × 2 项一级入口', () => {
    expect(ADMIN_DOMAIN_GROUPS).toHaveLength(4)
    expect(ADMIN_DOMAIN_GROUPS.map((g) => g.title)).toEqual(['经营', '算力', '运营', '治理'])
    for (const g of ADMIN_DOMAIN_GROUPS) {
      expect(g.items).toHaveLength(2)
    }
  })

  it('算力号池一级入口自动命中号池态势、账号管理与静态代理三条子路由并输出二级 Tab', () => {
    const resolved = resolveResolvedGroups(ADMIN_DOMAIN_GROUPS, {
      pluginManagement: false,
      channelMonitor: true,
      ops: true,
    })
    const poolItem = resolved[1].items[0]
    expect(matchesDomainItem('/admin/transparent-pool', poolItem)).toBe(true)
    expect(matchesDomainItem('/admin/accounts', poolItem)).toBe(true)
    expect(matchesDomainItem('/admin/proxies', poolItem)).toBe(true)

    const tabs = findActiveDomainSubTabs('/admin/accounts', resolved)
    expect(tabs.map((t) => t.label)).toEqual(['号池态势', '账号管理', '静态代理'])
  })

  it('客户侧工作台按工作台/服务/账户三组收敛，并根据开关过滤未启用支付订单项', () => {
    const resolved = resolveResolvedGroups(USER_DOMAIN_GROUPS, {
      payment: false,
      affiliate: false,
      mcp: false,
      availableChannels: false,
      channelMonitor: true,
      subscription: true,
    })
    expect(resolved.map((g) => g.title)).toEqual(['工作台', '服务', '账户'])
    const billingTabs = findActiveDomainSubTabs('/redeem', resolved)
    expect(billingTabs.map((t) => t.label)).toEqual(['兑换码充值', '我的订阅'])
  })
})
