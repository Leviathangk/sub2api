<template>
  <AppLayout>
    <div v-if="isAdmin" class="inv-cockpit">
      <!-- 顶栏：标题 + 页内三视图切换 + 成本口径与记账按钮（单行紧凑宽屏） -->
      <header class="inv-cockpit-head">
        <div class="inv-cockpit-title-row">
          <h1 class="inv-cockpit-title">成本与盈亏分析</h1>

          <div class="inv-segmented" role="tablist" aria-label="成本分析子视图">
            <button
              type="button"
              class="inv-segmented-btn"
              :class="{ 'inv-segmented-btn--active': activeTab === 'breakeven' }"
              @click="activeTab = 'breakeven'"
            >
              回本与成本拆解
            </button>
            <button
              type="button"
              class="inv-segmented-btn"
              :class="{ 'inv-segmented-btn--active': activeTab === 'phase' }"
              @click="activeTab = 'phase'"
            >
              定价与缓存盈亏表
            </button>
            <button
              type="button"
              class="inv-segmented-btn"
              :class="{ 'inv-segmented-btn--active': activeTab === 'ledger' }"
              @click="activeTab = 'ledger'"
            >
              采购账单明细 ({{ report.rows.length }})
            </button>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="inv-segmented" role="group" aria-label="成本核算方式">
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
            <span>导出 CSV</span>
          </button>

          <button
            type="button"
            class="inv-btn-primary !py-1.5 !px-3 !text-xs"
            @click="openAddModal"
          >
            <span>+ 记一笔支出</span>
          </button>
        </div>
      </header>

      <!-- 第一排：4 张大白话盈利与成本卡片 -->
      <section class="inv-kpi-strip" aria-label="核心成本与盈利指标">
        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>全额回本用时</span>
            <ChartHelpPopover
              title="全额回本用时怎么算的？"
              what="从第一批账号上线开始算，累计实收金额什么时候超过你买号、买代理、买服务器掏出去的全部现金（¥1,272）。"
              :how="[
                '一旦跨过这个时间点，后面跑出来的每一分钱（扣除后续补号费）都是纯赚；',
                '你在下方切换 0.10x ~ 0.40x 售价倍率时，这个回本时间也会实时跟着变。',
              ]"
            />
          </div>
          <div class="inv-kpi-card-val">
            <template v-if="breakeven.breakEvenHoursCash !== null">
              上线 {{ breakeven.breakEvenHoursCash }} 小时
            </template>
            <template v-else>测算中</template>
          </div>
          <div class="inv-kpi-card-sub">
            <span
              class="inv-dot"
              :class="breakeven.currentNetCashProfitCny >= 0 ? 'inv-dot--emerald' : 'inv-dot--amber'"
            ></span>
            <span>{{ breakeven.breakEvenIsProjected ? '按当前速度预计回本' : '全部现金投入已赚回' }}</span>
            <span>·</span>
            <span>跑满 ${{ breakeven.breakEvenOfficialUsd.toFixed(0) }} 官方额度即回本</span>
          </div>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>每 $1 官方额度真实成本</span>
            <ChartHelpPopover
              title="每 $1 官方额度花你多少人民币？"
              what="衡量你号池拿货与运营效率的最核心指标：交付客户价值 $1（约 ¥6.73）的官方额度，你自己实际花了几毛钱。"
              :how="[
                '「按天分摊」只算已过去这几天的号租和机器折旧（约 ¥0.079 / $1）；',
                '「按总付现」把还没用完的整月买号钱 ¥1,272 全算进来（约 ¥0.452 / $1）；',
                '哪怕按最严格的「总付现」算，也远低于你卖给客户的 0.30x（约 ¥2.02 / $1）。',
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
            <span>
              仅相当于官方价
              {{
                (accountingMode === 'accrued'
                  ? report.accruedEffectiveMultiplier
                  : report.cashEffectiveMultiplier
                ).toFixed(3)
              }}x
            </span>
            <span>·</span>
            <span>总付现 {{ formatCny(report.totalCashCny) }}</span>
          </div>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>当前累计净赚 ({{ breakevenMultiplier.toFixed(2) }}x 售价)</span>
            <ChartHelpPopover
              title="当前累计净赚"
              what="累计向客户实收的总金额，减去你的成本之后的净落袋利润。"
              :how="[
                '右上角选「按天分摊成本」看的是经营净利；',
                '选「按总付现成本」看的是把买号本金 ¥1,272 全扣完后净落袋的现金；',
                '回本倍数 = 累计实收 ÷ 总付现本金。',
              ]"
            />
          </div>
          <div
            class="inv-kpi-card-val"
            :style="{ color: activeNetProfitCny >= 0 ? 'var(--inv-emerald)' : 'var(--inv-rose)' }"
          >
            {{ activeNetProfitCny >= 0 ? '+' : '' }}{{ formatCny(activeNetProfitCny, 0) }}
          </div>
          <div class="inv-kpi-card-sub">
            <span class="inv-dot inv-dot--emerald"></span>
            <span>本金已赚回 {{ (breakeven.currentRevenueCny / Math.max(1, report.totalCashCny)).toFixed(2) }} 倍</span>
            <span>·</span>
            <span>累计实收 {{ formatCny(breakeven.currentRevenueCny, 0) }}</span>
          </div>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>按当前速度 30 天预计净赚</span>
            <ChartHelpPopover
              title="30 天预计净赚怎么推算的？"
              what="按照这几天真实的日均收入速度，扣除整月号源与服务器开支后，跑满 30 天预计能赚多少钱。"
              :how="[
                '日均实收根据生产日志真实消耗速率折算；',
                '如果后续客户增加或掉线率变化，可切到「定价与缓存盈亏表」拖动滑块做精细测算。',
              ]"
              align="right"
            />
          </div>
          <div class="inv-kpi-card-val">
            {{ formatCny(breakeven.projected30dNetProfitCny, 0) }}
            <span class="text-xs font-normal ml-0.5" style="color: var(--inv-muted)">/ 月</span>
          </div>
          <div class="inv-kpi-card-sub">
            <span>日均实收 {{ formatCny(breakeven.dailyRevenueRunRateCny, 0) }}</span>
            <span>·</span>
            <span>日均分摊成本 {{ formatCny(breakeven.dailyAccruedCostRunRateCny, 1) }}</span>
          </div>
        </div>
      </section>

      <!-- ==================== 视图 1：回本曲线 + 每 $1 成本拆解 + 利润影响因素排行 ==================== -->
      <template v-if="activeTab === 'breakeven'">
        <!-- 上排宽屏 7 + 5 双栏：左 7 列「投入成本 vs 累计收入回本曲线」 + 右 5 列「每 $1 额度成本花在哪了」 -->
        <section class="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <!-- 左 7 列：回本曲线 -->
          <div class="inv-bento-card lg:col-span-7">
            <div class="inv-bento-head">
              <div class="inv-bento-title">
                <span>投入成本 vs 累计收入（回本拐点曲线）</span>
                <ChartHelpPopover
                  title="这张回本曲线怎么看？"
                  what="直观对比「你分批掏出去买号买机器的钱」和「客户调用累计付给你的钱」。"
                  :how="[
                    '红色阶梯线：每次补号或买机器，成本线就会往上跳一格（目前停在 ¥1,272）；',
                    '蓝紫色上升线：累计收到的钱（虚线部分是未来 48 小时预计收入）；',
                    '绿点（回本点）：蓝线穿过红线的那一刻，你的本金就全部赚回来了！右上角可试着切换 0.10x~0.40x 看降价后多久回本。',
                  ]"
                />
              </div>

              <div class="flex flex-wrap items-center gap-2.5">
                <div class="hidden sm:flex items-center gap-2.5 text-[11px]" style="color: var(--inv-muted)">
                  <span class="inline-flex items-center gap-1">
                    <span class="inline-block h-0.5 w-3" style="background: var(--inv-accent)"></span>
                    <span>累计实收</span>
                  </span>
                  <span class="inline-flex items-center gap-1">
                    <span class="inline-block h-0.5 w-3" style="background: var(--inv-rose)"></span>
                    <span>买号与机器总投入</span>
                  </span>
                  <span class="inline-flex items-center gap-1">
                    <span class="inline-block h-0.5 w-3 border-t border-dashed" style="border-color: var(--inv-muted)"></span>
                    <span>按天分摊成本</span>
                  </span>
                </div>

                <div class="inv-segmented" role="group" aria-label="试算不同售价倍率">
                  <button
                    v-for="m in [0.1, 0.2, 0.3, 0.4]"
                    :key="m"
                    type="button"
                    class="inv-segmented-btn !py-0.5 !px-2 !text-[11px]"
                    :class="{ 'inv-segmented-btn--active': Math.abs(breakevenMultiplier - m) < 0.01 }"
                    @click="breakevenMultiplier = m"
                  >
                    {{ m.toFixed(2) }}x
                  </button>
                </div>
              </div>
            </div>

            <svg class="w-full h-[184px] overflow-visible select-none" viewBox="0 0 740 184">
              <g v-for="tk in beGeom.yTicks" :key="tk.val">
                <line
                  x1="48"
                  :y1="tk.y"
                  x2="726"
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

              <!-- 未来 48h 收入波动范围 -->
              <path :d="beGeom.forecastFanPath" fill="var(--inv-accent)" opacity="0.11" />

              <!-- 按天分摊成本虚线 -->
              <path
                :d="beGeom.accruedLinePath"
                fill="none"
                stroke="var(--inv-muted)"
                stroke-width="1.3"
                stroke-dasharray="4 3"
                opacity="0.7"
              />

              <!-- 分批现金总投入红线 -->
              <path
                :d="beGeom.capexStepPath"
                fill="none"
                stroke="var(--inv-rose)"
                stroke-width="2"
                opacity="0.9"
              />

              <!-- 历史累计实收 -->
              <path
                :d="beGeom.histRevPath"
                fill="none"
                stroke="var(--inv-accent)"
                stroke-width="2.3"
                stroke-linecap="round"
              />

              <!-- 未来 48h 预计实收 -->
              <path
                :d="beGeom.forecastRevPath"
                fill="none"
                stroke="var(--inv-accent)"
                stroke-width="2"
                stroke-dasharray="5 3.5"
              />

              <!-- 当前时刻分割线 -->
              <line
                :x1="beGeom.nowX"
                y1="14"
                :x2="beGeom.nowX"
                y2="160"
                stroke="var(--inv-ink)"
                stroke-opacity="0.22"
                stroke-dasharray="3 3"
              />
              <circle
                :cx="beGeom.nowX"
                :cy="beGeom.nowRevY"
                r="4"
                fill="var(--inv-stage-bg)"
                stroke="var(--inv-accent)"
                stroke-width="2.2"
              />

              <!-- 回本交汇点标注 -->
              <g v-if="beGeom.crossover">
                <circle
                  :cx="beGeom.crossover.x"
                  :cy="beGeom.crossover.y"
                  r="7"
                  fill="var(--inv-emerald)"
                  opacity="0.2"
                />
                <circle
                  :cx="beGeom.crossover.x"
                  :cy="beGeom.crossover.y"
                  r="3.8"
                  fill="var(--inv-emerald)"
                  stroke="var(--inv-stage-bg)"
                  stroke-width="1.5"
                />
                <rect
                  :x="Math.min(585, Math.max(54, beGeom.crossover.x - 62))"
                  :y="Math.max(14, beGeom.crossover.y - 25)"
                  width="124"
                  height="17"
                  rx="4"
                  fill="var(--inv-ink)"
                />
                <text
                  :x="Math.min(585, Math.max(54, beGeom.crossover.x - 62)) + 62"
                  :y="Math.max(14, beGeom.crossover.y - 25) + 11.5"
                  text-anchor="middle"
                  fill="var(--inv-stage-bg)"
                  class="text-[9.5px] font-semibold font-mono"
                >
                  {{ breakeven.breakEvenHoursCash }}h 赚回全部本金
                </text>
              </g>

              <!-- X 轴刻度 -->
              <text
                v-for="xl in beGeom.xLabels"
                :key="xl.idx"
                :x="xl.x"
                y="177"
                text-anchor="middle"
                class="fill-[var(--inv-faint)] text-[9.5px] font-mono"
              >
                {{ xl.label }}
              </text>
            </svg>
          </div>

          <!-- 右 5 列：每 $1 额度成本拆解瀑布图 -->
          <div class="inv-bento-card lg:col-span-5">
            <div class="inv-bento-head">
              <div class="inv-bento-title">
                <span>每 $1 官方额度成本花在哪了</span>
                <ChartHelpPopover
                  title="成本拆解图怎么看？"
                  what="把每交付 $1 官方额度的成本一层层拆开，看清楚钱到底损耗在哪个环节，并和你的售价对比。"
                  :how="[
                    '最左边是假定 Plus 号 24 小时不眠不休 100% 跑满的极限底价（约 2 分钱）；',
                    '中间依次加上：夜间没人用的空闲损耗、Pro 5x 大号分摊、401 掉线损耗、代理与服务器费用；',
                    '倒数第二根蓝柱是你的真实总成本，最右边绿柱是你收客户的钱——两根柱子的高度差就是你的暴利空间！',
                  ]"
                  align="right"
                />
              </div>
              <span class="text-[11px] font-medium" style="color: var(--inv-emerald)">
                毛利率
                {{
                  breakevenMultiplier * report.fxCnyPerUsd > 0
                    ? (
                        ((breakevenMultiplier * report.fxCnyPerUsd -
                          (accountingMode === 'accrued'
                            ? report.accruedUnitCnyPerUsd
                            : report.cashUnitCnyPerUsd)) /
                          (breakevenMultiplier * report.fxCnyPerUsd)) *
                        100
                      ).toFixed(1)
                    : '0'
                }}%
              </span>
            </div>

            <svg class="w-full h-[184px] overflow-visible select-none" viewBox="0 0 470 184">
              <line
                v-for="gy in [22, 62, 102, 142]"
                :key="gy"
                x1="18"
                :y1="gy"
                x2="456"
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
                  class="fill-[var(--inv-ink)] text-[9px] font-semibold font-mono"
                >
                  {{ col.valText }}
                </text>

                <text
                  :x="col.x + col.w / 2"
                  y="160"
                  text-anchor="middle"
                  class="fill-[var(--inv-ink-secondary)] text-[9px] font-medium"
                >
                  {{ col.shortLabel }}
                </text>
                <text
                  :x="col.x + col.w / 2"
                  y="173"
                  text-anchor="middle"
                  class="fill-[var(--inv-faint)] text-[8px]"
                >
                  {{ col.sublabel }}
                </text>
              </g>

              <line x1="16" y1="145" x2="458" y2="145" stroke="var(--inv-border-strong)" />
            </svg>
          </div>
        </section>

        <!-- 下排宽屏双列 2×3：哪些因素最影响每月利润 -->
        <section class="inv-bento-card">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>哪些因素最影响你的每月利润？（影响大小排行）</span>
              <ChartHelpPopover
                title="利润影响因素排行怎么看？"
                what="排在越前面的因素，一旦发生波动，对你每月少赚或多赚的影响越大，帮你抓大放小。"
                :how="[
                  '中间竖线代表当前基准每月利润；',
                  '往左的红条越长，代表这件事变差时你会少赚越多（比如客户端不走缓存、或者被迫降价）；',
                  '往右的蓝条越长，代表这件事做好后你能多赚越多。你会发现「控制客户端缓存率」比「买号便宜几块钱」重要得多！',
                ]"
              />
            </div>
            <span class="text-xs tabular-nums" style="color: var(--inv-muted)">
              按 {{ simInput.seats }} 人团队基准测算（月净赚 {{ formatCny(tornadoBars[0]?.baselineProfitCny ?? 0, 0) }}）
            </span>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2.5">
            <div v-for="(bar, idx) in tornadoBars" :key="bar.key" class="flex flex-col gap-0.5">
              <div class="flex items-center justify-between text-xs">
                <span class="font-medium" style="color: var(--inv-ink)">
                  <span class="font-mono text-[11px] mr-1" style="color: var(--inv-faint)">#{{ idx + 1 }}</span>
                  {{ bar.label }}
                </span>
                <span class="font-mono text-[11px] tabular-nums" style="color: var(--inv-muted)">
                  波动差 ¥{{ Math.round(bar.swingCny).toLocaleString() }}
                </span>
              </div>

              <div class="relative h-4 w-full rounded overflow-hidden" style="background: var(--inv-surface-subtle)">
                <div
                  class="absolute top-0 bottom-0 w-px z-10"
                  style="left: 50%; background: var(--inv-ink); opacity: 0.3"
                ></div>

                <div
                  v-if="bar.deltaDownCny < 0"
                  class="absolute top-0.5 bottom-0.5 rounded-l"
                  :style="{
                    right: '50%',
                    width: `${Math.min(48, (Math.abs(bar.deltaDownCny) / tornadoMaxAbs) * 48)}%`,
                    background: 'var(--inv-rose)',
                    opacity: 0.82,
                  }"
                ></div>

                <div
                  v-if="bar.deltaUpCny > 0"
                  class="absolute top-0.5 bottom-0.5 rounded-r"
                  :style="{
                    left: '50%',
                    width: `${Math.min(48, (bar.deltaUpCny / tornadoMaxAbs) * 48)}%`,
                    background: 'var(--inv-accent)',
                    opacity: 0.86,
                  }"
                ></div>
              </div>

              <div class="flex justify-between text-[10.5px] tabular-nums" style="color: var(--inv-faint)">
                <span>
                  ↓ {{ bar.lowScenarioLabel }} ({{ bar.deltaDownCny >= 0 ? '+' : '' }}¥{{ Math.round(bar.deltaDownCny).toLocaleString() }})
                </span>
                <span>
                  ↑ {{ bar.highScenarioLabel }} (+¥{{ Math.round(bar.deltaUpCny).toLocaleString() }})
                </span>
              </div>
            </div>
          </div>
        </section>
      </template>

      <!-- ==================== 视图 2：定价与缓存盈亏速查表（宽屏 4 + 8 单屏） ==================== -->
      <section v-else-if="activeTab === 'phase'" class="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <!-- 左 4 列：团队规模与成本滑块 -->
        <div class="inv-bento-card lg:col-span-4 justify-between gap-3">
          <div>
            <div class="inv-bento-head">
              <div class="inv-bento-title">
                <span>客户规模与拿货成本试算</span>
                <ChartHelpPopover
                  title="左边这组滑块怎么用？"
                  what="准备接新团队或改价前，拖一下人数、调用频率和买号单价，系统自动帮你算需要配多少个 Plus 号和代理 IP。"
                  :how="[
                    '右侧的盈亏速查表会跟着你的滑块实时重算；',
                    '默认严格按「1 个住宅代理 IP 最多绑 4 个号」配齐防封代理成本。',
                  ]"
                />
              </div>
            </div>

            <div class="grid grid-cols-2 gap-x-3.5 gap-y-3 mt-1">
              <label class="inv-slider-group">
                <div class="flex justify-between text-xs">
                  <span style="color: var(--inv-muted)">使用人数</span>
                  <span class="font-semibold tabular-nums">{{ simInput.seats }} 人</span>
                </div>
                <input v-model.number="simInput.seats" type="range" min="5" max="300" step="5" class="inv-range" />
              </label>

              <label class="inv-slider-group">
                <div class="flex justify-between text-xs">
                  <span style="color: var(--inv-muted)">每人每天调用</span>
                  <span class="font-semibold tabular-nums">{{ simInput.dailyReqsPerSeat }} 次</span>
                </div>
                <input v-model.number="simInput.dailyReqsPerSeat" type="range" min="40" max="500" step="10" class="inv-range" />
              </label>

              <label class="inv-slider-group">
                <div class="flex justify-between text-xs">
                  <span style="color: var(--inv-muted)">预计缓存率</span>
                  <span class="font-semibold tabular-nums">{{ simInput.cacheHitPct }}%</span>
                </div>
                <input v-model.number="simInput.cacheHitPct" type="range" min="50" max="98" step="1" class="inv-range" />
              </label>

              <label class="inv-slider-group">
                <div class="flex justify-between text-xs">
                  <span style="color: var(--inv-muted)">超长对话占比</span>
                  <span class="font-semibold tabular-nums">{{ simInput.longContextPct }}%</span>
                </div>
                <input v-model.number="simInput.longContextPct" type="range" min="0" max="45" step="1" class="inv-range" />
              </label>

              <label class="inv-slider-group">
                <div class="flex justify-between text-xs">
                  <span style="color: var(--inv-muted)">每月掉线预留</span>
                  <span class="font-semibold tabular-nums">{{ simInput.attritionPct }}%</span>
                </div>
                <input v-model.number="simInput.attritionPct" type="range" min="0" max="40" step="2" class="inv-range" />
              </label>

              <label class="inv-slider-group">
                <div class="flex justify-between text-xs">
                  <span style="color: var(--inv-muted)">Plus 拿货单价</span>
                  <span class="font-semibold tabular-nums">¥{{ simInput.plusUnitCostCny.toFixed(1) }}</span>
                </div>
                <input v-model.number="simInput.plusUnitCostCny" type="range" min="4" max="35" step="0.5" class="inv-range" />
              </label>
            </div>
          </div>

          <div class="p-3 rounded-xl flex flex-col gap-1.5 text-xs tabular-nums" style="background: var(--inv-surface-subtle); border: 1px solid var(--inv-border)">
            <div class="flex justify-between">
              <span style="color: var(--inv-muted)">建议配号与代理</span>
              <strong style="color: var(--inv-ink)">
                {{ simResult.recommendedPlusAccounts }} 个 Plus + {{ simResult.recommendedResidentialIps }} 个住宅 IP
              </strong>
            </div>
            <div class="flex justify-between">
              <span style="color: var(--inv-muted)">可扛并发 / 月总成本</span>
              <span>{{ simResult.concurrencySlots }} 路并发 · 成本 {{ formatCny(simResult.totalMonthlyCostCny) }}/月</span>
            </div>
            <div class="flex justify-between pt-1 border-t text-[13px]" style="border-color: var(--inv-hairline)">
              <span class="font-medium" style="color: var(--inv-accent)">按 0.30x 卖每月净赚</span>
              <strong style="color: var(--inv-accent)">
                {{ formatCny(simResult.monthlyProfitCny, 0) }} (利润率 {{ simResult.grossMarginPct }}%)
              </strong>
            </div>
          </div>
        </div>

        <!-- 右 8 列：不同缓存率与定价下的每月盈亏速查表 -->
        <div class="inv-bento-card lg:col-span-8">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>不同缓存率与定价下的每月盈亏速查表</span>
              <ChartHelpPopover
                title="这张定价盈亏表怎么看？"
                what="帮你直观防坑：给企业报包月价或按量折扣时，万一对方用的客户端缓存很差（比如只有 60%），你会不会亏本倒贴？"
                :how="[
                  '每一行代表客户不同的缓存命中率（越往上越省额度，越往下越费号）；',
                  '每一列代表你收客户的价格（右上角可切换「按人包月」或「按量倍率」）；',
                  '红色格子 = 亏本倒贴，黄色 = 微利保本，深蓝 = 稳赚高毛利；最右列直接告诉你保本最低不能低于多少钱。',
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
                按人包月收费
              </button>
              <button
                type="button"
                class="inv-segmented-btn !py-1 !px-2.5 !text-xs"
                :class="{ 'inv-segmented-btn--active': phaseMode === 'usage_multiplier' }"
                @click="phaseMode = 'usage_multiplier'"
              >
                按量倍率收费
              </button>
            </div>
          </div>

          <div class="overflow-x-auto">
            <table class="inv-phase-grid">
              <thead>
                <tr>
                  <th class="text-left">缓存命中率 \ 你的定价</th>
                  <th v-for="col in phaseMatrix.priceCols" :key="col.key">{{ col.label }}</th>
                  <th class="text-right">保本最低价</th>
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
                    <div class="font-mono text-[10px] opacity-80">
                      {{ cell.monthlyProfitCny < 0 ? '亏钱' : `赚 ${cell.marginPct}%` }}
                    </div>
                  </td>
                  <td class="text-right font-mono text-xs font-semibold whitespace-nowrap pl-2" style="color: var(--inv-ink)">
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

      <!-- ==================== 视图 3：采购账单明细与各批次对比（宽屏 8 + 4 单屏） ==================== -->
      <section v-else class="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <!-- 左 8 列：采购账单明细 -->
        <div class="inv-bento-card lg:col-span-8">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>真实采购账单与回本明细</span>
              <ChartHelpPopover
                title="采购账单明细怎么看？"
                what="记录你买每一批账号、代理 IP、服务器和域名花的真金白银，并自动关联线上账号看哪批最赚钱。"
                :how="[
                  '「在线/掉线」自动读取你关联的账号 ID 区间实时状态；',
                  '「已跑出额度」是这批号上线以来实际贡献的官方等价美金；',
                  '「回本倍数」越高，说明这批号买得越值！点右上角「+ 记一笔支出」可随时录入新买的一批号。',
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
                  <th>采购项目</th>
                  <th>实付金额</th>
                  <th>在线 / 掉线</th>
                  <th>已跑出额度</th>
                  <th>每 $1 成本</th>
                  <th class="text-right">回本倍数 / 操作</th>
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
                      {{ row.item.cycleDays >= 360 ? '按年固定开支' : '按月固定开支' }}
                    </span>
                  </td>
                  <td>
                    <span v-if="row.estimatedProducedUsd > 0">
                      {{ formatUsd(row.estimatedProducedUsd) }}
                    </span>
                    <span v-else style="color: var(--inv-faint)">—</span>
                  </td>
                  <td>
                    <span v-if="row.unitCashCnyPerUsd !== null">
                      ¥{{ row.unitCashCnyPerUsd.toFixed(3) }}
                    </span>
                    <span v-else style="color: var(--inv-faint)">—</span>
                  </td>
                  <td class="text-right">
                    <span
                      v-if="row.roiMultiple !== null"
                      class="font-semibold mr-2.5"
                      style="color: var(--inv-accent)"
                    >
                      {{ row.roiMultiple.toFixed(1) }}倍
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

        <!-- 右 4 列：各批次账号性价比与补号建议 -->
        <div class="inv-bento-card lg:col-span-4">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>各批次账号性价比对比</span>
              <ChartHelpPopover
                title="以后补号买哪种最划算？"
                what="把你买过的不同渠道、不同套餐（试用 Plus、标准 Plus、Pro 5x 大号）拉出来比一比单价、存活率和回本倍数。"
                :how="[
                  '日常自动扩容首选「¥10 左右标准 Plus 号」：存活率高、回本快；',
                  '「¥4.3 试用号」利润率极高，但要做好约 18% 掉线重补的准备；',
                  '「Pro 5x 大号」没有 5 小时限额，适合留 1 个专门扛突发高峰。',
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
                  已赚 {{ cohort.roiMultiple.toFixed(1) }} 倍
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
                  <span class="text-[10px] mr-1" style="color: var(--inv-faint)">单号产出</span>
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

      <!-- 新增采购支出弹窗 -->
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
            <h3 class="text-base font-semibold">记一笔新采购支出</h3>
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
              <span style="color: var(--inv-muted)">类别</span>
              <select v-model="draft.category" class="input py-2 text-sm">
                <option value="account">账号批次</option>
                <option value="proxy">住宅代理 IP</option>
                <option value="server">服务器</option>
                <option value="domain">域名</option>
                <option value="other">其他</option>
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
            <button type="submit" class="inv-btn-primary">保存记账</button>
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
import type { AccountListItem, AccountUsageInfo, DashboardStats, TrendDataPoint } from '@/types'
import {
  DEFAULT_FX_CNY_PER_USD,
  DEFAULT_SELL_MULTIPLIER,
  createDefaultCostLedger,
  evaluateLedgerWithTelemetry,
  loadCostLedgerFromStorage,
  saveCostLedgerToStorage,
  simulatePodSizing,
  summarizePoolHeadroom,
  type CostAccountingMode,
  type LedgerCategory,
} from '@/custom/shared/costEngine'
import {
  buildBreakEvenTrajectory,
  buildCohortEfficiencyFrontier,
  buildProfitabilityPhaseMatrix,
  buildTornadoSensitivity,
  buildUnitCostWaterfall,
  type PhasePricingMode,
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
const breakevenMultiplier = ref<number>(DEFAULT_SELL_MULTIPLIER)
const phaseMode = ref<PhasePricingMode>('seat_monthly')
const showAddModal = ref(false)

const ledgerStore = ref(loadCostLedgerFromStorage())
const stats = ref<(DashboardStats & { uptime?: number }) | null>(null)
const hourlyTrend = ref<TrendDataPoint[]>([])
const accounts = ref<AccountListItem[]>([])
const usageMap = ref<Record<string, AccountUsageInfo>>({})

const simInput = reactive({
  seats: 50,
  dailyReqsPerSeat: 180,
  cacheHitPct: 95,
  longContextPct: 10,
  attritionPct: 12,
  sellMultiplier: DEFAULT_SELL_MULTIPLIER,
  plusUnitCostCny: 10.1,
  proxyUnitCostCny: 19.8,
  serverMonthlyCny: 117,
  fxCnyPerUsd: DEFAULT_FX_CNY_PER_USD,
})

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
    sellMultiplier: breakevenMultiplier.value,
  }),
)

const breakeven = computed(() =>
  buildBreakEvenTrajectory({
    ledger: ledgerStore.value,
    report: report.value,
    hourlyTrend: hourlyTrend.value,
    accounts: accounts.value,
    sellMultiplier: breakevenMultiplier.value,
  }),
)

const activeNetProfitCny = computed(() =>
  accountingMode.value === 'accrued'
    ? breakeven.value.currentNetAccruedProfitCny
    : breakeven.value.currentNetCashProfitCny,
)

const waterfallSteps = computed(() =>
  buildUnitCostWaterfall({
    report: report.value,
    mode: accountingMode.value,
    sellMultiplier: breakevenMultiplier.value,
    errorAccounts: poolHeadroom.value.errorAccounts || 4,
    totalAccounts: accounts.value.length || 37,
  }),
)

const simResult = computed(() =>
  simulatePodSizing({
    ...simInput,
    fxCnyPerUsd: ledgerStore.value.fxCnyPerUsd || DEFAULT_FX_CNY_PER_USD,
  }),
)

const tornadoBars = computed(() =>
  buildTornadoSensitivity({
    ...simInput,
    fxCnyPerUsd: ledgerStore.value.fxCnyPerUsd || DEFAULT_FX_CNY_PER_USD,
  }),
)

const tornadoMaxAbs = computed(() =>
  Math.max(
    1000,
    ...tornadoBars.value.map((b) => Math.max(Math.abs(b.deltaDownCny), Math.abs(b.deltaUpCny))),
  ),
)

const phaseMatrix = computed(() =>
  buildProfitabilityPhaseMatrix(
    {
      ...simInput,
      fxCnyPerUsd: ledgerStore.value.fxCnyPerUsd || DEFAULT_FX_CNY_PER_USD,
    },
    phaseMode.value,
  ),
)

const cohortFrontier = computed(() => buildCohortEfficiencyFrontier(report.value))

// ==================== SVG 几何坐标计算（宽屏紧凑高宽比） ====================

const beGeom = computed(() => {
  const pts = breakeven.value.points
  const left = 48
  const right = 726
  const top = 16
  const bottom = 160
  const w = right - left
  const h = bottom - top

  const maxYRaw = Math.max(
    breakeven.value.totalCashCostCny * 1.25,
    ...pts.map((p) => Math.max(p.revenueUpperCny, p.cumulativeCashCostCny)),
    2000,
  )
  const niceMax = Math.ceil(maxYRaw / 2000) * 2000

  const xOf = (idx: number) => left + (idx / Math.max(1, pts.length - 1)) * w
  const yOf = (v: number) => bottom - (Math.max(0, Math.min(niceMax, v)) / niceMax) * h

  const yTicks = [0, 0.5, 1].map((r) => {
    const val = Math.round(niceMax * r)
    const label = val >= 10000 ? `${(val / 1000).toFixed(0)}k` : String(val)
    return { val, label, y: yOf(val) }
  })

  let capexStepPath = ''
  pts.forEach((p, i) => {
    const x = xOf(i).toFixed(1)
    const y = yOf(p.cumulativeCashCostCny).toFixed(1)
    capexStepPath += i === 0 ? `M ${x} ${y}` : ` H ${x} V ${y}`
  })

  const accruedLinePath = pts
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(p.cumulativeAccruedCostCny).toFixed(1)}`,
    )
    .join(' ')

  const histPts = pts.map((p, idx) => ({ p, idx })).filter(({ p }) => !p.isForecast)
  const histRevPath = histPts
    .map(
      ({ p, idx }, i) =>
        `${i === 0 ? 'M' : 'L'} ${xOf(idx).toFixed(1)} ${yOf(p.cumulativeRevenueCny).toFixed(1)}`,
    )
    .join(' ')

  const nowIdx = pts.findIndex((p) => p.isNow)
  const forePts = pts
    .map((p, idx) => ({ p, idx }))
    .filter(({ p, idx }) => p.isForecast || idx === nowIdx)
  const forecastRevPath = forePts
    .map(
      ({ p, idx }, i) =>
        `${i === 0 ? 'M' : 'L'} ${xOf(idx).toFixed(1)} ${yOf(p.cumulativeRevenueCny).toFixed(1)}`,
    )
    .join(' ')

  const upFan = forePts.map(
    ({ p, idx }) => `${xOf(idx).toFixed(1)},${yOf(p.revenueUpperCny).toFixed(1)}`,
  )
  const lowFan = [...forePts]
    .reverse()
    .map(({ p, idx }) => `${xOf(idx).toFixed(1)},${yOf(p.revenueLowerCny).toFixed(1)}`)
  const forecastFanPath = upFan.length > 1 ? `M ${[...upFan, ...lowFan].join(' L ')} Z` : ''

  let crossover: { x: number; y: number } | null = null
  let lastNeg = -1
  for (let i = 0; i < pts.length; i += 1) {
    if (pts[i].netCashProfitCny < 0) lastNeg = i
  }
  if (lastNeg >= 0 && lastNeg + 1 < pts.length) {
    const p0 = pts[lastNeg]
    const p1 = pts[lastNeg + 1]
    const dy = p1.netCashProfitCny - p0.netCashProfitCny
    const frac = dy > 1e-6 ? Math.max(0, Math.min(1, -p0.netCashProfitCny / dy)) : 0
    const cx = xOf(lastNeg) + frac * (xOf(lastNeg + 1) - xOf(lastNeg))
    const cy = yOf(p1.cumulativeCashCostCny)
    crossover = { x: cx, y: cy }
  }

  const xLabels = [
    0,
    Math.floor(Math.max(1, nowIdx) / 2),
    Math.max(0, nowIdx),
    pts.length - 4,
    pts.length - 1,
  ]
    .filter((v, i, arr) => v >= 0 && v < pts.length && arr.indexOf(v) === i)
    .map((idx) => ({
      idx,
      x: xOf(idx),
      label: pts[idx]?.label ?? '',
    }))

  return {
    yTicks,
    capexStepPath,
    accruedLinePath,
    histRevPath,
    forecastRevPath,
    forecastFanPath,
    nowX: xOf(Math.max(0, nowIdx)),
    nowRevY: yOf(pts[Math.max(0, nowIdx)]?.cumulativeRevenueCny ?? 0),
    crossover,
    xLabels,
  }
})

const waterfallGeom = computed(() => {
  const steps = waterfallSteps.value
  const left = 18
  const right = 456
  const top = 22
  const bottom = 145
  const w = right - left
  const h = bottom - top

  const maxVal = Math.max(0.8, ...steps.map((s) => Math.max(s.startCny, s.endCny))) * 1.12
  const slotW = w / Math.max(1, steps.length)
  const barW = Math.min(36, slotW * 0.58)
  // 采用 0.52 幂次视觉缩放，既保留真实阶梯递进关系，又让几分钱的分项成本与 ¥2.02 实收柱同屏清晰可读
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
    '项目名称',
    '类别',
    '实付金额(CNY)',
    '按天分摊(CNY)',
    '已跑出额度(USD)',
    '每$1成本(CNY/USD)',
    '回本倍数',
  ]
  const lines = report.value.rows.map((r) => [
    `"${r.item.name.replace(/"/g, '""')}"`,
    r.item.category,
    r.item.amountCny.toFixed(2),
    r.accruedCny.toFixed(2),
    r.estimatedProducedUsd.toFixed(2),
    r.unitCashCnyPerUsd !== null ? r.unitCashCnyPerUsd.toFixed(3) : '',
    r.roiMultiple !== null ? `${r.roiMultiple.toFixed(1)}x` : '',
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
    const now = new Date()
    const startDate = new Date(now.getTime() - 7 * 86_400_000).toISOString().slice(0, 10)
    const endDate = now.toISOString().slice(0, 10)

    const [snapRes, statsRes, accRes] = await Promise.allSettled([
      typeof adminAPI.dashboard?.getSnapshotV2 === 'function'
        ? adminAPI.dashboard.getSnapshotV2({
            start_date: startDate,
            end_date: endDate,
            granularity: 'hour',
            include_stats: true,
            include_trend: true,
          })
        : Promise.resolve(null),
      adminAPI.dashboard.getStats(),
      adminAPI.accounts.list(1, 200),
    ])

    if (snapRes.status === 'fulfilled' && snapRes.value) {
      if (snapRes.value.stats) stats.value = snapRes.value.stats
      if (snapRes.value.trend) hourlyTrend.value = snapRes.value.trend
    } else if (statsRes.status === 'fulfilled') {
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
.inv-table--compact th,
.inv-table--compact td {
  padding-top: 0.48rem;
  padding-bottom: 0.48rem;
  font-size: 0.78125rem;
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
  background: rgba(225, 29, 72, 0.11);
  border-color: rgba(225, 29, 72, 0.28);
  color: var(--inv-rose);
}

.inv-phase-cell--breakeven {
  background: rgba(245, 158, 11, 0.11);
  border-color: rgba(245, 158, 11, 0.28);
  color: var(--inv-amber);
}

.inv-phase-cell--healthy {
  background: rgba(67, 56, 202, 0.07);
  border-color: rgba(67, 56, 202, 0.18);
  color: var(--inv-ink);
}

.inv-phase-cell--prime {
  background: rgba(67, 56, 202, 0.15);
  border-color: rgba(67, 56, 202, 0.34);
  color: var(--inv-accent);
}

.inv-slider-group {
  display: flex;
  flex-direction: column;
  gap: 0.32rem;
}

.inv-range {
  width: 100%;
  height: 4px;
  border-radius: 9999px;
  accent-color: var(--inv-accent);
  cursor: pointer;
}
</style>
