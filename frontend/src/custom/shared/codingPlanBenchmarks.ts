/**
 * OpenAI 官方全系 Coding Plan（ChatGPT / Codex 订阅套餐）基准目录与订阅等效倍率核算引擎
 *
 * 数据口径：
 * - 套餐档位与协议标识严格对齐 OpenAI Codex 官方协议 (openai/codex account.rs: go / plus / team / prolite / self_serve_business_prolite / pro / promax)
 * - 窗口配额锚点基于线上实测校准：Plus 5h=$18.00 / 7d=$111.84；Pro 100 (prolite) 无 5h 窗口，7d=$1,124.42
 * - 统一以「官方原价 (Official List Price = 1.000x)」作为唯一产出价值标尺
 */

import {
  DEFAULT_FX_CNY_PER_USD,
  PLUS_5H_ANCHOR_USD,
  PLUS_7D_ANCHOR_USD,
  PRO5X_7D_ANCHOR_USD,
} from './costEngine'

export type OfficialCodingPlanKey =
  | 'go'
  | 'plus'
  | 'business_std'
  | 'pro_100'
  | 'business_prem'
  | 'pro_200'
  | 'pro_500'

export interface OfficialCodingPlanSpec {
  key: OfficialCodingPlanKey
  /** 官方展示名称 */
  name: string
  /** 简短名称（用于图例/下拉） */
  shortName: string
  /** OpenAI Codex 协议原始 plan_type */
  wirePlanType: string
  /** 订阅归属类别 */
  segment: '个人订阅' | '团队席位'
  /** 官方月付价格 ($/月 或 $/人/月) */
  monthlyPriceUsd: number
  /** 年付折算月价说明（如有） */
  billingNote: string
  /** 是否存在 5 小时滑动限流窗口 */
  has5hCap: boolean
  /** 5 小时窗口配额上限（折算官方原价 $，无则为 null） */
  cap5hUsd: number | null
  /** 7 天滑动窗口配额上限（折算官方原价 $） */
  cap7dUsd: number
  /** 工作日常规作息（每天 8~10h 工作时段、非 24h 挂机）可有效利用的月配额比例 */
  workdayReachableRatio: number
  /** 官方适用边界与速率限制特征 */
  capabilityNote: string
}

export const OFFICIAL_CODING_PLANS: readonly OfficialCodingPlanSpec[] = [
  {
    key: 'go',
    name: 'ChatGPT Go',
    shortName: 'Go ($8)',
    wirePlanType: 'go',
    segment: '个人订阅',
    monthlyPriceUsd: 8,
    billingNote: '$8/月',
    has5hCap: true,
    cap5hUsd: 6.5,
    cap7dUsd: 39.0,
    workdayReachableRatio: 0.45,
    capabilityNote: '仅限桌面端轻量模式，不支持 Codex CLI / IDE 扩展与云端自动审查',
  },
  {
    key: 'plus',
    name: 'ChatGPT Plus',
    shortName: 'Plus ($20)',
    wirePlanType: 'plus',
    segment: '个人订阅',
    monthlyPriceUsd: 20,
    billingNote: '$20/月',
    has5hCap: true,
    cap5hUsd: PLUS_5H_ANCHOR_USD,
    cap7dUsd: PLUS_7D_ANCHOR_USD,
    workdayReachableRatio: 0.45,
    capabilityNote: '支持 CLI / IDE 全端，受 5h ($18) + 7d ($112) 双窗口限制，连续重度编码易触发 429',
  },
  {
    key: 'business_std',
    name: 'Business Standard',
    shortName: 'Business ($25)',
    wirePlanType: 'team',
    segment: '团队席位',
    monthlyPriceUsd: 25,
    billingNote: '$25/人/月 (年付 $20，2席起)',
    has5hCap: true,
    cap5hUsd: PLUS_5H_ANCHOR_USD,
    cap7dUsd: PLUS_7D_ANCHOR_USD,
    workdayReachableRatio: 0.45,
    capabilityNote: '原 Team 标准席位，含组织工作区与数据免训练合规，单席仍受 5h 窗口限制',
  },
  {
    key: 'pro_100',
    name: 'ChatGPT Pro 100',
    shortName: 'Pro 100 ($100)',
    wirePlanType: 'prolite',
    segment: '个人订阅',
    monthlyPriceUsd: 100,
    billingNote: '$100/月',
    has5hCap: false,
    cap5hUsd: null,
    cap7dUsd: PRO5X_7D_ANCHOR_USD,
    workdayReachableRatio: 0.78,
    capabilityNote: '取消 5h 限流窗口，共享 7d 周配额 (~$1,124)，无 Ultrafast 极速通道',
  },
  {
    key: 'business_prem',
    name: 'Business Premium',
    shortName: 'Biz Premium ($125)',
    wirePlanType: 'self_serve_business_prolite',
    segment: '团队席位',
    monthlyPriceUsd: 125,
    billingNote: '$125/人/月 (年付 $100)',
    has5hCap: false,
    cap5hUsd: null,
    cap7dUsd: PRO5X_7D_ANCHOR_USD,
    workdayReachableRatio: 0.78,
    capabilityNote: '团队高阶研发席位，取消 5h 限流（配额同 Pro 100 级）+ SAML/SSO 企业管控',
  },
  {
    key: 'pro_200',
    name: 'ChatGPT Pro 200',
    shortName: 'Pro 200 ($200)',
    wirePlanType: 'pro',
    segment: '个人订阅',
    monthlyPriceUsd: 200,
    billingNote: '$200/月',
    has5hCap: false,
    cap5hUsd: null,
    cap7dUsd: PRO5X_7D_ANCHOR_USD * 2,
    workdayReachableRatio: 0.82,
    capabilityNote: '取消 5h 限流 + 约 20× 基础周配额 (~$2,249/周)，支持指定主力模型 Ultrafast',
  },
  {
    key: 'pro_500',
    name: 'ChatGPT Pro 500',
    shortName: 'Pro 500 ($500)',
    wirePlanType: 'promax',
    segment: '个人订阅',
    monthlyPriceUsd: 500,
    billingNote: '$500/月',
    has5hCap: false,
    cap5hUsd: null,
    cap7dUsd: PRO5X_7D_ANCHOR_USD * 5,
    workdayReachableRatio: 0.85,
    capabilityNote: '个人顶配档，约 50× 基础周配额 (~$5,622/周) + 全系旗舰模型 Ultrafast 通道',
  },
] as const

export type WorkloadProfileKey = 'light' | 'standard' | 'heavy' | 'extreme' | 'ceiling'

export interface WorkloadProfileOption {
  key: WorkloadProfileKey
  label: string
  /** 单人每月实际需要的官方原价产出 ($/月)；null 代表按各套餐 100% 理论极限满刷计算 */
  monthlyOfficialUsd: number | null
  desc: string
}

export const WORKLOAD_PROFILES: readonly WorkloadProfileOption[] = [
  {
    key: 'light',
    label: '轻度 ($150/月)',
    monthlyOfficialUsd: 150,
    desc: '日均约 50 次请求（日常辅助问答与小片段补全）',
  },
  {
    key: 'standard',
    label: '常规研发 ($360/月)',
    monthlyOfficialUsd: 360,
    desc: '日均约 120 次多轮 Agent 请求（标准全职工程师日常编码强度）',
  },
  {
    key: 'heavy',
    label: '重度研发 ($900/月)',
    monthlyOfficialUsd: 900,
    desc: '日均约 300 次请求（全天重度驱动 Codex CLI / 多任务重构）',
  },
  {
    key: 'extreme',
    label: '极重度 ($2,400/月)',
    monthlyOfficialUsd: 2400,
    desc: '多并发 Agent 并行长上下文高频流水线作业',
  },
  {
    key: 'ceiling',
    label: '24h 满刷极限',
    monthlyOfficialUsd: null,
    desc: '假设全年无休 24 小时设闹钟把每个窗口 100% 刷满的理论最低倍率下限',
  },
] as const

export interface EvaluatedCodingPlanBenchmark {
  spec: OfficialCodingPlanSpec
  /** 月付人民币 (¥/月) */
  monthlyPriceCny: number
  /** 30 天 100% 理论满载配额上限 ($ 官方原价) */
  monthlyTheoreticalCeilingUsd: number
  /** 正常作息可触达的月度有效上限 ($ 官方原价) */
  monthlyWorkdayCapUsd: number
  /** 100% 满载理论最低订阅等效倍率 (x) */
  theoreticalMinRate: number
  /** 当前给定单人月工作量下的实际有效产出 ($ 官方原价) */
  effectiveDeliveredUsd: number
  /** 当前给定单人月工作量下的「订阅等效倍率」(x) */
  effectiveRate: number
  /** 当前给定单人月工作量下每 $1 官方原价对应的人民币单位成本 (¥/$1) */
  effectiveUnitCnyPerUsd: number
  /** 单号是否会因配额上限或 5h 窗口在目标工作量下发生限流不足 */
  isQuotaCapped: boolean
  /** 配额闲置浪费率 (%) */
  idleWastePct: number
  /** 状态说明标签 */
  fitLabel: string
  fitTone: 'emerald' | 'amber' | 'rose' | 'indigo'
}

export function evaluateOfficialCodingPlans(params: {
  monthlyWorkloadUsd: number | null
  fxCnyPerUsd?: number
}): EvaluatedCodingPlanBenchmark[] {
  const fx = params.fxCnyPerUsd || DEFAULT_FX_CNY_PER_USD
  const weeksPerMonth = 30 / 7

  return OFFICIAL_CODING_PLANS.map((spec) => {
    const monthlyPriceCny = Number((spec.monthlyPriceUsd * fx).toFixed(2))
    const monthlyTheoreticalCeilingUsd = Number((spec.cap7dUsd * weeksPerMonth).toFixed(2))
    const monthlyWorkdayCapUsd = Number(
      (monthlyTheoreticalCeilingUsd * spec.workdayReachableRatio).toFixed(2),
    )
    const theoreticalMinRate = Number(
      (spec.monthlyPriceUsd / Math.max(1, monthlyTheoreticalCeilingUsd)).toFixed(4),
    )

    if (params.monthlyWorkloadUsd === null) {
      return {
        spec,
        monthlyPriceCny,
        monthlyTheoreticalCeilingUsd,
        monthlyWorkdayCapUsd,
        theoreticalMinRate,
        effectiveDeliveredUsd: monthlyTheoreticalCeilingUsd,
        effectiveRate: theoreticalMinRate,
        effectiveUnitCnyPerUsd: Number((theoreticalMinRate * fx).toFixed(3)),
        isQuotaCapped: false,
        idleWastePct: 0,
        fitLabel: '24h 理论满载',
        fitTone: 'indigo',
      }
    }

    const demand = Math.max(10, params.monthlyWorkloadUsd)
    const isQuotaCapped = demand > monthlyWorkdayCapUsd || spec.key === 'go'
    const effectiveDeliveredUsd = Number(Math.min(demand, monthlyWorkdayCapUsd).toFixed(2))
    const effectiveRate = Number(
      (spec.monthlyPriceUsd / Math.max(1, effectiveDeliveredUsd)).toFixed(4),
    )
    const effectiveUnitCnyPerUsd = Number((effectiveRate * fx).toFixed(3))
    const idleWastePct = Number(
      Math.max(
        0,
        ((monthlyTheoreticalCeilingUsd - effectiveDeliveredUsd) /
          Math.max(1, monthlyTheoreticalCeilingUsd)) *
          100,
      ).toFixed(1),
    )

    let fitLabel = '配额充足'
    let fitTone: 'emerald' | 'amber' | 'rose' | 'indigo' = 'emerald'
    if (spec.key === 'go') {
      fitLabel = '无 CLI/IDE 权限'
      fitTone = 'rose'
    } else if (demand > monthlyTheoreticalCeilingUsd) {
      fitLabel = '超单号月上限'
      fitTone = 'rose'
    } else if (demand > monthlyWorkdayCapUsd) {
      fitLabel = spec.has5hCap ? '易撞 5h 限流 (429)' : '接近周上限'
      fitTone = 'amber'
    } else if (idleWastePct >= 82) {
      fitLabel = `闲置 ${idleWastePct.toFixed(0)}%`
      fitTone = 'amber'
    }

    return {
      spec,
      monthlyPriceCny,
      monthlyTheoreticalCeilingUsd,
      monthlyWorkdayCapUsd,
      theoreticalMinRate,
      effectiveDeliveredUsd,
      effectiveRate,
      effectiveUnitCnyPerUsd,
      isQuotaCapped,
      idleWastePct,
      fitLabel,
      fitTone,
    }
  })
}

/**
 * 为给定的总官方原价产出计算推荐对标的官方 Coding Plan 订阅等效倍率与等效成本：
 * - 默认允许切换具体官方套餐（如 Plus $20 / Pro 100 $100 / Pro 200 $200 / 最优匹配套餐）
 */
export function getCodingPlanBenchmarkRate(
  planKey: OfficialCodingPlanKey | 'auto_best',
  monthlyWorkloadUsd: number | null = 360,
  fxCnyPerUsd = DEFAULT_FX_CNY_PER_USD,
): { label: string; effectiveRate: number; theoreticalMinRate: number; unitCnyPerUsd: number } {
  const list = evaluateOfficialCodingPlans({ monthlyWorkloadUsd, fxCnyPerUsd })
  if (planKey === 'auto_best') {
    // 在能够覆盖该工作量（不撞上限且支持 CLI/IDE）的官方套餐中取最低等效倍率；若都超限则取 Pro 200/500 最低值
    const viable = list.filter((x) => x.spec.key !== 'go' && !x.isQuotaCapped)
    const pool = viable.length > 0 ? viable : list.filter((x) => x.spec.key !== 'go')
    const best = [...pool].sort((a, b) => a.effectiveRate - b.effectiveRate)[0] || list[1]
    return {
      label: `官方最优匹配 (${best.spec.shortName})`,
      effectiveRate: best.effectiveRate,
      theoreticalMinRate: best.theoreticalMinRate,
      unitCnyPerUsd: best.effectiveUnitCnyPerUsd,
    }
  }
  const found = list.find((x) => x.spec.key === planKey) || list[1]
  return {
    label: `官方 ${found.spec.shortName}`,
    effectiveRate: found.effectiveRate,
    theoreticalMinRate: found.theoreticalMinRate,
    unitCnyPerUsd: found.effectiveUnitCnyPerUsd,
  }
}
