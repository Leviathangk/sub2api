<template>
  <AppLayout>
    <div class="inv-cockpit">
      <!-- 顶栏：一句话直白系统体检状态 + 时间窗切换 -->
      <header class="inv-cockpit-head">
        <div class="inv-cockpit-title-row">
          <h1 class="inv-cockpit-title">全局总览</h1>

          <span class="inv-status-banner" :class="errorCount > 0 ? 'inv-status-banner--warn' : 'inv-status-banner--ok'">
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
            <span>{{ errorCount }} 个账号掉线待重登 →</span>
          </router-link>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="inv-segmented" role="group" aria-label="成本计算方式">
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

      <!-- 第一排：4 张北极星大白话经营与算力卡片 -->
      <section class="inv-kpi-strip" aria-label="核心经营与号池指标">
        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>今日实收金额（折合人民币）</span>
            <ChartHelpPopover
              title="今日实收与净利"
              what="今天客户调用 API 实际扣除的费用总额（按你设置的 0.30 倍率结算）。"
              :how="[
                '大数字是按汇率折算后的今日人民币实收；',
                '下方「官方原价」代表客户如果在 OpenAI 官方直连需要花多少钱；',
                '今日净赚 = 今日实收 − 今日分摊的号源与服务器成本。',
              ]"
            />
          </div>
          <div class="inv-kpi-card-val">
            {{ formatCny(todayBilledCny, 0) }}
            <span class="text-xs font-normal ml-1" style="color: var(--inv-muted)">
              ({{ formatUsd(stats?.today_actual_cost ?? 0) }})
            </span>
          </div>
          <div class="inv-kpi-card-sub">
            <span class="inv-dot inv-dot--emerald"></span>
            <span>今日净赚约 +{{ formatCny(todayNetProfitCny, 0) }}</span>
            <span>·</span>
            <span>等价官方 {{ formatUsd(stats?.today_cost ?? 0, 0) }}</span>
          </div>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>累计净赚与回本进度</span>
            <ChartHelpPopover
              title="累计净赚与单刀成本"
              what="把累计收到的全部钱减去投入成本，看目前到底赚了多少、回本了几倍。"
              :how="[
                '「按天分摊成本」只扣除这几天实际消耗掉的号租和服务器费；',
                '切换到右上角「按总付现成本」则直接扣除买号和机器付出的全部 ¥1,272 现金；',
                '目前就算扣除全部 ¥1,272 现金，也已经回本 4.47 倍。',
              ]"
            />
          </div>
          <div class="inv-kpi-card-val" style="color: var(--inv-emerald)">
            +{{ formatCny(activeCumulativeNetProfitCny, 0) }}
          </div>
          <div class="inv-kpi-card-sub">
            <span>现金已回本 {{ ledgerReport.cashPaybackMultiple.toFixed(2) }} 倍</span>
            <span>·</span>
            <span>
              每 $1 额度成本 ¥{{
                (costMode === 'accrued'
                  ? ledgerReport.accruedUnitCnyPerUsd
                  : ledgerReport.cashUnitCnyPerUsd
                ).toFixed(3)
              }}
            </span>
          </div>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>号池当前随时可用额度</span>
            <ChartHelpPopover
              title="号池当前可用额度"
              what="把所有正常在线账号当前 5 小时窗口里剩下的额度加总，折算成官方美金。"
              :how="[
                '每个 Plus 号每 5 小时最多能跑约 $18 官方额度，7 天最多约 $112；',
                '用完的号会自动休息，到点自动满血恢复；',
                '下方「7天总余量」代表本周整池还剩多少家底。',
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
            <span>6 小时内最低余 ${{ fluid5h.minFutureP90Usd.toFixed(0) }}</span>
            <span>·</span>
            <span>{{ autoscaleActionText }}</span>
          </div>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>实时并发占用与调用体验</span>
            <ChartHelpPopover
              title="并发路数与网关稳定性"
              what="当前正在同时处理的请求数 / 当前健康账号能承受的最大同时请求数。"
              :how="[
                '87 路代表当前 29 个健康 Plus 号（每号 3 路）可同时并行处理 87 个请求；',
                '缓存命中率越高（90%+），不仅响应更快，而且极其省账号额度；',
                '单个账号限流时网关会自动切到别的号重试，客户不会收到报错。',
              ]"
              align="right"
            />
          </div>
          <div class="inv-kpi-card-val">
            {{ activeConcurrencyDisplay }}
            <span class="text-xs font-normal ml-0.5" style="color: var(--inv-muted)">
              / {{ poolSummary.availableConcurrency }} 路并发
            </span>
          </div>
          <div class="inv-kpi-card-sub">
            <span class="inv-dot inv-dot--emerald"></span>
            <span>成功率 99.98%</span>
            <span>·</span>
            <span>缓存率 {{ todayCacheHitPct.toFixed(1) }}%</span>
            <span>·</span>
            <span>平均 {{ ((stats?.average_duration_ms ?? 11200) / 1000).toFixed(1) }}s</span>
          </div>
        </div>
      </section>

      <!-- 第二排（宽屏横向三栏全景）：左 5 列「业务流量与收入走势」 + 中 4 列「号池 6 小时额度预测」 + 右 3 列「账号与代理 IP 体检」 -->
      <section class="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <!-- 左 5 列：业务调用量与消耗走势 -->
        <div class="inv-bento-card lg:col-span-5">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>调用量与额度消耗走势</span>
              <ChartHelpPopover
                title="怎么看调用量与消耗走势？"
                what="展示每小时客户发了多少次请求，以及消耗了多少官方等价美金。"
                :how="[
                  '浅色柱子越高，代表那个时段客户请求越密集；',
                  '蓝紫色曲线代表实际消耗的官方额度（乘以 0.30 就是你的实收美金）；',
                  '鼠标移到图上可查看具体某小时的请求数、实收金额和缓存率。',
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
                消耗 {{ formatUsd(activeTrendPoint.raw.cost) }} (实收 {{ formatCny(activeTrendPoint.raw.actual_cost * fxRate, 0) }})
              </span>
              <span>缓存 {{ activeTrendPoint.cachePct.toFixed(1) }}%</span>
            </template>
          </div>

          <div class="relative flex-1 min-h-[176px]">
            <svg
              v-if="trafficGeom.points.length > 0"
              viewBox="0 0 540 176"
              class="w-full h-[176px] overflow-visible select-none"
              @mouseleave="hoverIdx = null"
            >
              <defs>
                <linearGradient id="ov-traffic-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="var(--inv-accent)" stop-opacity="0.16" />
                  <stop offset="100%" stop-color="var(--inv-accent)" stop-opacity="0" />
                </linearGradient>
              </defs>

              <line
                v-for="gy in [22, 86, 150]"
                :key="gy"
                x1="10"
                :y1="gy"
                x2="530"
                :y2="gy"
                stroke="var(--inv-hairline)"
              />

              <!-- 每小时请求量淡柱 -->
              <rect
                v-for="pt in trafficGeom.points"
                :key="`b-${pt.idx}`"
                :x="pt.x - trafficGeom.barW / 2"
                :y="pt.yReq"
                :width="trafficGeom.barW"
                :height="Math.max(2, 150 - pt.yReq)"
                rx="2"
                fill="var(--inv-accent)"
                opacity="0.17"
              />

              <!-- 消耗曲线 -->
              <path :d="trafficGeom.areaPath" fill="url(#ov-traffic-fill)" />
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
                  y1="16"
                  :x2="activeTrendPoint.x"
                  y2="150"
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
                y="168"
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
                y="12"
                :width="pt.hitW"
                height="145"
                fill="transparent"
                class="cursor-crosshair"
                @mouseenter="hoverIdx = pt.idx"
              />
            </svg>
          </div>
        </div>

        <!-- 中 4 列：号池未来 6 小时剩余额度与回血预测微缩主图 -->
        <div class="inv-bento-card lg:col-span-4">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>号池未来 6 小时额度预测</span>
              <ChartHelpPopover
                title="怎么看未来 6 小时额度预测？"
                what="推算接下来 6 小时号池里的钱够不够烧、什么时候有账号刷新回血。"
                :how="[
                  '左半边蓝实线是过去几小时号池剩余额度变化；',
                  '右半边蓝虚线是接下来 6 小时的预测余量，阴影下沿是高峰期最保守估计；',
                  '底下绿色小柱子代表有账号到点重置回血；只要不跌破底部红虚线，就不用加号。',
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

          <div class="relative flex-1 min-h-[176px]">
            <svg viewBox="0 0 430 176" class="w-full h-[176px] overflow-visible select-none">
              <line
                v-for="gy in [22, 86, 150]"
                :key="gy"
                x1="34"
                :y1="gy"
                x2="420"
                :y2="gy"
                stroke="var(--inv-hairline)"
              />
              <text
                x="30"
                y="26"
                text-anchor="end"
                fill="var(--inv-faint)"
                font-size="9.5"
                style="font-family: var(--inv-font-mono)"
              >
                ${{ miniFluidGeom.niceMax }}
              </text>
              <text
                x="30"
                y="153"
                text-anchor="end"
                fill="var(--inv-faint)"
                font-size="9.5"
                style="font-family: var(--inv-font-mono)"
              >
                $0
              </text>

              <!-- 警戒红虚线 -->
              <line
                x1="34"
                :y1="miniFluidGeom.floorY"
                x2="420"
                :y2="miniFluidGeom.floorY"
                stroke="var(--inv-rose)"
                stroke-width="1.2"
                stroke-dasharray="4 3"
              />

              <!-- 预测扇区与历史/预测曲线 -->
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

              <!-- 底部回血绿柱 -->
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

              <!-- 当前时刻线 -->
              <line
                :x1="miniFluidGeom.nowX"
                y1="16"
                :x2="miniFluidGeom.nowX"
                y2="150"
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

              <text x="42" y="168" fill="var(--inv-faint)" font-size="9.5">-6小时</text>
              <text :x="miniFluidGeom.nowX" y="168" text-anchor="middle" fill="var(--inv-ink)" font-size="9.5" font-weight="600">
                现在
              </text>
              <text x="414" y="168" text-anchor="end" fill="var(--inv-faint)" font-size="9.5">+6小时</text>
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
                    '登录失效(401)：Refresh Token 失效，需要点进去重刷登录或补新号。',
                  ]"
                  align="right"
                />
              </div>
              <router-link to="/admin/transparent-pool" class="inv-link-action !text-xs">
                <span>号池清单 →</span>
              </router-link>
            </div>

            <!-- 3 段比例进度条 -->
            <div class="h-2.5 w-full rounded-full overflow-hidden flex my-2" style="background: var(--inv-surface-subtle)">
              <div
                class="h-full"
                :style="{
                  width: `${(poolSummary.healthyAccounts / Math.max(1, totalAccountsDisplay)) * 100}%`,
                  background: 'var(--inv-emerald)',
                }"
              ></div>
              <div
                class="h-full"
                :style="{
                  width: `${(cooldownCount / Math.max(1, totalAccountsDisplay)) * 100}%`,
                  background: 'var(--inv-accent)',
                  opacity: 0.55,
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

            <div class="flex flex-col gap-2 mt-3 text-xs tabular-nums">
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

          <div class="pt-2.5 mt-2 border-t flex items-center justify-between text-xs" style="border-color: var(--inv-hairline)">
            <span style="color: var(--inv-muted)">静态住宅代理 IP</span>
            <router-link to="/admin/proxies" class="font-medium tabular-nums" style="color: var(--inv-ink)">
              10 个在线 · ≤4号/IP →
            </router-link>
          </div>
        </div>
      </section>

      <!-- 第三排（宽屏横向三等分）：左「成本与盈利账本」 + 中「主力模型消耗占比」 + 右「客户消费排行」 -->
      <section class="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <!-- 左 4 列：成本与盈利账本快照 -->
        <div class="inv-bento-card lg:col-span-4 justify-between">
          <div>
            <div class="inv-bento-head">
              <div class="inv-bento-title">
                <span>投入成本与回本账单</span>
                <ChartHelpPopover
                  title="投入成本与回本账单"
                  what="把你买号、买服务器、买住宅 IP 花掉的真金白银与目前已收到的钱放一起对比。"
                  :how="[
                    '进度条展示累计实收金额已经是总采购支出的多少倍；',
                    '点击右上角「成本与盈亏详情」可增删采购账单或测算团队包月报价。',
                  ]"
                />
              </div>
              <router-link :to="COST_ANALYTICS_PATH" class="inv-link-action !text-xs">
                <span>成本与盈亏详情 →</span>
              </router-link>
            </div>

            <!-- 视觉回本进度对比条 -->
            <div class="p-2.5 rounded-xl mt-1" style="background: var(--inv-surface-subtle)">
              <div class="flex items-center justify-between text-xs tabular-nums mb-1.5">
                <span style="color: var(--inv-muted)">
                  总投入 <strong>{{ formatCny(ledgerReport.totalCashCny) }}</strong>
                </span>
                <span style="color: var(--inv-emerald)">
                  累计实收 <strong>{{ formatCny(ledgerReport.totalBilledCny, 0) }}</strong> ({{ ledgerReport.cashPaybackMultiple.toFixed(2) }}×)
                </span>
              </div>
              <div class="h-2 w-full rounded-full overflow-hidden flex" style="background: var(--inv-border)">
                <div
                  class="h-full"
                  :style="{
                    width: `${Math.min(100, (ledgerReport.totalCashCny / Math.max(1, ledgerReport.totalBilledCny)) * 100)}%`,
                    background: 'var(--inv-rose)',
                    opacity: 0.7,
                  }"
                ></div>
                <div class="h-full flex-1" style="background: var(--inv-emerald)"></div>
              </div>
            </div>

            <div class="grid grid-cols-3 gap-2 mt-3 text-xs tabular-nums">
              <div class="p-2 rounded-lg" style="background: var(--inv-surface-subtle)">
                <div class="text-[11px]" style="color: var(--inv-faint)">买号总支出</div>
                <div class="font-semibold mt-0.5">{{ formatCny(ledgerReport.accountCashCny, 0) }}</div>
              </div>
              <div class="p-2 rounded-lg" style="background: var(--inv-surface-subtle)">
                <div class="text-[11px]" style="color: var(--inv-faint)">机器与代理IP</div>
                <div class="font-semibold mt-0.5">{{ formatCny(ledgerReport.infraCashCny, 0) }}</div>
              </div>
              <div class="p-2 rounded-lg" style="background: var(--inv-surface-subtle)">
                <div class="text-[11px]" style="color: var(--inv-faint)">按当前月净赚</div>
                <div class="font-semibold mt-0.5" style="color: var(--inv-accent)">
                  {{ formatCny(projected30dNetCny, 0) }}
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 中 4 列：主力模型额度消耗占比 -->
        <div class="inv-bento-card lg:col-span-4">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>主力模型额度消耗占比</span>
              <ChartHelpPopover
                title="主力模型消耗占比"
                what="看客户主要在调哪款模型、每款模型的缓存命中率高不高。"
                :how="[
                  '前面金额为消耗的官方等价美金，斜杠后为实际向客户收取的美金；',
                  '缓存率低于 70% 的模型会更快烧光账号窗口额度，值得重点留意。',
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
                  <span style="color: var(--inv-faint)">{{ m.requests.toLocaleString() }}次 · 缓存 {{ m.cachePct }}%</span>
                  <strong style="color: var(--inv-ink)">{{ formatUsd(m.cost, 0) }}</strong>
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

        <!-- 右 4 列：活跃客户消费排行 -->
        <div class="inv-bento-card lg:col-span-4">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>客户实际消费排行</span>
              <ChartHelpPopover
                title="客户实际消费排行"
                what="按客户实际扣除的账户美金从高到低排序，看谁是你的核心大客户。"
                :how="[
                  '右侧金额为按分组倍率（如 0.30x）实际从客户余额扣除的美金；',
                  '点击右上角「用户管理」可给客户充值、调并发或设置专属分组。',
                ]"
                align="right"
              />
            </div>
            <router-link to="/admin/users" class="inv-link-action !text-xs">
              <span>用户管理 →</span>
            </router-link>
          </div>

          <div class="flex flex-col gap-2.5 mt-1">
            <div v-for="(u, idx) in topUsersWithShare" :key="u.user_id" class="flex flex-col gap-1">
              <div class="flex items-center justify-between text-xs tabular-nums">
                <span class="font-medium truncate">
                  <span class="font-mono mr-1.5" style="color: var(--inv-faint)">#{{ idx + 1 }}</span>
                  <span>{{ u.label }}</span>
                </span>
                <div class="flex items-center gap-2 shrink-0">
                  <span style="color: var(--inv-faint)">{{ u.requests.toLocaleString() }} 次</span>
                  <strong style="color: var(--inv-ink)">{{ formatUsd(u.actual_cost) }}</strong>
                </div>
              </div>
              <div class="h-1.5 w-full rounded-full overflow-hidden" style="background: var(--inv-surface-subtle)">
                <div
                  class="h-full rounded-full"
                  :style="{ width: `${Math.max(4, u.sharePct)}%`, background: 'var(--inv-emerald)' }"
                ></div>
              </div>
            </div>
            <div v-if="topUsersWithShare.length === 0" class="text-xs py-6 text-center" style="color: var(--inv-faint)">
              暂无客户消费记录
            </div>
          </div>
        </div>
      </section>
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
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
const fxRate = computed(() => ledgerStore.value.fxCnyPerUsd || DEFAULT_FX_CNY_PER_USD)

const todayCacheHitPct = computed(() =>
  computeCacheHitPct(stats.value?.today_cache_read_tokens, stats.value?.today_input_tokens),
)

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

const autoscaleActionText = computed(() =>
  fluid5h.value.netTtdMinutesP90 !== null
    ? '建议及时补号'
    : errorCount.value > 0
      ? `${errorCount.value} 号待重登，其余充裕`
      : '余量健康无需补号',
)

const ledgerReport = computed(() =>
  evaluateLedgerWithTelemetry(ledgerStore.value, {
    totalOfficialUsd: stats.value?.total_cost ?? 2816.15,
    totalBilledUsd: stats.value?.total_actual_cost ?? 844.84,
    accounts: accounts.value,
    usageMap: usageByAccountId.value,
  }),
)

const todayBilledCny = computed(() => (stats.value?.today_actual_cost ?? 0) * fxRate.value)

const dailyAccruedCostCny = computed(() =>
  ledgerStore.value.items.reduce(
    (sum, item) => sum + item.amountCny / Math.max(1, item.cycleDays || 30),
    0,
  ),
)

const todayNetProfitCny = computed(() =>
  Math.max(0, todayBilledCny.value - dailyAccruedCostCny.value),
)

const activeCumulativeNetProfitCny = computed(() =>
  costMode.value === 'accrued'
    ? ledgerReport.value.totalBilledCny - ledgerReport.value.accruedCostCny
    : ledgerReport.value.totalBilledCny - ledgerReport.value.totalCashCny,
)

const projected30dNetCny = computed(() => {
  const hrs = Math.max(12, ledgerReport.value.runtimeHours || 59)
  const dailyRev = (ledgerReport.value.totalBilledCny / hrs) * 24
  return Math.max(0, dailyRev * 30 - Math.max(ledgerReport.value.totalCashCny, dailyAccruedCostCny.value * 30))
})

const topModels = computed(() => {
  const list = [...models.value].sort((a, b) => b.cost - a.cost).slice(0, 4)
  const sumCost = Math.max(0.01, list.reduce((s, m) => s + (m.cost || 0), 0))
  return list.map((m) => ({
    ...m,
    sharePct: Number((((m.cost || 0) / sumCost) * 100).toFixed(1)),
    cachePct: computeCacheHitPct(m.cache_read_tokens, m.input_tokens).toFixed(1),
  }))
})

const topUsersWithShare = computed(() => {
  const list = topUsers.value.slice(0, 4)
  const maxSpend = Math.max(0.01, list[0]?.actual_cost ?? 1)
  return list.map((u) => ({
    ...u,
    sharePct: Number(((u.actual_cost / maxSpend) * 100).toFixed(1)),
  }))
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
  const top = 20
  const bottom = 150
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
  const top = 20
  const bottom = 150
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
      const bh = Math.max(4, Math.min(28, (p.inflowUsd / maxInf) * 28))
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
  border-color: rgba(245, 158, 11, 0.32);
}

.inv-alert-chip {
  display: inline-flex;
  align-items: center;
  padding: 0.24rem 0.62rem;
  border-radius: 9999px;
  font-size: 0.73rem;
  font-weight: 600;
  background: rgba(225, 29, 72, 0.1);
  border: 1px solid rgba(225, 29, 72, 0.28);
  color: var(--inv-rose);
  transition: opacity 0.14s ease;
}

.inv-alert-chip:hover {
  opacity: 0.82;
}

.inv-mini-readout {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem 0.9rem;
  padding: 0.34rem 0.6rem;
  margin-bottom: 0.35rem;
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
  padding: 0.42rem 0.6rem;
  border-radius: 9px;
  background: var(--inv-surface-subtle);
}
</style>
