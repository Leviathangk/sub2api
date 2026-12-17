<template>
  <AppLayout>
    <div v-if="isAdmin" class="inv-page">
      <!-- 页眉 -->
      <header class="inv-masthead">
        <div>
          <div class="inv-eyebrow">
            <span class="inv-dot inv-dot--indigo"></span>
            <span>UNIT ECONOMICS &amp; BREAK-EVEN ECONOMETRICS · 单元经济学与盈亏计量引擎</span>
          </div>
          <h1 class="inv-title">成本与盈亏分析</h1>
          <p class="inv-subtitle">
            追踪阶梯资本支出 (CapEx) 与实扣营收的动态盈亏拐点，拆解单刀真实成本瀑布、龙卷风弹性与二维定价毛利等高线相图。
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <div class="inv-segmented" role="tablist" aria-label="核算口径">
            <button
              type="button"
              class="inv-segmented-btn"
              :class="{ 'inv-segmented-btn--active': accountingMode === 'accrued' }"
              @click="accountingMode = 'accrued'"
            >
              权责摊销
            </button>
            <button
              type="button"
              class="inv-segmented-btn"
              :class="{ 'inv-segmented-btn--active': accountingMode === 'cash' }"
              @click="accountingMode = 'cash'"
            >
              现金回本
            </button>
          </div>

          <button type="button" class="inv-btn-ghost" @click="exportLedgerCsv">
            <span>导出台账 CSV</span>
          </button>

          <button type="button" class="inv-btn-primary" @click="openAddModal">
            <span>+ 记录支出</span>
          </button>
        </div>
      </header>

      <!-- 页内三域量化分析下划线二级 Tab -->
      <div class="inv-inner-tabs" role="tablist">
        <button
          type="button"
          class="inv-inner-tab"
          :class="{ 'inv-inner-tab--active': activeTab === 'breakeven' }"
          @click="activeTab = 'breakeven'"
        >
          盈亏拐点与成本归因
        </button>
        <button
          type="button"
          class="inv-inner-tab"
          :class="{ 'inv-inner-tab--active': activeTab === 'phase' }"
          @click="activeTab = 'phase'"
        >
          二维定价相图与扩容沙盘
        </button>
        <button
          type="button"
          class="inv-inner-tab"
          :class="{ 'inv-inner-tab--active': activeTab === 'ledger' }"
          @click="activeTab = 'ledger'"
        >
          分批采购台账与存活效率
        </button>
      </div>

      <!-- 4 栏核心单元经济学指标带 -->
      <section class="inv-kpi-band" aria-label="成本与盈亏核心计量指标">
        <div class="inv-kpi-item">
          <span class="inv-kpi-label">全额现金回本拐点 (Break-Even t*)</span>
          <div class="inv-kpi-value">
            <template v-if="breakeven.breakEvenHoursCash !== null">
              T+{{ breakeven.breakEvenHoursCash }}<span class="inv-kpi-unit">h</span>
            </template>
            <template v-else>测算中</template>
          </div>
          <div class="inv-kpi-meta">
            <span
              class="inv-dot"
              :class="breakeven.currentNetCashProfitCny >= 0 ? 'inv-dot--emerald' : 'inv-dot--amber'"
            ></span>
            <span>
              {{ breakeven.breakEvenIsProjected ? '外推预计达标' : '已跨越现金平衡线' }}
            </span>
            <span>·</span>
            <span>阈值 ${{ breakeven.breakEvenOfficialUsd.toFixed(0) }} 官方等价</span>
          </div>
        </div>

        <div class="inv-kpi-item">
          <span class="inv-kpi-label">
            {{ accountingMode === 'accrued' ? '权责单刀真实净成本' : '现金沉没单刀成本' }}
          </span>
          <div class="inv-kpi-value">
            ¥{{
              (accountingMode === 'accrued'
                ? report.accruedUnitCnyPerUsd
                : report.cashUnitCnyPerUsd
              ).toFixed(3)
            }}<span class="inv-kpi-unit">/ $</span>
          </div>
          <div class="inv-kpi-meta">
            <span>
              折合
              {{
                (accountingMode === 'accrued'
                  ? report.accruedEffectiveMultiplier
                  : report.cashEffectiveMultiplier
                ).toFixed(3)
              }}x 官方价
            </span>
            <span>·</span>
            <span>总支出 {{ formatCny(report.totalCashCny) }}</span>
          </div>
        </div>

        <div class="inv-kpi-item">
          <span class="inv-kpi-label">
            当前累计净利 ({{ breakevenMultiplier.toFixed(2) }}x 口径)
          </span>
          <div
            class="inv-kpi-value"
            :style="{
              color:
                activeNetProfitCny >= 0 ? 'var(--inv-ink)' : 'var(--inv-rose)',
            }"
          >
            {{ activeNetProfitCny >= 0 ? '+' : '' }}{{ formatCny(activeNetProfitCny, 0) }}
          </div>
          <div class="inv-kpi-meta">
            <span class="inv-dot inv-dot--emerald"></span>
            <span>现金回本 {{ (breakeven.currentRevenueCny / Math.max(1, report.totalCashCny)).toFixed(2) }}×</span>
            <span>·</span>
            <span>累计营收 {{ formatCny(breakeven.currentRevenueCny, 0) }}</span>
          </div>
        </div>

        <div class="inv-kpi-item">
          <span class="inv-kpi-label">日均净现金流与 30D 外推毛利</span>
          <div class="inv-kpi-value">
            {{ formatCny(breakeven.projected30dNetProfitCny, 0) }}
            <span class="inv-kpi-unit">/ 30d</span>
          </div>
          <div class="inv-kpi-meta">
            <span>日营收 {{ formatCny(breakeven.dailyRevenueRunRateCny, 0) }}</span>
            <span>·</span>
            <span>日摊销成本 {{ formatCny(breakeven.dailyAccruedCostRunRateCny, 1) }}</span>
          </div>
        </div>
      </section>

      <!-- ==================== TAB 1：盈亏拐点曲线 + 成本瀑布归因 + 龙卷风敏感度 ==================== -->
      <template v-if="activeTab === 'breakeven'">
        <!-- 图 1：阶梯资本投入 CapEx vs 累计实扣营收与盈亏拐点轨迹曲线 -->
        <section class="inv-econ-panel" aria-label="阶梯投入成本与累计营收盈亏平衡轨迹">
          <div class="inv-econ-head">
            <div>
              <div class="flex items-center gap-2">
                <h2 class="inv-section-title">
                  投入成本阶梯 (Step-CapEx) vs 累计实扣营收与盈亏平衡轨迹
                </h2>
                <span class="inv-formula-tag">
                  π(t) = U_off(t)·m_sell·FX − Σ C_batch·𝟙(t ≥ t_batch)
                </span>
              </div>
              <p class="text-xs mt-0.5" style="color: var(--inv-faint)">
                玫红阶梯线还原分批补号与基建投入时刻，钴靛蓝曲线为累计实扣营收及未来 7 日预测扇区；切换右上角倍率可实时观察盈亏拐点漂移。
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-3">
              <div class="flex items-center gap-3 text-xs" style="color: var(--inv-muted)">
                <span class="inline-flex items-center gap-1.5">
                  <span class="inline-block h-0.5 w-3.5" style="background: var(--inv-accent)"></span>
                  <span>累计实扣营收 (+48h 外推)</span>
                </span>
                <span class="inline-flex items-center gap-1.5">
                  <span class="inline-block h-0.5 w-3.5" style="background: var(--inv-rose)"></span>
                  <span>阶梯累计现金投入</span>
                </span>
                <span class="inline-flex items-center gap-1.5">
                  <span class="inline-block h-0.5 w-3.5 border-t border-dashed" style="border-color: var(--inv-muted)"></span>
                  <span>连续权责摊销成本</span>
                </span>
              </div>

              <div class="inv-segmented" role="group" aria-label="模拟售卖倍率">
                <button
                  v-for="m in [0.1, 0.2, 0.3, 0.4]"
                  :key="m"
                  type="button"
                  class="inv-segmented-btn"
                  :class="{ 'inv-segmented-btn--active': Math.abs(breakevenMultiplier - m) < 0.01 }"
                  @click="breakevenMultiplier = m"
                >
                  {{ m.toFixed(2) }}x
                </button>
              </div>
            </div>
          </div>

          <svg class="w-full h-[252px] overflow-visible select-none" viewBox="0 0 920 252">
            <!-- 水平网格线 -->
            <g v-for="tk in beGeom.yTicks" :key="tk.val">
              <line
                x1="58"
                :y1="tk.y"
                x2="904"
                :y2="tk.y"
                stroke="var(--inv-hairline)"
                stroke-width="1"
              />
              <text
                x="50"
                :y="tk.y + 3.5"
                text-anchor="end"
                class="fill-[var(--inv-faint)] text-[10.5px]"
                style="font-family: var(--inv-font-mono)"
              >
                ¥{{ tk.label }}
              </text>
            </g>

            <!-- 未来 7d 营收预测置信扇区 -->
            <path :d="beGeom.forecastFanPath" fill="var(--inv-accent)" opacity="0.11" />

            <!-- 连续权责摊销成本虚线 -->
            <path
              :d="beGeom.accruedLinePath"
              fill="none"
              stroke="var(--inv-muted)"
              stroke-width="1.4"
              stroke-dasharray="4 3"
              opacity="0.7"
            />

            <!-- 阶梯式累计现金投入 CapEx 红线 -->
            <path
              :d="beGeom.capexStepPath"
              fill="none"
              stroke="var(--inv-rose)"
              stroke-width="2"
              opacity="0.9"
            />

            <!-- 历史实测营收实线 -->
            <path
              :d="beGeom.histRevPath"
              fill="none"
              stroke="var(--inv-accent)"
              stroke-width="2.35"
              stroke-linecap="round"
            />

            <!-- 外推营收虚线 -->
            <path
              :d="beGeom.forecastRevPath"
              fill="none"
              stroke="var(--inv-accent)"
              stroke-width="2.1"
              stroke-dasharray="5 3.5"
            />

            <!-- NOW 当前时刻标尺 -->
            <line
              :x1="beGeom.nowX"
              y1="16"
              :x2="beGeom.nowX"
              y2="220"
              stroke="var(--inv-ink)"
              stroke-opacity="0.25"
              stroke-dasharray="3 3"
            />
            <circle
              :cx="beGeom.nowX"
              :cy="beGeom.nowRevY"
              r="4.2"
              fill="var(--inv-stage-bg)"
              stroke="var(--inv-accent)"
              stroke-width="2.3"
            />

            <!-- 盈亏平衡交汇拐点高亮标注 -->
            <g v-if="beGeom.crossover">
              <circle
                :cx="beGeom.crossover.x"
                :cy="beGeom.crossover.y"
                r="8"
                fill="var(--inv-emerald)"
                opacity="0.18"
              />
              <circle
                :cx="beGeom.crossover.x"
                :cy="beGeom.crossover.y"
                r="4.2"
                fill="var(--inv-emerald)"
                stroke="var(--inv-stage-bg)"
                stroke-width="1.6"
              />
              <rect
                :x="Math.min(730, Math.max(64, beGeom.crossover.x - 68))"
                :y="Math.max(18, beGeom.crossover.y - 28)"
                width="142"
                height="19"
                rx="5"
                fill="var(--inv-ink)"
              />
              <text
                :x="Math.min(730, Math.max(64, beGeom.crossover.x - 68)) + 71"
                :y="Math.max(18, beGeom.crossover.y - 28) + 13"
                text-anchor="middle"
                fill="var(--inv-stage-bg)"
                class="text-[10px] font-semibold"
                style="font-family: var(--inv-font-mono)"
              >
                盈亏拐点 T+{{ breakeven.breakEvenHoursCash }}h
              </text>
            </g>

            <!-- X 轴刻度 -->
            <text
              v-for="xl in beGeom.xLabels"
              :key="xl.idx"
              :x="xl.x"
              y="242"
              text-anchor="middle"
              class="fill-[var(--inv-faint)] text-[10.5px]"
              style="font-family: var(--inv-font-mono)"
            >
              {{ xl.label }}
            </text>
          </svg>
        </section>

        <!-- 下部双栏：左「单刀成本构成瀑布桥接图」 + 右「龙卷风单因素弹性归因图」 -->
        <section class="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <!-- 左：Unit Cost Waterfall Bridge -->
          <div class="inv-econ-panel">
            <div class="inv-econ-head">
              <div>
                <h2 class="inv-section-title">单刀算力真实成本瀑布桥接图 (¥ / $1 官方等价)</h2>
                <p class="text-xs mt-0.5" style="color: var(--inv-faint)">
                  拆解从理论满载纯号底价到实测净成本的四大摩擦损耗，并与 {{ breakevenMultiplier.toFixed(2) }}x 实扣单刀营收对标。
                </p>
              </div>
            </div>

            <svg class="w-full h-[228px] overflow-visible select-none" viewBox="0 0 470 228">
              <line
                v-for="gy in [26, 72, 118, 164]"
                :key="gy"
                x1="38"
                :y1="gy"
                x2="456"
                :y2="gy"
                stroke="var(--inv-hairline)"
              />

              <g v-for="(col, idx) in waterfallGeom.cols" :key="col.key">
                <!-- 阶梯桥接虚线 -->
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
                  rx="4"
                  :fill="col.fill"
                />

                <text
                  :x="col.x + col.w / 2"
                  :y="Math.max(14, col.topY - 5)"
                  text-anchor="middle"
                  class="fill-[var(--inv-ink)] text-[9.5px] font-semibold"
                  style="font-family: var(--inv-font-mono)"
                >
                  {{ col.valText }}
                </text>

                <text
                  :x="col.x + col.w / 2"
                  y="186"
                  text-anchor="middle"
                  class="fill-[var(--inv-ink-secondary)] text-[9.5px] font-medium"
                >
                  {{ col.shortLabel }}
                </text>
                <text
                  :x="col.x + col.w / 2"
                  y="200"
                  text-anchor="middle"
                  class="fill-[var(--inv-faint)] text-[8.5px]"
                >
                  {{ col.sublabel }}
                </text>
              </g>

              <line x1="34" y1="168" x2="458" y2="168" stroke="var(--inv-border-strong)" />
            </svg>
          </div>

          <!-- 右：Tornado Sensitivity Attribution -->
          <div class="inv-econ-panel">
            <div class="inv-econ-head">
              <div>
                <h2 class="inv-section-title">月度净毛利龙卷风敏感度归因 (Tornado Elasticity)</h2>
                <p class="text-xs mt-0.5" style="color: var(--inv-faint)">
                  在 {{ simInput.seats }} 席固定包月契约基线（月利 {{ formatCny(tornadoBars[0]?.baselineProfitCny ?? 0, 0) }}）下，单变量扰动的双向冲击排序。
                </p>
              </div>
            </div>

            <div class="flex flex-col gap-3 mt-1">
              <div v-for="bar in tornadoBars" :key="bar.key" class="flex flex-col gap-1">
                <div class="flex items-center justify-between text-xs">
                  <span class="font-medium" style="color: var(--inv-ink)">{{ bar.label }}</span>
                  <span class="font-mono text-[11px] tabular-nums" style="color: var(--inv-muted)">
                    振幅 Δ¥{{ Math.round(bar.swingCny).toLocaleString() }}
                  </span>
                </div>

                <div class="relative h-5 w-full rounded-md overflow-hidden" style="background: var(--inv-surface-subtle)">
                  <!-- 中心基线轴 -->
                  <div
                    class="absolute top-0 bottom-0 w-px z-10"
                    style="left: 50%; background: var(--inv-ink); opacity: 0.32"
                  ></div>

                  <!-- 负向冲击条 (左) -->
                  <div
                    v-if="bar.deltaDownCny < 0"
                    class="absolute top-1 bottom-1 rounded-l"
                    :style="{
                      right: '50%',
                      width: `${Math.min(48, (Math.abs(bar.deltaDownCny) / tornadoMaxAbs) * 48)}%`,
                      background: 'var(--inv-rose)',
                      opacity: 0.82,
                    }"
                  ></div>

                  <!-- 正向收益条 (右) -->
                  <div
                    v-if="bar.deltaUpCny > 0"
                    class="absolute top-1 bottom-1 rounded-r"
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
          </div>
        </section>
      </template>

      <!-- ==================== TAB 2：二维定价毛利等高线相图与扩容沙盘 ==================== -->
      <section v-else-if="activeTab === 'phase'" class="inv-cost-split inv-cost-split--sandbox">
        <!-- 左：团队参数与自动扩容 BOM 清单 -->
        <div class="inv-panel-subtle flex flex-col gap-5 self-start">
          <div>
            <h2 class="inv-section-title">目标负载与成本边界参数</h2>
            <p class="text-xs mt-0.5" style="color: var(--inv-faint)">
              拖动滑块实时重算右侧二维盈亏等高线相图与零利润临界线 (π = 0)。
            </p>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label class="inv-slider-group">
              <div class="flex justify-between text-xs">
                <span style="color: var(--inv-muted)">接入研发席位</span>
                <span class="font-semibold tabular-nums">{{ simInput.seats }} 人</span>
              </div>
              <input v-model.number="simInput.seats" type="range" min="5" max="300" step="5" class="inv-range" />
            </label>

            <label class="inv-slider-group">
              <div class="flex justify-between text-xs">
                <span style="color: var(--inv-muted)">人均日调用频次</span>
                <span class="font-semibold tabular-nums">{{ simInput.dailyReqsPerSeat }} 次/日</span>
              </div>
              <input v-model.number="simInput.dailyReqsPerSeat" type="range" min="40" max="500" step="10" class="inv-range" />
            </label>

            <label class="inv-slider-group">
              <div class="flex justify-between text-xs">
                <span style="color: var(--inv-muted)">基准缓存命中率</span>
                <span class="font-semibold tabular-nums">{{ simInput.cacheHitPct }}%</span>
              </div>
              <input v-model.number="simInput.cacheHitPct" type="range" min="50" max="98" step="1" class="inv-range" />
            </label>

            <label class="inv-slider-group">
              <div class="flex justify-between text-xs">
                <span style="color: var(--inv-muted)">&gt;272K 长上下文占比</span>
                <span class="font-semibold tabular-nums">{{ simInput.longContextPct }}%</span>
              </div>
              <input v-model.number="simInput.longContextPct" type="range" min="0" max="45" step="1" class="inv-range" />
            </label>

            <label class="inv-slider-group">
              <div class="flex justify-between text-xs">
                <span style="color: var(--inv-muted)">401 战损冗余预留</span>
                <span class="font-semibold tabular-nums">{{ simInput.attritionPct }}%</span>
              </div>
              <input v-model.number="simInput.attritionPct" type="range" min="0" max="40" step="2" class="inv-range" />
            </label>

            <label class="inv-slider-group">
              <div class="flex justify-between text-xs">
                <span style="color: var(--inv-muted)">Plus 单号采购价</span>
                <span class="font-semibold tabular-nums">¥{{ simInput.plusUnitCostCny.toFixed(1) }}</span>
              </div>
              <input v-model.number="simInput.plusUnitCostCny" type="range" min="4" max="35" step="0.5" class="inv-range" />
            </label>
          </div>

          <div class="inv-sim-divider"></div>

          <div class="flex flex-col gap-2.5 text-xs tabular-nums">
            <div class="flex justify-between">
              <span style="color: var(--inv-muted)">基准 BOM 号源与住宅 IP</span>
              <strong style="color: var(--inv-ink)">
                {{ simResult.recommendedPlusAccounts }} Plus + {{ simResult.recommendedResidentialIps }} 住宅 IP (≤{{ MAX_ACCOUNTS_PER_PROXY }}号/IP)
              </strong>
            </div>
            <div class="flex justify-between">
              <span style="color: var(--inv-muted)">交付并发 / 5H 瞬时容量</span>
              <span>{{ simResult.concurrencySlots }} 路 · ${{ simResult.peak5hCapacityUsd }}</span>
            </div>
            <div class="flex justify-between">
              <span style="color: var(--inv-muted)">单笔官方消耗 / 月度总成本</span>
              <span>${{ simResult.costPerReqUsd }} / 笔 · {{ formatCny(simResult.totalMonthlyCostCny) }}/月</span>
            </div>
            <div class="flex justify-between pt-1 text-sm">
              <span class="font-medium" style="color: var(--inv-accent)">0.30x 基准月净利 (折合 ¥{{ simResult.monthlySeatEquivalentCny }}/席)</span>
              <strong style="color: var(--inv-accent)">
                {{ formatCny(simResult.monthlyProfitCny, 0) }} ({{ simResult.grossMarginPct }}%)
              </strong>
            </div>
          </div>
        </div>

        <!-- 右：二维盈亏热力相图 (Prompt Cache Hit % × 定价档位) -->
        <div class="inv-econ-panel">
          <div class="inv-econ-head">
            <div>
              <h2 class="inv-section-title">二维盈亏等高线相图 (Prompt 缓存率 × 商业定价)</h2>
              <p class="text-xs mt-0.5" style="color: var(--inv-faint)">
                定量揭示缓存退化如何击穿包月合同成本边界：红色为亏损破发区 (π &lt; 0)，琥珀为微利临界带，靛蓝为高毛利安全包络。
              </p>
            </div>
            <div class="inv-segmented" role="tablist">
              <button
                type="button"
                class="inv-segmented-btn"
                :class="{ 'inv-segmented-btn--active': phaseMode === 'seat_monthly' }"
                @click="phaseMode = 'seat_monthly'"
              >
                ToB 包月席位制
              </button>
              <button
                type="button"
                class="inv-segmented-btn"
                :class="{ 'inv-segmented-btn--active': phaseMode === 'usage_multiplier' }"
                @click="phaseMode = 'usage_multiplier'"
              >
                按量倍率制 (含空置)
              </button>
            </div>
          </div>

          <div class="overflow-x-auto">
            <table class="inv-phase-grid">
              <thead>
                <tr>
                  <th class="text-left">缓存率 \ 定价</th>
                  <th v-for="col in phaseMatrix.priceCols" :key="col.key">{{ col.label }}</th>
                  <th class="text-right">π=0 保本底线</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(row, rIdx) in phaseMatrix.cells" :key="phaseMatrix.cacheRows[rIdx]">
                  <td class="font-mono font-semibold text-xs whitespace-nowrap">
                    η = {{ phaseMatrix.cacheRows[rIdx] }}%
                    <span class="block font-normal text-[10.5px]" style="color: var(--inv-faint)">
                      需 {{ row[0]?.requiredPlusAccounts }} Plus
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
                      {{ cell.marginPct >= -99 ? `${cell.marginPct}%` : '亏损' }}
                    </div>
                  </td>
                  <td class="text-right font-mono text-xs whitespace-nowrap" style="color: var(--inv-ink)">
                    <template v-if="phaseMode === 'seat_monthly'">
                      ¥{{ phaseMatrix.breakEvenFrontier[rIdx]?.breakEvenPrice }}/席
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

      <!-- ==================== TAB 3：分批采购损益台账与批次存活效率 ==================== -->
      <section v-else class="inv-cost-split">
        <!-- 左：7 笔真实采购损益台账 -->
        <div>
          <div class="inv-section-header">
            <div>
              <h2 class="inv-section-title">分批采购损益台账</h2>
              <p class="text-xs mt-0.5" style="color: var(--inv-faint)">
                共 {{ report.rows.length }} 笔支出 · 关联账号区间自动同步在线存活、401 战损与单批次实测 ROI
              </p>
            </div>
            <button
              type="button"
              class="text-xs transition-opacity hover:opacity-80"
              style="color: var(--inv-muted)"
              @click="resetDefaultLedger"
            >
              恢复初始校准台账
            </button>
          </div>

          <div class="inv-table-wrap">
            <table class="inv-table">
              <thead>
                <tr>
                  <th>采购项目</th>
                  <th>实付 (¥)</th>
                  <th>关联存活</th>
                  <th>估算产出</th>
                  <th>单刀成本</th>
                  <th class="text-right">ROI / 操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in report.rows" :key="row.item.id">
                  <td>
                    <div class="font-medium">{{ row.item.name }}</div>
                    <div v-if="row.item.detail" class="text-xs mt-0.5" style="color: var(--inv-faint)">
                      {{ row.item.detail }}
                    </div>
                  </td>
                  <td class="font-medium">{{ formatCny(row.item.amountCny) }}</td>
                  <td>
                    <template v-if="row.matchedTotal > 0">
                      <span class="inline-flex items-center gap-1.5 text-xs">
                        <span
                          class="inv-dot"
                          :class="row.errorCount > 0 ? 'inv-dot--amber' : 'inv-dot--emerald'"
                        ></span>
                        <span>{{ row.aliveCount }} 活</span>
                        <span v-if="row.errorCount > 0" style="color: var(--inv-faint)">
                          / {{ row.errorCount }} 损
                        </span>
                      </span>
                    </template>
                    <span v-else class="text-xs" style="color: var(--inv-faint)">
                      {{ row.item.cycleDays >= 360 ? '年度分摊' : '月度基建' }}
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
                      class="font-medium mr-3"
                      style="color: var(--inv-accent)"
                    >
                      {{ row.roiMultiple.toFixed(1) }}×
                    </span>
                    <button
                      type="button"
                      class="text-xs hover:underline"
                      style="color: var(--inv-faint)"
                      @click="removeItem(row.item.id)"
                    >
                      移除
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- 右：批次存活率与边际扩仓选品前沿 (Cohort Efficiency Frontier) -->
        <aside class="inv-panel-subtle flex flex-col gap-4 self-start">
          <div>
            <h2 class="inv-section-title">号源批次存活与扩仓选品前沿</h2>
            <p class="text-xs mt-0.5" style="color: var(--inv-faint)">
              对比各批次单号采购价、401 存活率与单号产出美金，指导自动扩容最优 SKU 策略。
            </p>
          </div>

          <div class="flex flex-col gap-3">
            <div
              v-for="cohort in cohortFrontier"
              :key="cohort.id"
              class="p-3.5 rounded-xl flex flex-col gap-2"
              style="background: var(--inv-stage-bg); border: 1px solid var(--inv-border)"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-semibold" style="color: var(--inv-ink)">
                  {{ cohort.name }}
                </span>
                <span class="font-mono text-xs font-semibold" style="color: var(--inv-accent)">
                  ROI {{ cohort.roiMultiple.toFixed(1) }}×
                </span>
              </div>

              <div class="grid grid-cols-3 gap-2 text-xs tabular-nums">
                <div>
                  <div class="text-[10.5px]" style="color: var(--inv-faint)">单号成本</div>
                  <div class="font-mono font-medium">¥{{ cohort.unitAcquisitionCny }}</div>
                </div>
                <div>
                  <div class="text-[10.5px]" style="color: var(--inv-faint)">存活率</div>
                  <div
                    class="font-mono font-medium"
                    :style="{
                      color:
                        cohort.survivalRatePct >= 95 ? 'var(--inv-emerald)' : 'var(--inv-amber)',
                    }"
                  >
                    {{ cohort.survivalRatePct }}%
                  </div>
                </div>
                <div>
                  <div class="text-[10.5px]" style="color: var(--inv-faint)">单号已产出</div>
                  <div class="font-mono font-medium">${{ cohort.producedUsdPerAccount }}</div>
                </div>
              </div>

              <div class="text-[11px] pt-1 border-t" style="border-color: var(--inv-hairline); color: var(--inv-muted)">
                定位：{{ cohort.roleTag }}
              </div>
            </div>
          </div>
        </aside>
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
            <h3 class="text-base font-semibold">记录新采购支出</h3>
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
              placeholder="例如：Plus 自动扩容批次 × 12"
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
            <button type="submit" class="inv-btn-primary">保存入账</button>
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
import { adminAPI } from '@/api/admin'
import { useAuthStore } from '@/stores/auth'
import type { AccountListItem, AccountUsageInfo, DashboardStats, TrendDataPoint } from '@/types'
import {
  DEFAULT_FX_CNY_PER_USD,
  DEFAULT_SELL_MULTIPLIER,
  MAX_ACCOUNTS_PER_PROXY,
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
const stats = ref<DashboardStats & { uptime?: number } | null>(null)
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

const poolHeadroom = computed(() =>
  summarizePoolHeadroom(accounts.value, usageMap.value),
)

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

// ==================== SVG 几何坐标计算 ====================

const beGeom = computed(() => {
  const pts = breakeven.value.points
  const left = 58
  const right = 904
  const top = 20
  const bottom = 220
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

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => {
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
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(p.cumulativeAccruedCostCny).toFixed(1)}`)
    .join(' ')

  const histPts = pts.map((p, idx) => ({ p, idx })).filter(({ p }) => !p.isForecast)
  const histRevPath = histPts
    .map(({ p, idx }, i) => `${i === 0 ? 'M' : 'L'} ${xOf(idx).toFixed(1)} ${yOf(p.cumulativeRevenueCny).toFixed(1)}`)
    .join(' ')

  const nowIdx = pts.findIndex((p) => p.isNow)
  const forePts = pts
    .map((p, idx) => ({ p, idx }))
    .filter(({ p, idx }) => p.isForecast || idx === nowIdx)
  const forecastRevPath = forePts
    .map(({ p, idx }, i) => `${i === 0 ? 'M' : 'L'} ${xOf(idx).toFixed(1)} ${yOf(p.cumulativeRevenueCny).toFixed(1)}`)
    .join(' ')

  const upFan = forePts.map(
    ({ p, idx }) => `${xOf(idx).toFixed(1)},${yOf(p.revenueUpperCny).toFixed(1)}`,
  )
  const lowFan = [...forePts]
    .reverse()
    .map(({ p, idx }) => `${xOf(idx).toFixed(1)},${yOf(p.revenueLowerCny).toFixed(1)}`)
  const forecastFanPath = upFan.length > 1 ? `M ${[...upFan, ...lowFan].join(' L ')} Z` : ''

  // 定位盈亏交汇拐点坐标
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

  const xLabels = [0, Math.floor(Math.max(1, nowIdx) / 2), Math.max(0, nowIdx), pts.length - 4, pts.length - 1]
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
  const left = 40
  const right = 454
  const top = 26
  const bottom = 168
  const w = right - left
  const h = bottom - top

  const maxVal = Math.max(0.8, ...steps.map((s) => Math.max(s.startCny, s.endCny))) * 1.12
  const slotW = w / Math.max(1, steps.length)
  const barW = Math.min(36, slotW * 0.58)
  const yOf = (v: number) => bottom - (Math.max(0, Math.min(maxVal, v)) / maxVal) * h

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
      shortLabel: s.label.slice(0, 6),
      sublabel: s.sublabel.slice(0, 9),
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
  const header = ['项目名称', '类别', '实付金额(CNY)', '权责分摊(CNY)', '估算产出(USD)', '单刀成本(CNY/USD)', 'ROI倍数']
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
.inv-inner-tabs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1.75rem;
  border-bottom: 1px solid var(--inv-hairline);
  margin-top: -1rem;
}

.inv-inner-tab {
  position: relative;
  padding: 0.5rem 0.125rem 0.75rem;
  font-size: 0.875rem;
  font-weight: 480;
  color: var(--inv-muted);
  transition: color 0.15s ease;
}

.inv-inner-tab:hover {
  color: var(--inv-ink);
}

.inv-inner-tab--active {
  color: var(--inv-ink);
  font-weight: 580;
}

.inv-inner-tab--active::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 2px;
  border-radius: 2px;
  background: var(--inv-accent);
}

.inv-econ-panel {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  padding: 1.25rem 1.35rem;
  border-radius: var(--inv-radius-lg);
  border: 1px solid var(--inv-border);
  background: var(--inv-stage-bg);
}

.inv-econ-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
}

.inv-formula-tag {
  display: inline-flex;
  align-items: center;
  padding: 0.15rem 0.5rem;
  border-radius: 6px;
  background: var(--inv-surface-subtle);
  border: 1px solid var(--inv-border);
  color: var(--inv-muted);
  font-family: var(--inv-font-mono);
  font-size: 0.6875rem;
  white-space: nowrap;
}

.inv-cost-split {
  display: grid;
  grid-template-columns: 1fr;
  gap: 2.25rem;
}

@media (min-width: 1120px) {
  .inv-cost-split {
    grid-template-columns: minmax(0, 1.58fr) minmax(310px, 1fr);
    gap: 2.25rem;
  }

  .inv-cost-split--sandbox {
    grid-template-columns: minmax(315px, 0.88fr) minmax(0, 1.48fr);
    gap: 2rem;
  }
}

.inv-cost-split .inv-table th,
.inv-cost-split .inv-table td {
  padding-left: 0.5rem;
  padding-right: 0.5rem;
  font-size: 0.8125rem;
}

.inv-cost-split .inv-table th:first-child,
.inv-cost-split .inv-table td:first-child {
  padding-left: 0;
}

.inv-cost-split .inv-table th:last-child,
.inv-cost-split .inv-table td:last-child {
  padding-right: 0;
}

.inv-phase-grid {
  width: 100%;
  border-collapse: separate;
  border-spacing: 5px;
}

.inv-phase-grid th {
  padding: 0.35rem 0.4rem;
  font-size: 0.72rem;
  font-weight: 560;
  color: var(--inv-muted);
  text-align: center;
}

.inv-phase-cell {
  padding: 0.5rem 0.45rem;
  border-radius: 8px;
  text-align: center;
  border: 1px solid transparent;
  transition: transform 0.12s ease;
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
  gap: 0.45rem;
}

.inv-range {
  width: 100%;
  height: 4px;
  border-radius: 9999px;
  accent-color: var(--inv-accent);
  cursor: pointer;
}

.inv-sim-divider {
  height: 1px;
  background: var(--inv-hairline);
}
</style>
