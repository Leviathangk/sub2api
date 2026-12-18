<template>
  <AppLayout>
    <div v-if="isAdmin" class="inv-cockpit">
      <!-- 顶栏：标题 + 一句话补号结论 + 流量压力模拟切换 -->
      <header class="inv-cockpit-head">
        <div class="inv-cockpit-title-row">
          <h1 class="inv-cockpit-title">容量与扩容预测</h1>
          <span
            class="inv-action-pill"
            :class="`inv-action-pill--${autoscale.severity}`"
          >
            {{ autoscale.actionLabel }}
          </span>
          <span class="inv-cockpit-desc hidden xl:inline">
            {{ autoscaleShortSummary }}
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="inv-segmented" role="group" aria-label="流量压力模拟">
            <button
              v-for="sc in stressOptions"
              :key="sc.mult"
              type="button"
              class="inv-segmented-btn"
              :class="{ 'inv-segmented-btn--active': stressMultiplier === sc.mult }"
              @click="stressMultiplier = sc.mult"
            >
              {{ sc.label }}
            </button>
          </div>

          <ChartHelpPopover
            title="流量压力模拟有什么用？"
            what="帮你提前预演：如果客户调用量突然翻倍，现有号池能不能撑住、什么时候需要加号。"
            :how="[
              '「日常流量」按当前真实消耗速度推算未来 6 小时；',
              '点「1.8倍高峰」或「2.8倍洪峰」可模拟业务暴增，右侧会自动算出需要补几个 Plus 号和几个住宅 IP。',
            ]"
            align="right"
          />

          <button
            type="button"
            class="inv-btn-ghost !py-1.5 !px-3 !text-xs"
            :disabled="loading"
            @click="loadAllTelemetry"
          >
            <span>{{ loading ? '同步中…' : '刷新数据' }}</span>
          </button>

          <a
            href="/admin/transparent-pool"
            class="inv-btn-ghost !py-1.5 !px-3 !text-xs"
            @click.prevent="router.push('/admin/transparent-pool')"
          >
            <span>账号池 ({{ accounts.length }}) →</span>
          </a>
        </div>
      </header>

      <!-- 第一排：4 张大白话核心指标卡 -->
      <section class="inv-kpi-strip" aria-label="容量与扩容核心指标">
        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>当前可用额度 / 6小时最低点</span>
            <ChartHelpPopover
              title="当前可用额度与未来最低点"
              what="当前所有健康账号 5 小时窗口里剩下的额度总和，以及未来 6 小时内最紧张时刻还剩多少。"
              :how="[
                '每个 Plus 号每 5 小时约有 $18 官方额度，一边消耗一边有老号到点刷新恢复；',
                '只要「最低点」高于安全底线（红色虚线），就不会出现全池没额度可用的断流情况。',
              ]"
            />
          </div>
          <div class="inv-kpi-card-val">
            {{ formatUsd(fluid5h.currentUsd, 0) }}
            <span class="text-xs font-normal ml-1" style="color: var(--inv-muted)">
              / 最低 ${{ fluid5h.minFutureP90Usd.toFixed(0) }}
            </span>
          </div>
          <div class="inv-kpi-card-sub">
            <span
              class="inv-dot"
              :class="fluid5h.netTtdMinutesP90 !== null ? 'inv-dot--rose' : 'inv-dot--emerald'"
            ></span>
            <span v-if="fluid5h.netTtdMinutesP90 !== null" style="color: var(--inv-rose)">
              预计 {{ fluid5h.netTtdMinutesP90 }} 分钟后低于安全线 ${{ fluid5h.safetyFloorUsd }}
            </span>
            <span v-else>
              全程高于安全底线 ${{ fluid5h.safetyFloorUsd }} · 每小时消耗 ${{ fluid5h.burn.ewmaHourlyUsd }}
            </span>
          </div>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>未来 6 小时即将刷新恢复</span>
            <ChartHelpPopover
              title="未来 6 小时自动刷新恢复"
              what="之前用过或用满休息的账号，在未来 6 小时内到点自动重置恢复出来的额度总和。"
              :how="[
                'OpenAI 账号的 5 小时窗口到点就会瞬间满血恢复；',
                '有这笔确定会恢复的额度托底，很多时候看似余量不多也不用盲目买新号。',
              ]"
            />
          </div>
          <div class="inv-kpi-card-val" style="color: var(--inv-emerald)">
            +{{ formatUsd(fluid5h.totalUpcomingInflowUsd, 0) }}
          </div>
          <div class="inv-kpi-card-sub">
            <span class="inv-dot inv-dot--emerald"></span>
            <span>同时解封 +{{ fluid5h.totalUpcomingUnlockSlots }} 路并发</span>
            <span>·</span>
            <span>7天总储备 {{ formatUsd(headroom.remaining7dUsd, 0) }}</span>
          </div>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>实时并发占用 / 排队风险</span>
            <ChartHelpPopover
              title="并发占用与排队风险"
              what="此时此刻正在同时处理的请求数 / 健康账号一共能同时接多少路请求。"
              :how="[
                '每个健康 Plus 号可同时跑 3 个请求，Pro 5x 大号可跑 20 个；',
                '只要「排队概率」低于 3%，客户发请求都是秒进秒接，不会卡在网关排队。',
              ]"
            />
          </div>
          <div class="inv-kpi-card-val">
            {{ queuing.currentInFlight }}
            <span class="text-xs font-normal ml-0.5" style="color: var(--inv-muted)">
              / {{ queuing.effectiveCeiling }} 路可用
            </span>
          </div>
          <div class="inv-kpi-card-sub">
            <span>高峰预估 {{ queuing.peakBurstInFlight }} 路</span>
            <span>·</span>
            <span
              :style="{
                color: queuing.currentErlangCWaitPct >= 5 ? 'var(--inv-amber)' : 'var(--inv-faint)',
              }"
            >
              排队概率 {{ queuing.currentErlangCWaitPct.toFixed(1) }}%
            </span>
          </div>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>自动补号建议与预估花费</span>
            <ChartHelpPopover
              title="自动补号建议怎么算出来的？"
              what="综合未来 6 小时额度会不会见底、并发会不会排队、以及掉了几个号，直接给出买几个号最划算。"
              :how="[
                '遵循「1 个住宅代理 IP 最多绑 4 个 Plus 号」的防封规则同步配齐代理；',
                '后续接入自动发卡/注号脚本时，可直接读取右侧「扩容接口 JSON」自动执行。',
              ]"
              align="right"
            />
          </div>
          <div class="inv-kpi-card-val">
            <template v-if="autoscale.recommendedPlusDelta > 0">
              +{{ autoscale.recommendedPlusDelta }} 个 Plus
              <span class="text-xs font-normal ml-1" style="color: var(--inv-muted)">
                (约 ¥{{ autoscale.estimatedIncrementalCny }})
              </span>
            </template>
            <span v-else style="color: var(--inv-emerald)">0 个 · 无需花钱</span>
          </div>
          <div class="inv-kpi-card-sub">
            <template v-if="autoscale.recommendedPlusDelta > 0">
              <span>配 +{{ autoscale.recommendedProxyDelta }} 个住宅 IP</span>
              <span>·</span>
              <span>并发升至 {{ autoscale.targetEffectiveConcurrency }} 路</span>
            </template>
            <span v-else>靠现有账号到点刷新即可自给自足</span>
          </div>
        </div>
      </section>

      <!-- 第二排（宽屏 7 + 5 双栏主分析区）：左 7 列「剩余额度与未来预测主曲线」 + 右 5 列「5 项健康检查与补号判断」 -->
      <section class="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <!-- 左 7 列：号池剩余额度变化与未来预测曲线 -->
        <div class="inv-bento-card lg:col-span-7">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>号池剩余额度变化与未来预测曲线</span>
              <ChartHelpPopover
                title="这张额度预测图怎么看？"
                what="左边实线是过去几小时真实剩下的额度，右边虚线是算上「即将到点刷新的账号」后未来几小时的额度走势。"
                :how="[
                  '曲线突然往上跳（锯齿上升）+ 底部绿柱：代表那一刻有一批账号到点重置回血了；',
                  '蓝色阴影带：代表流量轻一点（上沿）或猛一点（下沿）的合理波动范围；',
                  '红色虚线是安全底线：只要阴影下沿没跌破红线，号池就绝对安全不用补号。',
                ]"
              />
            </div>

            <div class="flex flex-wrap items-center gap-2.5">
              <div class="hidden sm:flex items-center gap-2.5 text-[11px]" style="color: var(--inv-muted)">
                <span class="inline-flex items-center gap-1">
                  <span class="inline-block h-0.5 w-3 rounded" style="background: var(--inv-accent)"></span>
                  <span>剩余额度</span>
                </span>
                <span class="inline-flex items-center gap-1">
                  <span
                    class="inline-block h-2 w-3 rounded-xs"
                    style="background: rgba(67, 56, 202, 0.14); border: 1px dashed var(--inv-accent)"
                  ></span>
                  <span>波动范围</span>
                </span>
                <span class="inline-flex items-center gap-1">
                  <span class="inline-block h-2 w-1.5 rounded-xs" style="background: var(--inv-emerald)"></span>
                  <span>到点刷新</span>
                </span>
                <span class="inline-flex items-center gap-1">
                  <span class="inline-block h-0.5 w-3 border-t border-dashed" style="border-color: var(--inv-rose)"></span>
                  <span>安全底线</span>
                </span>
              </div>

              <div class="inv-segmented" role="tablist">
                <button
                  type="button"
                  class="inv-segmented-btn !py-1 !px-2.5 !text-[11px]"
                  :class="{ 'inv-segmented-btn--active': fluidMode === '5h' }"
                  @click="fluidMode = '5h'"
                >
                  5小时窗口 (±6h)
                </button>
                <button
                  type="button"
                  class="inv-segmented-btn !py-1 !px-2.5 !text-[11px]"
                  :class="{ 'inv-segmented-btn--active': fluidMode === '7d' }"
                  @click="fluidMode = '7d'"
                >
                  7天总余量 (-2天/+7天)
                </button>
              </div>
            </div>
          </div>

          <!-- 悬停即时大白话读数条 -->
          <div class="inv-mini-readout">
            <template v-if="activeFluidPoint">
              <strong style="color: var(--inv-ink)">
                {{ activeFluidPoint.label }}
                <span v-if="activeFluidPoint.isFuture" style="color: var(--inv-accent)">(预测)</span>
                <span v-else-if="activeFluidPoint.isNow" style="color: var(--inv-emerald)">(现在)</span>
                <span v-else style="color: var(--inv-faint)">(历史)</span>
              </strong>
              <span>
                剩余
                <strong style="color: var(--inv-ink)">
                  {{ formatUsd(activeFluidPoint.actualUsd ?? activeFluidPoint.p50Usd ?? 0) }}
                </strong>
              </span>
              <span v-if="activeFluidPoint.p90Usd !== null">
                高峰保底
                <strong
                  :style="{
                    color:
                      activeFluidPoint.p90Usd <= activeFluid.safetyFloorUsd
                        ? 'var(--inv-rose)'
                        : 'var(--inv-ink)',
                  }"
                >
                  {{ formatUsd(activeFluidPoint.p90Usd) }}
                </strong>
              </span>
              <span v-if="activeFluidPoint.inflowUsd > 0" style="color: var(--inv-emerald)">
                到点恢复 +{{ formatUsd(activeFluidPoint.inflowUsd) }}
              </span>
              <span v-if="activeFluidPoint.burnUsd > 0">
                消耗 -{{ formatUsd(activeFluidPoint.burnUsd) }}
              </span>
            </template>
          </div>

          <div class="relative flex-1 min-h-[192px]">
            <svg
              class="w-full h-[192px] overflow-visible select-none"
              viewBox="0 0 760 192"
              @mouseleave="hoveredFluidIdx = null"
            >
              <defs>
                <linearGradient id="pool-past-grad-v4" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="var(--inv-accent)" stop-opacity="0.14" />
                  <stop offset="100%" stop-color="var(--inv-accent)" stop-opacity="0.0" />
                </linearGradient>
                <linearGradient id="pool-fan-grad-v4" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="var(--inv-accent)" stop-opacity="0.16" />
                  <stop offset="100%" stop-color="var(--inv-accent)" stop-opacity="0.03" />
                </linearGradient>
              </defs>

              <!-- Y 轴水平参考线 -->
              <g v-for="tick in fluidGeom.yTicks" :key="tick.val">
                <line
                  x1="46"
                  :y1="tick.y"
                  x2="748"
                  :y2="tick.y"
                  stroke="var(--inv-hairline)"
                  stroke-width="1"
                />
                <text
                  x="40"
                  :y="tick.y + 3.5"
                  text-anchor="end"
                  class="fill-[var(--inv-faint)] text-[10px]"
                  style="font-family: var(--inv-font-mono)"
                >
                  ${{ tick.val }}
                </text>
              </g>

              <!-- 扩容安全红线 -->
              <line
                x1="46"
                :y1="fluidGeom.floorY"
                x2="748"
                :y2="fluidGeom.floorY"
                stroke="var(--inv-rose)"
                stroke-width="1.2"
                stroke-dasharray="4 4"
                opacity="0.85"
              />
              <text
                x="744"
                :y="Math.max(14, fluidGeom.floorY - 4)"
                text-anchor="end"
                class="fill-[var(--inv-rose)] text-[9.5px] font-medium"
              >
                安全底线 ${{ activeFluid.safetyFloorUsd }}
              </text>

              <!-- 未来波动阴影扇区 -->
              <path
                v-if="fluidGeom.fanPolygonPath"
                :d="fluidGeom.fanPolygonPath"
                fill="url(#pool-fan-grad-v4)"
              />

              <!-- 历史实测面积与主曲线 -->
              <path
                v-if="fluidGeom.pastAreaPath"
                :d="fluidGeom.pastAreaPath"
                fill="url(#pool-past-grad-v4)"
              />
              <path
                v-if="fluidGeom.pastLinePath"
                :d="fluidGeom.pastLinePath"
                fill="none"
                stroke="var(--inv-accent)"
                stroke-width="2.2"
                stroke-linecap="round"
                stroke-linejoin="round"
              />

              <!-- 预测主线与高压下沿 -->
              <path
                v-if="fluidGeom.p50LinePath"
                :d="fluidGeom.p50LinePath"
                fill="none"
                stroke="var(--inv-accent)"
                stroke-width="2"
                stroke-dasharray="5 4"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
              <path
                v-if="fluidGeom.p90LinePath"
                :d="fluidGeom.p90LinePath"
                fill="none"
                stroke="var(--inv-rose)"
                stroke-opacity="0.7"
                stroke-width="1.25"
                stroke-dasharray="2.5 3.5"
              />

              <!-- 底部到点刷新绿柱 -->
              <g v-for="bar in fluidGeom.inflowBars" :key="`inf-${bar.idx}`">
                <rect
                  :x="bar.x - 2.5"
                  :y="bar.y"
                  width="5"
                  :height="bar.h"
                  rx="2"
                  fill="var(--inv-emerald)"
                  opacity="0.85"
                />
              </g>

              <!-- NOW 当前时刻锚点 -->
              <line
                :x1="fluidGeom.nowX"
                y1="14"
                :x2="fluidGeom.nowX"
                y2="168"
                stroke="var(--inv-ink)"
                stroke-opacity="0.22"
                stroke-width="1"
                stroke-dasharray="3 3"
              />
              <circle
                :cx="fluidGeom.nowX"
                :cy="fluidGeom.nowY"
                r="4"
                fill="var(--inv-stage-bg)"
                stroke="var(--inv-accent)"
                stroke-width="2.4"
              />

              <!-- 悬停节点 -->
              <g v-if="fluidGeom.activeNode">
                <line
                  :x1="fluidGeom.activeNode.x"
                  y1="14"
                  :x2="fluidGeom.activeNode.x"
                  y2="168"
                  stroke="var(--inv-accent)"
                  stroke-opacity="0.32"
                  stroke-width="1"
                />
                <circle
                  :cx="fluidGeom.activeNode.x"
                  :cy="fluidGeom.activeNode.y"
                  r="4.2"
                  fill="var(--inv-accent)"
                />
              </g>

              <!-- X 轴时间刻度 -->
              <g v-for="xl in fluidGeom.xLabels" :key="xl.idx">
                <text
                  :x="xl.x"
                  y="185"
                  text-anchor="middle"
                  class="fill-[var(--inv-faint)] text-[10px]"
                  style="font-family: var(--inv-font-mono)"
                >
                  {{ xl.label }}
                </text>
              </g>

              <!-- 透明交互热区 -->
              <rect
                v-for="pt in fluidGeom.hitZones"
                :key="`hit-${pt.idx}`"
                :x="pt.hitX"
                y="10"
                :width="pt.hitW"
                height="164"
                fill="transparent"
                class="cursor-crosshair"
                @mouseenter="hoveredFluidIdx = pt.idx"
              />
            </svg>
          </div>
        </div>

        <!-- 右 5 列：自动补号判断与 5 项健康体检 -->
        <div class="inv-bento-card lg:col-span-5">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>自动补号判断与 5 项健康体检</span>
              <ChartHelpPopover
                title="5 项健康体检怎么看？"
                what="把原本复杂的告警指标翻译成 5 个最直白的问题，绿灯代表安全，黄灯代表留意，红灯代表该补号或换 IP。"
                :how="[
                  '系统同时检查：额度够不够、会不会排队、消耗猛不猛、缓存省不省、有没有掉线；',
                  '点右上角「扩容接口 JSON」可查看供自动化补号脚本直接调用的机器指令。',
                ]"
                align="right"
              />
            </div>

            <button
              type="button"
              class="inv-btn-ghost !py-1 !px-2.5 !text-[11px]"
              @click="showWebhookJson = true"
            >
              <span>扩容接口 JSON</span>
            </button>
          </div>

          <div class="inv-check-list">
            <div
              v-for="sig in autoscale.signals"
              :key="sig.id"
              class="inv-check-row"
              :class="`inv-check-row--${sig.severity}`"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="inline-flex items-center gap-1.5 text-xs font-semibold" style="color: var(--inv-ink)">
                  <span
                    class="inv-dot"
                    :class="
                      sig.severity === 'critical'
                        ? 'inv-dot--rose'
                        : sig.severity === 'warning'
                          ? 'inv-dot--amber'
                          : 'inv-dot--emerald'
                    "
                  ></span>
                  <span>{{ sig.title }}</span>
                </span>
                <span class="text-[11px] font-medium tabular-nums" style="color: var(--inv-ink-secondary)">
                  {{ sig.currentValue }}
                </span>
              </div>
              <p class="text-[11px] leading-snug mt-0.5 line-clamp-1" style="color: var(--inv-muted)" :title="sig.diagnosis">
                {{ sig.diagnosis }}
              </p>
            </div>
          </div>
        </div>
      </section>

      <!-- 第三排（宽屏 4 + 4 + 4 三栏协同分析）：左「未来额度刷新时间表」 + 中「并发与排队风险曲线」 + 右「37 个账号使用分布与代理状态」 -->
      <section class="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <!-- 左 4 列：未来额度刷新时间表 -->
        <div class="inv-bento-card lg:col-span-4">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>未来额度刷新时间表</span>
              <ChartHelpPopover
                title="额度刷新时间表怎么看？"
                what="按时间顺序列出接下来哪些时间点会有账号满血复活、一共能恢复多少美金额度。"
                :how="[
                  '绿色柱子：原本用满在休息的账号到点解封；',
                  '蓝紫柱子：还在正常跑的账号到点清空已用计数；',
                  '阶梯上升线：到那个钟点一共累计恢复了多少额度。',
                ]"
              />
            </div>

            <div class="inv-segmented">
              <button
                type="button"
                class="inv-segmented-btn !py-0.5 !px-2 !text-[11px]"
                :class="{ 'inv-segmented-btn--active': spectrumHorizon === '6h' }"
                @click="spectrumHorizon = '6h'"
              >
                未来6h
              </button>
              <button
                type="button"
                class="inv-segmented-btn !py-0.5 !px-2 !text-[11px]"
                :class="{ 'inv-segmented-btn--active': spectrumHorizon === '7d' }"
                @click="spectrumHorizon = '7d'"
              >
                未来7天
              </button>
            </div>
          </div>

          <svg class="w-full h-[142px] overflow-visible select-none" viewBox="0 0 430 142">
            <line x1="36" y1="18" x2="416" y2="18" stroke="var(--inv-hairline)" />
            <line x1="36" y1="68" x2="416" y2="68" stroke="var(--inv-hairline)" />
            <line x1="36" y1="118" x2="416" y2="118" stroke="var(--inv-hairline)" />

            <text x="32" y="22" text-anchor="end" class="fill-[var(--inv-faint)] text-[9.5px] font-mono">
              ${{ spectrumGeom.maxBar }}
            </text>
            <text x="32" y="121" text-anchor="end" class="fill-[var(--inv-faint)] text-[9.5px] font-mono">
              $0
            </text>

            <g v-for="b in spectrumGeom.bars" :key="b.index">
              <rect
                v-if="b.hCooldown > 0.5"
                :x="b.x"
                :y="b.yCooldown"
                :width="b.w"
                :height="b.hCooldown"
                rx="2"
                fill="var(--inv-emerald)"
              />
              <rect
                v-if="b.hRefresh > 0.5"
                :x="b.x"
                :y="b.yRefresh"
                :width="b.w"
                :height="b.hRefresh"
                rx="2"
                fill="var(--inv-accent)"
                opacity="0.72"
              />
            </g>

            <path
              v-if="spectrumGeom.cumStepPath"
              :d="spectrumGeom.cumStepPath"
              fill="none"
              stroke="var(--inv-emerald)"
              stroke-width="1.6"
              stroke-dasharray="3 2.5"
            />

            <text
              v-for="xl in spectrumGeom.xLabels"
              :key="xl.index"
              :x="xl.x"
              y="135"
              text-anchor="middle"
              class="fill-[var(--inv-faint)] text-[9.5px] font-mono"
            >
              {{ xl.label }}
            </text>
          </svg>

          <div class="inv-wave-footer">
            <template v-if="topResetWaves.length > 0">
              <span
                v-for="w in topResetWaves"
                :key="w.index"
                class="inv-wave-pill"
              >
                <span class="inv-dot inv-dot--emerald"></span>
                <span class="font-mono font-medium" style="color: var(--inv-ink)">{{ w.label }}</span>
                <span style="color: var(--inv-emerald)">+${{ w.totalUnlockUsd.toFixed(0) }}</span>
              </span>
            </template>
            <span v-else class="text-[11px]" style="color: var(--inv-faint)">
              窗口内所有健康号额度充裕，暂无冷却待解封批次
            </span>
          </div>
        </div>

        <!-- 中 4 列：并发占用与排队风险变化 -->
        <div class="inv-bento-card lg:col-span-4">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>并发占用与排队风险变化</span>
              <ChartHelpPopover
                title="并发占用与排队图怎么看？"
                what="对比「同时涌进来的客户请求数」和「号池能同时处理的通道上限」，提前发现会不会卡顿。"
                :how="[
                  '顶部绿色阶梯线：当前健康账号一共能扛多少路并发（随冷却号解封会往上抬升）；',
                  '蓝紫色实线与阴影：实际同时在跑的请求数及突发高峰；',
                  '底部橙色线：排队概率。贴在最底下（0%）代表完全不排队。',
                ]"
              />
            </div>
            <span class="text-[11px] tabular-nums" style="color: var(--inv-faint)">
              平均每次 {{ queuing.avgServiceDurationSec }}s
            </span>
          </div>

          <svg class="w-full h-[142px] overflow-visible select-none" viewBox="0 0 430 142">
            <line x1="36" y1="18" x2="416" y2="18" stroke="var(--inv-hairline)" />
            <line x1="36" y1="68" x2="416" y2="68" stroke="var(--inv-hairline)" />
            <line x1="36" y1="118" x2="416" y2="118" stroke="var(--inv-hairline)" />

            <text x="32" y="22" text-anchor="end" class="fill-[var(--inv-faint)] text-[9.5px] font-mono">
              {{ concGeom.maxSlots }}路
            </text>
            <text x="32" y="121" text-anchor="end" class="fill-[var(--inv-faint)] text-[9.5px] font-mono">
              0
            </text>

            <!-- 可用并发上限绿线 -->
            <path
              :d="concGeom.ceilingStepPath"
              fill="none"
              stroke="var(--inv-emerald)"
              stroke-width="1.7"
            />

            <!-- 突发并发包络 -->
            <path :d="concGeom.burstAreaPath" fill="rgba(67, 56, 202, 0.1)" />
            <path
              :d="concGeom.burstLinePath"
              fill="none"
              stroke="var(--inv-accent)"
              stroke-opacity="0.5"
              stroke-width="1.2"
              stroke-dasharray="3 3"
            />

            <!-- 平均在途并发 -->
            <path
              :d="concGeom.meanLinePath"
              fill="none"
              stroke="var(--inv-accent)"
              stroke-width="2"
              stroke-linecap="round"
            />

            <!-- 排队概率橙线 -->
            <path
              :d="concGeom.erlangLinePath"
              fill="none"
              stroke="var(--inv-amber)"
              stroke-width="1.6"
            />

            <line
              :x1="concGeom.nowX"
              y1="16"
              :x2="concGeom.nowX"
              y2="118"
              stroke="var(--inv-ink)"
              stroke-opacity="0.22"
              stroke-dasharray="3 3"
            />

            <text
              v-for="xl in concGeom.xLabels"
              :key="xl.idx"
              :x="xl.x"
              y="135"
              text-anchor="middle"
              class="fill-[var(--inv-faint)] text-[9.5px] font-mono"
            >
              {{ xl.label }}
            </text>
          </svg>

          <div class="inv-wave-footer justify-between">
            <div class="flex items-center gap-3 text-[11px]" style="color: var(--inv-muted)">
              <span class="inline-flex items-center gap-1">
                <span class="inline-block h-0.5 w-2.5" style="background: var(--inv-emerald)"></span>
                <span>可用上限 ({{ queuing.effectiveCeiling }}路)</span>
              </span>
              <span class="inline-flex items-center gap-1">
                <span class="inline-block h-0.5 w-2.5" style="background: var(--inv-accent)"></span>
                <span>实际并发</span>
              </span>
              <span class="inline-flex items-center gap-1">
                <span class="inline-block h-0.5 w-2.5" style="background: var(--inv-amber)"></span>
                <span>排队概率</span>
              </span>
            </div>
            <span class="text-[11px] tabular-nums" style="color: var(--inv-faint)">
              总配置 {{ queuing.configuredCeiling }} 路
            </span>
          </div>
        </div>

        <!-- 右 4 列：账号额度使用分布与代理 IP 状态 -->
        <div class="inv-bento-card lg:col-span-4">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>账号额度分布与代理 IP 巡检</span>
              <ChartHelpPopover
                title="账号分布与代理状态怎么看？"
                what="一眼看清池子里 37 个号分别用了多少额度，以及 10 个住宅代理 IP 有没有出现连坐掉线。"
                :how="[
                  '如果大部分号都在「额度充裕 / 轻度使用」，说明余量很稳；',
                  '底部列出绑定了掉线账号的代理 IP：只要每个 IP 下只有零星 1 个 401，就说明是单号凭证过期，不是代理 IP 被拉黑。',
                ]"
                align="right"
              />
            </div>
            <a
              href="/admin/proxies"
              class="inv-link-action !text-xs"
              @click.prevent="router.push('/admin/proxies')"
            >
              <span>代理 IP →</span>
            </a>
          </div>

          <div class="grid grid-cols-2 gap-x-3 gap-y-2">
            <div v-for="band in distribution.bands" :key="band.key" class="flex flex-col gap-1">
              <div class="flex items-center justify-between text-[11px] tabular-nums">
                <span class="inline-flex items-center gap-1 font-medium truncate">
                  <span
                    class="inv-dot"
                    :class="`inv-dot--${band.tone === 'slate' ? 'indigo' : band.tone}`"
                  ></span>
                  <span>{{ band.label }}</span>
                </span>
                <span class="shrink-0">
                  <strong style="color: var(--inv-ink)">{{ band.count }}个</strong>
                  <span class="ml-1" style="color: var(--inv-faint)">{{ band.sharePct }}%</span>
                </span>
              </div>
              <div class="h-1.5 w-full rounded-full overflow-hidden" style="background: var(--inv-border)">
                <div
                  class="h-full rounded-full transition-all duration-300"
                  :style="{
                    width: `${Math.max(band.count > 0 ? 5 : 0, band.sharePct)}%`,
                    background: bandColor(band.tone),
                  }"
                ></div>
              </div>
            </div>
          </div>

          <!-- 代理出口关联状态横条 -->
          <div
            v-if="distribution.contaminatedProxies.length > 0"
            class="mt-auto pt-2.5 border-t flex flex-wrap items-center gap-1.5"
            style="border-color: var(--inv-hairline)"
          >
            <span class="text-[11px] font-medium mr-1" style="color: var(--inv-muted)">代理出口:</span>
            <span
              v-for="px in distribution.contaminatedProxies.slice(0, 4)"
              :key="px.proxyId"
              class="inv-proxy-chip"
            >
              <span class="font-mono">{{ px.proxyName }}</span>
              <span v-if="px.error401Count > 0" style="color: var(--inv-amber)">
                {{ px.error401Count }}掉线
              </span>
              <span v-else-if="px.cooldownCount > 0" style="color: var(--inv-faint)">
                {{ px.cooldownCount }}休息
              </span>
              <span v-else style="color: var(--inv-emerald)">正常</span>
            </span>
          </div>
        </div>
      </section>

      <!-- 扩容接口 JSON 弹窗（不撑高主屏高度） -->
      <div
        v-if="showWebhookJson"
        class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
        @click.self="showWebhookJson = false"
      >
        <div class="inv-webhook-modal">
          <div class="flex items-center justify-between gap-4 mb-2.5">
            <div>
              <div class="text-sm font-semibold text-white">自动扩容机器指令 JSON</div>
              <div class="text-[11px] font-mono text-slate-400">
                schema: inverge.autoscale.v1 · 可直接供 cpa_add_account.py 自动补号脚本消费
              </div>
            </div>
            <div class="flex items-center gap-2">
              <button
                type="button"
                class="px-2.5 py-1 rounded-md text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-500"
                @click="copyWebhookJson"
              >
                {{ copiedJson ? '已复制' : '复制 JSON' }}
              </button>
              <button
                type="button"
                class="px-2.5 py-1 rounded-md text-xs text-slate-300 hover:bg-white/10"
                @click="showWebhookJson = false"
              >
                关闭
              </button>
            </div>
          </div>
          <pre class="inv-webhook-pre">{{ JSON.stringify(autoscale.webhookPayload, null, 2) }}</pre>
        </div>
      </div>
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import ChartHelpPopover from '@/custom/shared/ChartHelpPopover.vue'
import { adminAPI } from '@/api/admin'
import { useAuthStore } from '@/stores/auth'
import type { AccountListItem, AccountUsageInfo, Proxy, TrendDataPoint } from '@/types'
import type { OpsConcurrencyStatsResponse, OpsThroughputTrendPoint } from '@/api/admin/ops'
import { summarizePoolHeadroom } from '@/custom/shared/costEngine'
import {
  analyzePoolDistribution,
  buildConcurrencyQueuingSeries,
  buildQuotaFluidTrajectory,
  buildReplenishmentSpectrum,
  evaluateAutoscalingSignals,
  loadPoolTelemetryTicks,
  recordPoolTelemetryTick,
  type PoolTelemetryTick,
  type SaturationBand,
} from '@/custom/shared/poolDynamics'
import { formatUsd } from '@/custom/shared/formatters'

const authStore = useAuthStore()
const router = useRouter()
const isAdmin = computed(() => authStore.isAdmin)

const loading = ref(false)
const nowMs = ref(Date.now())
const fluidMode = ref<'5h' | '7d'>('5h')
const spectrumHorizon = ref<'6h' | '7d'>('6h')
const stressMultiplier = ref<number>(1)
const hoveredFluidIdx = ref<number | null>(null)
const showWebhookJson = ref(false)
const copiedJson = ref(false)

const stressOptions = [
  { mult: 1, label: '日常流量 (1.0×)' },
  { mult: 1.8, label: '1.8倍高峰' },
  { mult: 2.8, label: '2.8倍洪峰' },
]

const accounts = ref<AccountListItem[]>([])
const usageByAccountId = ref<Record<string, AccountUsageInfo>>({})
const proxies = ref<Proxy[]>([])
const hourlyTrend = ref<TrendDataPoint[]>([])
const opsThroughput = ref<OpsThroughputTrendPoint[]>([])
const opsConcurrency = ref<OpsConcurrencyStatsResponse | null>(null)
const avgDurationMs = ref<number>(11210)
const recentCacheHitPct = ref<number>(95.1)
const ringTicks = ref<PoolTelemetryTick[]>(loadPoolTelemetryTicks())

const headroom = computed(() =>
  summarizePoolHeadroom(accounts.value, usageByAccountId.value, nowMs.value),
)

const fluid5h = computed(() =>
  buildQuotaFluidTrajectory({
    mode: '5h',
    accounts: accounts.value,
    usageMap: usageByAccountId.value,
    hourlyTrend: hourlyTrend.value,
    ringTicks: ringTicks.value,
    burnMultiplier: stressMultiplier.value,
    nowMs: nowMs.value,
  }),
)

const fluid7d = computed(() =>
  buildQuotaFluidTrajectory({
    mode: '7d',
    accounts: accounts.value,
    usageMap: usageByAccountId.value,
    hourlyTrend: hourlyTrend.value,
    ringTicks: ringTicks.value,
    burnMultiplier: stressMultiplier.value,
    nowMs: nowMs.value,
  }),
)

const activeFluid = computed(() => (fluidMode.value === '5h' ? fluid5h.value : fluid7d.value))

const activeFluidPoint = computed(() => {
  const pts = activeFluid.value.points
  if (hoveredFluidIdx.value !== null && pts[hoveredFluidIdx.value]) {
    return pts[hoveredFluidIdx.value]
  }
  return pts.find((p) => p.isNow) ?? pts[0] ?? null
})

const spectrumBuckets = computed(() =>
  buildReplenishmentSpectrum(
    accounts.value,
    usageByAccountId.value,
    spectrumHorizon.value,
    nowMs.value,
  ),
)

const topResetWaves = computed(() =>
  spectrumBuckets.value
    .filter((b) => b.totalUnlockUsd > 0.5)
    .sort((a, b) => b.totalUnlockUsd - a.totalUnlockUsd)
    .slice(0, 3),
)

const queuing = computed(() =>
  buildConcurrencyQueuingSeries({
    accounts: accounts.value,
    usageMap: usageByAccountId.value,
    opsThroughput: opsThroughput.value,
    opsConcurrency: opsConcurrency.value,
    hourlyTrend: hourlyTrend.value,
    avgDurationMs: avgDurationMs.value,
    demandMultiplier: stressMultiplier.value,
    nowMs: nowMs.value,
  }),
)

const distribution = computed(() =>
  analyzePoolDistribution(accounts.value, usageByAccountId.value, proxies.value, nowMs.value),
)

const autoscale = computed(() =>
  evaluateAutoscalingSignals({
    fluid5h: fluid5h.value,
    queuing: queuing.value,
    distribution: distribution.value,
    totalAccounts: accounts.value.length,
    errorAccounts: headroom.value.errorAccounts,
    recentCacheHitPct: recentCacheHitPct.value,
  }),
)

const autoscaleShortSummary = computed(() => {
  if (autoscale.value.action === 'SCALE_OUT') {
    return `建议补 +${autoscale.value.recommendedPlusDelta} 个 Plus 号与 +${autoscale.value.recommendedProxyDelta} 个住宅 IP（约 ¥${autoscale.value.estimatedIncrementalCny}）`
  }
  if (autoscale.value.action === 'PREWARM') {
    return `额度与并发均安全，仅 ${headroom.value.errorAccounts} 个掉线号可重登或备补`
  }
  return '未来 6 小时额度与并发均充裕，靠老号到点刷新即可自平衡'
})

// ==================== SVG 几何坐标映射（宽屏紧凑高宽比） ====================

const fluidGeom = computed(() => {
  const pts = activeFluid.value.points
  const left = 46
  const right = 748
  const top = 16
  const bottom = 168
  const w = right - left
  const h = bottom - top

  const maxVal = Math.max(
    activeFluid.value.ceilingUsd * 0.95,
    ...pts.map((p) => Math.max(p.actualUsd ?? 0, p.p10Usd ?? 0, p.p50Usd ?? 0)),
    100,
  )
  const niceMax = Math.ceil(maxVal / 50) * 50

  const xOf = (idx: number) => left + (idx / Math.max(1, pts.length - 1)) * w
  const yOf = (val: number) => bottom - (Math.max(0, Math.min(niceMax, val)) / niceMax) * h

  const yTicks = [0, 0.5, 1].map((r) => {
    const val = Math.round(niceMax * r)
    return { val, y: yOf(val) }
  })

  const pastNodes = pts
    .map((p, idx) => ({ p, idx }))
    .filter(({ p }) => p.actualUsd !== null)
  const pastLinePath = pastNodes
    .map(({ p, idx }, i) => `${i === 0 ? 'M' : 'L'} ${xOf(idx).toFixed(1)} ${yOf(p.actualUsd!).toFixed(1)}`)
    .join(' ')
  const lastPastIdx = pastNodes[pastNodes.length - 1]?.idx ?? 0
  const pastAreaPath = pastLinePath
    ? `${pastLinePath} L ${xOf(lastPastIdx).toFixed(1)} ${bottom} L ${xOf(0).toFixed(1)} ${bottom} Z`
    : ''

  const futureNodes = pts
    .map((p, idx) => ({ p, idx }))
    .filter(({ p }) => p.p50Usd !== null)
  const p50LinePath = futureNodes
    .map(({ p, idx }, i) => `${i === 0 ? 'M' : 'L'} ${xOf(idx).toFixed(1)} ${yOf(p.p50Usd!).toFixed(1)}`)
    .join(' ')
  const p90LinePath = futureNodes
    .map(({ p, idx }, i) => `${i === 0 ? 'M' : 'L'} ${xOf(idx).toFixed(1)} ${yOf(p.p90Usd ?? p.p50Usd!).toFixed(1)}`)
    .join(' ')

  const upperPts = futureNodes.map(
    ({ p, idx }) => `${xOf(idx).toFixed(1)},${yOf(p.p10Usd ?? p.p50Usd!).toFixed(1)}`,
  )
  const lowerPts = [...futureNodes]
    .reverse()
    .map(({ p, idx }) => `${xOf(idx).toFixed(1)},${yOf(p.p90Usd ?? p.p50Usd!).toFixed(1)}`)
  const fanPolygonPath =
    upperPts.length > 1 ? `M ${[...upperPts, ...lowerPts].join(' L ')} Z` : ''

  const maxInflow = Math.max(36, ...pts.map((p) => p.inflowUsd))
  const inflowBars = pts
    .map((p, idx) => {
      if (p.inflowUsd <= 0.1) return null
      const bh = Math.max(5, Math.min(34, (p.inflowUsd / maxInflow) * 34))
      return { idx, x: xOf(idx), y: bottom - bh, h: bh }
    })
    .filter((b): b is { idx: number; x: number; y: number; h: number } => b !== null)

  const nowIdx = pts.findIndex((p) => p.isNow)
  const nowX = xOf(nowIdx >= 0 ? nowIdx : 0)
  const nowY = yOf(activeFluid.value.currentUsd)

  const stepW = w / Math.max(1, pts.length - 1)
  const hitZones = pts.map((_, idx) => ({
    idx,
    hitX: xOf(idx) - stepW / 2,
    hitW: stepW,
  }))

  const activeNode =
    hoveredFluidIdx.value !== null && pts[hoveredFluidIdx.value]
      ? {
          x: xOf(hoveredFluidIdx.value),
          y: yOf(
            pts[hoveredFluidIdx.value].actualUsd ??
              pts[hoveredFluidIdx.value].p50Usd ??
              0,
          ),
        }
      : null

  const labelIndices = [
    0,
    Math.floor(nowIdx / 2),
    nowIdx >= 0 ? nowIdx : 0,
    nowIdx + Math.floor((pts.length - 1 - nowIdx) / 2),
    pts.length - 1,
  ].filter((v, i, arr) => v >= 0 && v < pts.length && arr.indexOf(v) === i)

  const xLabels = labelIndices.map((idx) => ({
    idx,
    x: xOf(idx),
    label: pts[idx]?.label ?? '',
  }))

  return {
    yTicks,
    floorY: yOf(activeFluid.value.safetyFloorUsd),
    pastLinePath,
    pastAreaPath,
    p50LinePath,
    p90LinePath,
    fanPolygonPath,
    inflowBars,
    nowX,
    nowY,
    hitZones,
    activeNode,
    xLabels,
  }
})

const spectrumGeom = computed(() => {
  const list = spectrumBuckets.value
  const left = 36
  const right = 416
  const top = 18
  const bottom = 118
  const w = right - left
  const h = bottom - top

  const maxBar = Math.max(18, Math.ceil(Math.max(...list.map((b) => b.totalUnlockUsd), 18) / 10) * 10)
  const maxCum = Math.max(
    maxBar,
    Math.ceil(Math.max(list[list.length - 1]?.cumulativeUsd ?? 18, 18) / 10) * 10,
  )
  const slotW = w / Math.max(1, list.length)
  const barW = Math.max(6, Math.min(16, slotW * 0.62))

  const bars = list.map((b) => {
    const cx = left + (b.index + 0.5) * slotW
    const hCool = (b.cooldownUnlockUsd / maxBar) * h
    const hRef = (b.activeRefreshUsd / maxBar) * h
    const yCooldown = bottom - hCool
    const yRefresh = yCooldown - hRef
    return {
      index: b.index,
      cx,
      x: cx - barW / 2,
      w: barW,
      hCooldown: hCool,
      yCooldown,
      hRefresh: hRef,
      yRefresh,
      cumY: bottom - (b.cumulativeUsd / maxCum) * h,
    }
  })

  let cumStepPath = ''
  bars.forEach((b, idx) => {
    if (idx === 0) {
      cumStepPath = `M ${left} ${bottom} H ${b.cx.toFixed(1)} V ${b.cumY.toFixed(1)}`
    } else {
      cumStepPath += ` H ${b.cx.toFixed(1)} V ${b.cumY.toFixed(1)}`
    }
  })
  if (bars.length > 0) {
    cumStepPath += ` H ${right}`
  }

  const xLabels = bars
    .filter((_, i) => i === 0 || i === Math.floor(bars.length / 2) || i === bars.length - 1)
    .map((b) => ({
      index: b.index,
      x: b.cx,
      label: list[b.index]?.label ?? '',
    }))

  return { maxBar, maxCum, bars, cumStepPath, xLabels }
})

const concGeom = computed(() => {
  const pts = queuing.value.points
  const left = 36
  const right = 416
  const top = 18
  const bottom = 118
  const w = right - left
  const h = bottom - top

  const maxSlots = Math.max(
    30,
    Math.ceil(
      Math.max(
        queuing.value.configuredCeiling,
        ...pts.map((p) => Math.max(p.effectiveCeiling, p.p95BurstInFlight)),
      ) / 10,
    ) * 10,
  )

  const xOf = (idx: number) => left + (idx / Math.max(1, pts.length - 1)) * w
  const ySlot = (s: number) => bottom - (Math.max(0, Math.min(maxSlots, s)) / maxSlots) * h
  const yPct = (pct: number) => bottom - (Math.max(0, Math.min(100, pct)) / 100) * h

  let ceilingStepPath = ''
  pts.forEach((p, i) => {
    const x = xOf(i).toFixed(1)
    const y = ySlot(p.effectiveCeiling).toFixed(1)
    ceilingStepPath += i === 0 ? `M ${x} ${y}` : ` H ${x} V ${y}`
  })

  const meanLinePath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${ySlot(p.meanInFlight).toFixed(1)}`)
    .join(' ')
  const burstLinePath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${ySlot(p.p95BurstInFlight).toFixed(1)}`)
    .join(' ')
  const burstAreaPath =
    pts.length > 1
      ? `${burstLinePath} L ${xOf(pts.length - 1).toFixed(1)} ${bottom} L ${xOf(0).toFixed(1)} ${bottom} Z`
      : ''
  const erlangLinePath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yPct(p.erlangCWaitPct).toFixed(1)}`)
    .join(' ')

  const nowIdx = pts.findIndex((p) => p.isNow)
  const nowX = xOf(nowIdx >= 0 ? nowIdx : 0)

  const xLabels = [0, Math.max(0, nowIdx), pts.length - 1]
    .filter((v, i, a) => a.indexOf(v) === i)
    .map((idx) => ({
      idx,
      x: xOf(idx),
      label: pts[idx]?.label ?? '',
    }))

  return {
    maxSlots,
    ceilingStepPath,
    meanLinePath,
    burstLinePath,
    burstAreaPath,
    erlangLinePath,
    nowX,
    xLabels,
  }
})

function bandColor(tone: SaturationBand['tone']): string {
  if (tone === 'emerald') return 'var(--inv-emerald)'
  if (tone === 'amber') return 'var(--inv-amber)'
  if (tone === 'rose') return 'var(--inv-rose)'
  if (tone === 'slate') return 'var(--inv-faint)'
  return 'var(--inv-accent)'
}

async function copyWebhookJson() {
  try {
    await navigator.clipboard.writeText(JSON.stringify(autoscale.value.webhookPayload, null, 2))
    copiedJson.value = true
    setTimeout(() => {
      copiedJson.value = false
    }, 1600)
  } catch {
    // 忽略剪切板异常
  }
}

async function loadAllTelemetry() {
  if (!authStore.isAdmin) return
  loading.value = true
  nowMs.value = Date.now()
  try {
    const startDate = new Date(nowMs.value - 24 * 3_600_000).toISOString().slice(0, 10)
    const endDate = new Date(nowMs.value).toISOString().slice(0, 10)

    const [accRes, pxRes, dashRes, opsSnapRes, concRes] = await Promise.allSettled([
      adminAPI.accounts.list(1, 200),
      typeof adminAPI.proxies?.getAll === 'function' ? adminAPI.proxies.getAll() : Promise.resolve([]),
      typeof adminAPI.dashboard?.getSnapshotV2 === 'function'
        ? adminAPI.dashboard.getSnapshotV2({
            start_date: startDate,
            end_date: endDate,
            granularity: 'hour',
            include_stats: true,
            include_trend: true,
          })
        : Promise.resolve(null),
      typeof adminAPI.ops?.getDashboardSnapshotV2 === 'function'
        ? adminAPI.ops.getDashboardSnapshotV2({ time_range: '6h', platform: 'openai' })
        : Promise.resolve(null),
      typeof adminAPI.ops?.getConcurrencyStats === 'function'
        ? adminAPI.ops.getConcurrencyStats('openai')
        : Promise.resolve(null),
    ])

    if (accRes.status === 'fulfilled') {
      accounts.value = accRes.value.items ?? []
      const ids = accounts.value.map((a) => a.id)
      if (ids.length > 0) {
        try {
          const uRes = await adminAPI.accounts.getBatchUsage(ids, false)
          usageByAccountId.value = uRes.usage ?? {}
        } catch {
          // 保持已有快照
        }
      }
    }

    if (pxRes.status === 'fulfilled' && Array.isArray(pxRes.value)) {
      proxies.value = pxRes.value
    }

    if (dashRes.status === 'fulfilled' && dashRes.value) {
      hourlyTrend.value = dashRes.value.trend ?? []
      const st = dashRes.value.stats
      if (st) {
        if (st.average_duration_ms > 0) avgDurationMs.value = st.average_duration_ms
        const denom = (st.today_input_tokens || 0) + (st.today_cache_read_tokens || 0)
        if (denom > 0) {
          recentCacheHitPct.value = Number(
            (((st.today_cache_read_tokens || 0) / denom) * 100).toFixed(1),
          )
        }
      }
    }

    if (opsSnapRes.status === 'fulfilled' && opsSnapRes.value) {
      opsThroughput.value = opsSnapRes.value.throughput_trend?.points ?? []
      const durAvg = opsSnapRes.value.overview?.duration?.avg_ms
      if (typeof durAvg === 'number' && durAvg > 0) {
        avgDurationMs.value = durAvg
      }
    }

    if (concRes.status === 'fulfilled' && concRes.value) {
      opsConcurrency.value = concRes.value
    }

    nowMs.value = Date.now()
    const h = summarizePoolHeadroom(accounts.value, usageByAccountId.value, nowMs.value)
    const waiting = opsConcurrency.value?.platform
      ? Object.values(opsConcurrency.value.platform).reduce(
          (s, p) => s + (p.waiting_in_queue || 0),
          0,
        )
      : 0
    ringTicks.value = recordPoolTelemetryTick({
      ts: nowMs.value,
      remaining5hUsd: h.remaining5hUsd,
      remaining7dUsd: h.remaining7dUsd,
      availableConcurrency: h.availableConcurrency,
      inFlightConcurrency: h.inFlightConcurrency,
      waitingInQueue: waiting,
      healthyAccounts: h.healthyAccounts,
      cooldownAccounts: h.cooldownAccounts,
      errorAccounts: h.errorAccounts,
    })
  } finally {
    loading.value = false
  }
}

let timer: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  if (!authStore.isAdmin) {
    void router.replace('/dashboard')
    return
  }
  void loadAllTelemetry()
  timer = setInterval(() => {
    if (document.visibilityState !== 'hidden' && !loading.value) {
      void loadAllTelemetry()
    }
  }, 30_000)
})

onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
})
</script>

<style scoped>
.inv-mini-readout {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem 0.9rem;
  padding: 0.3rem 0.65rem;
  margin-bottom: 0.35rem;
  border-radius: 8px;
  background: var(--inv-surface-subtle);
  color: var(--inv-muted);
  font-size: 0.72rem;
  font-variant-numeric: tabular-nums;
}

.inv-action-pill {
  display: inline-flex;
  align-items: center;
  padding: 0.2rem 0.6rem;
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 600;
}

.inv-action-pill--healthy {
  background: rgba(16, 185, 129, 0.12);
  color: var(--inv-emerald);
}

.inv-action-pill--warning {
  background: rgba(245, 158, 11, 0.14);
  color: var(--inv-amber);
}

.inv-action-pill--critical {
  background: rgba(225, 29, 72, 0.14);
  color: var(--inv-rose);
}

.inv-check-list {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.inv-check-row {
  padding: 0.42rem 0.65rem;
  border-radius: 10px;
  background: var(--inv-surface-subtle);
  border: 1px solid var(--inv-border);
}

.inv-check-row--warning {
  border-color: rgba(245, 158, 11, 0.34);
}

.inv-check-row--critical {
  border-color: rgba(225, 29, 72, 0.42);
}

.inv-wave-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
  margin-top: auto;
  padding-top: 0.45rem;
  border-top: 1px solid var(--inv-hairline);
}

.inv-wave-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.28rem;
  padding: 0.15rem 0.45rem;
  border-radius: 6px;
  background: var(--inv-surface-subtle);
  border: 1px solid var(--inv-border);
  font-size: 0.6875rem;
}

.inv-proxy-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.14rem 0.45rem;
  border-radius: 6px;
  background: var(--inv-surface-subtle);
  border: 1px solid var(--inv-border);
  font-size: 0.6875rem;
  font-variant-numeric: tabular-nums;
}

.inv-webhook-modal {
  width: 100%;
  max-width: 620px;
  padding: 1.1rem 1.25rem;
  border-radius: 14px;
  background: #0b0e14;
  border: 1px solid rgba(255, 255, 255, 0.12);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
}

.inv-webhook-pre {
  max-height: 360px;
  overflow: auto;
  padding: 0.75rem;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.03);
  font-family: var(--inv-font-mono);
  font-size: 0.72rem;
  line-height: 1.48;
  color: #cbd5e1;
}
</style>
