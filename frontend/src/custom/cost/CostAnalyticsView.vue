<template>
  <AppLayout>
    <div v-if="isAdmin" class="inv-cockpit !gap-4">
      <!-- 顶栏：成本核算标题 + 摊销/总支出切换 + 台账操作 -->
      <header class="inv-cockpit-head">
        <div>
          <div class="inv-cockpit-title-row">
            <h1 class="inv-cockpit-title">成本核算</h1>
            <span class="inv-status">
              官方价格对标汇率 1 USD = {{ report.fxCnyPerUsd }} CNY · 覆盖 OpenAI 官方全系 7 档 Coding Plan 对标
            </span>
          </div>
          <p class="inv-cockpit-desc mt-1">
            以「官方原价 (1.000x)」与「官方全系 Coding Plan 订阅等效倍率」双基准，核算平台摊销成本、单位成本与各批次采购效率。
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="inv-segmented" role="group" aria-label="成本核算口径">
            <button
              type="button"
              class="inv-segmented-btn"
              :class="{ 'inv-segmented-btn--active': accountingMode === 'accrued' }"
              @click="accountingMode = 'accrued'"
            >
              按摊销成本
            </button>
            <button
              type="button"
              class="inv-segmented-btn"
              :class="{ 'inv-segmented-btn--active': accountingMode === 'cash' }"
              @click="accountingMode = 'cash'"
            >
              按采购总支出
            </button>
          </div>

          <button
            type="button"
            class="inv-btn-ghost !py-1.5 !px-3 !text-xs"
            @click="exportLedgerCsv"
          >
            <span>导出台账 CSV</span>
          </button>

          <button
            type="button"
            class="inv-btn-primary !py-1.5 !px-3 !text-xs"
            @click="openAddModal"
          >
            <span>+ 录入采购项</span>
          </button>
        </div>
      </header>

      <div
        v-if="telemetryLoading || telemetryError || costTrendError || costLedgerState.error"
        class="rounded-lg px-3 py-2 text-xs"
        style="background: var(--inv-amber-soft); border: 1px solid var(--inv-amber-border); color: var(--inv-amber)"
      >
        <span v-if="telemetryLoading">正在从管理 API 读取线上统计、账号状态和额度...</span>
        <span v-else-if="telemetryError">线上数据读取不完整：{{ telemetryError }}</span>
        <span v-else-if="costTrendError">线上趋势数据读取失败：{{ costTrendError }}</span>
        <span v-else>成本台账读取失败：{{ costLedgerState.error }}</span>
      </div>

      <!-- 第一排：4 张平级核心成本与基准指标卡 -->
      <section class="inv-kpi-strip" aria-label="核心成本与双基准指标">
        <!-- 1. 摊销成本 & 采购总支出 -->
        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>{{ accountingMode === 'accrued' ? '当期摊销成本' : '采购总支出' }}</span>
            <ChartHelpPopover
              title="摊销成本 vs 采购总支出"
              what="汇总台账中全部账号批次、静态住宅代理 IP、服务器与域名的人民币成本。"
              :how="[
                '摊销成本 (Amortized Cost)：将包月/包年采购支出按实际已运行天数分摊到当期，是核算日常单位成本的标准口径；',
                '采购总支出 (Cash Outlay)：台账已实际付出的现金总额，用于财务现金对账。',
              ]"
            />
          </div>
          <div class="inv-kpi-card-val">
            {{
              formatCny(
                accountingMode === 'accrued' ? report.accruedCostCny : report.totalCashCny,
              )
            }}
            <span class="text-xs font-normal ml-1" style="color: var(--inv-muted)">
              ({{
                accountingMode === 'accrued'
                  ? `采购总支出 ${formatCny(report.totalCashCny, 0)}`
                  : `当期摊销 ${formatCny(report.accruedCostCny, 0)}`
              }})
            </span>
          </div>
          <div class="inv-kpi-card-sub">
            <span class="inv-dot inv-dot--indigo"></span>
            <span>账号采购 {{ formatCny(report.accountCashCny, 0) }}</span>
            <span>·</span>
            <span>代理与服务器 {{ formatCny(report.infraCashCny, 0) }}</span>
          </div>
        </div>

        <!-- 2. 平台成本倍率 & 单位成本 -->
        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>平台成本倍率 & 单位成本</span>
            <ChartHelpPopover
              title="平台成本倍率 (Cost Ratio) 与单位成本"
              what="衡量平台每产出 $1 官方原价，底层实际消耗的人民币成本及折合官方 API 原价的倍率。"
              :how="[
                '单位成本 (¥/$1) = 成本 (¥) ÷ 累计产出的官方原价 ($)；',
                '平台成本倍率 (x) = 单位成本 (¥/$1) ÷ 汇率基准 (¥/$1)——例如 0.014x 代表底层成本仅为 OpenAI 官方 API 原价 (1.000x) 的 1.4%。',
              ]"
            />
          </div>
          <div class="inv-kpi-card-val">
            {{ activePlatformRatio.toFixed(3) }}x
            <span class="text-xs font-normal ml-1" style="color: var(--inv-muted)">
              (¥{{ activeUnitCny.toFixed(3) }} / $1 官方原价)
            </span>
          </div>
          <div class="inv-kpi-card-sub">
            <span class="inv-dot inv-dot--emerald"></span>
            <span>较官方原价 (1.000x) 节省 {{ ((1 - activePlatformRatio) * 100).toFixed(1) }}%</span>
            <span>·</span>
            <span>日均摊销 {{ formatCny(dailyAmortizedRunRateCny, 1) }}/天</span>
          </div>
        </div>

        <!-- 3. 官方 Coding Plan 订阅等效倍率（一视同仁平级基准） -->
        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>订阅等效倍率 (官方 Coding Plan)</span>
            <ChartHelpPopover
              title="官方全系 Coding Plan 订阅等效倍率基准"
              what="若开发者直接向 OpenAI 官方购买包月 Coding Plan 订阅（Go / Plus / Business / Pro 100 / Biz Premium / Pro 200 / Pro 500），承载同等工作量折算出的实际倍率。"
              :how="[
                '订阅等效倍率 = 套餐官方月费 ($) ÷ 单人当月实际有效使用的官方原价 ($)；',
                '下方全系对比图支持切换轻度 / 常规 / 重度 / 24h 满刷极限工作量，客观对比全部 7 档官方套餐与平台底层成本倍率。',
              ]"
            />
          </div>
          <div class="inv-kpi-card-val" style="color: var(--inv-emerald)">
            {{ bestViablePlan.effectiveRate.toFixed(3) }}x
            <span class="text-xs font-normal ml-1" style="color: var(--inv-muted)">
              ({{ bestViablePlan.spec.shortName }} · ¥{{ bestViablePlan.effectiveUnitCnyPerUsd.toFixed(2) }}/$1)
            </span>
          </div>
          <div class="inv-kpi-card-sub">
            <span class="inv-dot inv-dot--emerald"></span>
            <span>24h 满载极限 {{ bestViablePlan.theoreticalMinRate.toFixed(3) }}x</span>
            <span>·</span>
            <span>
              平台成本约为直购的
              {{
                Math.min(
                  999,
                  Math.round((activePlatformRatio / Math.max(0.0001, bestViablePlan.effectiveRate)) * 100),
                )
              }}%
            </span>
          </div>
        </div>

        <!-- 4. 累计官方原价产出 & 计费金额 -->
        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>累计官方原价 & 计费金额</span>
            <ChartHelpPopover
              title="累计官方原价产出与计费金额"
              what="汇总平台上线以来已交付的官方原价总额、按实际扣费汇总的人民币计费金额，以及相对采购总支出的覆盖倍数。"
              :how="[
                '官方原价 ($) 按 OpenAI 公开 API 价格表逐笔累加；',
                '计费金额 (¥) 直接汇总实际扣费，已含请求倍率，不再乘汇率。',
              ]"
              align="right"
            />
          </div>
          <div class="inv-kpi-card-val">
            {{ formatUsd(report.totalOfficialUsd, 0) }}
            <span class="text-xs font-normal ml-1" style="color: var(--inv-muted)">
              (计费金额 {{ formatCny(report.totalBilledCny, 2) }})
            </span>
          </div>
          <div class="inv-kpi-card-sub">
            <span class="inv-dot inv-dot--indigo"></span>
            <span>已覆盖采购支出 {{ report.cashPaybackMultiple.toFixed(1) }} 倍</span>
          </div>
        </div>
      </section>

      <!-- 第二排：全宽时间序列主图「每日成本与官方 Coding Plan 基准对比趋势」 -->
      <CostTrendChartCard
        title="每日成本与官方 Coding Plan 基准对比趋势"
        :trend-data="costTrendPoints"
        :loading="costTrendLoading"
        :all-time-stats="stats"
        :evaluated-report="report"
        :accounting-mode="accountingMode"
        :monthly-workload-usd="activeWorkloadOption.monthlyOfficialUsd"
        :benchmark-plan="'auto_best'"
      >
        <template #controls>
          <div class="inv-segmented" role="tablist" aria-label="成本趋势周期">
            <button
              type="button"
              class="inv-segmented-btn !py-0.5 !px-2.5 !text-[11px]"
              :class="{ 'inv-segmented-btn--active': costTrendDays === 14 }"
              @click="selectCostTrendDays(14)"
            >
              近 14 日
            </button>
            <button
              type="button"
              class="inv-segmented-btn !py-0.5 !px-2.5 !text-[11px]"
              :class="{ 'inv-segmented-btn--active': costTrendDays === 30 }"
              @click="selectCostTrendDays(30)"
            >
              近 30 日
            </button>
          </div>
        </template>
      </CostTrendChartCard>

      <!-- 第三排（7 + 5 宽幅双图）：左「OpenAI 官方全系 7 档 Coding Plan 订阅等效倍率对比」 + 右「单位成本构成拆解与基准横评」 -->
      <section class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <!-- 左 7 列：官方全系 7 档 Coding Plan 订阅等效倍率全景对比 -->
        <div class="inv-bento-card lg:col-span-7" data-chart-card>
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>OpenAI 官方全系 Coding Plan 订阅等效倍率对比（共 7 档）</span>
              <ChartHelpPopover
                title="OpenAI 官方全系 7 档 Coding Plan 等效倍率对比说明"
                what="完整覆盖 OpenAI 官方个人与团队全部 7 档订阅套餐（Go / Plus / Business Standard / Pro 100 / Business Premium / Pro 200 / Pro 500），在同一标尺上与平台成本倍率及计费倍率客观横评。"
                :how="[
                  '浅色细条代表「24h 满刷理论最低倍率」（假设不眠不休 100% 刷满窗口的极限下限）；',
                  '实心主柱代表在当前所选单人月度研发用量下的「实际订阅等效倍率」（月费 ÷ 单号可交付的有效官方原价）；',
                  '绿色竖向基准线为本平台实测成本倍率，蓝线为平台每 $1 官方原价的计费金额占官方人民币等价的比例；',
                  '右上角可切换轻度 ($150/月) / 常规 ($360/月) / 重度 ($900/月) / 极重度 ($2,400/月) / 24h 满刷极限。',
                ]"
              />
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <div class="inv-segmented" role="tablist" aria-label="单人月度工作量强度">
                <button
                  v-for="wp in WORKLOAD_PROFILES"
                  :key="wp.key"
                  type="button"
                  class="inv-segmented-btn !py-0.5 !px-2 !text-[11px]"
                  :class="{ 'inv-segmented-btn--active': workloadKey === wp.key }"
                  :title="wp.desc"
                  @click="workloadKey = wp.key"
                >
                  {{ wp.label }}
                </button>
              </div>
              <ChartFullscreenButton />
            </div>
          </div>

          <!-- 显式图例条 -->
          <div class="inv-mini-readout justify-between">
            <span class="text-[11.5px]" style="color: var(--inv-muted)">
              当前对标强度：<strong style="color: var(--inv-ink)">{{ activeWorkloadOption.desc }}</strong>
            </span>
            <div class="flex flex-wrap items-center gap-3 text-[11px]" style="color: var(--inv-muted)">
              <span class="inline-flex items-center gap-1">
                <span class="inline-block h-2.5 w-2.5 rounded-xs" style="background: var(--inv-accent)"></span>
                <span>实际订阅等效倍率</span>
              </span>
              <span class="inline-flex items-center gap-1">
                <span class="inline-block h-2.5 w-2.5 rounded-xs" style="background: var(--inv-faint); opacity: 0.35"></span>
                <span>24h 理论满载下限</span>
              </span>
              <span class="inline-flex items-center gap-1">
                <span class="inline-block h-3 w-0.5" style="background: var(--inv-emerald)"></span>
                <span>平台成本 ({{ activePlatformRatio.toFixed(3) }}x)</span>
              </span>
              <span class="inline-flex items-center gap-1">
                <span class="inline-block h-3 w-0.5" style="background: var(--inv-accent-bright)"></span>
                <span>平台计费等效 ({{ billedBenchmarkRatio.toFixed(3) }}x)</span>
              </span>
            </div>
          </div>

          <!-- 7 档官方 Coding Plan 可视化对比条形表 -->
          <div class="flex flex-col gap-2.5 mt-1 flex-1 justify-around">
            <div
              v-for="row in evaluatedPlans"
              :key="row.spec.key"
              class="flex flex-col gap-1 py-1 px-2.5 rounded-lg"
              style="background: var(--inv-surface-subtle); border: 1px solid var(--inv-border)"
            >
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div class="inline-flex flex-wrap items-center gap-1.5 min-w-0">
                  <strong style="color: var(--inv-ink)">{{ row.spec.name }}</strong>
                  <span
                    class="px-1.5 py-0.2 rounded text-[10px] font-mono"
                    style="background: var(--inv-stage-bg); border: 1px solid var(--inv-border); color: var(--inv-muted)"
                  >
                    {{ row.spec.billingNote }}
                  </span>
                  <span class="text-[10.5px]" style="color: var(--inv-faint)">
                    {{ row.spec.has5hCap ? `含 5h 限额 ($${row.spec.cap5hUsd})` : '无 5h 限流' }} · 周上限 ${{
                      row.spec.cap7dUsd.toFixed(0)
                    }}
                  </span>
                </div>

                <div class="inline-flex items-center gap-2.5 tabular-nums font-mono shrink-0">
                  <span class="text-[10.5px]" style="color: var(--inv-faint)">
                    满载 {{ row.theoreticalMinRate.toFixed(3) }}x
                  </span>
                  <strong
                    class="text-xs"
                    :style="{
                      color:
                        row.fitTone === 'rose'
                          ? 'var(--inv-rose)'
                          : row.effectiveRate <= billedBenchmarkRatio
                            ? 'var(--inv-ink)'
                            : 'var(--inv-amber)',
                    }"
                  >
                    实效 {{ row.effectiveRate.toFixed(3) }}x (¥{{ row.effectiveUnitCnyPerUsd.toFixed(2) }}/$1)
                  </strong>
                  <span
                    class="px-1.5 py-0.5 rounded text-[10px] font-sans font-medium"
                    :style="badgeToneStyle(row.fitTone)"
                  >
                    {{ row.fitLabel }}
                  </span>
                </div>
              </div>

              <!-- 横向倍率比例尺（0 .. maxPlanAxisRate，最高封顶显示到 1.00x 官方原价基准） -->
              <div
                class="relative h-2.5 w-full rounded-full overflow-hidden"
                style="background: var(--inv-stage-bg)"
                :title="row.spec.capabilityNote"
              >
                <!-- 实际订阅等效倍率柱 -->
                <div
                  class="absolute inset-y-0 left-0 rounded-full transition-all duration-200"
                  :style="{
                    width: `${Math.min(100, Math.max(1.5, (row.effectiveRate / planBarAxisMax) * 100))}%`,
                    background:
                      row.fitTone === 'rose'
                        ? 'var(--inv-rose)'
                        : row.effectiveRate <= billedBenchmarkRatio
                          ? 'var(--inv-accent)'
                          : 'var(--inv-amber)',
                    opacity: 0.78,
                  }"
                ></div>

                <!-- 24h 理论满载最低倍率标记 -->
                <div
                  class="absolute inset-y-0 left-0 rounded-full"
                  :style="{
                    width: `${Math.min(100, Math.max(1, (row.theoreticalMinRate / planBarAxisMax) * 100))}%`,
                    background: 'var(--inv-ink)',
                    opacity: 0.25,
                  }"
                ></div>

                <!-- 平台成本倍率竖向参考线 -->
                <div
                  class="absolute top-0 bottom-0 w-0.5 z-10"
                  :style="{
                    left: `${Math.min(99, (activePlatformRatio / planBarAxisMax) * 100)}%`,
                    background: 'var(--inv-emerald)',
                  }"
                  :title="`平台成本倍率 ${activePlatformRatio.toFixed(3)}x`"
                ></div>

                <!-- 平台计费相对官方直购的等效比例 -->
                <div
                  class="absolute top-0 bottom-0 w-0.5 z-10"
                  :style="{
                    left: `${Math.min(99, (billedBenchmarkRatio / planBarAxisMax) * 100)}%`,
                    background: 'var(--inv-accent-bright)',
                  }"
                  :title="`平台计费等效 ${billedBenchmarkRatio.toFixed(3)}x`"
                ></div>
              </div>
            </div>
          </div>
        </div>

        <!-- 右 5 列：单位成本 ($1 官方原价) 真实账单拆解与各方单价对比 -->
        <div class="inv-bento-card lg:col-span-5 justify-between" data-chart-card>
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>单位成本（每 $1 官方原价）真实账单拆解与比价</span>
              <ChartHelpPopover
                title="每 $1 官方原价的真实台账成本拆解与各方单价对比"
                what="上半部分直接拿采购成本台账中的 4 类真实账单除以累计产出的官方原价 ($)，直观看到每 $1 产出在各类资源上实际花了几分钱；下半部分以 OpenAI 官方按量 API (1.000x) 为 100% 满格标尺，对比各方每 $1 官方原价的人民币花费。"
                :how="[
                  '① 账单直算：各类别当期摊销（或采购总支出）÷ 累计官方原价 ($)，四项相加严格等于顶部「单位成本」；',
                  '② 单价对比随左侧「单人月度工作量强度」及右上角「按摊销成本 / 按采购总支出」实时联动重算。',
                ]"
                align="right"
              />
            </div>
            <ChartFullscreenButton />
          </div>

          <!-- 第一层：100% 宽度放大拆解平台自身的单位成本构成 -->
          <div class="flex flex-col gap-2.5">
            <div class="flex flex-wrap items-baseline justify-between gap-1 text-xs">
              <strong style="color: var(--inv-ink)">
                ① 你的「¥{{ activeUnitCny.toFixed(3) }} / $1」花在哪了？
              </strong>
              <span class="font-mono text-[11px]" style="color: var(--inv-muted)">
                {{ accountingMode === 'accrued' ? '当期总摊销' : '采购总支出' }}
                {{ formatCny(activeTotalCostCny, 2) }} ÷ {{ formatUsd(report.totalOfficialUsd, 0) }}
              </span>
            </div>

            <!-- 100% 分段比例条 -->
            <div class="flex h-5 w-full overflow-hidden rounded-md gap-0.5" style="background: var(--inv-surface-subtle)">
              <div
                v-for="seg in ledgerUnitBreakdown"
                :key="seg.key"
                class="h-full flex items-center justify-center text-[10px] font-mono font-semibold text-white whitespace-nowrap overflow-hidden px-1 transition-all duration-300"
                :style="{
                  width: `${Math.max(2, seg.sharePct)}%`,
                  background: seg.color,
                }"
                :title="`${seg.title}: ¥${seg.unitCny.toFixed(3)}/$1 (${seg.sharePct.toFixed(1)}%)`"
              >
                <span v-if="seg.sharePct >= 11">{{ seg.shortLabel }} {{ Math.round(seg.sharePct) }}%</span>
              </div>
            </div>

            <!-- 2×2 真实账单公式卡 -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div
                v-for="seg in ledgerUnitBreakdown"
                :key="`card-${seg.key}`"
                class="px-2.5 py-2 rounded-lg flex flex-col gap-0.5"
                style="background: var(--inv-surface-subtle); border: 1px solid var(--inv-border)"
              >
                <div class="flex items-center justify-between gap-1 text-xs tabular-nums">
                  <span class="inline-flex items-center gap-1.5 font-semibold truncate" style="color: var(--inv-ink)">
                    <span class="inline-block h-2.5 w-2.5 rounded-xs shrink-0" :style="{ background: seg.color }"></span>
                    <span class="truncate">{{ seg.title }}</span>
                  </span>
                  <strong class="font-mono shrink-0" style="color: var(--inv-ink)">
                    ¥{{ seg.unitCny.toFixed(3) }}
                    <span class="text-[10.5px] font-normal" style="color: var(--inv-muted)">
                      ({{ seg.sharePct.toFixed(0) }}%)
                    </span>
                  </strong>
                </div>
                <div class="text-[10.5px] font-mono truncate" style="color: var(--inv-faint)">
                  {{ formatCny(seg.costCny, 1) }} ÷ {{ formatUsd(report.totalOfficialUsd, 0) }} = ¥{{
                    seg.unitCny.toFixed(3)
                  }}/$1
                </div>
              </div>
            </div>
          </div>

          <!-- 分割线 -->
          <div class="my-3 border-t" style="border-color: var(--inv-hairline)"></div>

          <!-- 第二层：同样用 $1 官方原价，各方人民币单价对比（解决矮柱被压扁问题） -->
          <div class="flex flex-col gap-2">
            <div class="flex flex-wrap items-baseline justify-between gap-1 text-xs">
              <strong style="color: var(--inv-ink)">
                ② 同样用「$1 官方原价」的量，各方要花多少人民币？
              </strong>
              <span class="text-[11px]" style="color: var(--inv-faint)">
                以官方按量 ¥{{ report.fxCnyPerUsd.toFixed(2) }}/$1 为 100% 满格
              </span>
            </div>

            <div class="flex flex-col gap-2">
              <div
                v-for="cmp in unitPriceComparisons"
                :key="cmp.key"
                class="grid grid-cols-12 items-center gap-2 text-xs tabular-nums"
              >
                <div
                  class="col-span-5 truncate font-medium"
                  :style="{ color: cmp.highlight ? 'var(--inv-emerald)' : 'var(--inv-ink-secondary)' }"
                  :title="cmp.label"
                >
                  {{ cmp.label }}
                </div>
                <div class="col-span-4">
                  <div
                    class="h-3 w-full rounded-full overflow-hidden"
                    style="background: var(--inv-surface-subtle); border: 1px solid var(--inv-border)"
                  >
                    <div
                      class="h-full rounded-full transition-all duration-300"
                      :style="{
                        width: `${cmp.barWidthPct}%`,
                        background: cmp.color,
                        opacity: cmp.opacity,
                      }"
                    ></div>
                  </div>
                </div>
                <div
                  class="col-span-3 text-right font-mono font-semibold"
                  :style="{ color: cmp.highlight ? 'var(--inv-emerald)' : cmp.accentText || 'var(--inv-ink)' }"
                >
                  ¥{{ cmp.cnyPerUsd.toFixed(cmp.cnyPerUsd >= 0.5 ? 2 : 3) }}/$1
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 第四排（8 + 4）：左「采购成本台账」 + 右「各采购批次成本效率对比」 -->
      <section class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div class="inv-bento-card lg:col-span-8" data-chart-card>
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>采购成本台账（共 {{ report.rows.length }} 项 · 采购总支出 {{ formatCny(report.totalCashCny) }}）</span>
              <ChartHelpPopover
                title="采购成本台账说明"
                what="逐笔记录账号批次、静态住宅代理 IP、服务器与域名的采购总支出与当期摊销成本，并关联线上对应账号已产出的官方原价。"
                :how="[
                  '「单位成本 (¥/$1)」= 批次采购支出 ÷ 该批次账号累计已产出的官方原价 ($)；',
                  '「批次成本倍率」= 单位成本 ÷ 汇率基准，直接与官方 API 原价 (1.000x) 和官方 Coding Plan 订阅等效倍率横向对比。',
                ]"
              />
            </div>

            <div class="flex items-center gap-2.5">
              <button
                v-if="canShowLegacyImport"
                type="button"
                class="text-xs transition-opacity hover:opacity-80"
                style="color: var(--inv-accent)"
                :disabled="legacyImporting"
                @click="handleImportLegacyLedger"
              >
                {{ legacyImporting ? '导入中...' : `导入本机旧台账 (${legacyLedger?.items.length})` }}
              </button>
              <button
                type="button"
                class="text-xs transition-opacity hover:opacity-80"
                style="color: var(--inv-muted)"
                :disabled="costLedgerState.loading"
                @click="refreshLedger"
              >
                {{ costLedgerState.loading ? '刷新中...' : '刷新台账' }}
              </button>
              <ChartFullscreenButton />
            </div>
          </div>

          <div class="inv-table-wrap">
            <table class="inv-table inv-table--compact">
              <thead>
                <tr>
                  <th>采购项目</th>
                  <th>采购总支出</th>
                  <th>采购单价</th>
                  <th>当期摊销</th>
                  <th>账号状态</th>
                  <th>已产出官方原价</th>
                  <th>单位成本</th>
                  <th class="text-right">批次成本倍率 / 操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in report.rows" :key="row.item.id">
                  <td>
                    <span class="font-medium">{{ composeCostLedgerItemName(row.item) }}</span>
                    <span v-if="row.item.detail" class="text-xs ml-1.5" style="color: var(--inv-faint)">
                      ({{ row.item.detail }})
                    </span>
                    <div
                      v-if="row.item.purchasedAt"
                      class="text-[11px] mt-0.5"
                      style="color: var(--inv-faint)"
                    >
                      采购/续费 {{ formatLedgerDate(row.item.purchasedAt) }}
                    </div>
                  </td>
                  <td class="font-mono font-medium">{{ formatCny(row.item.amountCny) }}</td>
                  <td class="font-mono text-xs" style="color: var(--inv-muted)">
                    {{ formatUnitPriceCny(getLedgerItemUnitPriceCny(row.item)) }}
                  </td>
                  <td class="font-mono text-xs" style="color: var(--inv-muted)">
                    {{ formatCny(row.accruedCny) }}
                  </td>
                  <td>
                    <template v-if="row.matchedTotal > 0">
                      <span class="inline-flex items-center gap-1 text-xs">
                        <span
                          class="inv-dot"
                          :class="row.errorCount > 0 ? 'inv-dot--amber' : 'inv-dot--emerald'"
                        ></span>
                        <span>{{ Math.max(0, row.aliveCount - row.cooldownCount) }} 正常</span>
                        <span v-if="row.cooldownCount > 0" style="color: var(--inv-amber)">
                          / {{ row.cooldownCount }} 冷却
                        </span>
                        <span v-if="row.errorCount > 0" style="color: var(--inv-rose)">
                          / {{ row.errorCount }} 失效
                        </span>
                      </span>
                    </template>
                    <span v-else class="text-xs" style="color: var(--inv-faint)">
                      {{
                        row.item.category === 'account'
                          ? '未绑定账号'
                          : row.item.cycleDays >= 360
                            ? '按年摊销基建'
                            : '按月摊销基建'
                      }}
                    </span>
                  </td>
                  <td class="font-mono">
                    <span v-if="row.estimatedProducedUsd > 0">
                      {{ formatUsd(row.estimatedProducedUsd) }}
                    </span>
                    <span v-else class="font-sans text-xs" style="color: var(--inv-faint)">
                      {{
                        row.item.category === 'account'
                          ? row.matchedTotal > 0
                            ? '无当期产出'
                            : '未绑定账号'
                          : '公共基础设施'
                      }}
                    </span>
                  </td>
                  <td>
                    <span
                      v-if="row.unitCashCnyPerUsd !== null"
                      class="font-mono font-semibold"
                      style="color: var(--inv-ink)"
                    >
                      ¥{{ row.unitCashCnyPerUsd.toFixed(3) }}/$1
                    </span>
                    <span v-else style="color: var(--inv-faint)">—</span>
                  </td>
                  <td class="text-right">
                    <span
                      v-if="row.unitCashCnyPerUsd !== null"
                      class="font-mono font-semibold mr-2.5"
                      style="color: var(--inv-emerald)"
                    >
                      {{ (row.unitCashCnyPerUsd / report.fxCnyPerUsd).toFixed(3) }}x
                    </span>
                    <button
                      type="button"
                      class="text-xs hover:underline mr-2.5"
                      style="color: var(--inv-muted)"
                      @click="openEditModal(row.item)"
                    >
                      编辑
                    </button>
                    <button
                      type="button"
                      class="text-xs hover:underline"
                      style="color: var(--inv-faint)"
                      @click="removeItem(row.item.id)"
                    >
                      删除
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div
            class="mt-auto pt-3 border-t flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums"
            style="border-color: var(--inv-hairline); color: var(--inv-muted)"
          >
            <span>
              账号采购合计 <strong style="color: var(--inv-ink)">{{ formatCny(report.accountCashCny) }}</strong>
              · 代理与服务器合计 <strong style="color: var(--inv-ink)">{{ formatCny(report.infraCashCny) }}</strong>
            </span>
            <span>当期摊销合计 {{ formatCny(report.accruedCostCny) }} · 汇率 1 USD = {{ report.fxCnyPerUsd }} CNY</span>
          </div>
        </div>

        <!-- 右 4 列：各账号采购批次成本效率对比 -->
        <div class="inv-bento-card lg:col-span-4" data-chart-card>
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>各账号批次单位成本与存活率</span>
              <ChartHelpPopover
                title="账号采购批次成本效率对比"
                what="对比不同渠道账号采购批次的单号采购成本、当前有效存活率（未发生 401 凭证失效的比例）、单号累计产出的官方原价与批次单位成本。"
                :how="[
                  '用于评估后续补充账号时哪类采购批次综合成本最低、稳定性最高；',
                  'Pro 100 批次无 5 小时限流窗口，适合作为高并发流量峰值缓冲底座。',
                ]"
                align="right"
              />
            </div>
            <ChartFullscreenButton />
          </div>

          <div class="flex flex-col gap-2.5 flex-1 justify-around">
            <div
              v-for="cohort in cohortFrontier"
              :key="cohort.id"
              class="p-3 rounded-xl flex flex-col gap-1.5"
              style="background: var(--inv-surface-subtle); border: 1px solid var(--inv-border)"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-semibold" style="color: var(--inv-ink)">
                  {{ cohort.name }}
                </span>
                <span class="font-mono text-xs font-semibold" style="color: var(--inv-emerald)">
                  <template v-if="cohort.realizedUnitCostCnyPerUsd !== null">
                    ¥{{ cohort.realizedUnitCostCnyPerUsd.toFixed(3) }}/$1 ({{
                      (cohort.realizedUnitCostCnyPerUsd / report.fxCnyPerUsd).toFixed(3)
                    }}x)
                  </template>
                  <template v-else>—</template>
                </span>
              </div>

              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs tabular-nums">
                <div>
                  <span class="text-[10.5px] mr-1" style="color: var(--inv-faint)">采购单价</span>
                  <span class="font-mono font-medium">¥{{ cohort.unitAcquisitionCny }}</span>
                </div>
                <div>
                  <span class="text-[10.5px] mr-1" style="color: var(--inv-faint)">绑定账号</span>
                  <span class="font-mono font-medium">{{ cohort.boundCount }}/{{ cohort.quantity }}</span>
                </div>
                <div>
                  <span class="text-[10.5px] mr-1" style="color: var(--inv-faint)">存活率</span>
                  <span
                    class="font-mono font-medium"
                    :style="{
                      color:
                        cohort.survivalRatePct === null
                          ? 'var(--inv-faint)'
                          : cohort.survivalRatePct >= 95
                            ? 'var(--inv-emerald)'
                            : 'var(--inv-amber)',
                    }"
                  >
                    {{ cohort.survivalRatePct === null ? '—' : `${cohort.survivalRatePct}%` }}
                  </span>
                </div>
                <div>
                  <span class="text-[10.5px] mr-1" style="color: var(--inv-faint)">单号产出</span>
                  <span class="font-mono font-medium">
                    {{ cohort.producedUsdPerAccount === null ? '—' : `$${cohort.producedUsdPerAccount}` }}
                  </span>
                </div>
              </div>

              <div class="text-[11px]" style="color: var(--inv-muted)">
                {{ cohort.roleTag }}
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 录入新采购项弹窗：Teleport 到 body，保证高于放大状态的台账卡片(z-120) -->
      <Teleport to="body">
        <div
          v-if="showAddModal"
          class="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
          @click.self="showAddModal = false"
        >
        <form
          class="w-full max-w-lg rounded-2xl p-6 flex flex-col gap-4"
          style="
            background: var(--inv-stage-bg);
            border: 1px solid var(--inv-border-strong);
            box-shadow: var(--inv-stage-shadow);
          "
          @submit.prevent="submitNewItem"
        >
          <div class="flex items-center justify-between">
            <h3 class="text-base font-semibold">{{ editingItem ? '编辑采购成本项' : '录入新采购成本项' }}</h3>
            <button
              type="button"
              class="text-sm"
              style="color: var(--inv-muted)"
              @click="showAddModal = false"
            >
              ✕
            </button>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <label class="flex flex-col gap-1 text-xs">
              <span style="color: var(--inv-muted)">成本类别</span>
              <Select v-model="draft.category" :options="categoryOptions" aria-label="成本类别" />
            </label>

            <label class="flex flex-col gap-1 text-xs">
              <span style="color: var(--inv-muted)">采购总支出 (¥)</span>
              <input
                v-model.number="draft.amountCny"
                type="number"
                step="0.01"
                min="0.01"
                required
                class="input py-2 text-sm"
              />
              <span class="text-[11px]" style="color: var(--inv-faint)">
                {{
                  draftUnitPrice > 0
                    ? `自动计算单价 ${formatUnitPriceCny(draftUnitPrice)} / 个`
                    : '填写数量和总支出后自动计算单价'
                }}
              </span>
            </label>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <label class="flex flex-col gap-1 text-xs">
              <span style="color: var(--inv-muted)">摊销周期 (天)</span>
              <input
                v-model.number="draft.cycleDays"
                type="number"
                min="1"
                required
                class="input py-2 text-sm"
              />
            </label>

            <label class="flex flex-col gap-1 text-xs">
              <span style="color: var(--inv-muted)">采购数量</span>
              <input
                v-model.number="draft.quantity"
                type="number"
                min="1"
                step="1"
                required
                class="input py-2 text-sm"
              />
            </label>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <label class="flex flex-col gap-1 text-xs">
              <span style="color: var(--inv-muted)">采购/续费日期</span>
              <input
                v-model="draft.purchasedAt"
                type="date"
                required
                class="input py-2 text-sm"
              />
            </label>

            <label class="flex flex-col gap-1 text-xs">
              <span style="color: var(--inv-muted)">明细备注</span>
              <input
                v-model.trim="draft.detail"
                type="text"
                placeholder="例如：单价 ¥10.1"
                class="input py-2 text-sm"
              />
            </label>
          </div>

          <div v-if="draft.category === 'account'" class="flex flex-col gap-3">
            <label class="flex flex-col gap-1 text-xs">
              <span style="color: var(--inv-muted)">绑定账号 ID（可选，逗号分隔）</span>
              <input
                v-model.trim="draft.accountIdsText"
                type="text"
                placeholder="例如：101, 103, 108；留空时使用下面的连续区间"
                class="input py-2 text-sm"
              />
              <span class="text-[11px]" style="color: var(--inv-faint)">
                支持非连续账号；绑定数量必须与采购数量一致
              </span>
            </label>

            <div class="grid grid-cols-3 gap-3">
              <label class="flex flex-col gap-1 text-xs">
                <span style="color: var(--inv-muted)">账号规格</span>
                <Select v-model="draft.planType" :options="planOptions" aria-label="账号规格" />
              </label>
              <label class="flex flex-col gap-1 text-xs">
                <span style="color: var(--inv-muted)">起始账号 ID</span>
                <input v-model.number="draft.accountIdStart" type="number" min="1" class="input py-2 text-sm" />
              </label>
              <label class="flex flex-col gap-1 text-xs">
                <span style="color: var(--inv-muted)">结束账号 ID</span>
                <input v-model.number="draft.accountIdEnd" type="number" min="1" class="input py-2 text-sm" />
              </label>
            </div>
          </div>

          <div v-if="formError" class="text-xs" style="color: var(--inv-rose)">
            {{ formError }}
          </div>

          <div class="flex items-center justify-between gap-2.5 pt-2">
            <span class="text-xs" style="color: var(--inv-faint)">
              自动命名：{{ draftDisplayName }}
            </span>
            <div class="flex gap-2.5">
              <button type="button" class="inv-btn-ghost" @click="showAddModal = false">
                取消
              </button>
              <button type="submit" class="inv-btn-primary" :disabled="submitting">
                {{ submitting ? '保存中...' : editingItem ? '保存修改' : '保存至台账' }}
              </button>
            </div>
          </div>
        </form>
        </div>
      </Teleport>
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
import Select from '@/components/common/Select.vue'
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import ChartHelpPopover from '@/custom/shared/ChartHelpPopover.vue'
import ChartFullscreenButton from '@/custom/shared/ChartFullscreenButton.vue'
import CostTrendChartCard from '@/custom/shared/CostTrendChartCard.vue'
import { adminAPI } from '@/api/admin'
import { useAuthStore } from '@/stores/auth'
import type { AccountListItem, AccountUsageInfo, DashboardStats, TrendDataPoint } from '@/types'
import {
  WORKLOAD_PROFILES,
  evaluateOfficialCodingPlans,
  type WorkloadProfileKey,
} from '@/custom/shared/codingPlanBenchmarks'
import {
  DEFAULT_SELL_MULTIPLIER,
  composeCostLedgerItemName,
  evaluateLedgerWithTelemetry,
  getLedgerItemUnitPriceCny,
  normalizeCostLedgerBaseName,
  readLegacyCostLedgerFromStorage,
  type CostAccountingMode,
  type CostLedgerItem,
  type CostLedgerStoreData,
  type LedgerCategory,
} from '@/custom/shared/costEngine'
import {
  costLedgerState,
  createLedgerItem,
  deleteLedgerItem,
  ensureCostLedgerLoaded,
  getCostLedgerErrorMessage,
  importLegacyLedger,
  refreshCostLedger,
  updateLedgerItem,
} from '@/custom/shared/costLedgerStore'
import { buildCohortEfficiencyFrontier } from '@/custom/shared/costEconomics'
import { formatCny, formatUsd } from '@/custom/shared/formatters'

const authStore = useAuthStore()
const router = useRouter()
const isAdmin = computed(() => authStore.isAdmin)

const accountingMode = ref<CostAccountingMode>('accrued')
const workloadKey = ref<WorkloadProfileKey>('standard')
const showAddModal = ref(false)
const submitting = ref(false)
const formError = ref('')
const legacyLedger = ref<CostLedgerStoreData | null>(null)
const legacyImporting = ref(false)
const editingItem = ref<CostLedgerItem | null>(null)

const ledgerStore = computed(() => costLedgerState.data)
const stats = ref<(DashboardStats & { uptime?: number }) | null>(null)
const accounts = ref<AccountListItem[]>([])
const usageMap = ref<Record<string, AccountUsageInfo>>({})
const telemetryLoading = ref(true)
const telemetryError = ref('')
const costTrendDays = ref<14 | 30>(14)
const costTrendPoints = ref<TrendDataPoint[]>([])
const costTrendLoading = ref(false)
const costTrendError = ref('')

const categoryOptions = [
  { value: 'account', label: '账号' },
  { value: 'proxy', label: '静态住宅代理 IP' },
  { value: 'server', label: '服务器' },
  { value: 'domain', label: '域名' },
  { value: 'other', label: '其他基础设施' },
]
const planOptions = [
  { value: 'plus', label: 'Plus ($20 档)' },
  { value: 'prolite', label: 'Pro 100 ($100 档)' },
]

const draft = reactive<{
  category: LedgerCategory
  detail: string
  amountCny: number
  quantity: number
  cycleDays: number
  purchasedAt: string
  planType: 'plus' | 'prolite'
  accountIdsText: string
  accountIdStart: number | null
  accountIdEnd: number | null
}>({
  category: 'account',
  detail: '',
  amountCny: 101,
  quantity: 10,
  cycleDays: 30,
  purchasedAt: formatDateInput(new Date()),
  planType: 'plus',
  accountIdsText: '',
  accountIdStart: null,
  accountIdEnd: null,
})

const draftUnitPrice = computed(() => {
  const quantity = Number(draft.quantity)
  return draft.amountCny > 0 && Number.isFinite(quantity) && quantity > 0
    ? draft.amountCny / quantity
    : 0
})

const LEDGER_CATEGORY_LABELS: Record<LedgerCategory, string> = {
  account: '账号',
  proxy: '静态住宅代理 IP',
  server: '服务器',
  domain: '域名',
  other: '其他基础设施',
}

const LEDGER_PLAN_LABELS: Record<'plus' | 'prolite', string> = {
  plus: 'Plus',
  prolite: 'Pro 100',
}

const draftBaseName = computed(() => {
  const editing = editingItem.value
  if (
    editing &&
    editing.category === draft.category &&
    (draft.category !== 'account' ||
      (editing.planType || 'plus') === draft.planType)
  ) {
    return normalizeCostLedgerBaseName(editing.name)
  }
  return draft.category === 'account'
    ? LEDGER_PLAN_LABELS[draft.planType] || draft.planType
    : LEDGER_CATEGORY_LABELS[draft.category] || draft.category
})

const draftDisplayName = computed(() => {
  const quantity = Math.max(0, Math.floor(Number(draft.quantity) || 0))
  return `${draftBaseName.value} × ${quantity}`
})

const canShowLegacyImport = computed(
  () =>
    Boolean(legacyLedger.value?.items.length) &&
    costLedgerState.loaded &&
    !costLedgerState.loading &&
    costLedgerState.data.items.length === 0,
)

const report = computed(() =>
  evaluateLedgerWithTelemetry(ledgerStore.value, {
    totalOfficialUsd: stats.value?.total_cost ?? 0,
    totalBilledCny: stats.value?.total_actual_cost ?? 0,
    uptimeSeconds: stats.value?.uptime,
    accounts: accounts.value,
    usageMap: usageMap.value,
  }),
)

const activeTotalCostCny = computed(() =>
  accountingMode.value === 'accrued' ? report.value.accruedCostCny : report.value.totalCashCny,
)

const activeUnitCny = computed(() =>
  accountingMode.value === 'accrued' ? report.value.accruedUnitCnyPerUsd : report.value.cashUnitCnyPerUsd,
)

const activePlatformRatio = computed(() =>
  accountingMode.value === 'accrued'
    ? report.value.accruedEffectiveMultiplier
    : report.value.cashEffectiveMultiplier,
)

const dailyAmortizedRunRateCny = computed(() =>
  ledgerStore.value.items.reduce(
    (sum, item) => sum + item.amountCny / Math.max(1, item.cycleDays || 30),
    0,
  ),
)

const activeWorkloadOption = computed(
  () => WORKLOAD_PROFILES.find((w) => w.key === workloadKey.value) || WORKLOAD_PROFILES[1],
)

const evaluatedPlans = computed(() =>
  evaluateOfficialCodingPlans({
    monthlyWorkloadUsd: activeWorkloadOption.value.monthlyOfficialUsd,
    fxCnyPerUsd: report.value.fxCnyPerUsd,
  }),
)

const bestViablePlan = computed(() => {
  const viable = evaluatedPlans.value.filter((p) => p.spec.key !== 'go' && !p.isQuotaCapped)
  const pool = viable.length > 0 ? viable : evaluatedPlans.value.filter((p) => p.spec.key !== 'go')
  return [...pool].sort((a, b) => a.effectiveRate - b.effectiveRate)[0] || evaluatedPlans.value[1]
})

// 对比官方直购时统一币种；不改变人民币计费金额。
const billedUnitCny = computed(() => report.value.totalOfficialUsd > 0
  ? report.value.totalBilledCny / report.value.totalOfficialUsd
  : DEFAULT_SELL_MULTIPLIER)
const billedBenchmarkRatio = computed(() => billedUnitCny.value / report.value.fxCnyPerUsd)

const planBarAxisMax = computed(() => {
  const maxEff = Math.max(
    0.35,
    ...evaluatedPlans.value.map((p) => Math.min(1.0, p.effectiveRate)),
  )
  return Math.min(1.0, Number((maxEff * 1.12).toFixed(2)))
})

function badgeToneStyle(tone: 'emerald' | 'amber' | 'rose' | 'indigo') {
  if (tone === 'emerald') {
    return 'background: var(--inv-emerald-soft); color: var(--inv-emerald); border: 1px solid var(--inv-emerald-border)'
  }
  if (tone === 'amber') {
    return 'background: var(--inv-amber-soft); color: var(--inv-amber); border: 1px solid var(--inv-amber-border)'
  }
  if (tone === 'rose') {
    return 'background: var(--inv-rose-soft); color: var(--inv-rose); border: 1px solid var(--inv-rose-border)'
  }
  return 'background: var(--inv-accent-soft); color: var(--inv-accent); border: 1px solid var(--inv-accent-border)'
}

/** 右侧第一层：直接按真实台账 4 大开销类别拆解每 $1 官方原价的单位成本（零模型虚词） */
const ledgerUnitBreakdown = computed(() => {
  const isAccrued = accountingMode.value === 'accrued'
  const suffix = isAccrued ? '摊销' : '支出'
  const totalOffUsd = Math.max(1, report.value.totalOfficialUsd)

  let proCost = 0
  let proQty = 0
  let plusCost = 0
  let plusQty = 0
  let proxyCost = 0
  let proxyQty = 0
  let infraCost = 0

  for (const r of report.value.rows) {
    const val = isAccrued ? r.accruedCny : r.item.amountCny
    const qty = Math.max(0, r.item.quantity || 0)
    if (r.item.category === 'account' && r.item.planType === 'prolite') {
      proCost += val
      proQty += qty
    } else if (r.item.category === 'account') {
      plusCost += val
      plusQty += qty
    } else if (r.item.category === 'proxy') {
      proxyCost += val
      proxyQty += qty
    } else {
      infraCost += val
    }
  }

  const rawGroups = [
    {
      key: 'pro_account',
      title: proQty > 0 ? `${proQty} 个 Pro 100 号${suffix}` : `Pro 100 号${suffix}`,
      shortLabel: 'Pro 100 号',
      costCny: proCost,
      color: '#2563eb',
    },
    {
      key: 'plus_account',
      title: plusQty > 0 ? `${plusQty} 个 Plus 号${suffix}` : `Plus 号${suffix}`,
      shortLabel: 'Plus 号',
      costCny: plusCost,
      color: '#0ea5e9',
    },
    {
      key: 'proxy_ip',
      title: proxyQty > 0 ? `${proxyQty} 个静态住宅 IP` : '静态住宅代理 IP',
      shortLabel: '代理 IP',
      costCny: proxyCost,
      color: '#d97706',
    },
    {
      key: 'server_domain',
      title: '服务器与域名',
      shortLabel: '主机域名',
      costCny: infraCost,
      color: '#64748b',
    },
  ].filter((g) => g.costCny > 0)

  const sumCost = Math.max(0.01, rawGroups.reduce((s, g) => s + g.costCny, 0))
  return rawGroups.map((g) => ({
    ...g,
    unitCny: g.costCny / totalOffUsd,
    sharePct: (g.costCny / sumCost) * 100,
  }))
})

/** 右侧第二层：交付每 $1 官方原价的各方人民币单价对比（以官方按量 1.000x 为 100% 满格） */
const unitPriceComparisons = computed(() => {
  const fx = report.value.fxCnyPerUsd
  const plusPlan = evaluatedPlans.value.find((p) => p.spec.key === 'plus') || evaluatedPlans.value[1]
  const pro100Plan =
    evaluatedPlans.value.find((p) => p.spec.key === 'pro_100') || evaluatedPlans.value[3]
  const billedCny = billedUnitCny.value
  const maxRefCny = Math.max(fx, pro100Plan.effectiveUnitCnyPerUsd, billedCny)

  const pct = (cny: number) => Math.min(100, Math.max(2.2, (cny / Math.max(0.1, maxRefCny)) * 100))

  return [
    {
      key: 'official_api',
      label: 'OpenAI 官方按量 (1.000x)',
      cnyPerUsd: fx,
      barWidthPct: pct(fx),
      color: '#64748b',
      opacity: 0.55,
      highlight: false,
      accentText: '',
    },
    {
      key: 'platform_billed',
      label: report.value.totalOfficialUsd > 0 ? '本平台平均计费' : '平台计费参考（默认倍率）',
      cnyPerUsd: billedCny,
      barWidthPct: pct(billedCny),
      color: 'var(--inv-accent)',
      opacity: 0.95,
      highlight: false,
      accentText: 'var(--inv-accent)',
    },
    {
      key: 'official_pro100',
      label: `官网直购 Pro 100 (${pro100Plan.effectiveRate.toFixed(3)}x)`,
      cnyPerUsd: pro100Plan.effectiveUnitCnyPerUsd,
      barWidthPct: pct(pro100Plan.effectiveUnitCnyPerUsd),
      color: '#d97706',
      opacity: 0.85,
      highlight: false,
      accentText: '',
    },
    {
      key: 'official_plus',
      label: `官网直购 Plus (${plusPlan.effectiveRate.toFixed(3)}x)`,
      cnyPerUsd: plusPlan.effectiveUnitCnyPerUsd,
      barWidthPct: pct(plusPlan.effectiveUnitCnyPerUsd),
      color: '#0ea5e9',
      opacity: 0.88,
      highlight: false,
      accentText: '',
    },
    {
      key: 'platform_cost',
      label: `本平台真实成本 (${activePlatformRatio.value.toFixed(3)}x)`,
      cnyPerUsd: activeUnitCny.value,
      barWidthPct: pct(activeUnitCny.value),
      color: 'var(--inv-emerald)',
      opacity: 1,
      highlight: true,
      accentText: '',
    },
  ]
})

const cohortFrontier = computed(() => buildCohortEfficiencyFrontier(report.value))

function formatDateInput(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`
}

function formatUnitPriceCny(value: number | null | undefined): string {
  if (!value || !Number.isFinite(value) || value <= 0) return '—'
  const rounded = Number(value.toFixed(4))
  return `¥${rounded.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  })}`
}

function formatLedgerDate(value?: string | null): string {
  if (!value) return ''
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return value.slice(0, 10)
  return formatDateInput(date)
}

function openAddModal() {
  editingItem.value = null
  draft.category = 'account'
  draft.detail = ''
  draft.amountCny = 101
  draft.quantity = 10
  draft.cycleDays = 30
  draft.purchasedAt = formatDateInput(new Date())
  draft.planType = 'plus'
  draft.accountIdsText = ''
  draft.accountIdStart = null
  draft.accountIdEnd = null
  formError.value = ''
  showAddModal.value = true
}

function openEditModal(item: CostLedgerItem) {
  editingItem.value = item
  draft.category = item.category
  draft.detail = item.detail || ''
  draft.amountCny = item.amountCny
  draft.quantity = item.quantity
  draft.cycleDays = item.cycleDays
  draft.purchasedAt = formatLedgerDate(item.purchasedAt) || formatDateInput(new Date())
  draft.planType = item.planType === 'prolite' ? 'prolite' : 'plus'
  const accountIds = Array.isArray(item.accountIds)
    ? [...item.accountIds].filter((id) => Number.isFinite(id) && id > 0).sort((a, b) => a - b)
    : []
  draft.accountIdsText = accountIds.join(', ')
  draft.accountIdStart = accountIds.length > 0 ? accountIds[0] : null
  draft.accountIdEnd = accountIds.length > 0 ? accountIds[accountIds.length - 1] : null
  formError.value = ''
  showAddModal.value = true
}

function parseAccountIds(value: string): number[] | null {
  const raw = value.trim()
  if (!raw) return []
  const parts = raw.replace(/[，、]/g, ',').split(/[\s,]+/).filter(Boolean)
  const ids = parts.map((part) => Number(part))
  if (ids.some((id) => !Number.isInteger(id) || id <= 0)) return null
  return [...new Set(ids)].sort((a, b) => a - b)
}

async function submitNewItem() {
  if (submitting.value) return
  const quantity = Math.floor(Number(draft.quantity))
  const cycleDays = Math.floor(Number(draft.cycleDays))
  if (!Number.isFinite(draft.amountCny) || draft.amountCny <= 0) {
    formError.value = '采购总支出必须大于 0'
    return
  }
  if (!Number.isFinite(quantity) || quantity <= 0) {
    formError.value = '采购数量必须大于 0'
    return
  }
  if (!Number.isFinite(cycleDays) || cycleDays <= 0) {
    formError.value = '摊销周期必须大于 0'
    return
  }
  const accountIdStart = draft.category === 'account' ? draft.accountIdStart : null
  const accountIdEnd = draft.category === 'account' ? draft.accountIdEnd : null
  const explicitAccountIds = draft.category === 'account' ? parseAccountIds(draft.accountIdsText) : []
  if (explicitAccountIds === null) {
    formError.value = '账号 ID 只能填写正整数，并用逗号或空格分隔'
    return
  }
  if (explicitAccountIds.length > 0 && explicitAccountIds.length !== quantity) {
    formError.value = `绑定账号数量（${explicitAccountIds.length}）与采购数量（${quantity}）不一致`
    return
  }
  if (
    explicitAccountIds.length === 0 &&
    draft.category === 'account' &&
    ((typeof accountIdStart === 'number' && typeof accountIdEnd !== 'number') ||
      (typeof accountIdStart !== 'number' && typeof accountIdEnd === 'number'))
  ) {
    formError.value = '起始账号 ID 和结束账号 ID 必须同时填写'
    return
  }
  if (
    explicitAccountIds.length === 0 &&
    draft.category === 'account' &&
    typeof accountIdStart === 'number' &&
    typeof accountIdEnd === 'number' &&
    accountIdEnd >= accountIdStart &&
    accountIdEnd - accountIdStart + 1 !== quantity
  ) {
    formError.value = `绑定账号数量（${accountIdEnd - accountIdStart + 1}）与采购数量（${quantity}）不一致`
    return
  }
  formError.value = ''
  submitting.value = true
  const accountBinding =
    explicitAccountIds.length > 0
      ? { account_ids: explicitAccountIds }
      : { account_id_start: accountIdStart, account_id_end: accountIdEnd }
  const payload = {
    category: draft.category,
    name: draftBaseName.value,
    detail: draft.detail.trim(),
    amount_cny: Number(draft.amountCny),
    quantity,
    cycle_days: cycleDays,
    purchased_at: draft.purchasedAt || null,
    plan_type: draft.category === 'account' ? draft.planType : null,
    ...accountBinding,
  }
  try {
    if (editingItem.value?.dbId) {
      await updateLedgerItem(editingItem.value.dbId, payload)
    } else {
      await createLedgerItem(payload)
    }
    showAddModal.value = false
    editingItem.value = null
  } catch (err) {
    formError.value = getCostLedgerErrorMessage(err, '保存采购项失败')
  } finally {
    submitting.value = false
  }
}

async function removeItem(id: string) {
  const target = costLedgerState.data.items.find((item) => item.id === id)
  if (!target?.dbId) return
  if (!window.confirm(`确认删除采购项「${composeCostLedgerItemName(target)}」？`)) return
  try {
    await deleteLedgerItem(target.dbId)
  } catch (err) {
    window.alert(getCostLedgerErrorMessage(err, '删除采购项失败'))
  }
}

async function refreshLedger() {
  try {
    await refreshCostLedger()
  } catch (err) {
    window.alert(getCostLedgerErrorMessage(err, '刷新台账失败'))
  }
}

async function handleImportLegacyLedger() {
  const source = legacyLedger.value
  if (!source || legacyImporting.value) return
  if (
    !window.confirm(
      `将本机旧台账 ${source.items.length} 项导入服务器，导入成功后清除本机缓存，是否继续？`,
    )
  ) {
    return
  }
  legacyImporting.value = true
  try {
    const result = await importLegacyLedger(source)
    legacyLedger.value = null
    window.alert(`已导入 ${result.imported} 项，跳过 ${result.skipped} 项`)
  } catch (err) {
    window.alert(getCostLedgerErrorMessage(err, '导入旧台账失败'))
  } finally {
    legacyImporting.value = false
  }
}

function exportLedgerCsv() {
  const header = [
    '采购项目',
    '类别',
    '采购日期',
    '采购数量',
    '采购总支出(CNY)',
    '采购单价(CNY)',
    '摊销周期(天)',
    '当期摊销成本(CNY)',
    '已产出官方原价(USD)',
    '单位成本(CNY/USD)',
    '批次成本倍率(x)',
  ]
  const lines = report.value.rows.map((r) => [
    `"${composeCostLedgerItemName(r.item).replace(/"/g, '""')}"`,
    r.item.category,
    formatLedgerDate(r.item.purchasedAt),
    String(r.item.quantity),
    r.item.amountCny.toFixed(2),
    getLedgerItemUnitPriceCny(r.item).toFixed(4),
    String(r.item.cycleDays),
    r.accruedCny.toFixed(2),
    r.estimatedProducedUsd.toFixed(2),
    r.unitCashCnyPerUsd !== null ? r.unitCashCnyPerUsd.toFixed(3) : '',
    r.unitCashCnyPerUsd !== null
      ? `${(r.unitCashCnyPerUsd / report.value.fxCnyPerUsd).toFixed(3)}x`
      : '',
  ])
  const csv = '\uFEFF' + [header.join(','), ...lines.map((l) => l.join(','))].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `inverge-cost-accounting-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

async function loadCostTrend(days: 14 | 30 = costTrendDays.value) {
  if (!authStore.isAdmin) return
  costTrendLoading.value = true
  costTrendError.value = ''
  try {
    const end = new Date()
    const start = new Date(end.getTime() - (days - 1) * 24 * 3600 * 1000)
    const fmt = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const res = await adminAPI.dashboard.getUsageTrend({
      start_date: fmt(start),
      end_date: fmt(end),
      granularity: 'day',
    })
    costTrendPoints.value = res?.trend ?? []
  } catch (err) {
    costTrendPoints.value = []
    costTrendError.value = getCostLedgerErrorMessage(err, '趋势接口不可用')
  } finally {
    costTrendLoading.value = false
  }
}

function selectCostTrendDays(days: 14 | 30) {
  if (costTrendDays.value === days && costTrendPoints.value.length > 0) return
  costTrendDays.value = days
  void loadCostTrend(days)
}

async function loadAllAccounts(): Promise<AccountListItem[]> {
  const pageSize = 200
  const first = await adminAPI.accounts.list(1, pageSize)
  const items = [...(first.items ?? [])]
  const pages = Math.max(1, Number(first.pages) || 1)
  for (let page = 2; page <= pages; page += 1) {
    const next = await adminAPI.accounts.list(page, pageSize)
    items.push(...(next.items ?? []))
  }
  return items
}

async function loadLiveTelemetry() {
  if (!authStore.isAdmin) return
  telemetryLoading.value = true
  telemetryError.value = ''
  void loadCostTrend(costTrendDays.value)

  const errors: string[] = []
  try {
    const [statsRes, accRes] = await Promise.allSettled([
      adminAPI.dashboard.getStats(),
      loadAllAccounts(),
    ])

    if (statsRes.status === 'fulfilled') {
      stats.value = statsRes.value
    } else {
      stats.value = null
      errors.push(`统计接口：${getCostLedgerErrorMessage(statsRes.reason, '读取失败')}`)
    }

    if (accRes.status === 'fulfilled') {
      accounts.value = accRes.value
      const ids = accounts.value.map((a) => a.id)
      usageMap.value = {}
      if (ids.length > 0) {
        try {
          const uRes = await adminAPI.accounts.getBatchUsage(ids, false)
          usageMap.value = uRes.usage ?? {}
          const usageErrors = Object.keys(uRes.errors ?? {}).length
          if (usageErrors > 0) errors.push(`额度接口：${usageErrors} 个账号读取失败`)
        } catch (err) {
          errors.push(`额度接口：${getCostLedgerErrorMessage(err, '读取失败')}`)
        }
      }
    } else {
      accounts.value = []
      usageMap.value = {}
      errors.push(`账号接口：${getCostLedgerErrorMessage(accRes.reason, '读取失败')}`)
    }
  } finally {
    telemetryError.value = errors.join('；')
    telemetryLoading.value = false
  }
}

onMounted(() => {
  if (!authStore.isAdmin) {
    void router.replace('/dashboard')
    return
  }
  legacyLedger.value = readLegacyCostLedgerFromStorage()
  void loadLiveTelemetry()
  void ensureCostLedgerLoaded().catch((err) => {
    console.warn('Failed to load cost ledger:', err)
  })
})
</script>
