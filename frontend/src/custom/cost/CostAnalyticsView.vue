<template>
  <AppLayout>
    <div v-if="isAdmin" class="inv-cockpit">
      <!-- 顶栏：标题 + 三大子视图切换 + 成本口径与录入按钮（单行宽屏） -->
      <header class="inv-cockpit-head">
        <div class="inv-cockpit-title-row">
          <h1 class="inv-cockpit-title">成本、回本与盈利推演</h1>

          <div class="inv-segmented" role="tablist" aria-label="成本与推演视图">
            <button
              type="button"
              class="inv-segmented-btn"
              :class="{ 'inv-segmented-btn--active': activeTab === 'breakeven' }"
              @click="activeTab = 'breakeven'"
            >
              变量回本与盈利推演
            </button>
            <button
              type="button"
              class="inv-segmented-btn"
              :class="{ 'inv-segmented-btn--active': activeTab === 'phase' }"
              @click="activeTab = 'phase'"
            >
              报价防坑速查表
            </button>
            <button
              type="button"
              class="inv-segmented-btn"
              :class="{ 'inv-segmented-btn--active': activeTab === 'ledger' }"
              @click="activeTab = 'ledger'"
            >
              真实成本台账 ({{ report.rows.length }})
            </button>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="inv-segmented" role="group" aria-label="成本核算口径">
            <button
              type="button"
              class="inv-segmented-btn"
              :class="{ 'inv-segmented-btn--active': accountingMode === 'accrued' }"
              @click="accountingMode = 'accrued'"
            >
              按天分摊成本
            </button>
            <button
              type="button"
              class="inv-segmented-btn"
              :class="{ 'inv-segmented-btn--active': accountingMode === 'cash' }"
              @click="accountingMode = 'cash'"
            >
              按总付现成本
            </button>
          </div>

          <button
            type="button"
            class="inv-btn-ghost !py-1.5 !px-3 !text-xs"
            @click="exportLedgerCsv"
          >
            <span>导出成本 CSV</span>
          </button>

          <button
            type="button"
            class="inv-btn-primary !py-1.5 !px-3 !text-xs"
            @click="openAddModal"
          >
            <span>+ 录入成本</span>
          </button>
        </div>
      </header>

      <!-- 第一排：2 项真实成本硬数据 + 2 项变量实时驱动的回本/盈利读数 -->
      <section class="inv-kpi-strip" aria-label="真实成本底座与变量推演核心指标">
        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>已录入真实成本底座</span>
            <ChartHelpPopover
              title="已录入真实成本底座"
              what="系统里 100% 确定真实的支出数据：你买号、买代理 IP、买服务器和域名录入的全部成本。"
              :how="[
                '大数字是目前台账里已掏出去的现金总额（¥1,272.41）；',
                '如果左侧设定的客户规模超出现有 37 个号的承载力，下方会自动提示还需补买多少号、首月一共要收回多少成本。',
              ]"
            />
          </div>
          <div class="inv-kpi-card-val">
            {{ formatCny(report.totalCashCny) }}
            <span
              v-if="tobSim.incrementalExpansionCny > 0"
              class="text-xs font-medium ml-1"
              style="color: var(--inv-amber)"
            >
              (+扩容 {{ formatCny(tobSim.incrementalExpansionCny, 0) }})
            </span>
          </div>
          <div class="inv-kpi-card-sub">
            <span>首月含掉线补号需收回 {{ formatCny(tobSim.firstMonthCashTargetCny, 0) }}</span>
            <span>·</span>
            <span>稳态月成本 {{ formatCny(tobSim.steadyMonthlyCostCny, 0) }}</span>
          </div>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>真实单位成本 &amp; 保本报价底线</span>
            <ChartHelpPopover
              title="真实单位成本与保本报价底线"
              what="结合真实调用日志和左侧设定的缓存率、掉线率，算出你给 B 端客户报价时绝对不能跌破的成本红线。"
              :how="[
                '大数字是实测每交付 $1 官方额度花掉你的真实人民币成本；',
                '下方「保本底线」直接告诉你：当前客户用法下，按人包月最低得收多少钱、或者按官方价打几折才不亏本。',
              ]"
            />
          </div>
          <div class="inv-kpi-card-val">
            ¥{{
              (accountingMode === 'accrued'
                ? report.accruedUnitCnyPerUsd
                : report.cashUnitCnyPerUsd
              ).toFixed(3)
            }}
            <span class="text-xs font-normal ml-0.5" style="color: var(--inv-muted)">/ $1 额度</span>
          </div>
          <div class="inv-kpi-card-sub">
            <span class="inv-dot inv-dot--indigo"></span>
            <span>
              保本底线：¥{{ tobSim.breakEvenSeatPriceCny }}/人/月 · 整包
              {{ formatCny(tobSim.breakEvenRetainerCny, 0) }} · {{ tobSim.breakEvenDiscountMultiplier }}x
            </span>
          </div>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span class="inline-flex items-center gap-1.5">
              <span>预计回本周期</span>
              <span class="inv-sim-badge">随变量实时变</span>
            </span>
            <ChartHelpPopover
              title="预计回本周期怎么算出来的？"
              what="因为系统不知道你线下实际收了客户多少钱，这里按你在左侧设定的签约方式与负载变量，推算几天能把投入成本全部赚回来。"
              :how="[
                '拖动左侧任意滑块（比如把缓存率调低、把掉线率调高、或把单席报价调低），回本天数会立刻跟着拉长或缩短；',
                '一旦月合同收入低于持续补号与机器成本，会立刻标红预警「无法回本」。',
              ]"
            />
          </div>
          <div
            class="inv-kpi-card-val"
            :style="{
              color: tobSim.paybackDays === null ? 'var(--inv-rose)' : 'var(--inv-ink)',
            }"
          >
            <template v-if="tobSim.paybackDays !== null">
              第 {{ tobSim.paybackDays }} 天回本
            </template>
            <template v-else>无法回本 · 倒贴</template>
          </div>
          <div class="inv-kpi-card-sub">
            <span>{{ scenarioHeadline }}</span>
            <span>·</span>
            <span>预期月合同 {{ formatCny(tobSim.monthlyContractRevenueCny, 0) }}</span>
          </div>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span class="inline-flex items-center gap-1.5">
              <span>预期每月净盈利</span>
              <span class="inv-sim-badge">随变量实时变</span>
            </span>
            <ChartHelpPopover
              title="预期每月净盈利"
              what="在当前设定的 ToB 报价与客户消耗习惯下，扣除每月所需的 Plus 号源（含掉线补号）、住宅 IP 和服务器成本后，预计每月能净落袋多少钱。"
              :how="[
                '大数字是稳态每月预期净盈利与毛利率；',
                '下方「首月现金净结余」代表第 1 个月把前期 ¥1,272 买号本金一次性全扣完后还能剩多少现金。',
              ]"
              align="right"
            />
          </div>
          <div
            class="inv-kpi-card-val"
            :style="{
              color: tobSim.steadyMonthlyProfitCny >= 0 ? 'var(--inv-ink)' : 'var(--inv-rose)',
            }"
          >
            {{ tobSim.steadyMonthlyProfitCny >= 0 ? '+' : '' }}{{ formatCny(tobSim.steadyMonthlyProfitCny, 0) }}
            <span
              class="text-xs font-medium ml-0.5"
              :style="{
                color:
                  tobSim.steadyMonthlyProfitCny >= 0 ? 'var(--inv-emerald)' : 'var(--inv-rose)',
              }"
            >
              / 月 ({{ tobSim.steadyMonthlyProfitCny >= 0 ? `毛利 ${tobSim.steadyGrossMarginPct}%` : '亏损' }})
            </span>
          </div>
          <div class="inv-kpi-card-sub">
            <span>
              首月扣完本金净剩 {{ tobSim.firstMonthNetCashCny >= 0 ? '+' : '' }}{{
                formatCny(tobSim.firstMonthNetCashCny, 0)
              }}
            </span>
            <span>·</span>
            <span>折合官方 {{ tobSim.impliedOfficialMultiplier }}x</span>
          </div>
        </div>
      </section>

      <!-- ==================== 视图 1 & 2 共用左侧变量控制台（16:9 宽屏 4 + 8 单屏联动） ==================== -->
      <section
        v-if="activeTab === 'breakeven' || activeTab === 'phase'"
        class="grid grid-cols-1 lg:grid-cols-12 gap-3"
      >
        <!-- 左 4 列：ToB 签约与运营变量调节台 -->
        <div class="inv-bento-card lg:col-span-4 justify-between gap-2.5">
          <div>
            <div class="inv-bento-head !mb-2">
              <div class="inv-bento-title">
                <span>ToB 签约与运营变量调节台</span>
                <ChartHelpPopover
                  title="怎么用这组变量推演回本与盈利？"
                  what="所有滑块的初始值均已按你线上真实日志（93% 缓存、11% 掉线、¥10.1 拿货价）对齐。你可以任意拨动变量测试谈单底线。"
                  :how="[
                    '上面选你跟 B 端客户谈的收费方式（按人包月 / 企业整包 / 按官方折扣月结）；',
                    '也可以点「一键场景」快速看：如果碰到低缓存烂客户端或封号潮，回本曲线会被怎么击穿。',
                  ]"
                />
              </div>

              <!-- 一键典型场景预设 -->
              <div class="flex items-center gap-1">
                <button
                  type="button"
                  class="inv-preset-chip"
                  @click="applyPreset('baseline')"
                >
                  标准稳态
                </button>
                <button
                  type="button"
                  class="inv-preset-chip inv-preset-chip--warn"
                  @click="applyPreset('bad_cache')"
                >
                  低缓存踩坑
                </button>
                <button
                  type="button"
                  class="inv-preset-chip"
                  @click="applyPreset('enterprise_100')"
                >
                  百人整包
                </button>
              </div>
            </div>

            <!-- 三种 ToB 线下签约模式 -->
            <div class="inv-segmented w-full justify-between mb-2.5">
              <button
                type="button"
                class="inv-segmented-btn flex-1 !py-1 !text-xs"
                :class="{ 'inv-segmented-btn--active': tobConfig.contractMode === 'seat_monthly' }"
                @click="setMode('seat_monthly')"
              >
                按席位包月
              </button>
              <button
                type="button"
                class="inv-segmented-btn flex-1 !py-1 !text-xs"
                :class="{ 'inv-segmented-btn--active': tobConfig.contractMode === 'enterprise_retainer' }"
                @click="setMode('enterprise_retainer')"
              >
                企业整包买断
              </button>
              <button
                type="button"
                class="inv-segmented-btn flex-1 !py-1 !text-xs"
                :class="{ 'inv-segmented-btn--active': tobConfig.contractMode === 'usage_discount' }"
                @click="setMode('usage_discount')"
              >
                官方折扣月结
              </button>
            </div>

            <!-- 7 个核心可调变量（双列紧凑宽屏排布） -->
            <div class="grid grid-cols-2 gap-x-3.5 gap-y-2.5">
              <label class="inv-slider-group">
                <div class="flex justify-between text-xs">
                  <span style="color: var(--inv-muted)">签约团队人数</span>
                  <span class="font-semibold tabular-nums">{{ tobConfig.seats }} 人</span>
                </div>
                <input
                  v-model.number="tobConfig.seats"
                  type="range"
                  min="5"
                  max="200"
                  step="5"
                  class="inv-range"
                  @input="persistScenario"
                />
              </label>

              <label v-if="tobConfig.contractMode === 'seat_monthly'" class="inv-slider-group">
                <div class="flex justify-between text-xs">
                  <span style="color: var(--inv-accent)">单席包月报价</span>
                  <span class="font-semibold tabular-nums" style="color: var(--inv-accent)">
                    ¥{{ tobConfig.seatMonthlyPriceCny }}/人
                  </span>
                </div>
                <input
                  v-model.number="tobConfig.seatMonthlyPriceCny"
                  type="range"
                  min="29"
                  max="599"
                  step="10"
                  class="inv-range"
                  @input="persistScenario"
                />
              </label>

              <label
                v-else-if="tobConfig.contractMode === 'enterprise_retainer'"
                class="inv-slider-group"
              >
                <div class="flex justify-between text-xs">
                  <span style="color: var(--inv-accent)">企业月包总价</span>
                  <span class="font-semibold tabular-nums" style="color: var(--inv-accent)">
                    ¥{{ tobConfig.retainerMonthlyCny.toLocaleString() }}
                  </span>
                </div>
                <input
                  v-model.number="tobConfig.retainerMonthlyCny"
                  type="range"
                  min="1000"
                  max="60000"
                  step="500"
                  class="inv-range"
                  @input="persistScenario"
                />
              </label>

              <label v-else class="inv-slider-group">
                <div class="flex justify-between text-xs">
                  <span style="color: var(--inv-accent)">线下结算折扣</span>
                  <span class="font-semibold tabular-nums" style="color: var(--inv-accent)">
                    {{ tobConfig.settlementMultiplier.toFixed(2) }}x 官方价
                  </span>
                </div>
                <input
                  v-model.number="tobConfig.settlementMultiplier"
                  type="range"
                  min="0.02"
                  max="0.45"
                  step="0.01"
                  class="inv-range"
                  @input="persistScenario"
                />
              </label>

              <label class="inv-slider-group">
                <div class="flex justify-between text-xs">
                  <span style="color: var(--inv-muted)">每人每天调用</span>
                  <span class="font-semibold tabular-nums">{{ tobConfig.dailyReqsPerSeat }} 次</span>
                </div>
                <input
                  v-model.number="tobConfig.dailyReqsPerSeat"
                  type="range"
                  min="40"
                  max="500"
                  step="10"
                  class="inv-range"
                  @input="persistScenario"
                />
              </label>

              <label class="inv-slider-group">
                <div class="flex justify-between text-xs">
                  <span style="color: var(--inv-muted)">客户端缓存率</span>
                  <span
                    class="font-semibold tabular-nums"
                    :style="{
                      color:
                        tobConfig.cacheHitPct < 75 ? 'var(--inv-rose)' : 'var(--inv-ink)',
                    }"
                  >
                    {{ tobConfig.cacheHitPct }}%
                  </span>
                </div>
                <input
                  v-model.number="tobConfig.cacheHitPct"
                  type="range"
                  min="50"
                  max="98"
                  step="1"
                  class="inv-range"
                  @input="persistScenario"
                />
              </label>

              <label class="inv-slider-group">
                <div class="flex justify-between text-xs">
                  <span style="color: var(--inv-muted)">月掉线补号率</span>
                  <span class="font-semibold tabular-nums">{{ tobConfig.attritionPct }}%</span>
                </div>
                <input
                  v-model.number="tobConfig.attritionPct"
                  type="range"
                  min="0"
                  max="45"
                  step="1"
                  class="inv-range"
                  @input="persistScenario"
                />
              </label>

              <label class="inv-slider-group">
                <div class="flex justify-between text-xs">
                  <span style="color: var(--inv-muted)">Plus 拿货单价</span>
                  <span class="font-semibold tabular-nums">¥{{ tobConfig.plusUnitCostCny.toFixed(1) }}</span>
                </div>
                <input
                  v-model.number="tobConfig.plusUnitCostCny"
                  type="range"
                  min="4.3"
                  max="28"
                  step="0.5"
                  class="inv-range"
                  @input="persistScenario"
                />
              </label>

              <label class="inv-slider-group col-span-2">
                <div class="flex justify-between text-xs">
                  <span style="color: var(--inv-muted)">&gt;272K 超长对话占比（官方双倍扣额度）</span>
                  <span class="font-semibold tabular-nums">{{ tobConfig.longContextPct }}%</span>
                </div>
                <input
                  v-model.number="tobConfig.longContextPct"
                  type="range"
                  min="0"
                  max="45"
                  step="1"
                  class="inv-range"
                  @input="persistScenario"
                />
              </label>
            </div>
          </div>

          <!-- 所需号源、扩容差额与月成本核算摘要框 -->
          <div
            class="p-2.5 rounded-xl flex flex-col gap-1.5 text-xs tabular-nums"
            style="background: var(--inv-surface-subtle); border: 1px solid var(--inv-border)"
          >
            <div class="flex justify-between">
              <span style="color: var(--inv-muted)">承载该客户需配</span>
              <strong style="color: var(--inv-ink)">
                {{ tobSim.requiredPlusAccounts }} 个 Plus + {{ tobSim.requiredResidentialIps }} 个住宅 IP
              </strong>
            </div>
            <div class="flex justify-between">
              <span style="color: var(--inv-muted)">对比现有 37 号池</span>
              <span
                v-if="tobSim.deltaPlusToBuy > 0"
                class="font-medium"
                style="color: var(--inv-amber)"
              >
                需增配 +{{ tobSim.deltaPlusToBuy }} 号 / +{{ tobSim.deltaIpsToBuy }} IP (+{{
                  formatCny(tobSim.incrementalExpansionCny, 0)
                }})
              </span>
              <span v-else style="color: var(--inv-emerald)">现有号池足够承载 · 无需立即加买</span>
            </div>
            <div
              class="flex justify-between pt-1 border-t"
              style="border-color: var(--inv-hairline)"
            >
              <span style="color: var(--inv-muted)">预计月交付官方额度</span>
              <strong style="color: var(--inv-ink)">
                {{ formatUsd(tobSim.monthlyOfficialUsd, 0) }} / 月（稳态总成本 {{
                  formatCny(tobSim.steadyMonthlyCostCny, 0)
                }}）
              </strong>
            </div>
          </div>
        </div>

        <!-- 右 8 列（视图 1）：上「30 天投入回本曲线」 + 下「每 $1 成本拆解 vs 折算合同价」&「6 大变量影响排行」 -->
        <div v-if="activeTab === 'breakeven'" class="lg:col-span-8 flex flex-col gap-3">
          <!-- 上：30 天成本阶梯 vs 预期合同回款轨迹（回本拐点动态推演） -->
          <div class="inv-bento-card">
            <div class="inv-bento-head !mb-1.5">
              <div class="inv-bento-title">
                <span>30 天投入成本 vs 预期合同回款轨迹（动态回本拐点）</span>
                <ChartHelpPopover
                  title="这张 30 天回本推演曲线怎么看？"
                  what="展示在 1 个月（30 天）服务周期内，你掏出去的真金白银成本什么时候被这笔 ToB 合同收入追平并反超。"
                  :how="[
                    '红色阶梯线：第 0 天是已录入成本（加扩容补齐成本），第 10/20/28 天的小台阶是月中 401 掉线补号花销；',
                    '蓝紫色上升线：按左侧签约报价折算的逐日合同回款累积（浅蓝阴影为 ±18% 用量/商务浮动带）；',
                    '绿点（回本拐点）：蓝线穿过红线那天就彻底回本！往后到第 30 天与红线的垂直开口就是你净落袋的利润。',
                  ]"
                  align="right"
                />
              </div>

              <div class="hidden sm:flex items-center gap-3 text-[11px]" style="color: var(--inv-muted)">
                <span class="inline-flex items-center gap-1">
                  <span class="inline-block h-0.5 w-3" style="background: var(--inv-accent)"></span>
                  <span>预期累计合同收入</span>
                </span>
                <span class="inline-flex items-center gap-1">
                  <span class="inline-block h-0.5 w-3" style="background: var(--inv-rose)"></span>
                  <span>首月现金总投入（含补号）</span>
                </span>
                <span class="inline-flex items-center gap-1">
                  <span class="inline-block h-0.5 w-3 border-t border-dashed" style="border-color: var(--inv-muted)"></span>
                  <span>次月稳态运营成本</span>
                </span>
              </div>
            </div>

            <svg class="w-full h-[162px] overflow-visible select-none" viewBox="0 0 760 162">
              <g v-for="tk in pbGeom.yTicks" :key="tk.val">
                <line
                  x1="48"
                  :y1="tk.y"
                  x2="742"
                  :y2="tk.y"
                  stroke="var(--inv-hairline)"
                  stroke-width="1"
                />
                <text
                  x="42"
                  :y="tk.y + 3.5"
                  text-anchor="end"
                  class="fill-[var(--inv-faint)] text-[9.5px] font-mono"
                >
                  ¥{{ tk.label }}
                </text>
              </g>

              <!-- 合同收入浮动带 -->
              <path :d="pbGeom.fanPath" fill="var(--inv-accent)" opacity="0.1" />

              <!-- 次月稳态运营成本虚线 -->
              <path
                :d="pbGeom.steadyCostPath"
                fill="none"
                stroke="var(--inv-muted)"
                stroke-width="1.25"
                stroke-dasharray="4 3"
                opacity="0.7"
              />

              <!-- 首月真实投入 + 掉线补号阶梯红线 -->
              <path
                :d="pbGeom.cashStepPath"
                fill="none"
                stroke="var(--inv-rose)"
                stroke-width="2"
                opacity="0.92"
              />

              <!-- 预期累计合同收入蓝线 -->
              <path
                :d="pbGeom.revPath"
                fill="none"
                stroke="var(--inv-accent)"
                stroke-width="2.35"
                stroke-linecap="round"
              />

              <!-- 回本交汇拐点高亮 -->
              <g v-if="pbGeom.crossover">
                <circle
                  :cx="pbGeom.crossover.x"
                  :cy="pbGeom.crossover.y"
                  r="7"
                  fill="var(--inv-emerald)"
                  opacity="0.22"
                />
                <circle
                  :cx="pbGeom.crossover.x"
                  :cy="pbGeom.crossover.y"
                  r="3.8"
                  fill="var(--inv-emerald)"
                  stroke="var(--inv-stage-bg)"
                  stroke-width="1.5"
                />
                <rect
                  :x="Math.min(606, Math.max(54, pbGeom.crossover.x - 58))"
                  :y="Math.max(10, pbGeom.crossover.y - 24)"
                  width="116"
                  height="17"
                  rx="4"
                  fill="var(--inv-ink)"
                />
                <text
                  :x="Math.min(606, Math.max(54, pbGeom.crossover.x - 58)) + 58"
                  :y="Math.max(10, pbGeom.crossover.y - 24) + 11.5"
                  text-anchor="middle"
                  fill="var(--inv-stage-bg)"
                  class="text-[9.5px] font-semibold font-mono"
                >
                  第 {{ tobSim.paybackDays }} 天收回全部成本
                </text>
              </g>

              <!-- 若 30 天内未能回本，在右上角给出醒目提示签 -->
              <g v-else>
                <rect x="556" y="14" width="182" height="20" rx="5" fill="rgba(225, 29, 72, 0.14)" />
                <text
                  x="647"
                  y="27.5"
                  text-anchor="middle"
                  class="fill-[var(--inv-rose)] text-[10px] font-semibold"
                >
                  {{
                    tobSim.paybackDays !== null
                      ? `30天未回本（需 ${tobSim.paybackDays} 天）`
                      : '报价低于月成本 · 持续倒贴'
                  }}
                </text>
              </g>

              <!-- X 轴刻度 (第0天..第30天) -->
              <text
                v-for="xl in pbGeom.xLabels"
                :key="xl.day"
                :x="xl.x"
                y="156"
                text-anchor="middle"
                class="fill-[var(--inv-faint)] text-[9.5px] font-mono"
              >
                {{ xl.label }}
              </text>
            </svg>
          </div>

          <!-- 下部 4 + 4 并排：左「每 $1 额度真实成本 vs 折算合同价」 + 右「6 大变量对回本天数与月盈利的影响」 -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <!-- 左：每 $1 额度真实成本瀑布 vs 当前合同折算单价 -->
            <div class="inv-bento-card">
              <div class="inv-bento-head !mb-1">
                <div class="inv-bento-title">
                  <span>每 $1 额度真实成本 vs 折算合同价</span>
                  <ChartHelpPopover
                    title="单刀成本拆解图怎么看？"
                    what="左边 6 根柱子是你录入的真实成本拆解到每 $1 官方额度上的花销，最右边那根柱子是你当前 ToB 合同折算到每 $1 额度收的钱。"
                    :how="[
                      '最右边柱子比「真实总成本」高出越多，你的安全垫越厚；',
                      '如果在左侧把报价拉得太低或缓存率太差，最右边柱子变红，说明每跑 $1 额度你都在倒贴钱。',
                    ]"
                  />
                </div>
              </div>

              <svg class="w-full h-[188px] overflow-visible select-none" viewBox="0 0 430 188">
                <line
                  v-for="gy in [22, 64, 106, 148]"
                  :key="gy"
                  x1="12"
                  :y1="gy"
                  x2="418"
                  :y2="gy"
                  stroke="var(--inv-hairline)"
                />

                <g v-for="(col, idx) in waterfallGeom.cols" :key="col.key">
                  <line
                    v-if="idx > 0 && idx < waterfallGeom.cols.length - 1"
                    :x1="waterfallGeom.cols[idx - 1].x + waterfallGeom.cols[idx - 1].w"
                    :y1="waterfallGeom.cols[idx - 1].endY"
                    :x2="col.x"
                    :y2="waterfallGeom.cols[idx - 1].endY"
                    stroke="var(--inv-border-strong)"
                    stroke-dasharray="2 2"
                  />

                  <rect
                    :x="col.x"
                    :y="col.topY"
                    :width="col.w"
                    :height="Math.max(3, col.barH)"
                    rx="3.5"
                    :fill="col.fill"
                  />

                  <text
                    :x="col.x + col.w / 2"
                    :y="Math.max(12, col.topY - 4)"
                    text-anchor="middle"
                    class="fill-[var(--inv-ink)] text-[8.5px] font-semibold font-mono"
                  >
                    {{ col.valText }}
                  </text>

                  <text
                    :x="col.x + col.w / 2"
                    y="165"
                    text-anchor="middle"
                    class="fill-[var(--inv-ink-secondary)] text-[8.5px] font-medium"
                  >
                    {{ col.shortLabel }}
                  </text>
                  <text
                    :x="col.x + col.w / 2"
                    y="178"
                    text-anchor="middle"
                    class="fill-[var(--inv-faint)] text-[7.8px]"
                  >
                    {{ col.sublabel }}
                  </text>
                </g>

                <line x1="10" y1="150" x2="420" y2="150" stroke="var(--inv-border-strong)" />
              </svg>
            </div>

            <!-- 右：6 大变量波动对「回本天数 & 预期月盈利」的影响排行 -->
            <div class="inv-bento-card">
              <div class="inv-bento-head !mb-1.5">
                <div class="inv-bento-title">
                  <span>各变量波动对回本与月盈利的影响</span>
                  <ChartHelpPopover
                    title="这张变量影响排行怎么看？"
                    what="直接回答：当某个业务变量变差（往左红条）或变好（往右蓝条）时，你的回本天数会拉长到几天、每月少赚或多赚多少钱。"
                    :how="[
                      '排在 #1、#2 的就是你谈单和运维最该死守的命门（通常是报价折扣与客户端缓存命中率）；',
                      '每行下方直接标出了变差/变好两种极端情况下的最新回本天数！',
                    ]"
                    align="right"
                  />
                </div>
              </div>

              <div class="flex flex-col gap-1.5">
                <div v-for="(row, idx) in sensitivityRows" :key="row.key" class="flex flex-col gap-0.5">
                  <div class="flex items-center justify-between text-[11px]">
                    <span class="font-medium truncate" style="color: var(--inv-ink)">
                      <span class="font-mono text-[10px] mr-1" style="color: var(--inv-faint)">#{{ idx + 1 }}</span>
                      {{ row.label }}
                    </span>
                    <span class="font-mono text-[10px] tabular-nums shrink-0" style="color: var(--inv-muted)">
                      {{ row.badPaybackText }} ↔ {{ row.goodPaybackText }}
                    </span>
                  </div>

                  <div class="relative h-3 w-full rounded-xs overflow-hidden" style="background: var(--inv-surface-subtle)">
                    <div
                      class="absolute top-0 bottom-0 w-px z-10"
                      style="left: 50%; background: var(--inv-ink); opacity: 0.3"
                    ></div>

                    <div
                      v-if="row.deltaDownCny < 0"
                      class="absolute top-0.5 bottom-0.5 rounded-l-xs"
                      :style="{
                        right: '50%',
                        width: `${Math.min(48, (Math.abs(row.deltaDownCny) / sensMaxAbs) * 48)}%`,
                        background: 'var(--inv-rose)',
                        opacity: 0.82,
                      }"
                    ></div>

                    <div
                      v-if="row.deltaUpCny > 0"
                      class="absolute top-0.5 bottom-0.5 rounded-r-xs"
                      :style="{
                        left: '50%',
                        width: `${Math.min(48, (row.deltaUpCny / sensMaxAbs) * 48)}%`,
                        background: 'var(--inv-accent)',
                        opacity: 0.86,
                      }"
                    ></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 右 8 列（视图 2）：报价防坑速查表（缓存命中率 × 定价 → 每月预期盈亏 + 回本天数） -->
        <div v-else class="inv-bento-card lg:col-span-8">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>不同客户缓存率 × 不同报价下的「回本天数 &amp; 月盈利」速查表</span>
              <ChartHelpPopover
                title="这张 ToB 报价防坑表怎么用？"
                what="出去给企业客户谈包月或折扣前先查这张表：万一对方用的客户端缓存很差，报多少价会亏本、报多少价能一周回本一目了然。"
                :how="[
                  '每个格子里第一行是「预期每月净盈亏」，第二行是「预计几天收回成本」；',
                  '红色 = 亏钱无法回本，黄色 = 回本慢微利，深蓝 = 快速回本高毛利；最右列是保本最低底价。',
                ]"
                align="right"
              />
            </div>

            <div class="inv-segmented" role="tablist">
              <button
                type="button"
                class="inv-segmented-btn !py-1 !px-2.5 !text-xs"
                :class="{ 'inv-segmented-btn--active': phaseMode === 'seat_monthly' }"
                @click="phaseMode = 'seat_monthly'"
              >
                按席位包月报价
              </button>
              <button
                type="button"
                class="inv-segmented-btn !py-1 !px-2.5 !text-xs"
                :class="{ 'inv-segmented-btn--active': phaseMode === 'usage_multiplier' }"
                @click="phaseMode = 'usage_multiplier'"
              >
                按官方折扣月结
              </button>
            </div>
          </div>

          <div class="overflow-x-auto">
            <table class="inv-phase-grid">
              <thead>
                <tr>
                  <th class="text-left">客户缓存率 \ 你的报价</th>
                  <th v-for="col in phaseMatrix.priceCols" :key="col.key">{{ col.label }}</th>
                  <th class="text-right">保本最低底价</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(row, rIdx) in phaseMatrix.cells" :key="phaseMatrix.cacheRows[rIdx]">
                  <td class="font-mono font-semibold text-xs whitespace-nowrap pr-2">
                    缓存 {{ phaseMatrix.cacheRows[rIdx] }}%
                    <span class="block font-normal text-[10px]" style="color: var(--inv-faint)">
                      需配 {{ row[0]?.requiredPlusAccounts }} 个号
                    </span>
                  </td>
                  <td
                    v-for="cell in row"
                    :key="cell.priceKey"
                    class="inv-phase-cell"
                    :class="`inv-phase-cell--${cell.zone}`"
                  >
                    <div class="font-mono font-semibold text-xs">
                      {{ cell.monthlyProfitCny >= 0 ? '+' : '-' }}¥{{ formatCompactK(cell.monthlyProfitCny) }}
                    </div>
                    <div class="font-mono text-[10px] opacity-85">
                      {{ cell.paybackDays !== null ? `${cell.paybackDays}天回本` : '亏本倒贴' }}
                    </div>
                  </td>
                  <td
                    class="text-right font-mono text-xs font-semibold whitespace-nowrap pl-2"
                    style="color: var(--inv-ink)"
                  >
                    <template v-if="phaseMode === 'seat_monthly'">
                      ¥{{ phaseMatrix.breakEvenFrontier[rIdx]?.breakEvenPrice }}/人
                    </template>
                    <template v-else>
                      {{ phaseMatrix.breakEvenFrontier[rIdx]?.breakEvenPrice.toFixed(3) }}x
                    </template>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- ==================== 视图 3：已录入真实成本台账与号源批次单刀成本对比（宽屏 8 + 4 单屏，零虚构实收） ==================== -->
      <section v-else class="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <!-- 左 8 列：已录入真实采购成本台账 -->
        <div class="inv-bento-card lg:col-span-8">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>已录入真实采购成本台账（{{ formatCny(report.totalCashCny) }}）</span>
              <ChartHelpPopover
                title="真实采购成本台账怎么看？"
                what="只统计你真实录进去的每一笔采购支出和对应账号跑出来的真实官方额度，不掺杂任何虚构收入。"
                :how="[
                  '「每 $1 真实成本」越低，说明这批号买得越划算（比如 ¥0.062 代表花 6 分钱就能跑出 $1 官方额度）；',
                  '「相当官方几折」让你直观看到这批号的拿货成本相当于厂商官方原价的零头；',
                  '每次新买号、续费服务器或代理 IP，点右上角「+ 录入成本」即可实时更新全局推演底座。',
                ]"
              />
            </div>

            <button
              type="button"
              class="text-xs transition-opacity hover:opacity-80"
              style="color: var(--inv-muted)"
              @click="resetDefaultLedger"
            >
              恢复初始 ¥1,272.41 账单
            </button>
          </div>

          <div class="inv-table-wrap">
            <table class="inv-table inv-table--compact">
              <thead>
                <tr>
                  <th>采购成本项目</th>
                  <th>实付成本</th>
                  <th>在线 / 掉线</th>
                  <th>已跑出额度</th>
                  <th>每 $1 成本</th>
                  <th class="text-right">折合官方 / 操作</th>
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
                  <td class="font-medium">{{ formatCny(row.item.amountCny) }}</td>
                  <td>
                    <template v-if="row.matchedTotal > 0">
                      <span class="inline-flex items-center gap-1 text-xs">
                        <span
                          class="inv-dot"
                          :class="row.errorCount > 0 ? 'inv-dot--amber' : 'inv-dot--emerald'"
                        ></span>
                        <span>{{ row.aliveCount }} 在线</span>
                        <span v-if="row.errorCount > 0" style="color: var(--inv-faint)">
                          / {{ row.errorCount }} 掉线
                        </span>
                      </span>
                    </template>
                    <span v-else class="text-xs" style="color: var(--inv-faint)">
                      {{ row.item.cycleDays >= 360 ? '按年分摊基建' : '按月分摊基建' }}
                    </span>
                  </td>
                  <td>
                    <span v-if="row.estimatedProducedUsd > 0">
                      {{ formatUsd(row.estimatedProducedUsd) }}
                    </span>
                    <span v-else style="color: var(--inv-faint)">公共基建底座</span>
                  </td>
                  <td>
                    <span
                      v-if="row.unitCashCnyPerUsd !== null"
                      class="font-mono font-semibold"
                      style="color: var(--inv-ink)"
                    >
                      ¥{{ row.unitCashCnyPerUsd.toFixed(3) }}/$
                    </span>
                    <span v-else style="color: var(--inv-faint)">—</span>
                  </td>
                  <td class="text-right">
                    <span
                      v-if="row.unitCashCnyPerUsd !== null"
                      class="font-mono font-semibold mr-2.5"
                      style="color: var(--inv-accent)"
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
        </div>

        <!-- 右 4 列：各批次号源真实单刀成本与存活率对比 -->
        <div class="inv-bento-card lg:col-span-4">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>各批次号源单位成本与存活对比</span>
              <ChartHelpPopover
                title="后续补号选哪种渠道最省成本？"
                what="纯基于真实采购成本与线上存活状态对比不同渠道号源的真实性价比。"
                :how="[
                  '「每 $1 成本」越低越省钱：试用号每跑 $1 仅花 ¥0.062，但掉线率约 18%；',
                  '¥10.1 标准 Plus 成品号存活率超 95%，最适合作为 ToB 稳定交付的日常补号主力；',
                  'Pro 5x 大号无 5 小时限额，适合保留 1 个专门扛企业客户突发高峰。',
                ]"
                align="right"
              />
            </div>
          </div>

          <div class="flex flex-col gap-2">
            <div
              v-for="cohort in cohortFrontier"
              :key="cohort.id"
              class="p-2.5 rounded-xl flex flex-col gap-1"
              style="background: var(--inv-surface-subtle); border: 1px solid var(--inv-border)"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-semibold" style="color: var(--inv-ink)">
                  {{ cohort.name }}
                </span>
                <span class="font-mono text-xs font-semibold" style="color: var(--inv-accent)">
                  ¥{{ cohort.realizedUnitCostCnyPerUsd.toFixed(3) }} / $1 额度
                </span>
              </div>

              <div class="grid grid-cols-3 gap-2 text-xs tabular-nums">
                <div>
                  <span class="text-[10px] mr-1" style="color: var(--inv-faint)">单价</span>
                  <span class="font-mono font-medium">¥{{ cohort.unitAcquisitionCny }}</span>
                </div>
                <div>
                  <span class="text-[10px] mr-1" style="color: var(--inv-faint)">存活</span>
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
                  <span class="text-[10px] mr-1" style="color: var(--inv-faint)">单号已跑</span>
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

      <!-- 录入新采购成本弹窗 -->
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
            <h3 class="text-base font-semibold">录入新采购成本</h3>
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
                <option value="proxy">住宅代理 IP</option>
                <option value="server">服务器</option>
                <option value="domain">域名</option>
                <option value="other">其他开支</option>
              </select>
            </label>

            <label class="flex flex-col gap-1 text-xs">
              <span style="color: var(--inv-muted)">实付金额 (¥)</span>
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

          <label class="flex flex-col gap-1 text-xs">
            <span style="color: var(--inv-muted)">项目名称</span>
            <input
              v-model.trim="draft.name"
              type="text"
              required
              placeholder="例如：新补 10 个 Plus 号"
              class="input py-2 text-sm"
            />
          </label>

          <label class="flex flex-col gap-1 text-xs">
            <span style="color: var(--inv-muted)">明细备注</span>
            <input
              v-model.trim="draft.detail"
              type="text"
              placeholder="例如：单价 ¥10.1 + 接码"
              class="input py-2 text-sm"
            />
          </label>

          <div v-if="draft.category === 'account'" class="grid grid-cols-3 gap-3">
            <label class="flex flex-col gap-1 text-xs">
              <span style="color: var(--inv-muted)">套餐类型</span>
              <select v-model="draft.planType" class="input py-2 text-sm">
                <option value="plus">Plus</option>
                <option value="prolite">Pro 5x</option>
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
            <button type="submit" class="inv-btn-primary">保存成本</button>
          </div>
        </form>
      </div>
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import ChartHelpPopover from '@/custom/shared/ChartHelpPopover.vue'
import { adminAPI } from '@/api/admin'
import { useAuthStore } from '@/stores/auth'
import type { AccountListItem, AccountUsageInfo, DashboardStats } from '@/types'
import {
  DEFAULT_FX_CNY_PER_USD,
  createDefaultCostLedger,
  evaluateLedgerWithTelemetry,
  loadCostLedgerFromStorage,
  saveCostLedgerToStorage,
  summarizePoolHeadroom,
  type CostAccountingMode,
  type LedgerCategory,
} from '@/custom/shared/costEngine'
import {
  buildCohortEfficiencyFrontier,
  buildProfitabilityPhaseMatrix,
  buildToBVariableSensitivity,
  buildUnitCostWaterfall,
  createDefaultToBScenario,
  loadToBScenarioFromStorage,
  saveToBScenarioToStorage,
  simulateToBPaybackScenario,
  type PhasePricingMode,
  type ToBContractMode,
} from '@/custom/shared/costEconomics'
import { formatCny, formatUsd } from '@/custom/shared/formatters'

const authStore = useAuthStore()
const router = useRouter()
const route = useRoute()
const isAdmin = computed(() => authStore.isAdmin)

const initTab = (): 'breakeven' | 'phase' | 'ledger' => {
  const q = String(route.query?.tab || '')
  if (q === 'phase' || q === 'sandbox') return 'phase'
  if (q === 'ledger') return 'ledger'
  return 'breakeven'
}

const activeTab = ref<'breakeven' | 'phase' | 'ledger'>(initTab())
const accountingMode = ref<CostAccountingMode>('accrued')
const phaseMode = ref<PhasePricingMode>('seat_monthly')
const showAddModal = ref(false)

const ledgerStore = ref(loadCostLedgerFromStorage())
const tobConfig = reactive(loadToBScenarioFromStorage())

const stats = ref<(DashboardStats & { uptime?: number }) | null>(null)
const accounts = ref<AccountListItem[]>([])
const usageMap = ref<Record<string, AccountUsageInfo>>({})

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
    totalOfficialUsd: stats.value?.total_cost ?? 2816.15,
    totalBilledUsd: stats.value?.total_actual_cost ?? 844.84,
    uptimeSeconds: stats.value?.uptime,
    accounts: accounts.value,
    usageMap: usageMap.value,
  }),
)

const tobSim = computed(() =>
  simulateToBPaybackScenario({
    config: tobConfig,
    recordedCashCny: report.value.totalCashCny,
    fxCnyPerUsd: report.value.fxCnyPerUsd || DEFAULT_FX_CNY_PER_USD,
  }),
)

const scenarioHeadline = computed(() => {
  if (tobConfig.contractMode === 'seat_monthly') {
    return `${tobConfig.seats}人 × ¥${tobConfig.seatMonthlyPriceCny}/月`
  }
  if (tobConfig.contractMode === 'enterprise_retainer') {
    return `${tobConfig.seats}人整包 ¥${tobConfig.retainerMonthlyCny.toLocaleString()}/月`
  }
  return `${tobConfig.seats}人按官方 ${tobConfig.settlementMultiplier.toFixed(2)}x 月结`
})

function setMode(mode: ToBContractMode) {
  tobConfig.contractMode = mode
  if (mode === 'usage_discount') phaseMode.value = 'usage_multiplier'
  else if (mode === 'seat_monthly') phaseMode.value = 'seat_monthly'
  persistScenario()
}

function persistScenario() {
  saveToBScenarioToStorage({ ...tobConfig })
}

function applyPreset(kind: 'baseline' | 'bad_cache' | 'enterprise_100') {
  if (kind === 'baseline') {
    Object.assign(tobConfig, createDefaultToBScenario())
  } else if (kind === 'bad_cache') {
    Object.assign(tobConfig, {
      ...createDefaultToBScenario(),
      contractMode: 'seat_monthly',
      seats: 40,
      seatMonthlyPriceCny: 59,
      cacheHitPct: 58,
      attritionPct: 24,
    })
  } else {
    Object.assign(tobConfig, {
      ...createDefaultToBScenario(),
      contractMode: 'enterprise_retainer',
      seats: 100,
      retainerMonthlyCny: 18000,
      cacheHitPct: 94,
      attritionPct: 12,
    })
  }
  persistScenario()
}

const waterfallSteps = computed(() =>
  buildUnitCostWaterfall({
    report: report.value,
    mode: accountingMode.value,
    sellMultiplier: Math.max(0.01, tobSim.value.impliedOfficialMultiplier),
    errorAccounts: poolHeadroom.value.errorAccounts || 4,
    totalAccounts: accounts.value.length || 37,
  }),
)

const sensitivityRows = computed(() =>
  buildToBVariableSensitivity({
    config: tobConfig,
    recordedCashCny: report.value.totalCashCny,
    fxCnyPerUsd: report.value.fxCnyPerUsd || DEFAULT_FX_CNY_PER_USD,
  }),
)

const sensMaxAbs = computed(() =>
  Math.max(
    500,
    ...sensitivityRows.value.map((r) =>
      Math.max(Math.abs(r.deltaDownCny), Math.abs(r.deltaUpCny)),
    ),
  ),
)

const phaseMatrix = computed(() =>
  buildProfitabilityPhaseMatrix(
    {
      seats: tobConfig.seats,
      dailyReqsPerSeat: tobConfig.dailyReqsPerSeat,
      cacheHitPct: tobConfig.cacheHitPct,
      longContextPct: tobConfig.longContextPct,
      attritionPct: tobConfig.attritionPct,
      sellMultiplier: tobConfig.settlementMultiplier,
      plusUnitCostCny: tobConfig.plusUnitCostCny,
      proxyUnitCostCny: tobConfig.proxyUnitCostCny,
      serverMonthlyCny: 117,
      fxCnyPerUsd: report.value.fxCnyPerUsd || DEFAULT_FX_CNY_PER_USD,
    },
    phaseMode.value,
  ),
)

const cohortFrontier = computed(() => buildCohortEfficiencyFrontier(report.value))

// ==================== 30 天回本推演曲线与成本拆解瀑布 SVG ====================

const pbGeom = computed(() => {
  const pts = tobSim.value.points
  const left = 48
  const right = 742
  const top = 14
  const bottom = 140
  const w = right - left
  const h = bottom - top

  const maxYRaw = Math.max(
    tobSim.value.firstMonthCashTargetCny * 1.25,
    ...pts.map((p) => Math.max(p.revUpperCny, p.cumulativeCashOutlayCny)),
    2000,
  )
  const stepUnit = maxYRaw > 12000 ? 5000 : maxYRaw > 4000 ? 2000 : 1000
  const niceMax = Math.ceil(maxYRaw / stepUnit) * stepUnit

  const xOf = (dayIdx: number) => left + (dayIdx / Math.max(1, pts.length - 1)) * w
  const yOf = (v: number) => bottom - (Math.max(0, Math.min(niceMax, v)) / niceMax) * h

  const yTicks = [0, 0.5, 1].map((r) => {
    const val = Math.round(niceMax * r)
    const label = val >= 10000 ? `${(val / 1000).toFixed(0)}k` : String(val)
    return { val, label, y: yOf(val) }
  })

  let cashStepPath = ''
  pts.forEach((p, i) => {
    const x = xOf(i).toFixed(1)
    const y = yOf(p.cumulativeCashOutlayCny).toFixed(1)
    cashStepPath += i === 0 ? `M ${x} ${y}` : ` H ${x} V ${y}`
  })

  const steadyCostPath = pts
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(p.cumulativeSteadyCostCny).toFixed(1)}`,
    )
    .join(' ')

  const revPath = pts
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(p.cumulativeContractRevCny).toFixed(1)}`,
    )
    .join(' ')

  const upFan = pts.map((p, i) => `${xOf(i).toFixed(1)},${yOf(p.revUpperCny).toFixed(1)}`)
  const dnFan = [...pts]
    .reverse()
    .map((p, revIdx) => {
      const i = pts.length - 1 - revIdx
      return `${xOf(i).toFixed(1)},${yOf(p.revLowerCny).toFixed(1)}`
    })
  const fanPath = upFan.length > 1 ? `M ${[...upFan, ...dnFan].join(' L ')} Z` : ''

  let crossover: { x: number; y: number } | null = null
  if (tobSim.value.paybackDays !== null && tobSim.value.paybackDays <= 30) {
    const d = tobSim.value.paybackDays
    const dFloor = Math.min(29, Math.max(0, Math.floor(d)))
    const frac = d - dFloor
    const cx = xOf(dFloor) + frac * (xOf(dFloor + 1) - xOf(dFloor))
    const revAtD = (tobSim.value.monthlyContractRevenueCny / 30) * d
    crossover = { x: cx, y: yOf(revAtD) }
  }

  const xLabels = [0, 7, 15, 22, 30].map((day) => ({
    day,
    x: xOf(day),
    label: day === 0 ? '第0天' : `第${day}天`,
  }))

  return {
    yTicks,
    cashStepPath,
    steadyCostPath,
    revPath,
    fanPath,
    crossover,
    xLabels,
  }
})

const waterfallGeom = computed(() => {
  const steps = waterfallSteps.value
  const left = 12
  const right = 418
  const top = 22
  const bottom = 150
  const w = right - left
  const h = bottom - top

  const maxVal = Math.max(0.5, ...steps.map((s) => Math.max(s.startCny, s.endCny))) * 1.12
  const slotW = w / Math.max(1, steps.length)
  const barW = Math.min(34, slotW * 0.58)
  const yOf = (v: number) => {
    const ratio = Math.max(0, Math.min(1, v / maxVal))
    return bottom - Math.pow(ratio, 0.52) * h
  }

  const fillMap = {
    slate: 'var(--inv-muted)',
    amber: 'var(--inv-amber)',
    rose: 'var(--inv-rose)',
    indigo: 'var(--inv-accent)',
    emerald: 'var(--inv-emerald)',
  }

  const cols = steps.map((s, idx) => {
    const cx = left + (idx + 0.5) * slotW
    const yStart = yOf(s.startCny)
    const yEnd = yOf(s.endCny)
    const topY = Math.min(yStart, yEnd)
    const barH = Math.abs(yEnd - yStart)
    const prefix = s.kind === 'add' ? '+' : ''
    return {
      key: s.key,
      x: cx - barW / 2,
      w: barW,
      topY,
      endY: yEnd,
      barH,
      fill: fillMap[s.tone],
      valText: `${prefix}¥${s.deltaCny.toFixed(s.deltaCny < 0.1 ? 3 : 2)}`,
      shortLabel: s.label,
      sublabel: s.sublabel,
    }
  })

  return { cols }
})

function formatCompactK(val: number): string {
  const abs = Math.abs(val)
  if (abs >= 10000) return `${(abs / 1000).toFixed(1)}k`
  return Math.round(abs).toLocaleString()
}

function openAddModal() {
  draft.name = ''
  draft.detail = ''
  draft.amountCny = 101
  draft.accountIdStart = null
  draft.accountIdEnd = null
  showAddModal.value = true
}

function submitNewItem() {
  if (!draft.name || draft.amountCny <= 0) return
  const qty =
    draft.category === 'account' &&
    draft.accountIdStart &&
    draft.accountIdEnd &&
    draft.accountIdEnd >= draft.accountIdStart
      ? draft.accountIdEnd - draft.accountIdStart + 1
      : draft.quantity || 1

  ledgerStore.value.items.push({
    id: `item-${Date.now()}`,
    category: draft.category,
    name: draft.name,
    detail: draft.detail,
    amountCny: Number(draft.amountCny),
    quantity: qty,
    cycleDays: draft.category === 'domain' ? 365 : 30,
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
    '成本项目',
    '类别',
    '实付成本(CNY)',
    '按天分摊(CNY)',
    '已产出官方额度(USD)',
    '每$1真实成本(CNY/USD)',
    '折合官方倍率',
  ]
  const lines = report.value.rows.map((r) => [
    `"${r.item.name.replace(/"/g, '""')}"`,
    r.item.category,
    r.item.amountCny.toFixed(2),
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
  a.download = `inverge-cost-ledger-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

async function loadLiveTelemetry() {
  if (!authStore.isAdmin) return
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
    console.warn('Failed to load telemetry for cost analytics:', err)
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

<style scoped>
.inv-sim-badge {
  display: inline-flex;
  align-items: center;
  padding: 0.08rem 0.4rem;
  border-radius: 5px;
  font-size: 0.65rem;
  font-weight: 560;
  background: var(--inv-surface-subtle);
  border: 1px solid var(--inv-border);
  color: var(--inv-muted);
}

.inv-preset-chip {
  padding: 0.14rem 0.45rem;
  border-radius: 6px;
  font-size: 0.68rem;
  font-weight: 550;
  background: var(--inv-surface-subtle);
  border: 1px solid var(--inv-border);
  color: var(--inv-ink-secondary);
  transition:
    background-color 0.12s ease,
    border-color 0.12s ease;
}

.inv-preset-chip:hover {
  border-color: var(--inv-accent);
  color: var(--inv-accent);
}

.inv-preset-chip--warn:hover {
  border-color: var(--inv-rose);
  color: var(--inv-rose);
}

.inv-table--compact th,
.inv-table--compact td {
  padding: 0.48rem 0.4rem;
  font-size: 0.78125rem;
}

.inv-table--compact th:first-child,
.inv-table--compact td:first-child {
  padding-left: 0;
}

.inv-table--compact th:last-child,
.inv-table--compact td:last-child {
  padding-right: 0;
}

.inv-phase-grid {
  width: 100%;
  border-collapse: separate;
  border-spacing: 4px;
}

.inv-phase-grid th {
  padding: 0.28rem 0.35rem;
  font-size: 0.72rem;
  font-weight: 560;
  color: var(--inv-muted);
  text-align: center;
}

.inv-phase-cell {
  padding: 0.38rem 0.4rem;
  border-radius: 7px;
  text-align: center;
  border: 1px solid transparent;
}

.inv-phase-cell--loss {
  background: var(--inv-rose-soft);
  border-color: var(--inv-rose-border);
  color: var(--inv-rose);
}

.inv-phase-cell--breakeven {
  background: var(--inv-amber-soft);
  border-color: var(--inv-amber-border);
  color: var(--inv-amber);
}

.inv-phase-cell--healthy {
  background: var(--inv-surface-subtle);
  border-color: var(--inv-border);
  color: var(--inv-ink);
}

.inv-phase-cell--prime {
  background: var(--inv-emerald-soft);
  border-color: var(--inv-emerald-border);
  color: var(--inv-emerald);
}

.inv-slider-group {
  display: flex;
  flex-direction: column;
  gap: 0.28rem;
}

.inv-range {
  width: 100%;
  height: 4px;
  border-radius: 9999px;
  accent-color: var(--inv-accent);
  cursor: pointer;
}
</style>
