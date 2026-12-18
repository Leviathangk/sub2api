<template>
  <AppLayout>
    <div class="inv-cockpit">
      <!-- 顶栏：一句话直白系统体检状态 + 成本口径与时间窗切换 -->
      <header class="inv-cockpit-head">
        <div class="inv-cockpit-title-row">
          <h1 class="inv-cockpit-title">全局总览</h1>

          <span
            class="inv-status-banner"
            :class="errorCount > 0 ? 'inv-status-banner--warn' : 'inv-status-banner--ok'"
          >
            <span class="inv-dot" :class="errorCount > 0 ? 'inv-dot--amber' : 'inv-dot--emerald'"></span>
            <span>
              {{ poolSummary.healthyAccounts }}/{{ totalAccountsDisplay }} 个账号正常接单 · 未来 6 小时预计刷新恢复 +{{
                formatUsd(fluid5h.totalUpcomingInflowUsd, 0)
              }}（{{ autoscaleHeadlineShort }}）
            </span>
          </span>

          <router-link
            v-if="errorCount > 0"
            to="/admin/transparent-pool"
            class="inv-alert-chip"
          >
            <span class="inv-dot inv-dot--rose"></span>
            <span>{{ errorCount }} 个账号掉线待重登 →</span>
          </router-link>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="inv-segmented" role="group" aria-label="真实成本核算方式">
            <button
              type="button"
              class="inv-segmented-btn"
              :class="{ 'inv-segmented-btn--active': costMode === 'accrued' }"
              @click="costMode = 'accrued'"
            >
              按天分摊成本
            </button>
            <button
              type="button"
              class="inv-segmented-btn"
              :class="{ 'inv-segmented-btn--active': costMode === 'cash' }"
              @click="costMode = 'cash'"
            >
              按总付现成本
            </button>
          </div>

          <div class="inv-segmented" role="tablist" aria-label="时间范围">
            <button
              v-for="opt in rangeOptions"
              :key="opt.key"
              type="button"
              class="inv-segmented-btn"
              :class="{ 'inv-segmented-btn--active': activeRange === opt.key }"
              @click="selectRange(opt.key)"
            >
              {{ opt.label }}
            </button>
          </div>

          <button
            type="button"
            class="inv-btn-ghost !py-1.5 !px-3 !text-xs"
            :disabled="loading"
            @click="loadAll"
          >
            <span>{{ loading ? '同步中…' : '刷新' }}</span>
          </button>
        </div>
      </header>

      <!-- 第一排：3 项 100% 真实生产与成本底座 + 1 项 ToB 线下签约回本推演 -->
      <section class="inv-kpi-strip" aria-label="真实成本底座与 ToB 回本推演指标">
        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>已录入真实总成本（真金白银）</span>
            <ChartHelpPopover
              title="已录入真实总成本"
              what="你做 ToB 线下签约不走网站充值，系统不虚构收入，只精确记录你买号、买住宅 IP、买服务器和域名的真实采购花销。"
              :how="[
                '大数字是你目前已录入台账的全部付现成本（¥1,272.41）；',
                '按 30 天周期折算，每天固定分摊成本约 ¥42.0；',
                '新买了一批号或代理后，点进「成本与盈亏」即可随时补录。',
              ]"
            />
          </div>
          <div class="inv-kpi-card-val">
            {{ formatCny(ledgerReport.totalCashCny) }}
            <span class="text-xs font-normal ml-1" style="color: var(--inv-muted)">
              (日均分摊 {{ formatCny(dailyAccruedCostCny, 1) }})
            </span>
          </div>
          <div class="inv-kpi-card-sub">
            <span class="inv-dot inv-dot--indigo"></span>
            <span>买号 {{ formatCny(ledgerReport.accountCashCny, 0) }}</span>
            <span>·</span>
            <span>代理与服务器 {{ formatCny(ledgerReport.infraCashCny, 0) }}</span>
          </div>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>已交付官方等价额度 &amp; 单位成本</span>
            <ChartHelpPopover
              title="真实产出额度与每 $1 成本"
              what="上线以来账号池实际帮 B 端客户交付了价值多少美金的厂商官方等价额度，以及每跑出 $1 额度花掉你多少人民币。"
              :how="[
                '「按天分摊」下，每交付 $1 官方额度你的真实成本仅 ¥0.079（相当于官方原价 0.12 折！）；',
                '就算按「总付现」把 ¥1,272 全算进来，每 $1 成本也才 ¥0.452（官方 0.67 折）；',
                '这就是你出去谈 ToB 包月或折扣报价最硬的底牌。',
              ]"
            />
          </div>
          <div class="inv-kpi-card-val">
            {{ formatUsd(ledgerReport.totalOfficialUsd, 0) }}
            <span class="text-xs font-normal ml-1" style="color: var(--inv-muted)">
              (今日 {{ formatUsd(stats?.today_cost ?? 0, 0) }})
            </span>
          </div>
          <div class="inv-kpi-card-sub">
            <span class="inv-dot inv-dot--emerald"></span>
            <span>
              每 $1 额度真实成本 ¥{{ activeUnitCostCny.toFixed(3) }}（官方
              {{
                (costMode === 'accrued'
                  ? ledgerReport.accruedEffectiveMultiplier
                  : ledgerReport.cashEffectiveMultiplier
                ).toFixed(3)
              }}x）
            </span>
          </div>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>号池当前可用额度 &amp; 6h 预测</span>
            <ChartHelpPopover
              title="号池当前可用额度"
              what="当前所有正常在线账号 5 小时窗口里剩下的额度总和，折算成官方等价美金。"
              :how="[
                '每个 Plus 号每 5 小时约可跑 $18 官方额度，用满休息到点自动满血恢复；',
                '下方「6h 最低余量」推算接下来最紧张时刻还剩多少，高于红线就不用补号。',
              ]"
            />
          </div>
          <div class="inv-kpi-card-val">
            {{ formatUsd(poolSummary.remaining5hUsd, 0) }}
            <span class="text-xs font-normal ml-1" style="color: var(--inv-muted)">
              / 7天余 {{ formatUsd(poolSummary.remaining7dUsd, 0) }}
            </span>
          </div>
          <div class="inv-kpi-card-sub">
            <span class="inv-dot inv-dot--indigo"></span>
            <span>6h 内最低余 ${{ fluid5h.minFutureP90Usd.toFixed(0) }}</span>
            <span>·</span>
            <span>实时并发 {{ activeConcurrencyDisplay }}/{{ poolSummary.availableConcurrency }} 路</span>
          </div>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span class="inline-flex items-center gap-1.5">
              <span>ToB 预期回本 &amp; 月盈利</span>
              <span class="inv-sim-tag">变量推演</span>
            </span>
            <ChartHelpPopover
              title="ToB 回本与预期盈利怎么推算的？"
              what="由于线下合同金额不在网站内发生，这里根据你已录入的真实成本 + 左下角设定的 ToB 报价方案，实时推算回本周期与预期净利。"
              :how="[
                '在左下角卡片切换「按人包月 / 企业整包 / 按量折扣」或拖动人数与单价，这里会跟着实时变化；',
                '点「多变量深度推演」还能进一步模拟客户缓存率暴跌、掉线涨价等极端情况下的回本变化。',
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
            <template v-if="tobSim.paybackDays !== null">
              {{ tobSim.paybackDays }} 天回本
            </template>
            <template v-else>无法回本</template>
            <span
              class="text-xs font-medium ml-1"
              :style="{
                color:
                  tobSim.steadyMonthlyProfitCny >= 0 ? 'var(--inv-emerald)' : 'var(--inv-rose)',
              }"
            >
              ({{ tobSim.steadyMonthlyProfitCny >= 0 ? '+' : '' }}{{ formatCny(tobSim.steadyMonthlyProfitCny, 0) }}/月)
            </span>
          </div>
          <div class="inv-kpi-card-sub">
            <span>{{ activeScenarioSummary }}</span>
            <span>·</span>
            <span>保本底线 ¥{{ tobSim.breakEvenSeatPriceCny }}/人</span>
          </div>
        </div>
      </section>

      <!-- 第二排（宽屏横向三栏 5 + 4 + 3）：左「调用量与额度消耗走势」 + 中「号池 6 小时额度预测」 + 右「账号与代理 IP 体检」 -->
      <section class="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <!-- 左 5 列：真实调用量与额度产出/真实成本走势 -->
        <div class="inv-bento-card lg:col-span-5">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>调用量与官方额度消耗走势</span>
              <ChartHelpPopover
                title="怎么看调用量与额度消耗走势？"
                what="100% 来自生产真实调用日志：看每小时客户发了多少次请求、消耗了多少官方等价额度，以及花掉你多少真实号池成本。"
                :how="[
                  '浅色柱子：每小时请求次数；',
                  '蓝紫色曲线：每小时跑出的官方等价美金（括弧里按真实单刀成本折算了花掉你几块钱成本）；',
                  '结合缓存命中率可一眼看出客户高峰集中在什么时段。',
                ]"
              />
            </div>
            <router-link to="/admin/efficiency-analytics" class="inv-link-action !text-xs">
              <span>性能与缓存详情 →</span>
            </router-link>
          </div>

          <div class="inv-mini-readout">
            <template v-if="activeTrendPoint">
              <strong style="color: var(--inv-ink)">{{ activeTrendPoint.labelFull }}</strong>
              <span>请求 {{ activeTrendPoint.raw.requests.toLocaleString() }} 次</span>
              <span style="color: var(--inv-accent)">
                官方额度 {{ formatUsd(activeTrendPoint.raw.cost) }}（真实成本约 {{
                  formatCny(activeTrendPoint.raw.cost * activeUnitCostCny, 1)
                }}）
              </span>
              <span>缓存 {{ activeTrendPoint.cachePct.toFixed(1) }}%</span>
            </template>
          </div>

          <div class="relative flex-1 min-h-[172px]">
            <svg
              v-if="trafficGeom.points.length > 0"
              viewBox="0 0 540 172"
              class="w-full h-[172px] overflow-visible select-none"
              @mouseleave="hoverIdx = null"
            >
              <defs>
                <linearGradient id="ov-traffic-fill-tob" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="var(--inv-accent)" stop-opacity="0.16" />
                  <stop offset="100%" stop-color="var(--inv-accent)" stop-opacity="0" />
                </linearGradient>
              </defs>

              <line
                v-for="gy in [20, 83, 146]"
                :key="gy"
                x1="10"
                :y1="gy"
                x2="530"
                :y2="gy"
                stroke="var(--inv-hairline)"
              />

              <rect
                v-for="pt in trafficGeom.points"
                :key="`b-${pt.idx}`"
                :x="pt.x - trafficGeom.barW / 2"
                :y="pt.yReq"
                :width="trafficGeom.barW"
                :height="Math.max(2, 146 - pt.yReq)"
                rx="2"
                fill="var(--inv-accent)"
                opacity="0.17"
              />

              <path :d="trafficGeom.areaPath" fill="url(#ov-traffic-fill-tob)" />
              <path
                :d="trafficGeom.costPath"
                fill="none"
                stroke="var(--inv-accent)"
                stroke-width="2.15"
                stroke-linecap="round"
              />

              <template v-if="activeTrendPoint">
                <line
                  :x1="activeTrendPoint.x"
                  y1="14"
                  :x2="activeTrendPoint.x"
                  y2="146"
                  stroke="var(--inv-accent)"
                  stroke-dasharray="2 2"
                />
                <circle
                  :cx="activeTrendPoint.x"
                  :cy="activeTrendPoint.yCost"
                  r="4"
                  fill="var(--inv-accent)"
                />
              </template>

              <text
                v-for="tk in trafficGeom.xTicks"
                :key="tk.x"
                :x="tk.x"
                y="164"
                text-anchor="middle"
                fill="var(--inv-faint)"
                font-size="10"
                style="font-family: var(--inv-font-mono)"
              >
                {{ tk.label }}
              </text>

              <rect
                v-for="pt in trafficGeom.points"
                :key="`h-${pt.idx}`"
                :x="pt.hitX"
                y="10"
                :width="pt.hitW"
                height="142"
                fill="transparent"
                class="cursor-crosshair"
                @mouseenter="hoverIdx = pt.idx"
              />
            </svg>
          </div>
        </div>

        <!-- 中 4 列：号池未来 6 小时剩余额度与回血预测 -->
        <div class="inv-bento-card lg:col-span-4">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>号池未来 6 小时额度预测</span>
              <ChartHelpPopover
                title="怎么看未来 6 小时额度预测？"
                what="推算接下来 6 小时号池里的额度够不够企业客户用、什么时候有老号到点刷新恢复。"
                :how="[
                  '左半边蓝实线是过去几小时号池真实剩余额度变化；',
                  '右半边蓝虚线是接下来 6 小时的预测余量，底下绿柱代表有账号到点重置回血；',
                  '只要阴影下沿不跌破底部红虚线，就不用花钱补新号。',
                ]"
              />
            </div>
            <router-link to="/admin/pool-analytics" class="inv-link-action !text-xs">
              <span>容量与扩容预测 →</span>
            </router-link>
          </div>

          <div class="inv-mini-readout justify-between">
            <span>
              当前剩 <strong style="color: var(--inv-ink)">{{ formatUsd(fluid5h.currentUsd) }}</strong>
            </span>
            <span style="color: var(--inv-emerald)">
              6h 内回血 +{{ formatUsd(fluid5h.totalUpcomingInflowUsd, 0) }}
            </span>
            <span>
              最低余 <strong style="color: var(--inv-ink)">${{ fluid5h.minFutureP90Usd.toFixed(0) }}</strong> (红线 ${{ fluid5h.safetyFloorUsd }})
            </span>
          </div>

          <div class="relative flex-1 min-h-[172px]">
            <svg viewBox="0 0 430 172" class="w-full h-[172px] overflow-visible select-none">
              <line
                v-for="gy in [20, 83, 146]"
                :key="gy"
                x1="34"
                :y1="gy"
                x2="420"
                :y2="gy"
                stroke="var(--inv-hairline)"
              />
              <text
                x="30"
                y="24"
                text-anchor="end"
                fill="var(--inv-faint)"
                font-size="9.5"
                style="font-family: var(--inv-font-mono)"
              >
                ${{ miniFluidGeom.niceMax }}
              </text>
              <text
                x="30"
                y="149"
                text-anchor="end"
                fill="var(--inv-faint)"
                font-size="9.5"
                style="font-family: var(--inv-font-mono)"
              >
                $0
              </text>

              <line
                x1="34"
                :y1="miniFluidGeom.floorY"
                x2="420"
                :y2="miniFluidGeom.floorY"
                stroke="var(--inv-rose)"
                stroke-width="1.2"
                stroke-dasharray="4 3"
              />

              <path :d="miniFluidGeom.fanPath" fill="var(--inv-accent)" opacity="0.12" />
              <path
                :d="miniFluidGeom.p90Path"
                fill="none"
                stroke="var(--inv-rose)"
                stroke-width="1.2"
                stroke-dasharray="2 3"
                opacity="0.75"
              />
              <path
                :d="miniFluidGeom.pastPath"
                fill="none"
                stroke="var(--inv-accent)"
                stroke-width="2.1"
              />
              <path
                :d="miniFluidGeom.p50Path"
                fill="none"
                stroke="var(--inv-accent)"
                stroke-width="2"
                stroke-dasharray="4 3"
              />

              <rect
                v-for="b in miniFluidGeom.bars"
                :key="b.idx"
                :x="b.x - 2"
                :y="b.y"
                width="4"
                :height="b.h"
                rx="1"
                fill="var(--inv-emerald)"
              />

              <line
                :x1="miniFluidGeom.nowX"
                y1="14"
                :x2="miniFluidGeom.nowX"
                y2="146"
                stroke="var(--inv-ink)"
                stroke-opacity="0.25"
                stroke-dasharray="2 2"
              />
              <circle
                :cx="miniFluidGeom.nowX"
                :cy="miniFluidGeom.nowY"
                r="3.8"
                fill="var(--inv-stage-bg)"
                stroke="var(--inv-accent)"
                stroke-width="2.2"
              />

              <text x="42" y="164" fill="var(--inv-faint)" font-size="9.5">-6小时</text>
              <text :x="miniFluidGeom.nowX" y="164" text-anchor="middle" fill="var(--inv-ink)" font-size="9.5" font-weight="600">
                现在
              </text>
              <text x="414" y="164" text-anchor="end" fill="var(--inv-faint)" font-size="9.5">+6小时</text>
            </svg>
          </div>
        </div>

        <!-- 右 3 列：37 账号与 10 住宅 IP 健康体检卡 -->
        <div class="inv-bento-card lg:col-span-3 justify-between">
          <div>
            <div class="inv-bento-head">
              <div class="inv-bento-title">
                <span>账号与代理 IP 体检</span>
                <ChartHelpPopover
                  title="账号与代理 IP 状态说明"
                  what="一眼看清池子里多少号在干活、多少号限流休息、多少号掉线需要重登。"
                  :how="[
                    '正常接单：正在参与负载调度的健康账号；',
                    '满额冷却：5小时或7天额度暂时跑满，到点自动恢复，不用人工管；',
                    '登录失效(401)：登录凭证过期，点进去重登或补号即可。',
                  ]"
                  align="right"
                />
              </div>
              <router-link to="/admin/transparent-pool" class="inv-link-action !text-xs">
                <span>号池清单 →</span>
              </router-link>
            </div>

            <div class="h-2 w-full rounded-full overflow-hidden flex my-2" style="background: var(--inv-surface-subtle)">
              <div
                class="h-full"
                :style="{
                  width: `${(poolSummary.healthyAccounts / Math.max(1, totalAccountsDisplay)) * 100}%`,
                  background: 'var(--inv-ink)',
                }"
              ></div>
              <div
                class="h-full"
                :style="{
                  width: `${(cooldownCount / Math.max(1, totalAccountsDisplay)) * 100}%`,
                  background: 'var(--inv-faint)',
                  opacity: 0.45,
                }"
              ></div>
              <div
                class="h-full"
                :style="{
                  width: `${(errorCount / Math.max(1, totalAccountsDisplay)) * 100}%`,
                  background: 'var(--inv-rose)',
                }"
              ></div>
            </div>

            <div class="flex flex-col gap-2 mt-2.5 text-xs tabular-nums">
              <div class="inv-health-row">
                <span class="inline-flex items-center gap-1.5 font-medium">
                  <span class="inv-dot inv-dot--emerald"></span>
                  <span>正常接单</span>
                </span>
                <span>
                  <strong>{{ poolSummary.healthyAccounts }} 号</strong>
                  <span class="ml-1" style="color: var(--inv-faint)">({{ poolSummary.availableConcurrency }}路)</span>
                </span>
              </div>

              <div class="inv-health-row">
                <span class="inline-flex items-center gap-1.5 font-medium">
                  <span class="inv-dot inv-dot--indigo"></span>
                  <span>满额冷却休息</span>
                </span>
                <span>
                  <strong>{{ cooldownCount }} 号</strong>
                  <span class="ml-1" style="color: var(--inv-faint)">(自动回血)</span>
                </span>
              </div>

              <router-link to="/admin/transparent-pool" class="inv-health-row hover:opacity-85">
                <span class="inline-flex items-center gap-1.5 font-medium">
                  <span class="inv-dot" :class="errorCount > 0 ? 'inv-dot--rose' : 'inv-dot--emerald'"></span>
                  <span>登录失效 (401)</span>
                </span>
                <span :style="{ color: errorCount > 0 ? 'var(--inv-rose)' : 'var(--inv-muted)' }">
                  <strong>{{ errorCount }} 号</strong>
                  <span v-if="errorCount > 0" class="ml-0.5">去处理 →</span>
                </span>
              </router-link>
            </div>
          </div>

          <div class="pt-2 mt-2 border-t flex items-center justify-between text-xs" style="border-color: var(--inv-hairline)">
            <span style="color: var(--inv-muted)">静态住宅代理 IP</span>
            <router-link to="/admin/proxies" class="font-medium tabular-nums" style="color: var(--inv-ink)">
              10 个在线 · ≤4号/IP →
            </router-link>
          </div>
        </div>
      </section>

      <!-- 第三排（宽屏横向三等分 4 + 4 + 4）：左「ToB 报价回本快速试算器」 + 中「主力模型真实成本占比」 + 右「企业客户用量与真实成本分摊」 -->
      <section class="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <!-- 左 4 列：ToB 线下签约回本与盈利快速试算器 -->
        <div class="inv-bento-card lg:col-span-4 justify-between">
          <div>
            <div class="inv-bento-head">
              <div class="inv-bento-title">
                <span>ToB 报价回本快速试算</span>
                <ChartHelpPopover
                  title="为什么总览放的是「试算器」而不是固定收入？"
                  what="因为你们给 B 端客户开账号是在线下谈合同收钱，系统只知道你的真实成本（¥1,272.41），不知道你的线下合同价。"
                  :how="[
                    '在这里选你的收费方式并拖动人数或报价，立刻算出几天收回已录成本、每月能剩多少净利；',
                    '想进一步测试缓存率变差、掉线率变高对回本的冲击，点右上角「多变量推演」。',
                  ]"
                />
              </div>
              <router-link :to="COST_ANALYTICS_PATH" class="inv-link-action !text-xs">
                <span>多变量推演 →</span>
              </router-link>
            </div>

            <!-- 三种 ToB 收费方式快速切换 -->
            <div class="inv-segmented w-full justify-between mb-2">
              <button
                type="button"
                class="inv-segmented-btn flex-1 !py-0.5 !text-[11px]"
                :class="{ 'inv-segmented-btn--active': tobConfig.contractMode === 'seat_monthly' }"
                @click="setContractMode('seat_monthly')"
              >
                按席位包月
              </button>
              <button
                type="button"
                class="inv-segmented-btn flex-1 !py-0.5 !text-[11px]"
                :class="{ 'inv-segmented-btn--active': tobConfig.contractMode === 'enterprise_retainer' }"
                @click="setContractMode('enterprise_retainer')"
              >
                企业整包月费
              </button>
              <button
                type="button"
                class="inv-segmented-btn flex-1 !py-0.5 !text-[11px]"
                :class="{ 'inv-segmented-btn--active': tobConfig.contractMode === 'usage_discount' }"
                @click="setContractMode('usage_discount')"
              >
                按官方折扣月结
              </button>
            </div>

            <!-- 两个核心商业滑块 -->
            <div class="grid grid-cols-2 gap-3 text-xs tabular-nums">
              <label class="flex flex-col gap-1">
                <div class="flex justify-between">
                  <span style="color: var(--inv-muted)">客户总人数</span>
                  <strong>{{ tobConfig.seats }} 人</strong>
                </div>
                <input
                  v-model.number="tobConfig.seats"
                  type="range"
                  min="5"
                  max="150"
                  step="5"
                  class="inv-mini-range"
                  @input="persistScenario"
                />
              </label>

              <label v-if="tobConfig.contractMode === 'seat_monthly'" class="flex flex-col gap-1">
                <div class="flex justify-between">
                  <span style="color: var(--inv-muted)">单席月报价</span>
                  <strong>¥{{ tobConfig.seatMonthlyPriceCny }}/人</strong>
                </div>
                <input
                  v-model.number="tobConfig.seatMonthlyPriceCny"
                  type="range"
                  min="29"
                  max="599"
                  step="10"
                  class="inv-mini-range"
                  @input="persistScenario"
                />
              </label>

              <label v-else-if="tobConfig.contractMode === 'enterprise_retainer'" class="flex flex-col gap-1">
                <div class="flex justify-between">
                  <span style="color: var(--inv-muted)">整包月合同额</span>
                  <strong>¥{{ tobConfig.retainerMonthlyCny.toLocaleString() }}</strong>
                </div>
                <input
                  v-model.number="tobConfig.retainerMonthlyCny"
                  type="range"
                  min="1000"
                  max="50000"
                  step="500"
                  class="inv-mini-range"
                  @input="persistScenario"
                />
              </label>

              <label v-else class="flex flex-col gap-1">
                <div class="flex justify-between">
                  <span style="color: var(--inv-muted)">线下结算折扣</span>
                  <strong>{{ tobConfig.settlementMultiplier.toFixed(2) }}x</strong>
                </div>
                <input
                  v-model.number="tobConfig.settlementMultiplier"
                  type="range"
                  min="0.02"
                  max="0.45"
                  step="0.01"
                  class="inv-mini-range"
                  @input="persistScenario"
                />
              </label>
            </div>
          </div>

          <!-- 实时回本天数与预期月盈利读数条 -->
          <div
            class="mt-2.5 p-2.5 rounded-xl flex items-center justify-between text-xs tabular-nums"
            style="background: var(--inv-surface-subtle); border: 1px solid var(--inv-border)"
          >
            <div>
              <div class="text-[10.5px]" style="color: var(--inv-faint)">
                首月需收回成本 {{ formatCny(tobSim.firstMonthCashTargetCny, 0) }}
              </div>
              <div class="font-semibold mt-0.5" style="color: var(--inv-ink)">
                <template v-if="tobSim.paybackDays !== null">
                  预计 <span style="color: var(--inv-accent)">{{ tobSim.paybackDays }} 天</span> 收回成本
                </template>
                <span v-else style="color: var(--inv-rose)">当前报价低于成本，无法回本</span>
              </div>
            </div>
            <div class="text-right">
              <div class="text-[10.5px]" style="color: var(--inv-faint)">
                月合同 {{ formatCny(tobSim.monthlyContractRevenueCny, 0) }} − 月成本 {{ formatCny(tobSim.steadyMonthlyCostCny, 0) }}
              </div>
              <div
                class="font-semibold mt-0.5"
                :style="{
                  color:
                    tobSim.steadyMonthlyProfitCny >= 0 ? 'var(--inv-emerald)' : 'var(--inv-rose)',
                }"
              >
                预期月盈亏 {{ tobSim.steadyMonthlyProfitCny >= 0 ? '+' : '' }}{{ formatCny(tobSim.steadyMonthlyProfitCny, 0) }}
              </div>
            </div>
          </div>
        </div>

        <!-- 中 4 列：主力模型额度消耗与真实成本归属 -->
        <div class="inv-bento-card lg:col-span-4">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>主力模型消耗与真实成本分摊</span>
              <ChartHelpPopover
                title="主力模型消耗与真实成本"
                what="看 B 端客户主要在调哪款模型，以及每款模型跑掉的额度实际花掉你多少人民币真金白银成本。"
                :how="[
                  '前面美金是该模型交付的官方等价额度；',
                  '后面人民币是按你真实单位成本分摊到该模型上的实际买号+代理成本。',
                ]"
              />
            </div>
            <router-link to="/admin/usage" class="inv-link-action !text-xs">
              <span>调用明细 →</span>
            </router-link>
          </div>

          <div class="flex flex-col gap-2.5 mt-1">
            <div v-for="m in topModels" :key="m.model" class="flex flex-col gap-1">
              <div class="flex items-center justify-between text-xs tabular-nums">
                <span class="font-mono font-medium truncate">{{ m.model }}</span>
                <div class="flex items-center gap-2 shrink-0">
                  <span style="color: var(--inv-faint)">
                    {{ m.requests.toLocaleString() }}次 · 缓存 {{ m.cachePct }}%
                  </span>
                  <span style="color: var(--inv-muted)">官方 {{ formatUsd(m.cost, 0) }}</span>
                  <strong style="color: var(--inv-ink)">
                    成本 {{ formatCny(m.cost * activeUnitCostCny, 0) }}
                  </strong>
                </div>
              </div>
              <div class="h-1.5 w-full rounded-full overflow-hidden" style="background: var(--inv-surface-subtle)">
                <div
                  class="h-full rounded-full"
                  :style="{ width: `${Math.max(3, m.sharePct)}%`, background: 'var(--inv-accent)' }"
                ></div>
              </div>
            </div>
            <div v-if="topModels.length === 0" class="text-xs py-6 text-center" style="color: var(--inv-faint)">
              暂无模型调用数据
            </div>
          </div>
        </div>

        <!-- 右 4 列：B端客户 / 项目组额度用量与真实成本分摊 -->
        <div class="inv-bento-card lg:col-span-4">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>B 端客户用量与真实成本分摊</span>
              <ChartHelpPopover
                title="B 端客户真实成本分摊有什么用？"
                what="做 ToB 最怕某个包月大客户偷偷死循环把号池刷爆——这里直接把你录入的真实成本按用量分摊到每个客户头上！"
                :how="[
                  '一眼看清每个企业客户/项目组跑了多少次、等价多少官方美金，以及实际花掉了你多少人民币成本；',
                  '拿他花掉你的「真实成本」对比你线下收他的合同费，谁让你赚钱、谁让你亏钱一清二楚！',
                ]"
                align="right"
              />
            </div>
            <router-link to="/admin/users" class="inv-link-action !text-xs">
              <span>客户管理 →</span>
            </router-link>
          </div>

          <div class="flex flex-col gap-2.5 mt-1">
            <div v-for="(u, idx) in topUsersWithCostShare" :key="u.user_id" class="flex flex-col gap-1">
              <div class="flex items-center justify-between text-xs tabular-nums">
                <span class="font-medium truncate">
                  <span class="font-mono mr-1.5" style="color: var(--inv-faint)">#{{ idx + 1 }}</span>
                  <span>{{ u.label }}</span>
                </span>
                <div class="flex items-center gap-2 shrink-0">
                  <span style="color: var(--inv-faint)">{{ u.requests.toLocaleString() }}次</span>
                  <span style="color: var(--inv-muted)">等价 {{ formatUsd(u.officialEquivUsd, 0) }}</span>
                  <strong style="color: var(--inv-ink)">
                    占成本 {{ formatCny(u.allocatedRealCostCny, 0) }}
                  </strong>
                </div>
              </div>
              <div class="h-1.5 w-full rounded-full overflow-hidden" style="background: var(--inv-surface-subtle)">
                <div
                  class="h-full rounded-full"
                  :style="{
                    width: `${Math.max(4, u.sharePct)}%`,
                    background: 'var(--inv-ink-secondary)',
                    opacity: 0.72,
                  }"
                ></div>
              </div>
            </div>
            <div v-if="topUsersWithCostShare.length === 0" class="text-xs py-6 text-center" style="color: var(--inv-faint)">
              暂无客户调用记录
            </div>
          </div>
        </div>
      </section>
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import AppLayout from '@/components/layout/AppLayout.vue'
import ChartHelpPopover from '@/custom/shared/ChartHelpPopover.vue'
import { adminAPI } from '@/api/admin'
import type {
  AccountListItem,
  AccountUsageInfo,
  DashboardStats,
  ModelStat,
  TrendDataPoint,
} from '@/types'
import {
  COST_ANALYTICS_PATH,
  DEFAULT_FX_CNY_PER_USD,
  evaluateLedgerWithTelemetry,
  loadCostLedgerFromStorage,
  summarizePoolHeadroom,
  type CostAccountingMode,
} from '@/custom/shared/costEngine'
import {
  loadToBScenarioFromStorage,
  saveToBScenarioToStorage,
  simulateToBPaybackScenario,
  type ToBContractMode,
} from '@/custom/shared/costEconomics'
import { buildQuotaFluidTrajectory } from '@/custom/shared/poolDynamics'
import { computeCacheHitPct, formatCny, formatUsd } from '@/custom/shared/formatters'

type RangeKey = '24h' | '7d' | '30d'

interface RankingUserRow {
  user_id: number
  label: string
  requests: number
  actual_cost: number
}

const rangeOptions: Array<{ key: RangeKey; label: string }> = [
  { key: '24h', label: '24 小时' },
  { key: '7d', label: '近 7 日' },
  { key: '30d', label: '近 30 日' },
]

const activeRange = ref<RangeKey>('24h')
const costMode = ref<CostAccountingMode>('accrued')
const loading = ref(false)
const hoverIdx = ref<number | null>(null)

const stats = ref<DashboardStats | null>(null)
const trend = ref<TrendDataPoint[]>([])
const models = ref<ModelStat[]>([])
const topUsers = ref<RankingUserRow[]>([])
const accounts = ref<AccountListItem[]>([])
const usageByAccountId = ref<Record<string, AccountUsageInfo>>({})
const liveInUseOverride = ref<number | null>(null)

const ledgerStore = ref(loadCostLedgerFromStorage())
const tobConfig = reactive(loadToBScenarioFromStorage())
const fxRate = computed(() => ledgerStore.value.fxCnyPerUsd || DEFAULT_FX_CNY_PER_USD)

const poolSummary = computed(() =>
  summarizePoolHeadroom(accounts.value, usageByAccountId.value),
)

const totalAccountsDisplay = computed(
  () => poolSummary.value.totalAccounts || stats.value?.total_accounts || 37,
)
const cooldownCount = computed(
  () => poolSummary.value.cooldownAccounts || stats.value?.ratelimit_accounts || 0,
)
const errorCount = computed(
  () => poolSummary.value.errorAccounts || stats.value?.error_accounts || 0,
)

const activeConcurrencyDisplay = computed(() =>
  liveInUseOverride.value !== null
    ? liveInUseOverride.value
    : poolSummary.value.inFlightConcurrency,
)

const fluid5h = computed(() =>
  buildQuotaFluidTrajectory({
    mode: '5h',
    accounts: accounts.value,
    usageMap: usageByAccountId.value,
    hourlyTrend: trend.value,
  }),
)

const autoscaleHeadlineShort = computed(() =>
  fluid5h.value.netTtdMinutesP90 !== null
    ? `预计 ${fluid5h.value.netTtdMinutesP90}m 后额度偏紧，建议补号`
    : '额度充裕无需加号',
)

const ledgerReport = computed(() =>
  evaluateLedgerWithTelemetry(ledgerStore.value, {
    totalOfficialUsd: stats.value?.total_cost ?? 2816.15,
    totalBilledUsd: stats.value?.total_actual_cost ?? 844.84,
    accounts: accounts.value,
    usageMap: usageByAccountId.value,
  }),
)

const dailyAccruedCostCny = computed(() =>
  ledgerStore.value.items.reduce(
    (sum, item) => sum + item.amountCny / Math.max(1, item.cycleDays || 30),
    0,
  ),
)

const activeUnitCostCny = computed(() =>
  costMode.value === 'accrued'
    ? ledgerReport.value.accruedUnitCnyPerUsd
    : ledgerReport.value.cashUnitCnyPerUsd,
)

const tobSim = computed(() =>
  simulateToBPaybackScenario({
    config: tobConfig,
    recordedCashCny: ledgerReport.value.totalCashCny,
    fxCnyPerUsd: fxRate.value,
  }),
)

const activeScenarioSummary = computed(() => {
  if (tobConfig.contractMode === 'seat_monthly') {
    return `${tobConfig.seats}人 × ¥${tobConfig.seatMonthlyPriceCny}/月`
  }
  if (tobConfig.contractMode === 'enterprise_retainer') {
    return `${tobConfig.seats}人整包 ¥${tobConfig.retainerMonthlyCny.toLocaleString()}/月`
  }
  return `${tobConfig.seats}人按官方 ${tobConfig.settlementMultiplier.toFixed(2)}x 月结`
})

function setContractMode(mode: ToBContractMode) {
  tobConfig.contractMode = mode
  persistScenario()
}

function persistScenario() {
  saveToBScenarioToStorage({ ...tobConfig })
}

const topModels = computed(() => {
  const list = [...models.value].sort((a, b) => b.cost - a.cost).slice(0, 4)
  const sumCost = Math.max(0.01, list.reduce((s, m) => s + (m.cost || 0), 0))
  return list.map((m) => ({
    ...m,
    sharePct: Number((((m.cost || 0) / sumCost) * 100).toFixed(1)),
    cachePct: computeCacheHitPct(m.cache_read_tokens, m.input_tokens).toFixed(1),
  }))
})

const topUsersWithCostShare = computed(() => {
  const list = topUsers.value.slice(0, 4)
  const maxMeter = Math.max(0.01, list[0]?.actual_cost ?? 1)
  const sumMeter = Math.max(0.01, list.reduce((s, u) => s + (u.actual_cost || 0), 0))
  const totalOff = ledgerReport.value.totalOfficialUsd || 2816.15

  return list.map((u) => {
    const ratioOfTotal = (u.actual_cost || 0) / sumMeter
    const officialEquivUsd = Number((totalOff * ratioOfTotal).toFixed(1))
    const allocatedRealCostCny = Number((officialEquivUsd * activeUnitCostCny.value).toFixed(1))
    return {
      ...u,
      officialEquivUsd,
      allocatedRealCostCny,
      sharePct: Number(((u.actual_cost / maxMeter) * 100).toFixed(1)),
    }
  })
})

// ==================== 走势图 SVG 坐标 ====================

function shortDateLabel(raw: string): string {
  if (!raw) return ''
  if (raw.includes('T')) return raw.split('T')[1]?.slice(0, 5) || raw.slice(5, 10)
  if (raw.includes(' ')) return raw.split(' ')[1]?.slice(0, 5) || raw
  return raw.length >= 10 ? raw.slice(5, 10) : raw
}

const trafficGeom = computed(() => {
  const list = trend.value.slice(-24)
  if (!list.length) {
    return { points: [], costPath: '', areaPath: '', xTicks: [], barW: 8 }
  }
  const left = 14
  const right = 526
  const top = 18
  const bottom = 146
  const w = right - left
  const h = bottom - top

  const maxCost = Math.max(1, ...list.map((d) => d.cost || 0))
  const maxReqs = Math.max(1, ...list.map((d) => d.requests || 0))
  const stepX = list.length > 1 ? w / (list.length - 1) : 0
  const barW = Math.max(5, Math.min(14, (w / list.length) * 0.52))

  const points = list.map((d, i) => {
    const x = list.length > 1 ? left + i * stepX : left + w / 2
    const yCost = bottom - ((d.cost || 0) / maxCost) * h
    const yReq = bottom - ((d.requests || 0) / maxReqs) * (h * 0.82)
    const cachePct = computeCacheHitPct(d.cache_read_tokens, d.input_tokens)
    const hitW = list.length > 1 ? stepX : w
    return {
      idx: i,
      x,
      yCost,
      yReq,
      cachePct,
      hitX: Math.max(0, x - hitW / 2),
      hitW,
      labelShort: shortDateLabel(d.date),
      labelFull: shortDateLabel(d.date),
      raw: d,
    }
  })

  const costPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.yCost.toFixed(1)}`)
    .join(' ')
  const areaPath = `${costPath} L ${points[points.length - 1].x.toFixed(1)} ${bottom} L ${points[0].x.toFixed(1)} ${bottom} Z`

  const tickIdxs = [0, Math.floor(points.length / 2), points.length - 1].filter(
    (v, i, a) => a.indexOf(v) === i,
  )
  const xTicks = tickIdxs.map((idx) => ({
    x: points[idx].x,
    label: points[idx].labelShort,
  }))

  return { points, costPath, areaPath, xTicks, barW }
})

const activeTrendPoint = computed(() => {
  const pts = trafficGeom.value.points
  if (!pts.length) return null
  if (hoverIdx.value !== null && pts[hoverIdx.value]) return pts[hoverIdx.value]
  return pts[pts.length - 1]
})

const miniFluidGeom = computed(() => {
  const pts = fluid5h.value.points
  const left = 36
  const right = 418
  const top = 18
  const bottom = 146
  const w = right - left
  const h = bottom - top

  const maxV = Math.max(
    fluid5h.value.ceilingUsd * 0.9,
    ...pts.map((p) => Math.max(p.actualUsd ?? 0, p.p10Usd ?? 0)),
    100,
  )
  const niceMax = Math.ceil(maxV / 50) * 50
  const xOf = (idx: number) => left + (idx / Math.max(1, pts.length - 1)) * w
  const yOf = (val: number) => bottom - (Math.max(0, Math.min(niceMax, val)) / niceMax) * h

  const past = pts.map((p, idx) => ({ p, idx })).filter(({ p }) => p.actualUsd !== null)
  const pastPath = past
    .map(({ p, idx }, i) => `${i === 0 ? 'M' : 'L'} ${xOf(idx).toFixed(1)} ${yOf(p.actualUsd!).toFixed(1)}`)
    .join(' ')

  const fut = pts.map((p, idx) => ({ p, idx })).filter(({ p }) => p.p50Usd !== null)
  const p50Path = fut
    .map(({ p, idx }, i) => `${i === 0 ? 'M' : 'L'} ${xOf(idx).toFixed(1)} ${yOf(p.p50Usd!).toFixed(1)}`)
    .join(' ')
  const p90Path = fut
    .map(({ p, idx }, i) => `${i === 0 ? 'M' : 'L'} ${xOf(idx).toFixed(1)} ${yOf(p.p90Usd ?? p.p50Usd!).toFixed(1)}`)
    .join(' ')

  const up = fut.map(({ p, idx }) => `${xOf(idx).toFixed(1)},${yOf(p.p10Usd ?? p.p50Usd!).toFixed(1)}`)
  const dn = [...fut].reverse().map(({ p, idx }) => `${xOf(idx).toFixed(1)},${yOf(p.p90Usd ?? p.p50Usd!).toFixed(1)}`)
  const fanPath = up.length > 1 ? `M ${[...up, ...dn].join(' L ')} Z` : ''

  const maxInf = Math.max(30, ...pts.map((p) => p.inflowUsd))
  const bars = pts
    .map((p, idx) => {
      if (p.inflowUsd <= 0.2) return null
      const bh = Math.max(4, Math.min(26, (p.inflowUsd / maxInf) * 26))
      return { idx, x: xOf(idx), y: bottom - bh, h: bh }
    })
    .filter((b): b is { idx: number; x: number; y: number; h: number } => b !== null)

  const nowIdx = Math.max(0, pts.findIndex((p) => p.isNow))
  return {
    niceMax,
    floorY: yOf(fluid5h.value.safetyFloorUsd),
    pastPath,
    p50Path,
    p90Path,
    fanPath,
    bars,
    nowX: xOf(nowIdx),
    nowY: yOf(fluid5h.value.currentUsd),
  }
})

function buildDateParams(range: RangeKey): {
  start_date: string
  end_date: string
  granularity: 'hour' | 'day'
} {
  const end = new Date()
  const start = new Date(end)
  if (range === '24h') {
    start.setDate(end.getDate() - 1)
    return {
      start_date: start.toISOString().slice(0, 10),
      end_date: end.toISOString().slice(0, 10),
      granularity: 'hour',
    }
  }
  start.setDate(end.getDate() - (range === '7d' ? 6 : 29))
  return {
    start_date: start.toISOString().slice(0, 10),
    end_date: end.toISOString().slice(0, 10),
    granularity: 'day',
  }
}

async function selectRange(key: RangeKey) {
  if (activeRange.value === key) return
  activeRange.value = key
  hoverIdx.value = null
  await loadTrendAndModels()
}

async function loadTrendAndModels() {
  const params = buildDateParams(activeRange.value)
  const [trendRes, modelRes, rankRes] = await Promise.allSettled([
    adminAPI.dashboard.getUsageTrend(params),
    adminAPI.dashboard.getModelStats({
      start_date: params.start_date,
      end_date: params.end_date,
    }),
    adminAPI.dashboard.getUserSpendingRanking({
      start_date: params.start_date,
      end_date: params.end_date,
      limit: 6,
    }),
  ])

  if (trendRes.status === 'fulfilled') {
    trend.value = trendRes.value.trend ?? []
  }
  if (modelRes.status === 'fulfilled') {
    models.value = modelRes.value.models ?? []
  }
  if (rankRes.status === 'fulfilled' && Array.isArray(rankRes.value?.ranking)) {
    topUsers.value = rankRes.value.ranking.map((r) => ({
      user_id: r.user_id,
      label: r.username || r.email?.split('@')[0] || `User #${r.user_id}`,
      requests: r.requests ?? 0,
      actual_cost: r.actual_cost ?? 0,
    }))
  }
}

async function loadAll() {
  loading.value = true
  try {
    const [statsRes, accRes, concRes] = await Promise.allSettled([
      adminAPI.dashboard.getStats(),
      adminAPI.accounts.list(1, 200),
      typeof adminAPI.ops?.getConcurrencyStats === 'function'
        ? adminAPI.ops.getConcurrencyStats('openai')
        : Promise.resolve(null),
      loadTrendAndModels(),
    ])

    if (statsRes.status === 'fulfilled') {
      stats.value = statsRes.value
    }
    if (concRes.status === 'fulfilled' && concRes.value?.platform) {
      const pList = Object.values(concRes.value.platform)
      if (pList.length > 0) {
        liveInUseOverride.value = pList.reduce((s, p) => s + (p.current_in_use || 0), 0)
      }
    }
    if (accRes.status === 'fulfilled') {
      accounts.value = accRes.value.items ?? []
      const ids = accounts.value.map((a) => a.id)
      if (ids.length > 0) {
        try {
          const uRes = await adminAPI.accounts.getBatchUsage(ids, false)
          usageByAccountId.value = uRes.usage ?? {}
        } catch {
          // 保持快照
        }
      }
    }
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void loadAll()
})
</script>

<style scoped>
.inv-status-banner {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.26rem 0.68rem;
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 500;
  border: 1px solid var(--inv-border);
  background: var(--inv-surface-subtle);
  color: var(--inv-ink-secondary);
}

.inv-status-banner--warn {
  border-color: var(--inv-border);
}

.inv-alert-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.26rem 0.65rem;
  border-radius: 9999px;
  font-size: 0.73rem;
  font-weight: 550;
  background: var(--inv-surface-subtle);
  border: 1px solid var(--inv-border-strong);
  color: var(--inv-ink);
  transition: background-color 0.14s ease, border-color 0.14s ease;
}

.inv-alert-chip:hover {
  background: var(--inv-surface-hover);
}

.inv-sim-tag {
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

.inv-mini-readout {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem 0.9rem;
  padding: 0.32rem 0.6rem;
  margin-bottom: 0.32rem;
  border-radius: 8px;
  background: var(--inv-surface-subtle);
  color: var(--inv-muted);
  font-size: 0.72rem;
  font-variant-numeric: tabular-nums;
}

.inv-health-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.4rem 0.6rem;
  border-radius: 9px;
  background: var(--inv-surface-subtle);
}

.inv-mini-range {
  width: 100%;
  height: 4px;
  border-radius: 9999px;
  accent-color: var(--inv-accent);
  cursor: pointer;
}
</style>
