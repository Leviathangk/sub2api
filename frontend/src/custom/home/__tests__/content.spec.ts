import { describe, expect, it } from 'vitest'
import {
  buildStepCodeLines,
  homeModels,
  homeNavItems,
  overviewStats,
  steps
} from '../lib/content'

describe('首页内容配置', () => {
  it('导航包含模型广场与页内锚点', () => {
    const plaza = homeNavItems.find((item) => item.label === '模型广场')
    expect(plaza?.route).toBe('/model-plaza')
    expect(homeNavItems.some((item) => item.href === '#features')).toBe(true)
    expect(homeNavItems.some((item) => item.href === '#how-it-works')).toBe(true)
  })

  it('接入步骤提供三步并生成环境无关的代码示例', () => {
    expect(steps).toHaveLength(3)
    const codes = buildStepCodeLines('https://api.example.com/v1')
    expect(codes).toHaveLength(3)
    expect(codes[1]?.join('\n')).toContain('base_url="https://api.example.com/v1"')
    expect(codes[2]?.join('\n')).toContain('model="gpt-6-luna"')
  })

  it('模型展示清单与可验证统计保持一致', () => {
    expect(homeModels).toHaveLength(12)
    expect(new Set(homeModels.map((model) => model.name)).size).toBe(12)
    expect(overviewStats.find((stat) => stat.label === '在线可用模型')?.value).toBe('12')
  })
})
