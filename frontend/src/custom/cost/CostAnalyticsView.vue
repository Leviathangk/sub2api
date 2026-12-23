<template>
  <AppLayout>
    <div v-if="isAdmin && !data" class="inv-cockpit">
      <p v-if="loading">正在读取账号回本和其他支出…</p>
      <p v-else role="alert">{{ error }} <button class="inv-btn-ghost" @click="refreshLedger">重试</button></p>
    </div>
    <div v-else-if="isAdmin && data" class="inv-cockpit !gap-4">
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
            账号买入与续费来自 <RouterLink :to="ACCOUNT_PAYBACK_PATH" class="source">账号回本</RouterLink>，其他支出来自
            <RouterLink :to="COST_OVERVIEW_PATH" class="source">成本总览</RouterLink>。本页只读，按购入日期、平台和套餐汇总。
            <span v-if="preview">本地快照 · 非实时</span>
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

          <button type="button" class="inv-btn-ghost !py-1.5 !px-3 !text-xs" :disabled="loading" @click="refreshLedger">
            {{ loading ? '刷新中…' : '刷新数据' }}
          </button>
        </div>
      </header>
      <p v-if="costTrendError" role="alert" class="text-xs">趋势读取失败：{{ costTrendError }}</p>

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
                '摊销成本 (Amortized Cost)：将包月/包年采购支出按各笔购入日与周期分摊，账号取时间进度与用量进度较高者；确认无效后一次计入剩余成本，停止日均摊销；',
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
                  ? `采购总支出 ${formatCny(report.totalCashCny, 2)}`
                  : `当期摊销 ${formatCny(report.accruedCostCny, 0)}`
              }})
            </span>
          </div>
          <div class="inv-kpi-card-sub">
            <span class="inv-dot inv-dot--indigo"></span>
            <span>账号采购 {{ formatCny(report.accountCashCny, 2) }}</span>
            <span>·</span>
            <span>其他支出 {{ formatCny(report.infraCashCny, 2) }}</span>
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
            <span>已覆盖采购支出 {{ report.cashPaybackMultiple.toFixed(2) }} 倍</span>
          </div>
        </div>
      </section>

      <!-- 第二排：全宽时间序列主图「每日成本与官方 Coding Plan 基准对比趋势」 -->
      <p v-if="preview" class="inv-cockpit-desc">快照仅含累计用量，暂无每日趋势。</p>
      <CostTrendChartCard v-else
        title="每日成本与官方 Coding Plan 基准对比趋势"
        :trend-data="costTrendPoints"
        :loading="costTrendLoading"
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
                what="上半部分直接拿采购成本台账中的 各类实际支出除以累计产出的官方原价 ($)，直观看到每 $1 产出在各类资源上实际花了几分钱；下半部分以 OpenAI 官方按量 API (1.000x) 为 100% 满格标尺，对比各方每 $1 官方原价的人民币花费。"
                :how="[
                  '① 账单直算：各类别当期摊销（或采购总支出）÷ 累计官方原价 ($)，各项相加严格等于顶部「单位成本」；',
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

      <PurchaseLedger :report="report" :loading="loading" @refresh="refreshLedger" />
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
import PurchaseLedger from './PurchaseLedger.vue'
import { linkedReport } from './linkedLedger'
import { ACCOUNT_PAYBACK_PATH, COST_OVERVIEW_PATH } from '@/custom/shared/domainNav'
import { fetchCostLedger } from '@/custom/shared/costLedgerApi'
import { getAccountPayback } from '@/api/admin/accountPayback'
import { computed, onMounted, ref, shallowRef } from 'vue'
import { useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import ChartHelpPopover from '@/custom/shared/ChartHelpPopover.vue'
import ChartFullscreenButton from '@/custom/shared/ChartFullscreenButton.vue'
import CostTrendChartCard from '@/custom/shared/CostTrendChartCard.vue'
import { adminAPI } from '@/api/admin'
import { useAuthStore } from '@/stores/auth'
import type { TrendDataPoint } from '@/types'
import {
  WORKLOAD_PROFILES,
  evaluateOfficialCodingPlans,
  type WorkloadProfileKey,
} from '@/custom/shared/codingPlanBenchmarks'
import {
  DEFAULT_SELL_MULTIPLIER,
  composeCostLedgerItemName,
  getLedgerItemUnitPriceCny,
  type CostAccountingMode,
} from '@/custom/shared/costEngine'
import { getCostLedgerErrorMessage } from '@/custom/shared/costLedgerStore'
import { calendarDay } from '@/custom/shared/accountHistory'
import { formatCny, formatUsd } from '@/custom/shared/formatters'

const authStore = useAuthStore()
const router = useRouter()
const isAdmin = computed(() => authStore.isAdmin)

const accountingMode = ref<CostAccountingMode>('accrued')
const workloadKey = ref<WorkloadProfileKey>('standard')
const data = shallowRef<ReturnType<typeof linkedReport> | null>(null)
// 加载中不渲染指标；任何来源失败都不以另一张表或旧采购批次代替。
const report = computed(() => data.value!)
const loading = ref(true)
const error = ref('')
const preview = ref(false)
const costTrendDays = ref<14 | 30>(14)
const costTrendPoints = ref<TrendDataPoint[]>([])
const costTrendLoading = ref(false)
const costTrendError = ref('')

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
  report.value.rows.reduce(
    (sum, { item, dailyHoldingCny }) => sum + (dailyHoldingCny ?? item.amountCny / Math.max(1, item.cycleDays || 30)),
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

// 按实际平台和套餐拆分，避免把后续新增的套餐都算成 Plus。
const ledgerUnitBreakdown = computed(() => {
  const groups = new Map<string, { key: string; shortLabel: string; costCny: number; qty: number }>()
  const categories = { proxy: '代理', server: '服务器', domain: '域名', other: '其他' }
  const colors = ['#2563eb', '#0ea5e9', '#d97706', '#64748b', '#0d9488', '#8b5cf6']
  for (const { item, accruedCny } of report.value.rows) {
    const key = item.category === 'account' ? `${item.detail} · ${item.name}` : categories[item.category]
    const group = groups.get(key) ?? { key, shortLabel: item.category === 'account' ? item.name : key, costCny: 0, qty: 0 }
    group.costCny += accountingMode.value === 'accrued' ? accruedCny : item.amountCny
    group.qty += item.quantity
    groups.set(key, group)
  }
  const total = activeTotalCostCny.value
  const official = report.value.totalOfficialUsd
  return [...groups.values()].filter(group => group.costCny > 0).map((group, i) => ({
    ...group, title: `${group.key} × ${group.qty}`, color: colors[i % colors.length],
    unitCny: official > 0 ? group.costCny / official : 0,
    sharePct: total > 0 ? group.costCny / total * 100 : 0,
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

function exportLedgerCsv() {
  const header = [
    '采购项目',
    '类别',
    '平台',
    '采购日期',
    '采购数量',
    '采购总支出(CNY)',
    '采购单价(CNY)',
    '等效摊销周期(天)',
    '计费金额(CNY)',
    '当期摊销成本(CNY)',
    '已产出官方原价(USD)',
    '单位成本(CNY/USD)',
    '批次成本倍率(x)',
  ]
  const lines = report.value.rows.map((r) => [
    `"${composeCostLedgerItemName(r.item).replace(/"/g, '""')}"`,
    r.item.category,
    r.item.category === 'account' ? r.item.detail : '',
    r.day,
    String(r.item.quantity),
    r.item.amountCny.toFixed(2),
    r.pending ? '' : getLedgerItemUnitPriceCny(r.item).toFixed(4),
    String(Number(r.item.cycleDays.toFixed(4))),
    r.details.some(d => d.ownsUsage && d.account) ? r.billed.toFixed(2) : '',
    r.accruedCny.toFixed(2),
    r.details.some(d => d.ownsUsage && d.account) ? r.estimatedProducedUsd.toFixed(2) : '',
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
    const fmt = (d: Date) => calendarDay(d.toISOString())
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

async function refreshLedger() {
  loading.value = true
  error.value = ''
  try {
    const [snapshot, ledger] = await Promise.all([getAccountPayback(), fetchCostLedger()])
    data.value = linkedReport(snapshot, ledger)
    preview.value = snapshot.preview
    if (!preview.value) void loadCostTrend()
  } catch {
    data.value = null
    error.value = '未能完整读取账号回本与其他支出，请刷新重试。'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  if (!isAdmin.value) {
    void router.replace('/dashboard')
    return
  }
  void refreshLedger()
})
</script>

<style scoped>
.source { color: var(--inv-accent); }
.source:hover { text-decoration: underline; }
</style>
