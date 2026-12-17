/**
 * 首页展示文案与静态配置。
 * 价格、倍率、模型可用性以模型广场接口和后台配置为准，本文件只维护展示结构。
 */

export interface HomeNavItem {
  label: string
  href: string
  route?: string
}

export interface HomeStat {
  value: string
  label: string
  note: string
}

export interface HomeFeature {
  index: string
  title: string
  description: string
  visual: 'pool' | 'compatible' | 'tiered' | 'billing'
}

export interface HomeStep {
  roman: string
  title: string
  description: string
}

export interface HomeModel {
  name: string
  tag: string
}

export interface HomeStatusRow {
  title: string
  description: string
  state: string
  active?: boolean
}

export interface HomeSecurityCard {
  title: string
  description: string
  icon: 'lock' | 'key' | 'shield' | 'file'
}

export const BRAND_NAME = 'Inverge AI'
export const BRAND_SUBTITLE = '转反智能 · 企业级 GPT 与 Codex 算力调度网关'
export const BRAND_DESCRIPTION = '转反智能（Inverge AI）专注 GPT 与 Codex 的高可用 API 网关。官方账号池直连、分组倍率透明、按量计费。'

export const homeNavItems: HomeNavItem[] = [
  { label: '功能特性', href: '#features' },
  { label: '模型广场', href: '/model-plaza', route: '/model-plaza' },
  { label: '接入流程', href: '#how-it-works' }
]

export const heroStats: HomeStat[] = [
  { value: '0.3x', label: '分组倍率', note: '官方价 × 0.3' },
  { value: '12', label: '在线可用模型', note: 'GPT / CODEX' },
  { value: 'OpenAI', label: '兼容接口', note: '替换 Base URL 即可' },
  { value: '7×24', label: '全天候服务', note: '持续在线' }
]

export const features: HomeFeature[] = [
  {
    index: '01',
    title: 'Codex Plus 账号池',
    description: '多账号智能调度与自动切换，单账号并发 3，请求经独立代理转发，长连接稳定可靠。',
    visual: 'pool'
  },
  {
    index: '02',
    title: '兼容 OpenAI 接口',
    description: '完全兼容 OpenAI API 格式，无需改动业务代码，只需替换 Base URL 与 API Key 即可无缝迁移。',
    visual: 'compatible'
  },
  {
    index: '03',
    title: '阶梯计费 · 长上下文',
    description: '覆盖 272K 上下文阶梯价与 30m / 12h 缓存读写价，模型单价和分组倍率在模型广场清晰可查。',
    visual: 'tiered'
  },
  {
    index: '04',
    title: '按量计费 · 透明可查',
    description: '按实际 Token 用量扣费，只收官方价 × 分组倍率，实时用量与调用明细一目了然。',
    visual: 'billing'
  }
]

export const steps: HomeStep[] = [
  {
    roman: 'I',
    title: '登录并获取 API Key',
    description: '使用 GitHub 或 Google 登录控制台，在 API Keys 页面创建专属 Key，即可开始调用。'
  },
  {
    roman: 'II',
    title: '替换接口地址',
    description: '完全兼容 OpenAI 接口，把 Base URL 换成本站地址并填入 API Key，原有代码无需改动。'
  },
  {
    roman: 'III',
    title: '开始调用模型',
    description: '从模型广场选择所需模型，支持流式输出与多并发，改完立即生效。'
  }
]

/**
 * 生成接入步骤的代码示例；地址按当前访问域名动态生成，避免写死环境。
 */
export function buildStepCodeLines(apiBase: string): string[][] {
  return [
    ['# 1. 登录控制台，在 API Keys 页面创建 Key', '# 支持 GitHub / Google 登录', 'export ZHUANFAN_API_KEY="sk-..."'],
    ['from openai import OpenAI', '', 'client = OpenAI(', `    base_url="${apiBase}",`, '    api_key="sk-..."', ')'],
    [
      'resp = client.chat.completions.create(',
      '    model="gpt-6-luna",',
      '    messages=[',
      '        {"role": "user", "content": "你好，Inverge AI"},',
      '    ],',
      ')',
      'print(resp.choices[0].message.content)'
    ]
  ]
}

export const statusHeading = {
  eyebrow: '线路与防护',
  title: '稳定接入。',
  highlight: '安全直达。',
  description: '统一 HTTPS 入口接入 API 网关，Caddy 反向代理与 API Key 鉴权；上游通过 Codex Plus 账号池和独立代理调度，无需自备网络环境。'
}

export const statusMetrics = [
  { value: 'HTTPS', label: '全程加密' },
  { value: 'Codex', label: '官方账号池' },
  { value: '0.3x', label: '分组倍率' }
]

export const statusRows: HomeStatusRow[] = [
  {
    title: 'HTTPS 统一入口',
    description: 'Caddy 反向代理 · 自动证书',
    state: '在线'
  },
  {
    title: 'API Key 鉴权',
    description: '密钥隔离 · 按 Key 管理',
    state: '已启用'
  },
  {
    title: 'Codex Plus 账号池',
    description: '多账号调度 · 独立代理',
    state: '在线',
    active: true
  },
  {
    title: 'OpenAI 兼容网关',
    description: 'Chat Completions / Responses',
    state: '在线'
  }
]

export const overviewStats = [
  { value: '12', label: '在线可用模型' },
  { value: '0.3x', label: '分组计费倍率' },
  { value: '20', label: '用户级默认并发' },
  { value: '7×24', label: '全天候在线服务' }
]

export const modelsHeading = {
  eyebrow: '模型广场',
  titleLine1: 'GPT 与 Codex',
  titleLine2: '全系模型随心调用。',
  description: '覆盖旗舰、通用、轻量与代码审查模型，全部来自 Codex Plus 账号池；价格、分组倍率与长上下文阶梯实时可查。'
}

/** 当前实际可用的 12 个模型（与模型广场渠道保持一致，排除上游不可用的 gpt-6-chat-thinking） */
export const homeModels: HomeModel[] = [
  { name: 'gpt-6.3-astra', tag: 'OpenAI · 旗舰' },
  { name: 'gpt-6.2-astra', tag: 'OpenAI · 旗舰' },
  { name: 'gpt-6-astra', tag: 'OpenAI · 旗舰' },
  { name: 'gpt-6.2-sol', tag: 'OpenAI · 通用' },
  { name: 'gpt-6.1-sol', tag: 'OpenAI · 通用' },
  { name: 'gpt-6-sol', tag: 'OpenAI · 通用' },
  { name: 'gpt-6.1-terra', tag: 'OpenAI · 均衡' },
  { name: 'gpt-5.6-sol', tag: 'OpenAI · 通用' },
  { name: 'gpt-5.6-terra', tag: 'OpenAI · 均衡' },
  { name: 'gpt-6-luna', tag: 'OpenAI · 轻量' },
  { name: 'gpt-5.6-luna', tag: 'OpenAI · 轻量' },
  { name: 'codex-auto-review', tag: 'OpenAI · 代码审查' }
]

export const securityHeading = {
  eyebrow: '安全与隐私',
  title: '你的数据，',
  highlight: '只属于你。',
  description: '请求经网关转发到上游账号池，全程 HTTPS 加密、API Key 隔离、用量透明，让你在调用模型时同样安心。',
  tags: ['HTTPS', 'API Key 隔离', '分组调度', '按量计费', '用量明细']
}

export const securityCards: HomeSecurityCard[] = [
  {
    title: '全程 HTTPS 加密',
    description: '统一入口通过 HTTPS 提供访问，请求传输全程加密，API Key 与业务数据分离。',
    icon: 'lock'
  },
  {
    title: 'API Key 独立鉴权',
    description: '每个请求都会校验 API Key、所属分组与账户余额，密钥可随时创建和停用。',
    icon: 'key'
  },
  {
    title: '账号池隔离调度',
    description: '上游账号按代理和并发策略独立调度，单账号并发受限，避免请求相互影响。',
    icon: 'shield'
  },
  {
    title: '用量透明可查',
    description: '按 Token 记录用量与费用，支持账单和调用明细查询，每一笔消费清晰可追溯。',
    icon: 'file'
  }
]

export const ctaContent = {
  eyebrow: '现在就开始',
  titleLine1: '现在就开始',
  titleLine2: '调用大模型？',
  description: '登录控制台创建 API Key，选择模型广场中的可用模型。按量计费，改个地址即可上手。',
  footnote: 'GitHub / Google 登录 · 按量计费',
  primaryLabel: '登录接入',
  secondaryLabel: '查看模型广场'
}
