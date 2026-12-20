<template>
  <AppLayout>
    <div v-if="isAdmin" class="inv-cockpit !gap-4">
      <!-- 顶栏：成本核算标题 + 摊销/总支出切换 + 台账操作 -->
      <header class="inv-cockpit-head">
        <div>
          <div class="inv-cockpit-title-row">
            <h1 class="inv-cockpit-title">成本核算</h1>
            <span class="inv-status">
              汇率基准 1 USD = {{ report.fxCnyPerUsd }} CNY · 覆盖 OpenAI 官方全系 7 档 Coding Plan 对标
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
              what="汇总平台上线以来已交付的官方原价总额、按分组计费倍率折算的账面计费金额，以及相对采购总支出的覆盖倍数。"
              :how="[
                '官方原价 ($) 按 OpenAI 公开 API 价格表逐笔累加；',
                '计费金额 ($) 为按各分组计费倍率（如 0.30x）实际记账的金额。',
              ]"
              align="right"
            />
          </div>
          <div class="inv-kpi-card-val">
            {{ formatUsd(report.totalOfficialUsd, 0) }}
            <span class="text-xs font-normal ml-1" style="color: var(--inv-muted)">
              (计费金额 {{ formatUsd(report.totalBilledUsd, 0) }})
            </span>
          </div>
          <div class="inv-kpi-card-sub">
            <span class="inv-dot inv-dot--indigo"></span>
            <span>计费折合 {{ formatCny(report.totalBilledCny, 0) }}</span>
            <span>·</span>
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
                  '绿色竖向基准线为本平台实测成本倍率，蓝色竖向基准线为平台 0.300x 计费倍率；',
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
                <span>平台计费 (0.300x)</span>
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
                          : row.effectiveRate <= 0.3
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
                        : row.effectiveRate <= 0.3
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

                <!-- 平台 0.300x 计费倍率竖向参考线 -->
                <div
                  class="absolute top-0 bottom-0 w-0.5 z-10"
                  :style="{
                    left: `${Math.min(99, (0.3 / planBarAxisMax) * 100)}%`,
                    background: 'var(--inv-accent-bright)',
                  }"
                  title="平台计费倍率 0.300x"
                ></div>
              </div>
            </div>
          </div>
        </div>

        <!-- 右 5 列：单位成本 ($1 官方原价) 构成拆解与基准横评 -->
        <div class="inv-bento-card lg:col-span-5 justify-between" data-chart-card>
          <div>
            <div class="inv-bento-head">
              <div class="inv-bento-title">
                <span>单位成本 (每 $1 官方原价) 构成拆解与基准横评</span>
                <ChartHelpPopover
                  title="每 $1 官方原价的成本构成瀑布与外部基准对比"
                  what="左侧四项拆解本平台每产出 $1 官方原价所分摊的账号采购、凭证失效损耗、静态住宅代理 IP 与服务器成本；右侧同图对比官方 Plus、Pro 100 订阅实效单价及平台 0.30x 计费单价。"
                  :how="[
                    '所有柱体单位统一为「人民币 / 每 $1 官方原价 (¥/$1)」，底部括号同步标注对应倍率 (x)；',
                    '右上角切换「按摊销成本 / 按采购总支出」时，左侧拆解柱自动按对应口径重算。',
                  ]"
                  align="right"
                />
              </div>
              <ChartFullscreenButton />
            </div>

            <!-- 常驻显式图例 -->
            <div class="inv-mini-readout justify-between">
              <span class="text-[11px]" style="color: var(--inv-muted)">
                口径：<strong style="color: var(--inv-ink)">{{
                  accountingMode === 'accrued' ? '当期摊销成本' : '采购总支出'
                }}</strong>
              </span>
              <div class="flex flex-wrap items-center gap-2.5 text-[11px]" style="color: var(--inv-muted)">
                <span class="inline-flex items-center gap-1">
                  <span class="inline-block h-2 w-2 rounded-xs" style="background: var(--inv-amber)"></span>
                  <span>平台成本分项</span>
                </span>
                <span class="inline-flex items-center gap-1">
                  <span class="inline-block h-2 w-2 rounded-xs" style="background: var(--inv-emerald)"></span>
                  <span>平台单位总成本</span>
                </span>
                <span class="inline-flex items-center gap-1">
                  <span class="inline-block h-2 w-2 rounded-xs" style="background: var(--inv-accent)"></span>
                  <span>官方订阅 / 计费基准</span>
                </span>
              </div>
            </div>
          </div>

          <div ref="wfBoxRef" class="relative flex-1 min-h-[245px] mt-1">
            <svg
              class="w-full h-full overflow-visible select-none"
              :viewBox="`0 0 ${wfBoxW} ${wfBoxH}`"
            >
              <g v-for="tk in benchChartGeom.yTicks" :key="tk.label">
                <line
                  :x1="benchChartGeom.left"
                  :y1="tk.y"
                  :x2="benchChartGeom.right"
                  :y2="tk.y"
                  stroke="var(--inv-hairline)"
                />
                <text
                  :x="benchChartGeom.left - 6"
                  :y="tk.y + 3.5"
                  text-anchor="end"
                  fill="var(--inv-faint)"
                  font-size="10.5"
                  style="font-family: var(--inv-font-mono)"
                >
                  {{ tk.label }}
                </text>
              </g>

              <g v-for="(col, idx) in benchChartGeom.cols" :key="col.key">
                <line
                  v-if="col.isStep && idx > 0"
                  :x1="benchChartGeom.cols[idx - 1].x + benchChartGeom.cols[idx - 1].w"
                  :y1="benchChartGeom.cols[idx - 1].endY"
                  :x2="col.x"
                  :y2="benchChartGeom.cols[idx - 1].endY"
                  stroke="var(--inv-border-strong)"
                  stroke-dasharray="2.5 2.5"
                />

                <rect
                  :x="col.x"
                  :y="col.topY"
                  :width="col.w"
                  :height="Math.max(3, col.barH)"
                  rx="4"
                  :fill="col.fill"
                  :opacity="col.opacity"
                />

                <text
                  :x="col.x + col.w / 2"
                  :y="Math.max(12, col.topY - 5)"
                  text-anchor="middle"
                  fill="var(--inv-ink)"
                  font-size="10.5"
                  font-weight="600"
                  style="font-family: var(--inv-font-mono)"
                >
                  {{ col.valText }}
                </text>

                <text
                  :x="col.x + col.w / 2"
                  :y="benchChartGeom.bottom + 15"
                  text-anchor="middle"
                  fill="var(--inv-ink-secondary)"
                  font-size="10.5"
                  font-weight="500"
                >
                  {{ col.label }}
                </text>
                <text
                  :x="col.x + col.w / 2"
                  :y="benchChartGeom.bottom + 28"
                  text-anchor="middle"
                  fill="var(--inv-faint)"
                  font-size="10"
                  style="font-family: var(--inv-font-mono)"
                >
                  {{ col.rateText }}
                </text>
              </g>

              <line
                :x1="benchChartGeom.left"
                :y1="benchChartGeom.bottom"
                :x2="benchChartGeom.right"
                :y2="benchChartGeom.bottom"
                stroke="var(--inv-border-strong)"
              />
            </svg>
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
                type="button"
                class="text-xs transition-opacity hover:opacity-80"
                style="color: var(--inv-muted)"
                @click="resetDefaultLedger"
              >
                恢复默认台账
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
                    <span class="font-medium">{{ row.item.name }}</span>
                    <span v-if="row.item.detail" class="text-xs ml-1.5" style="color: var(--inv-faint)">
                      ({{ row.item.detail }})
                    </span>
                  </td>
                  <td class="font-mono font-medium">{{ formatCny(row.item.amountCny) }}</td>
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
                        <span>{{ row.aliveCount }} 正常</span>
                        <span v-if="row.cooldownCount > 0" style="color: var(--inv-amber)">
                          / {{ row.cooldownCount }} 冷却
                        </span>
                        <span v-if="row.errorCount > 0" style="color: var(--inv-rose)">
                          / {{ row.errorCount }} 失效
                        </span>
                      </span>
                    </template>
                    <span v-else class="text-xs" style="color: var(--inv-faint)">
                      {{ row.item.cycleDays >= 360 ? '按年摊销基建' : '按月摊销基建' }}
                    </span>
                  </td>
                  <td class="font-mono">
                    <span v-if="row.estimatedProducedUsd > 0">
                      {{ formatUsd(row.estimatedProducedUsd) }}
                    </span>
                    <span v-else class="font-sans text-xs" style="color: var(--inv-faint)">公共基础设施</span>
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
                  ¥{{ cohort.realizedUnitCostCnyPerUsd.toFixed(3) }}/$1 ({{
                    (cohort.realizedUnitCostCnyPerUsd / report.fxCnyPerUsd).toFixed(3)
                  }}x)
                </span>
              </div>

              <div class="grid grid-cols-3 gap-2 text-xs tabular-nums">
                <div>
                  <span class="text-[10.5px] mr-1" style="color: var(--inv-faint)">采购单价</span>
                  <span class="font-mono font-medium">¥{{ cohort.unitAcquisitionCny }}</span>
                </div>
                <div>
                  <span class="text-[10.5px] mr-1" style="color: var(--inv-faint)">存活率</span>
                  <span
                    class="font-mono font-medium"
                    :style="{
                      color:
                        cohort.survivalRatePct >= 95 ? 'var(--inv-emerald)' : 'var(--inv-amber)',
                    }"
                  >
                    {{ cohort.survivalRatePct }}%
                  </span>
                </div>
                <div>
                  <span class="text-[10.5px] mr-1" style="color: var(--inv-faint)">单号产出</span>
                  <span class="font-mono font-medium">${{ cohort.producedUsdPerAccount }}</span>
                </div>
              </div>

              <div class="text-[11px]" style="color: var(--inv-muted)">
                {{ cohort.roleTag }}
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 录入新采购项弹窗 -->
      <div
        v-if="showAddModal"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
        @click.self="showAddModal = false"
      >
        <form
          class="w-full max-w-md rounded-2xl p-6 flex flex-col gap-4"
          style="
            background: var(--inv-stage-bg);
            border: 1px solid var(--inv-border-strong);
            box-shadow: var(--inv-stage-shadow);
          "
          @submit.prevent="submitNewItem"
        >
          <div class="flex items-center justify-between">
            <h3 class="text-base font-semibold">录入新采购成本项</h3>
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
              <select v-model="draft.category" class="input py-2 text-sm">
                <option value="account">账号批次</option>
                <option value="proxy">静态住宅代理 IP</option>
                <option value="server">服务器</option>
                <option value="domain">域名</option>
                <option value="other">其他基础设施</option>
              </select>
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
            </label>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <label class="flex flex-col gap-1 text-xs">
              <span style="color: var(--inv-muted)">项目名称</span>
              <input
                v-model.trim="draft.name"
                type="text"
                required
                placeholder="例如：补充 Plus 批次 × 10"
                class="input py-2 text-sm"
              />
            </label>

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
          </div>

          <label class="flex flex-col gap-1 text-xs">
            <span style="color: var(--inv-muted)">明细备注</span>
            <input
              v-model.trim="draft.detail"
              type="text"
              placeholder="例如：单价 ¥10.1"
              class="input py-2 text-sm"
            />
          </label>

          <div v-if="draft.category === 'account'" class="grid grid-cols-3 gap-3">
            <label class="flex flex-col gap-1 text-xs">
              <span style="color: var(--inv-muted)">账号规格</span>
              <select v-model="draft.planType" class="input py-2 text-sm">
                <option value="plus">Plus ($20 档)</option>
                <option value="prolite">Pro 100 ($100 档)</option>
              </select>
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

          <div class="flex justify-end gap-2.5 pt-2">
            <button type="button" class="inv-btn-ghost" @click="showAddModal = false">
              取消
            </button>
            <button type="submit" class="inv-btn-primary">保存至台账</button>
          </div>
        </form>
      </div>
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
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
  createDefaultCostLedger,
  evaluateLedgerWithTelemetry,
  loadCostLedgerFromStorage,
  saveCostLedgerToStorage,
  summarizePoolHeadroom,
  type CostAccountingMode,
  type LedgerCategory,
} from '@/custom/shared/costEngine'
import { buildCohortEfficiencyFrontier, buildUnitCostWaterfall } from '@/custom/shared/costEconomics'
import { formatCny, formatUsd } from '@/custom/shared/formatters'
import { useChartBox } from '@/custom/shared/useChartBox'

const authStore = useAuthStore()
const router = useRouter()
const isAdmin = computed(() => authStore.isAdmin)

const accountingMode = ref<CostAccountingMode>('accrued')
const workloadKey = ref<WorkloadProfileKey>('standard')
const showAddModal = ref(false)

const ledgerStore = ref(loadCostLedgerFromStorage())
const stats = ref<(DashboardStats & { uptime?: number }) | null>(null)
const accounts = ref<AccountListItem[]>([])
const usageMap = ref<Record<string, AccountUsageInfo>>({})
const costTrendDays = ref<14 | 30>(14)
const costTrendPoints = ref<TrendDataPoint[]>([])
const costTrendLoading = ref(false)

const { containerRef: wfBoxRef, width: wfBoxW, height: wfBoxH } = useChartBox(480, 245, 210)

const draft = reactive<{
  category: LedgerCategory
  name: string
  detail: string
  amountCny: number
  quantity: number
  cycleDays: number
  planType: 'plus' | 'prolite'
  accountIdStart: number | null
  accountIdEnd: number | null
}>({
  category: 'account',
  name: '',
  detail: '',
  amountCny: 101,
  quantity: 10,
  cycleDays: 30,
  planType: 'plus',
  accountIdStart: null,
  accountIdEnd: null,
})

const poolHeadroom = computed(() => summarizePoolHeadroom(accounts.value, usageMap.value))

const report = computed(() =>
  evaluateLedgerWithTelemetry(ledgerStore.value, {
    totalOfficialUsd: stats.value?.total_cost ?? 2984,
    totalBilledUsd: stats.value?.total_actual_cost ?? 895.2,
    uptimeSeconds: stats.value?.uptime,
    accounts: accounts.value,
    usageMap: usageMap.value,
  }),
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

/** 右侧：单位成本拆解瀑布 + 官方订阅 & 计费单价基准横评几何计算 */
const benchChartGeom = computed(() => {
  const W = Math.max(360, wfBoxW.value)
  const H = Math.max(210, wfBoxH.value)
  const left = 42
  const right = W - 12
  const top = 20
  const bottom = H - 36
  const plotW = Math.max(120, right - left)
  const plotH = Math.max(90, bottom - top)

  const fx = report.value.fxCnyPerUsd
  const steps = buildUnitCostWaterfall({
    report: report.value,
    mode: accountingMode.value,
    sellMultiplier: DEFAULT_SELL_MULTIPLIER,
    errorAccounts: poolHeadroom.value.errorAccounts || 0,
    totalAccounts: accounts.value.length || 37,
  })

  // 从 buildUnitCostWaterfall 提取成本分项 + 平台单位总成本，再并列官方 Plus、Pro 100 实效单价与 0.30x 计费单价
  const costParts = steps.filter((s) => s.kind === 'base' || s.kind === 'add')
  const totalStep = steps.find((s) => s.kind === 'subtotal')
  const totalUnitCny = totalStep ? totalStep.endCny : activeUnitCny.value

  const plusPlan = evaluatedPlans.value.find((p) => p.spec.key === 'plus') || evaluatedPlans.value[1]
  const pro100Plan =
    evaluatedPlans.value.find((p) => p.spec.key === 'pro_100') || evaluatedPlans.value[3]
  const billedUnitCny = Number((DEFAULT_SELL_MULTIPLIER * fx).toFixed(3))

  interface RawCol {
    key: string
    label: string
    startCny: number
    endCny: number
    valCny: number
    rate: number
    fill: string
    opacity: number
    isStep: boolean
  }

  const rawCols: RawCol[] = []
  let running = 0
  for (const part of costParts) {
    const val = Math.max(0.001, part.deltaCny)
    const next = running + val
    rawCols.push({
      key: part.key,
      label:
        part.key === 'base_floor'
          ? '纯号底价'
          : part.key === 'window_idle'
            ? '窗口空置'
            : part.key === 'pro5x_mix'
              ? 'Pro100储备'
              : part.key === 'attrition_401'
                ? '失效损耗'
                : '代理主机',
      startCny: running,
      endCny: next,
      valCny: val,
      rate: val / fx,
      fill: 'var(--inv-amber)',
      opacity: 0.78,
      isStep: true,
    })
    running = next
  }

  rawCols.push({
    key: 'platform_total',
    label: '平台总成本',
    startCny: 0,
    endCny: totalUnitCny,
    valCny: totalUnitCny,
    rate: totalUnitCny / fx,
    fill: 'var(--inv-emerald)',
    opacity: 0.92,
    isStep: false,
  })

  rawCols.push({
    key: 'official_plus',
    label: 'Plus 实效',
    startCny: 0,
    endCny: plusPlan.effectiveUnitCnyPerUsd,
    valCny: plusPlan.effectiveUnitCnyPerUsd,
    rate: plusPlan.effectiveRate,
    fill: 'var(--inv-accent)',
    opacity: 0.58,
    isStep: false,
  })

  rawCols.push({
    key: 'official_pro100',
    label: 'Pro100 实效',
    startCny: 0,
    endCny: pro100Plan.effectiveUnitCnyPerUsd,
    valCny: pro100Plan.effectiveUnitCnyPerUsd,
    rate: pro100Plan.effectiveRate,
    fill: 'var(--inv-accent)',
    opacity: 0.75,
    isStep: false,
  })

  rawCols.push({
    key: 'platform_billed',
    label: '计费 (0.3x)',
    startCny: 0,
    endCny: billedUnitCny,
    valCny: billedUnitCny,
    rate: DEFAULT_SELL_MULTIPLIER,
    fill: 'var(--inv-accent)',
    opacity: 0.95,
    isStep: false,
  })

  const maxY = Math.max(0.5, ...rawCols.map((c) => c.endCny)) * 1.16
  const yOf = (v: number) => bottom - Math.min(1, Math.max(0, v / maxY)) * plotH

  const slotW = plotW / rawCols.length
  const barW = Math.min(44, Math.max(20, slotW * 0.58))

  const cols = rawCols.map((c, idx) => {
    const x = left + idx * slotW + (slotW - barW) / 2
    const y0 = yOf(c.startCny)
    const y1 = yOf(c.endCny)
    const topY = Math.min(y0, y1)
    const barH = Math.abs(y0 - y1)
    return {
      ...c,
      x,
      w: barW,
      topY,
      endY: y1,
      barH,
      valText: `¥${c.valCny.toFixed(c.valCny >= 1 ? 2 : 3)}`,
      rateText: `${c.rate.toFixed(3)}x`,
    }
  })

  const yTicks = [
    { y: top, label: `¥${maxY.toFixed(2)}` },
    { y: (top + bottom) / 2, label: `¥${(maxY / 2).toFixed(2)}` },
    { y: bottom, label: '¥0' },
  ]

  return { left, right, top, bottom, cols, yTicks }
})

const cohortFrontier = computed(() => buildCohortEfficiencyFrontier(report.value))

function openAddModal() {
  draft.category = 'account'
  draft.name = ''
  draft.detail = ''
  draft.amountCny = 101
  draft.quantity = 10
  draft.cycleDays = 30
  draft.planType = 'plus'
  draft.accountIdStart = null
  draft.accountIdEnd = null
  showAddModal.value = true
}

function submitNewItem() {
  if (!draft.name || draft.amountCny <= 0) return
  ledgerStore.value.items.push({
    id: `custom-${Date.now()}`,
    category: draft.category,
    name: draft.name,
    detail: draft.detail,
    amountCny: Number(draft.amountCny),
    quantity: Math.max(1, Number(draft.quantity) || 1),
    cycleDays: Math.max(1, Number(draft.cycleDays) || 30),
    planType: draft.category === 'account' ? draft.planType : '',
    accountIdStart: draft.category === 'account' ? draft.accountIdStart : null,
    accountIdEnd: draft.category === 'account' ? draft.accountIdEnd : null,
  })
  saveCostLedgerToStorage(ledgerStore.value)
  showAddModal.value = false
}

function removeItem(id: string) {
  ledgerStore.value.items = ledgerStore.value.items.filter((i) => i.id !== id)
  saveCostLedgerToStorage(ledgerStore.value)
}

function resetDefaultLedger() {
  ledgerStore.value = createDefaultCostLedger()
  saveCostLedgerToStorage(ledgerStore.value)
}

function exportLedgerCsv() {
  const header = [
    '采购项目',
    '类别',
    '采购总支出(CNY)',
    '摊销周期(天)',
    '当期摊销成本(CNY)',
    '已产出官方原价(USD)',
    '单位成本(CNY/USD)',
    '批次成本倍率(x)',
  ]
  const lines = report.value.rows.map((r) => [
    `"${r.item.name.replace(/"/g, '""')}"`,
    r.item.category,
    r.item.amountCny.toFixed(2),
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
  } catch {
    costTrendPoints.value = []
  } finally {
    costTrendLoading.value = false
  }
}

function selectCostTrendDays(days: 14 | 30) {
  if (costTrendDays.value === days && costTrendPoints.value.length > 0) return
  costTrendDays.value = days
  void loadCostTrend(days)
}

async function loadLiveTelemetry() {
  if (!authStore.isAdmin) return
  void loadCostTrend(costTrendDays.value)
  try {
    const [statsRes, accRes] = await Promise.allSettled([
      adminAPI.dashboard.getStats(),
      adminAPI.accounts.list(1, 200),
    ])

    if (statsRes.status === 'fulfilled') {
      stats.value = statsRes.value
    }

    if (accRes.status === 'fulfilled') {
      accounts.value = accRes.value.items ?? []
      const ids = accounts.value.map((a) => a.id)
      if (ids.length > 0) {
        const uRes = await adminAPI.accounts.getBatchUsage(ids, false)
        usageMap.value = uRes.usage ?? {}
      }
    }
  } catch (err) {
    console.warn('Failed to load telemetry for cost accounting:', err)
  }
}

onMounted(() => {
  if (!authStore.isAdmin) {
    void router.replace('/dashboard')
    return
  }
  void loadLiveTelemetry()
})
</script>
