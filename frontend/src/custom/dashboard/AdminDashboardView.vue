<template>
  <AppLayout>
    <div class="inv-cockpit">
      <!-- 顶栏：页面标题 + 实时运行状态摘要 + 时间粒度切换 -->
      <header class="inv-cockpit-head">
        <div class="inv-cockpit-title-row">
          <h1 class="inv-cockpit-title">全局总览</h1>

          <span class="inv-status-banner">
            <span
              class="inv-dot"
              :class="errorCount > 0 ? 'inv-dot--amber' : 'inv-dot--emerald'"
            ></span>
            <span>
              {{ poolSummary.healthyAccounts }}/{{ totalAccountsDisplay }} 正常 · 在途并发
              {{ activeConcurrencyDisplay }}/{{ poolSummary.availableConcurrency }} 路
            </span>
          </span>

          <router-link
            v-if="errorCount > 0"
            to="/admin/transparent-pool"
            class="inv-alert-chip"
          >
            <span class="inv-dot inv-dot--rose"></span>
            <span>{{ errorCount }} 个账号凭证失效 (401) →</span>
          </router-link>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="inv-segmented" role="tablist" aria-label="统计时间范围">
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

      <!-- 第一排：4 项核心真实运行指标（Token 用量 / 请求与活跃 / 号池容量 / 额度与成本） -->
      <section class="inv-kpi-strip" aria-label="平台核心运行指标">
        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>今日 Token 用量</span>
            <ChartHelpPopover
              title="今日与累计 Token 用量"
              what="汇总全平台今日已处理的输入、缓存读取与输出 Token 总量，以及上线以来的累计总 Token。"
              :how="[
                '缓存命中率反映上下文复用效率，高命中率可显著降低上游窗口额度消耗；',
                '点击下方「用量与排行」可按日期、模型或单个用户导出明细。',
              ]"
            />
          </div>
          <div class="inv-kpi-card-val">
            {{ formatCompactTokens(stats?.today_tokens ?? rangeTotals.tokens) }}
            <span class="text-xs font-normal ml-1" style="color: var(--inv-muted)">
              (历史累计 {{ formatCompactTokens(stats?.total_tokens ?? rangeTotals.tokens) }})
            </span>
          </div>
          <div class="inv-kpi-card-sub">
            <span class="inv-dot inv-dot--emerald"></span>
            <span>缓存命中 {{ todayCacheHitPct }}%</span>
            <span>·</span>
            <span>
              输入 {{ formatCompactTokens(todayPromptTokens) }} / 输出
              {{ formatCompactTokens(stats?.today_output_tokens ?? 0) }}
            </span>
          </div>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>今日请求与在途并发</span>
            <ChartHelpPopover
              title="请求量与在途并发指标"
              what="统计今日全站有效调用次数、近 5 分钟每分钟请求速率 (RPM)、每分钟 Token 速率 (TPM) 及活跃调用用户数。"
              :how="[
                '活跃用户为当天产生过有效调用的账户数；',
                '顶栏状态胶囊同步显示当前实时在途并发路数与健康并发上限。',
              ]"
            />
          </div>
          <div class="inv-kpi-card-val">
            {{ (stats?.today_requests ?? 0).toLocaleString() }}
            <span class="text-xs font-normal ml-1" style="color: var(--inv-muted)">
              (累计 {{ (stats?.total_requests ?? 0).toLocaleString() }} 次)
            </span>
          </div>
          <div class="inv-kpi-card-sub">
            <span class="inv-dot inv-dot--indigo"></span>
            <span>{{ stats?.rpm ?? 0 }} RPM · {{ formatCompactTokens(stats?.tpm ?? 0) }} TPM</span>
            <span>·</span>
            <span>活跃用户 {{ stats?.active_users ?? userRows.length }} 人</span>
          </div>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>剩余窗口配额</span>
            <ChartHelpPopover
              title="订阅号池剩余窗口配额"
              what="汇总当前正常账号在 5 小时与 7 日周期内剩余的窗口配额（按官方原价折算度量，属资源水位，非财务支出）。"
              :how="[
                '限流冷却 (429) 账号在窗口重置时间到达后自动清零恢复正常调度；',
                '凭证失效 (401) 账号需人工重新登录授权或更换。',
              ]"
            />
          </div>
          <div class="inv-kpi-card-val">
            {{ formatUsd(poolSummary.remaining5hUsd, 0) }}
            <span class="text-xs font-normal ml-1" style="color: var(--inv-muted)">
              (5h 剩余 · 7d 剩余 {{ formatUsd(poolSummary.remaining7dUsd, 0) }})
            </span>
          </div>
          <div class="inv-kpi-card-sub">
            <span class="inv-dot inv-dot--emerald"></span>
            <span>正常 {{ poolSummary.healthyAccounts }}/{{ totalAccountsDisplay }}</span>
            <span>·</span>
            <span>限流冷却 {{ cooldownCount }}</span>
            <span>·</span>
            <span>6h 重置 +{{ formatUsd(fluid5h.totalUpcomingInflowUsd, 0) }}</span>
          </div>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span class="inline-flex items-center gap-1">
              <span>摊销成本 & 成本倍率</span>
              <ChartHelpPopover
                title="摊销成本、平台成本倍率与双基准对比"
                what="汇总平台累计产出的官方原价 (1.000x)、当期摊销成本、平台成本倍率，并同屏对标官方 Coding Plan 订阅等效倍率。"
                :how="[
                  '平台成本倍率 = 单位摊销成本 (¥/$1) ÷ 汇率基准——例如 0.014x 代表底层成本为官方 API 原价的 1.4%；',
                  '点击「成本核算」可对比 OpenAI 官方全系 7 档 Coding Plan 订阅等效倍率及采购台账明细。',
                ]"
                align="right"
              />
            </span>
            <router-link :to="COST_ANALYTICS_PATH" class="inv-link-action !text-xs">
              <span>成本核算 →</span>
            </router-link>
          </div>
          <div class="inv-kpi-card-val">
            {{ ledgerReport.accruedEffectiveMultiplier.toFixed(3) }}x
            <span class="text-xs font-normal ml-1" style="color: var(--inv-muted)">
              (摊销 {{ formatCny(ledgerReport.accruedCostCny, 0) }} · 官方原价 {{ formatUsd(ledgerReport.totalOfficialUsd, 0) }})
            </span>
          </div>
          <div class="inv-kpi-card-sub">
            <span class="inv-dot inv-dot--indigo"></span>
            <span>单位成本 ¥{{ ledgerReport.accruedUnitCnyPerUsd.toFixed(3) }}/$1</span>
            <span>·</span>
            <span>官方订阅基准 {{ officialSubBench.effectiveRate.toFixed(3) }}x</span>
          </div>
        </div>
      </section>

      <!-- 第二排（宽屏弹性主分析行 8 + 4）：左「平台每日/每小时 Token 与调用趋势」 + 右「账号池与代理运行状态」 -->
      <section class="grid grid-cols-1 lg:grid-cols-12 gap-3.5 lg:flex-[1.12] min-h-0">
        <!-- 左 8 列：平台每日 / 每小时用量趋势 -->
        <div class="inv-bento-card lg:col-span-8">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>{{ activeRange === '24h' ? '平台分时用量趋势' : '平台每日用量趋势' }}</span>
              <ChartHelpPopover
                title="平台流量与多基准成本对比趋势"
                what="展示所选周期内每小时（或每日）的总 Token 吞吐结构，以及「官方原价 (1.000x)」「官方订阅等效」「计费金额」与「摊销成本」四线对比。"
                :how="[
                  '「Token 用量」视图：深蓝柱段为新输入与生成输出，浅蓝柱段为缓存命中读取流量；',
                  '「成本与基准 ($/¥)」视图：灰虚线为官方原价，蓝实线为人民币计费金额（按美元轴等值定位），绿虚线为直购官方 Coding Plan 等效成本，底部琥珀实线为平台摊销成本。',
                ]"
              />
              <span class="hidden xl:inline text-xs font-normal ml-1" style="color: var(--inv-muted)">
                区间合计 {{ formatCompactTokens(rangeTotals.tokens) }} Token ·
                {{ rangeTotals.requests.toLocaleString() }} 次请求 · 官方原价
                {{ formatUsd(rangeTotals.cost, 0) }}
              </span>
            </div>

            <div class="flex flex-wrap items-center gap-2.5">
              <div class="inv-segmented">
                <button
                  type="button"
                  class="inv-segmented-btn !py-0.5 !px-2.5 !text-[11px]"
                  :class="{ 'inv-segmented-btn--active': trendMetric === 'tokens' }"
                  @click="trendMetric = 'tokens'"
                >
                  Token 用量
                </button>
                <button
                  type="button"
                  class="inv-segmented-btn !py-0.5 !px-2.5 !text-[11px]"
                  :class="{ 'inv-segmented-btn--active': trendMetric === 'cost' }"
                  @click="trendMetric = 'cost'"
                >
                  成本与基准 ($/¥)
                </button>
              </div>

              <router-link to="/admin/usage" class="inv-link-action !text-xs">
                <span>用量与排行 →</span>
              </router-link>

              <ChartFullscreenButton />
            </div>
          </div>

          <!-- 悬停数据读数条 -->
          <div class="inv-mini-readout justify-between">
            <div v-if="activeTrendPoint" class="flex flex-wrap items-center gap-x-3.5 gap-y-1">
              <strong style="color: var(--inv-ink)">{{ activeTrendPoint.labelFull }}</strong>
              <template v-if="trendMetric === 'tokens'">
                <span>
                  总 Token
                  <strong style="color: var(--inv-ink)">
                    {{ formatCompactTokens(activeTrendPoint.totalTokens) }}
                  </strong>
                </span>
                <span>
                  缓存读取 {{ formatCompactTokens(activeTrendPoint.raw.cache_read_tokens) }}
                  ({{ activeTrendPoint.cachePct.toFixed(1) }}%)
                </span>
                <span>
                  输入 {{ formatCompactTokens(activeTrendPoint.raw.input_tokens) }} / 输出
                  {{ formatCompactTokens(activeTrendPoint.raw.output_tokens) }}
                </span>
                <span>请求 {{ activeTrendPoint.raw.requests.toLocaleString() }} 次</span>
                <span>官方原价 {{ formatUsd(activeTrendPoint.raw.cost) }}</span>
              </template>
              <template v-else>
                <span>
                  官方原价
                  <strong style="color: var(--inv-ink)">{{ formatUsd(activeTrendPoint.raw.cost) }}</strong>
                </span>
                <span>
                  计费金额
                  <strong style="color: var(--inv-accent)">{{ formatCny(activeTrendPoint.billedCny) }}</strong>
                </span>
                <span>
                  订阅等效
                  <strong style="color: var(--inv-emerald)">{{ formatUsd(activeTrendPoint.subUsd) }}</strong>
                </span>
                <span>
                  摊销成本
                  <strong style="color: var(--inv-amber)">≈ {{ formatCny(activeTrendPoint.cashCny, 2) }}</strong>
                </span>
                <span>请求 {{ activeTrendPoint.raw.requests.toLocaleString() }} 次</span>
              </template>
            </div>
            <div v-else style="color: var(--inv-faint)">暂无区间趋势数据</div>

            <div
              v-if="trendMetric === 'tokens'"
              class="flex flex-wrap items-center gap-3 text-[11px]"
              style="color: var(--inv-muted)"
            >
              <span class="inline-flex items-center gap-1">
                <span
                  class="inline-block h-2 w-2.5 rounded-xs"
                  style="background: var(--inv-accent-bright); opacity: 0.9"
                ></span>
                <span>新输入与输出</span>
              </span>
              <span class="inline-flex items-center gap-1">
                <span
                  class="inline-block h-2 w-2.5 rounded-xs"
                  style="background: var(--inv-accent-bright); opacity: 0.22"
                ></span>
                <span>缓存命中读取</span>
              </span>
            </div>
            <div
              v-else
              class="flex flex-wrap items-center gap-3 text-[11px]"
              style="color: var(--inv-muted)"
            >
              <span class="inline-flex items-center gap-1">
                <span class="inline-block h-0.5 w-3 border-t border-dashed" style="border-color: var(--inv-faint)"></span>
                <span>官方原价 (1.00x)</span>
              </span>
              <span class="inline-flex items-center gap-1">
                <span class="inline-block h-0.5 w-3" style="background: var(--inv-accent)"></span>
                <span>计费金额 (¥)</span>
              </span>
              <span class="inline-flex items-center gap-1">
                <span class="inline-block h-0.5 w-3 border-t border-dashed" style="border-color: var(--inv-emerald)"></span>
                <span>官方订阅等效 ({{ officialSubBench.effectiveRate.toFixed(3) }}x)</span>
              </span>
              <span class="inline-flex items-center gap-1">
                <span class="inline-block h-0.5 w-3" style="background: var(--inv-amber)"></span>
                <span>摊销成本 (¥)</span>
              </span>
            </div>
          </div>

          <!-- 自适应宽高 SVG 画布：高度舒展，支持放大 -->
          <div ref="trendBoxRef" class="relative flex-1 min-h-[240px]">
            <svg
              v-if="trafficGeom.points.length > 0"
              :viewBox="`0 0 ${trendBoxW} ${trendBoxH}`"
              class="w-full h-full overflow-visible select-none"
              @mouseleave="hoverIdx = null"
            >
              <!-- Y 轴网格线与刻度 -->
              <g v-for="yt in trafficGeom.yTicks" :key="yt.y">
                <line
                  :x1="trafficGeom.padLeft"
                  :y1="yt.y"
                  :x2="trafficGeom.padRight"
                  :y2="yt.y"
                  stroke="var(--inv-hairline)"
                />
                <text
                  :x="trafficGeom.padLeft - 8"
                  :y="yt.y + 3.5"
                  text-anchor="end"
                  fill="var(--inv-faint)"
                  font-size="10.5"
                  style="font-family: var(--inv-font-mono)"
                >
                  {{ yt.label }}
                </text>
              </g>

              <template v-if="trendMetric === 'tokens'">
                <!-- 堆叠柱：底层缓存读取 Token + 顶层新增输入与输出 Token（双阶钴蓝层次） -->
                <g v-for="pt in trafficGeom.points" :key="`tb-${pt.idx}`">
                  <rect
                    v-if="pt.hCache > 0.5"
                    :x="pt.x - trafficGeom.barW / 2"
                    :y="pt.yCacheTop"
                    :width="trafficGeom.barW"
                    :height="pt.hCache"
                    rx="2.5"
                    fill="var(--inv-accent-bright)"
                    :opacity="activeTrendPoint?.idx === pt.idx ? 0.36 : 0.22"
                  />
                  <rect
                    v-if="pt.hFresh > 0.5"
                    :x="pt.x - trafficGeom.barW / 2"
                    :y="pt.yTotalTop"
                    :width="trafficGeom.barW"
                    :height="pt.hFresh"
                    rx="2.5"
                    fill="var(--inv-accent-bright)"
                    :opacity="activeTrendPoint?.idx === pt.idx ? 1 : 0.88"
                  />
                </g>
              </template>

              <template v-else>
                <path :d="trafficGeom.areaPath" fill="var(--inv-ink)" fill-opacity="0.03" />
                <path :d="trafficGeom.marginAreaPath" fill="var(--inv-accent)" fill-opacity="0.1" />
                <path
                  :d="trafficGeom.costPath"
                  fill="none"
                  stroke="var(--inv-faint)"
                  stroke-width="1.4"
                  stroke-dasharray="4 3"
                />
                <path
                  :d="trafficGeom.subPath"
                  fill="none"
                  stroke="var(--inv-emerald)"
                  stroke-width="1.65"
                  stroke-dasharray="4.5 2.5"
                />
                <path
                  :d="trafficGeom.billedPath"
                  fill="none"
                  stroke="var(--inv-accent)"
                  stroke-width="2.15"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
                <path
                  :d="trafficGeom.cashPath"
                  fill="none"
                  stroke="var(--inv-amber)"
                  stroke-width="1.85"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </template>

              <!-- 当前悬停辅助线 -->
              <template v-if="activeTrendPoint">
                <line
                  :x1="activeTrendPoint.x"
                  :y1="trafficGeom.top"
                  :x2="activeTrendPoint.x"
                  :y2="trafficGeom.bottom"
                  stroke="var(--inv-ink)"
                  stroke-opacity="0.24"
                  stroke-dasharray="3 3"
                />
                <template v-if="trendMetric === 'cost'">
                  <circle
                    :cx="activeTrendPoint.x"
                    :cy="activeTrendPoint.yCost"
                    r="3"
                    fill="var(--inv-stage-bg)"
                    stroke="var(--inv-faint)"
                    stroke-width="1.6"
                  />
                  <circle
                    :cx="activeTrendPoint.x"
                    :cy="activeTrendPoint.yBilled"
                    r="3.8"
                    fill="var(--inv-accent)"
                    stroke="var(--inv-stage-bg)"
                    stroke-width="1.6"
                  />
                  <circle
                    :cx="activeTrendPoint.x"
                    :cy="activeTrendPoint.yCash"
                    r="3.4"
                    fill="var(--inv-amber)"
                    stroke="var(--inv-stage-bg)"
                    stroke-width="1.5"
                  />
                </template>
              </template>

              <!-- X 轴日期刻度 -->
              <text
                v-for="tk in trafficGeom.xTicks"
                :key="tk.idx"
                :x="tk.x"
                :y="trafficGeom.bottom + 18"
                text-anchor="middle"
                fill="var(--inv-faint)"
                font-size="10.5"
                style="font-family: var(--inv-font-mono)"
              >
                {{ tk.label }}
              </text>

              <!-- 交互热区 -->
              <rect
                v-for="pt in trafficGeom.points"
                :key="`hit-${pt.idx}`"
                :x="pt.hitX"
                :y="trafficGeom.top"
                :width="pt.hitW"
                :height="trafficGeom.bottom - trafficGeom.top + 8"
                fill="transparent"
                class="cursor-pointer"
                @mouseenter="hoverIdx = pt.idx"
              />
            </svg>

            <div
              v-else
              class="h-full flex items-center justify-center text-xs"
              style="color: var(--inv-faint)"
            >
              暂无区间调用数据
            </div>
          </div>
        </div>

        <!-- 右 4 列：账号池运行状态与容量余量 -->
        <div class="inv-bento-card lg:col-span-4 justify-between">
          <div class="flex flex-col gap-3">
            <div class="inv-bento-head !mb-0">
              <div class="inv-bento-title">
                <span>账号池运行状态</span>
                <ChartHelpPopover
                  title="账号池实时状态与代理绑定"
                  what="展示全池订阅账号当前处于正常、限流冷却 (429)（到点自动重置）与凭证失效 (401) 的实时分布。"
                  :how="[
                    '顶部三色比例条：绿色为正常调度、琥珀色为限流冷却 (429)、红色为凭证失效 (401)；',
                    '点击任意状态项可直接跳转「账号池态势」定位具体账号与静态住宅代理节点。',
                  ]"
                  align="right"
                />
              </div>
              <div class="flex items-center gap-2">
                <router-link to="/admin/transparent-pool" class="inv-link-action !text-xs">
                  <span>账号池态势 →</span>
                </router-link>
                <ChartFullscreenButton />
              </div>
            </div>

            <!-- 账号状态三色显式图例 + 比例条 -->
            <div class="flex items-center justify-between text-[11px]" style="color: var(--inv-muted)">
              <span class="inline-flex items-center gap-1">
                <span class="inv-dot inv-dot--emerald"></span>
                <span>正常</span>
              </span>
              <span class="inline-flex items-center gap-1">
                <span class="inv-dot inv-dot--amber"></span>
                <span>限流冷却 (429)</span>
              </span>
              <span class="inline-flex items-center gap-1">
                <span class="inv-dot inv-dot--rose"></span>
                <span>凭证失效 (401)</span>
              </span>
            </div>

            <div
              class="h-2.5 w-full rounded-full overflow-hidden flex"
              style="background: var(--inv-surface-subtle)"
            >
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
                  background: 'var(--inv-amber)',
                  opacity: 0.78,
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

            <div class="flex flex-col gap-2 text-xs tabular-nums">
              <div class="inv-health-row">
                <span class="inline-flex items-center gap-1.5 font-medium">
                  <span class="inv-dot inv-dot--emerald"></span>
                  <span>正常</span>
                </span>
                <span>
                  <strong>{{ poolSummary.healthyAccounts }} 个</strong>
                  <span class="ml-1" style="color: var(--inv-faint)">
                    ({{ poolSummary.availableConcurrency }} 路并发上限)
                  </span>
                </span>
              </div>

              <div class="inv-health-row">
                <span class="inline-flex items-center gap-1.5 font-medium">
                  <span class="inv-dot inv-dot--amber"></span>
                  <span>限流冷却 (429)</span>
                </span>
                <span>
                  <strong>{{ cooldownCount }} 个</strong>
                  <span class="ml-1" style="color: var(--inv-faint)">(窗口重置自动恢复)</span>
                </span>
              </div>

              <router-link to="/admin/transparent-pool" class="inv-health-row hover:opacity-85">
                <span class="inline-flex items-center gap-1.5 font-medium">
                  <span
                    class="inv-dot"
                    :class="errorCount > 0 ? 'inv-dot--rose' : 'inv-dot--emerald'"
                  ></span>
                  <span>凭证失效 (401)</span>
                </span>
                <span :style="{ color: errorCount > 0 ? 'var(--inv-rose)' : 'var(--inv-muted)' }">
                  <strong>{{ errorCount }} 个</strong>
                  <span v-if="errorCount > 0" class="ml-0.5">处理 →</span>
                </span>
              </router-link>

              <router-link to="/admin/pool-analytics" class="inv-health-row hover:opacity-85">
                <span class="inline-flex items-center gap-1.5 font-medium">
                  <span class="inv-dot inv-dot--indigo"></span>
                  <span>6 小时窗口最低余量预估</span>
                </span>
                <span>
                  <strong>${{ fluid5h.minFutureP90Usd.toFixed(0) }}</strong>
                  <span class="ml-1" style="color: var(--inv-emerald)">
                    (+{{ formatUsd(fluid5h.totalUpcomingInflowUsd, 0) }} 重置)
                  </span>
                </span>
              </router-link>
            </div>
          </div>

          <div
            class="pt-2.5 mt-3 border-t flex items-center justify-between text-xs"
            style="border-color: var(--inv-hairline)"
          >
            <span style="color: var(--inv-muted)">静态代理节点与路由</span>
            <router-link
              to="/admin/proxies"
              class="inv-link-action !text-xs font-medium tabular-nums"
            >
              代理管理 →
            </router-link>
          </div>
        </div>
      </section>

      <!-- 第三排（宽屏弹性排行与分布行 7 + 5）：左「用户 Token 与额度用量排行」 + 右「模型调用与 Token 分布」 -->
      <section class="grid grid-cols-1 lg:grid-cols-12 gap-3.5 lg:flex-1 min-h-0">
        <!-- 左 7 列：每个人用了多少 Token 与等价额度 -->
        <div class="inv-bento-card lg:col-span-7">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>用户用量排行</span>
              <ChartHelpPopover
                title="区间活跃用户用量排行"
                what="按当前所选时间范围统计各调用用户的请求次数、总 Token、缓存命中读取量与官方原价贡献占比。"
                :how="[
                  '支持按「Token 总量」或「官方原价」排序；',
                  '点击任意用户行可直接跳转至「用量与排行」查看该用户的逐笔调用流水。',
                ]"
              />
              <span class="text-xs font-normal ml-1" style="color: var(--inv-muted)">
                ({{ activeRangeLabel }} · 点击用户可穿透查看明细)
              </span>
            </div>

            <div class="flex items-center gap-2.5">
              <div class="inv-segmented">
                <button
                  type="button"
                  class="inv-segmented-btn !py-0.5 !px-2 !text-[11px]"
                  :class="{ 'inv-segmented-btn--active': userSortBy === 'tokens' }"
                  @click="userSortBy = 'tokens'"
                >
                  按 Token
                </button>
                <button
                  type="button"
                  class="inv-segmented-btn !py-0.5 !px-2 !text-[11px]"
                  :class="{ 'inv-segmented-btn--active': userSortBy === 'cost' }"
                  @click="userSortBy = 'cost'"
                >
                  按官方原价
                </button>
              </div>

              <router-link to="/admin/usage" class="inv-link-action !text-xs">
                <span>全部用户排行 →</span>
              </router-link>

              <ChartFullscreenButton />
            </div>
          </div>

          <div v-if="rankedUsers.length > 0" class="inv-table-wrap flex-1">
            <table class="inv-table inv-ov-table">
              <thead>
                <tr>
                  <th class="w-9">#</th>
                  <th>用户</th>
                  <th class="text-right">请求次数</th>
                  <th class="text-right">总 Token</th>
                  <th class="text-right hidden sm:table-cell">缓存读取</th>
                  <th class="text-right">官方原价</th>
                  <th class="w-24 text-right hidden md:table-cell">用量占比</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(u, idx) in rankedUsers"
                  :key="u.user_id"
                  class="cursor-pointer"
                  @click="goToUserUsage(u.user_id)"
                >
                  <td class="font-mono text-xs" style="color: var(--inv-faint)">
                    {{ idx + 1 }}
                  </td>
                  <td class="font-medium max-w-[180px] truncate" :title="u.email || u.label">
                    {{ u.label }}
                  </td>
                  <td class="text-right font-mono text-xs" style="color: var(--inv-muted)">
                    {{ u.requests.toLocaleString() }}
                  </td>
                  <td class="text-right font-mono font-semibold">
                    {{ formatCompactTokens(u.total_tokens) }}
                  </td>
                  <td
                    class="text-right font-mono text-xs hidden sm:table-cell"
                    style="color: var(--inv-muted)"
                  >
                    {{ u.cache_tokens > 0 ? formatCompactTokens(u.cache_tokens) : '—' }}
                  </td>
                  <td
                    class="text-right font-mono text-xs"
                    style="color: var(--inv-ink-secondary)"
                  >
                    {{ formatUsd(u.official_cost, u.official_cost >= 100 ? 0 : 2) }}
                  </td>
                  <td class="text-right hidden md:table-cell">
                    <div class="inline-flex items-center justify-end gap-2 w-full">
                      <div
                        class="h-1.5 w-14 rounded-full overflow-hidden"
                        style="background: var(--inv-surface-subtle)"
                      >
                        <div
                          class="h-full rounded-full"
                          :style="{
                            width: `${Math.max(4, u.barPct)}%`,
                            background: 'var(--inv-accent-bright)',
                            opacity: 0.86,
                          }"
                        ></div>
                      </div>
                      <span
                        class="font-mono text-[11px] w-9 text-right"
                        style="color: var(--inv-muted)"
                      >
                        {{ u.sharePct }}%
                      </span>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div
            v-else
            class="flex-1 flex items-center justify-center text-xs py-8"
            style="color: var(--inv-faint)"
          >
            当前时间范围内暂无用户调用记录
          </div>
        </div>

        <!-- 右 5 列：主力模型 Token 与额度分布 -->
        <div class="inv-bento-card lg:col-span-5">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>模型用量分布</span>
              <ChartHelpPopover
                title="主力模型调用占比分布"
                what="统计当前所选时间范围内各模型占全站 Token 与官方原价的消耗结构及缓存命中率。"
                :how="[
                  '蓝色比例条代表各模型的 Token 用量相对占比；右侧依次列出请求次数、缓存命中率、总 Token 与官方原价。',
                ]"
                align="right"
              />
              <span class="text-xs font-normal ml-1" style="color: var(--inv-muted)">
                ({{ activeRangeLabel }})
              </span>
            </div>
            <div class="flex items-center gap-2">
              <router-link to="/admin/usage" class="inv-link-action !text-xs">
                <span>调用明细 →</span>
              </router-link>
              <ChartFullscreenButton />
            </div>
          </div>

          <div v-if="topModels.length > 0" class="flex-1 flex flex-col justify-around gap-2.5 py-0.5">
            <div v-for="m in topModels" :key="m.model" class="flex flex-col gap-1.5">
              <div class="flex items-center justify-between gap-2 text-xs tabular-nums">
                <span class="font-mono font-medium truncate">{{ m.model }}</span>
                <div class="flex items-center gap-2.5 shrink-0">
                  <span style="color: var(--inv-faint)">
                    {{ m.requests.toLocaleString() }} 次 · 缓存 {{ m.cachePct }}%
                  </span>
                  <strong class="font-mono" style="color: var(--inv-ink)">
                    {{ formatCompactTokens(m.total_tokens) }}
                  </strong>
                  <span class="font-mono" style="color: var(--inv-muted)">
                    {{ formatUsd(m.cost, m.cost >= 100 ? 0 : 2) }}
                  </span>
                </div>
              </div>
              <div
                class="h-1.5 w-full rounded-full overflow-hidden"
                style="background: var(--inv-surface-subtle)"
              >
                <div
                  class="h-full rounded-full"
                  :style="{
                    width: `${Math.max(3, m.barPct)}%`,
                    background: 'var(--inv-accent-bright)',
                    opacity: 0.86,
                  }"
                ></div>
              </div>
            </div>
          </div>

          <div
            v-else
            class="flex-1 flex items-center justify-center text-xs py-8"
            style="color: var(--inv-faint)"
          >
            当前时间范围内暂无模型调用数据
          </div>
        </div>
      </section>
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import ChartHelpPopover from '@/custom/shared/ChartHelpPopover.vue'
import ChartFullscreenButton from '@/custom/shared/ChartFullscreenButton.vue'
import { adminAPI } from '@/api/admin'
import { getUserBreakdown } from '@/api/admin/dashboard'
import type {
  AccountListItem,
  AccountUsageInfo,
  DashboardStats,
  ModelStat,
  TrendDataPoint,
} from '@/types'
import {
  COST_ANALYTICS_PATH,
  evaluateLedgerWithTelemetry,
  summarizePoolHeadroom,
} from '@/custom/shared/costEngine'
import {
  costLedgerState,
  ensureCostLedgerLoaded,
} from '@/custom/shared/costLedgerStore'
import { getCodingPlanBenchmarkRate } from '@/custom/shared/codingPlanBenchmarks'
import { buildQuotaFluidTrajectory } from '@/custom/shared/poolDynamics'
import {
  computeCacheHitPct,
  formatCny,
  formatCompactTokens,
  formatUsd,
} from '@/custom/shared/formatters'
import { useChartBox } from '@/custom/shared/useChartBox'

type RangeKey = '24h' | '7d' | '30d'
type TrendMetric = 'tokens' | 'cost'

interface UnifiedUserUsageRow {
  user_id: number
  label: string
  email: string
  requests: number
  input_tokens: number
  output_tokens: number
  cache_tokens: number
  total_tokens: number
  official_cost: number
  actual_cost: number
}

const router = useRouter()

const rangeOptions: Array<{ key: RangeKey; label: string }> = [
  { key: '24h', label: '24 小时' },
  { key: '7d', label: '近 7 日' },
  { key: '30d', label: '近 30 日' },
]

// 默认展示「近 7 日」按天趋势，打开即看每天平台 Token 用量与每人用量排行
const activeRange = ref<RangeKey>('7d')
const trendMetric = ref<TrendMetric>('tokens')
const userSortBy = ref<'tokens' | 'cost'>('tokens')
const loading = ref(false)
const hoverIdx = ref<number | null>(null)

const stats = ref<DashboardStats | null>(null)
const trend = ref<TrendDataPoint[]>([])
const hourlyTrend = ref<TrendDataPoint[]>([])
const models = ref<ModelStat[]>([])
const userRows = ref<UnifiedUserUsageRow[]>([])
const accounts = ref<AccountListItem[]>([])
const usageByAccountId = ref<Record<string, AccountUsageInfo>>({})
const liveInUseOverride = ref<number | null>(null)

const ledgerStore = computed(() => costLedgerState.data)

const {
  containerRef: trendBoxRef,
  width: trendBoxW,
  height: trendBoxH,
} = useChartBox(760, 168, 118)

const activeRangeLabel = computed(
  () => rangeOptions.find((o) => o.key === activeRange.value)?.label ?? '近 7 日',
)

const todayPromptTokens = computed(
  () =>
    (stats.value?.today_input_tokens ?? 0) +
    (stats.value?.today_cache_read_tokens ?? 0) +
    (stats.value?.today_cache_creation_tokens ?? 0),
)

const todayCacheHitPct = computed(() =>
  computeCacheHitPct(
    stats.value?.today_cache_read_tokens,
    stats.value?.today_input_tokens,
  ).toFixed(1),
)

const rangeTotals = computed(() => {
  return trend.value.reduce(
    (acc, d) => {
      const totalTok =
        d.total_tokens ||
        (d.input_tokens || 0) +
          (d.output_tokens || 0) +
          (d.cache_read_tokens || 0) +
          (d.cache_creation_tokens || 0)
      acc.tokens += totalTok
      acc.requests += d.requests || 0
      acc.cost += d.cost || 0
      return acc
    },
    { tokens: 0, requests: 0, cost: 0 },
  )
})

const poolSummary = computed(() =>
  summarizePoolHeadroom(accounts.value, usageByAccountId.value),
)

const totalAccountsDisplay = computed(
  () => poolSummary.value.totalAccounts || stats.value?.total_accounts || 0,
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
    hourlyTrend: hourlyTrend.value.length > 0 ? hourlyTrend.value : trend.value,
  }),
)

const ledgerReport = computed(() =>
  evaluateLedgerWithTelemetry(ledgerStore.value, {
    totalOfficialUsd: stats.value?.total_cost ?? 0,
    totalBilledCny: stats.value?.total_actual_cost ?? 0,
    accounts: accounts.value,
    usageMap: usageByAccountId.value,
  }),
)

const officialSubBench = computed(() =>
  getCodingPlanBenchmarkRate('auto_best', 360, ledgerReport.value.fxCnyPerUsd),
)

const rankedUsers = computed(() => {
  const sorted = [...userRows.value].sort((a, b) =>
    userSortBy.value === 'tokens'
      ? b.total_tokens - a.total_tokens || b.official_cost - a.official_cost
      : b.official_cost - a.official_cost || b.total_tokens - a.total_tokens,
  )
  const top = sorted.slice(0, 5)
  const metricOf = (u: UnifiedUserUsageRow) =>
    userSortBy.value === 'tokens' ? u.total_tokens : u.official_cost
  const maxVal = Math.max(1e-6, ...top.map(metricOf))
  const totalVal = Math.max(1e-6, sorted.reduce((s, u) => s + metricOf(u), 0))

  return top.map((u) => {
    const val = metricOf(u)
    return {
      ...u,
      barPct: Number(((val / maxVal) * 100).toFixed(1)),
      sharePct: Number(((val / totalVal) * 100).toFixed(1)),
    }
  })
})

const topModels = computed(() => {
  const list = [...models.value]
    .sort((a, b) => (b.total_tokens || 0) - (a.total_tokens || 0) || b.cost - a.cost)
    .slice(0, 4)
  const maxTok = Math.max(1, ...list.map((m) => m.total_tokens || 0))
  return list.map((m) => ({
    ...m,
    barPct: Number((((m.total_tokens || 0) / maxTok) * 100).toFixed(1)),
    cachePct: computeCacheHitPct(m.cache_read_tokens, m.input_tokens).toFixed(1),
  }))
})

// ==================== 响应式 SVG 趋势图坐标 ====================

function formatAxisLabel(raw: string, isHourly: boolean): string {
  if (!raw) return ''
  if (isHourly) {
    if (raw.includes('T')) return raw.split('T')[1]?.slice(0, 5) || raw.slice(5, 10)
    if (raw.includes(' ')) return raw.split(' ')[1]?.slice(0, 5) || raw
  }
  return raw.length >= 10 ? raw.slice(5, 10) : raw
}

const trafficGeom = computed(() => {
  const isHourly = activeRange.value === '24h'
  const list = isHourly ? trend.value.slice(-24) : trend.value
  const W = Math.max(360, trendBoxW.value)
  const H = Math.max(118, trendBoxH.value)
  const padLeft = 52
  const padRight = W - 14
  const top = 16
  const bottom = H - 26
  const plotW = Math.max(100, padRight - padLeft)
  const plotH = Math.max(80, bottom - top)

  if (!list.length) {
    return {
      points: [],
      costPath: '',
      subPath: '',
      billedPath: '',
      cashPath: '',
      marginAreaPath: '',
      areaPath: '',
      xTicks: [],
      yTicks: [],
      barW: 12,
      padLeft,
      padRight,
      top,
      bottom,
    }
  }

  const unitCny =
    ledgerReport.value.accruedUnitCnyPerUsd > 0 ? ledgerReport.value.accruedUnitCnyPerUsd : 0.09
  const fx = ledgerReport.value.fxCnyPerUsd || 6.735
  const subRate = officialSubBench.value.effectiveRate

  const totals = list.map(
    (d) =>
      d.total_tokens ||
      (d.input_tokens || 0) +
        (d.output_tokens || 0) +
        (d.cache_read_tokens || 0) +
        (d.cache_creation_tokens || 0),
  )
  const maxTokens = Math.max(1, ...totals)
  const maxCost = Math.max(0.5, ...list.map((d) => Math.max(d.cost || 0, (d.actual_cost || 0) / fx))) * 1.08
  const maxReqs = Math.max(1, ...list.map((d) => d.requests || 0))

  const slotW = plotW / list.length
  const barW = Math.max(6, Math.min(34, slotW * 0.56))

  const points = list.map((d, i) => {
    const x = padLeft + slotW * (i + 0.5)
    const totalTokens = totals[i]
    const cacheRead = Math.max(0, Math.min(totalTokens, d.cache_read_tokens || 0))
    const freshTokens = Math.max(0, totalTokens - cacheRead)

    const hTotal = (totalTokens / maxTokens) * plotH
    const hCache = (cacheRead / maxTokens) * plotH
    const hFresh = (freshTokens / maxTokens) * plotH

    const stdUsd = Math.max(0, d.cost || 0)
    const billedCny = Math.max(0, d.actual_cost || 0)
    const subUsd = stdUsd * subRate
    const cashCny = stdUsd * unitCny
    const cashUsdEquiv = cashCny / fx

    const yTotalTop = bottom - hTotal
    const yCacheTop = bottom - hCache
    const yCost = bottom - (stdUsd / maxCost) * plotH
    const ySub = bottom - (subUsd / maxCost) * plotH
    const yBilled = bottom - (billedCny / (maxCost * fx)) * plotH
    const yCash = bottom - (cashUsdEquiv / maxCost) * plotH
    const yReq = bottom - ((d.requests || 0) / maxReqs) * (plotH * 0.82)
    const cachePct = computeCacheHitPct(d.cache_read_tokens, d.input_tokens)

    return {
      idx: i,
      x,
      totalTokens,
      billedCny,
      subUsd,
      cashCny,
      hCache,
      hFresh,
      yTotalTop,
      yCacheTop,
      yCost,
      ySub,
      yBilled,
      yCash,
      yReq,
      cachePct,
      hitX: padLeft + slotW * i,
      hitW: slotW,
      labelShort: formatAxisLabel(d.date, isHourly),
      labelFull: isHourly ? formatAxisLabel(d.date, true) : d.date.slice(0, 10),
      raw: d,
    }
  })

  const costPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.yCost.toFixed(1)}`)
    .join(' ')
  const subPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.ySub.toFixed(1)}`)
    .join(' ')
  const billedPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.yBilled.toFixed(1)}`)
    .join(' ')
  const cashPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.yCash.toFixed(1)}`)
    .join(' ')
  const revCash = [...points]
    .reverse()
    .map((p) => `L ${p.x.toFixed(1)} ${p.yCash.toFixed(1)}`)
    .join(' ')
  const marginAreaPath = `${billedPath} ${revCash} Z`
  const areaPath = `${costPath} L ${points[points.length - 1].x.toFixed(1)} ${bottom} L ${points[0].x.toFixed(1)} ${bottom} Z`

  const maxTickCount = Math.min(points.length, W >= 860 ? 8 : 5)
  const xTicks: Array<{ idx: number; x: number; label: string }> = []
  if (points.length <= maxTickCount) {
    for (const pt of points) {
      xTicks.push({ idx: pt.idx, x: pt.x, label: pt.labelShort })
    }
  } else {
    const step = (points.length - 1) / (maxTickCount - 1)
    for (let k = 0; k < maxTickCount; k++) {
      const idx = Math.round(k * step)
      xTicks.push({ idx, x: points[idx].x, label: points[idx].labelShort })
    }
  }

  const fmtY = (ratio: number) =>
    trendMetric.value === 'tokens'
      ? ratio === 0
        ? '0'
        : formatCompactTokens(maxTokens * ratio)
      : formatUsd(maxCost * ratio, maxCost >= 20 ? 0 : 1)

  const yTicks = [
    { y: top, label: fmtY(1) },
    { y: top + plotH / 2, label: fmtY(0.5) },
    { y: bottom, label: fmtY(0) },
  ]

  return {
    points,
    costPath,
    subPath,
    billedPath,
    cashPath,
    marginAreaPath,
    areaPath,
    xTicks,
    yTicks,
    barW,
    padLeft,
    padRight,
    top,
    bottom,
  }
})

const activeTrendPoint = computed(() => {
  const pts = trafficGeom.value.points
  if (!pts.length) return null
  if (hoverIdx.value !== null && pts[hoverIdx.value]) return pts[hoverIdx.value]
  return pts[pts.length - 1]
})

// ==================== 本地时区日期参数与数据拉取 ====================

function formatLocalDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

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
      start_date: formatLocalDate(start),
      end_date: formatLocalDate(end),
      granularity: 'hour',
    }
  }
  start.setDate(end.getDate() - (range === '7d' ? 6 : 29))
  return {
    start_date: formatLocalDate(start),
    end_date: formatLocalDate(end),
    granularity: 'day',
  }
}

function goToUserUsage(userId: number) {
  const params = buildDateParams(activeRange.value)
  void router.push({
    path: '/admin/usage',
    query: {
      user_id: String(userId),
      start_date: params.start_date,
      end_date: params.end_date,
    },
  })
}

async function selectRange(key: RangeKey) {
  if (activeRange.value === key) return
  activeRange.value = key
  hoverIdx.value = null
  await loadTrendModelsAndUsers()
}

async function loadTrendModelsAndUsers() {
  const params = buildDateParams(activeRange.value)
  const [trendRes, modelRes, breakdownRes, rankRes] = await Promise.allSettled([
    adminAPI.dashboard.getUsageTrend(params),
    adminAPI.dashboard.getModelStats({
      start_date: params.start_date,
      end_date: params.end_date,
    }),
    getUserBreakdown({
      start_date: params.start_date,
      end_date: params.end_date,
      sort_by: 'total_tokens',
      limit: 20,
    }),
    adminAPI.dashboard.getUserSpendingRanking({
      start_date: params.start_date,
      end_date: params.end_date,
      limit: 20,
    }),
  ])

  if (trendRes.status === 'fulfilled') {
    trend.value = trendRes.value.trend ?? []
    if (params.granularity === 'hour') {
      hourlyTrend.value = trend.value
    }
  }
  if (modelRes.status === 'fulfilled') {
    models.value = modelRes.value.models ?? []
  }

  const nameByUserId = new Map<number, string>()
  const rankItems =
    rankRes.status === 'fulfilled' && Array.isArray(rankRes.value?.ranking)
      ? rankRes.value.ranking
      : []
  for (const r of rankItems) {
    const display = r.username || r.email?.split('@')[0] || `User #${r.user_id}`
    nameByUserId.set(r.user_id, display)
  }

  if (
    breakdownRes.status === 'fulfilled' &&
    Array.isArray(breakdownRes.value?.users) &&
    breakdownRes.value.users.length > 0
  ) {
    userRows.value = breakdownRes.value.users.map((u) => ({
      user_id: u.user_id,
      label:
        nameByUserId.get(u.user_id) ||
        u.email?.split('@')[0] ||
        `User #${u.user_id}`,
      email: u.email || '',
      requests: u.requests ?? 0,
      input_tokens: u.input_tokens ?? 0,
      output_tokens: u.output_tokens ?? 0,
      cache_tokens: u.cache_tokens ?? 0,
      total_tokens: u.total_tokens ?? 0,
      official_cost: u.cost ?? u.actual_cost ?? 0,
      actual_cost: u.actual_cost ?? 0,
    }))
  } else if (rankItems.length > 0) {
    userRows.value = rankItems.map((r) => ({
      user_id: r.user_id,
      label: r.username || r.email?.split('@')[0] || `User #${r.user_id}`,
      email: r.email || '',
      requests: r.requests ?? 0,
      input_tokens: 0,
      output_tokens: 0,
      cache_tokens: 0,
      total_tokens: r.tokens ?? 0,
      official_cost: r.actual_cost ?? 0,
      actual_cost: r.actual_cost ?? 0,
    }))
  } else {
    userRows.value = []
  }
}

async function loadAll() {
  loading.value = true
  try {
    const hourlyParams = buildDateParams('24h')
    const [statsRes, accRes, concRes, hourlyRes] = await Promise.allSettled([
      adminAPI.dashboard.getStats(),
      adminAPI.accounts.list(1, 200),
      typeof adminAPI.ops?.getConcurrencyStats === 'function'
        ? adminAPI.ops.getConcurrencyStats('openai')
        : Promise.resolve(null),
      activeRange.value !== '24h'
        ? adminAPI.dashboard.getUsageTrend(hourlyParams)
        : Promise.resolve(null),
      loadTrendModelsAndUsers(),
    ])

    if (statsRes.status === 'fulfilled') {
      stats.value = statsRes.value
    }
    if (hourlyRes.status === 'fulfilled' && hourlyRes.value?.trend) {
      hourlyTrend.value = hourlyRes.value.trend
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
          // 保持当前快照
        }
      }
    }
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void loadAll()
  void ensureCostLedgerLoaded().catch(() => {
    // 台账读取失败时保持当前页面其余数据可用
  })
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
  transition:
    background-color 0.14s ease,
    border-color 0.14s ease;
}

.inv-alert-chip:hover {
  background: var(--inv-surface-hover);
}

.inv-mini-readout {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem 0.9rem;
  padding: 0.36rem 0.65rem;
  margin-bottom: 0.38rem;
  border-radius: 8px;
  background: var(--inv-surface-subtle);
  color: var(--inv-muted);
  font-size: 0.73rem;
  font-variant-numeric: tabular-nums;
}

.inv-health-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: clamp(0.32rem, 0.55vh, 0.48rem) 0.65rem;
  border-radius: 9px;
  background: var(--inv-surface-subtle);
}

.inv-ov-table th {
  padding: clamp(0.32rem, 0.5vh, 0.48rem) 0.65rem;
  font-size: 0.72rem;
}

.inv-ov-table td {
  padding: clamp(0.34rem, 0.62vh, 0.62rem) 0.65rem;
  font-size: 0.78125rem;
}

.inv-ov-table tbody tr:last-child td {
  border-bottom: none;
}
</style>
