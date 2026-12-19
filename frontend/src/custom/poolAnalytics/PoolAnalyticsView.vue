<template>
  <AppLayout>
    <div v-if="isAdmin" class="inv-cockpit">
      <!-- 顶栏：标题 + 容量状态胶囊 + 刷新与账号池入口 -->
      <header class="inv-cockpit-head">
        <div class="inv-cockpit-title-row">
          <h1 class="inv-cockpit-title">号池容量与负载</h1>
          <span class="inv-status-pill">
            <span
              class="inv-dot"
              :class="
                capacityState.tone === 'rose'
                  ? 'inv-dot--rose'
                  : capacityState.tone === 'amber'
                    ? 'inv-dot--amber'
                    : 'inv-dot--emerald'
              "
            ></span>
            <span>{{ capacityState.label }}</span>
          </span>
          <span class="inv-cockpit-desc hidden xl:inline">
            {{ capacityState.summary }}
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="inv-btn-ghost !py-1.5 !px-3 !text-xs"
            :disabled="loading"
            @click="loadAllTelemetry"
          >
            <span>{{ loading ? '同步中…' : '刷新数据' }}</span>
          </button>

          <router-link
            to="/admin/transparent-pool"
            class="inv-btn-ghost !py-1.5 !px-3 !text-xs"
          >
            <span>账号池态势 ({{ accounts.length }}) →</span>
          </router-link>
        </div>
      </header>

      <!-- 第一排：4 张核心容量与负载指标卡 -->
      <section class="inv-kpi-strip" aria-label="号池容量核心指标">
        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>5 小时窗口可用额度</span>
            <ChartHelpPopover
              title="5 小时窗口可用额度"
              what="汇总当前所有在线账号在 5 小时滑动窗口内的剩余等价美金额度，以及未来 6 小时内的预估最低余量。"
              :how="[
                '系统结合当前消耗速率与各账号窗口重置时刻推算余量下限；',
                '最低余量高于安全阈值时，现有账号池即可平稳承载请求。',
              ]"
            />
          </div>
          <div class="inv-kpi-card-val">
            {{ formatUsd(fluid5h.currentUsd, 0) }}
            <span class="text-xs font-normal ml-1" style="color: var(--inv-muted)">
              / 预估下限 ${{ fluid5h.minFutureP90Usd.toFixed(0) }}
            </span>
          </div>
          <div class="inv-kpi-card-sub">
            <span
              class="inv-dot"
              :class="fluid5h.netTtdMinutesP90 !== null ? 'inv-dot--rose' : 'inv-dot--emerald'"
            ></span>
            <span v-if="fluid5h.netTtdMinutesP90 !== null" style="color: var(--inv-rose)">
              预计 {{ fluid5h.netTtdMinutesP90 }} 分钟后触及安全阈值 ${{ fluid5h.safetyFloorUsd }}
            </span>
            <span v-else>
              安全阈值 ${{ fluid5h.safetyFloorUsd }} · 当前速率 ${{ fluid5h.burn.ewmaHourlyUsd }}/h
            </span>
          </div>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>未来 6 小时预计重置恢复</span>
            <ChartHelpPopover
              title="窗口到期自动重置额度"
              what="统计已消耗或处于限流冷却中的账号，在未来 6 小时内到达窗口重置时间后即将释放的额度。"
              :how="[
                '账号到达 5 小时或 7 日窗口重置点后将自动清空窗口累计用量并恢复调度；',
                '下方同时显示全池 7 日长周期总剩余额度。',
              ]"
            />
          </div>
          <div class="inv-kpi-card-val">
            +{{ formatUsd(fluid5h.totalUpcomingInflowUsd, 0) }}
          </div>
          <div class="inv-kpi-card-sub">
            <span class="inv-dot inv-dot--emerald"></span>
            <span>同步释放 +{{ fluid5h.totalUpcomingUnlockSlots }} 路并发</span>
            <span>·</span>
            <span>7 日窗口余量 {{ formatUsd(headroom.remaining7dUsd, 0) }}</span>
          </div>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>实时并发通道负载</span>
            <ChartHelpPopover
              title="并发通道占用与容量上限"
              what="对比当前在途并发请求数与在线健康账号所能提供的总并发通道数。"
              :how="[
                '峰值并发根据近期吞吐速率与平均响应耗时估算；',
                '等待率低于 3% 时请求可即时分发至空闲账号。',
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
            <span>峰值预估 {{ queuing.peakBurstInFlight }} 路</span>
            <span>·</span>
            <span>平均响应 {{ queuing.avgServiceDurationSec }}s</span>
          </div>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>账号与代理在线规模</span>
            <router-link to="/admin/proxies" class="inv-link-action !text-xs">
              <span>代理节点 →</span>
            </router-link>
          </div>
          <div class="inv-kpi-card-val">
            {{ headroom.healthyAccounts }}
            <span class="text-xs font-normal ml-0.5" style="color: var(--inv-muted)">
              / {{ accounts.length }} 在线
            </span>
          </div>
          <div class="inv-kpi-card-sub">
            <span>限流冷却 {{ headroom.cooldownAccounts }}</span>
            <span>·</span>
            <span :style="{ color: headroom.errorAccounts > 0 ? 'var(--inv-rose)' : 'var(--inv-faint)' }">
              凭证异常 {{ headroom.errorAccounts }}
            </span>
            <span v-if="proxies.length > 0">· 代理 {{ proxies.length }} 个</span>
          </div>
        </div>
      </section>

      <!-- 第二排（宽屏弹性 8 + 4）：左「窗口剩余额度与重置趋势」 + 右「账号饱和度分层与代理状态」 -->
      <section class="grid grid-cols-1 lg:grid-cols-12 gap-3.5 lg:flex-[1.12] min-h-0">
        <!-- 左 8 列：窗口剩余额度变化与重置趋势 -->
        <div class="inv-bento-card lg:col-span-8">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>窗口剩余额度与重置趋势</span>
              <ChartHelpPopover
                title="窗口剩余配额走势与重置恢复预测"
                what="左侧实线展示过去实际剩余配额走势，右侧虚线与阴影带推演未来窗口剩余配额轨迹（结合当前消耗速率与各账号到点自动回满事件）。"
                :how="[
                  '蓝色虚线 (P50)：常规请求负载下的预期剩余配额走势；阴影下沿 (P90) 为突发高峰压力下的保守下限；',
                  '底部绿色短柱：对应时刻有账号到达 5h/7d 重置点，自动回满并注入池中的配额脉冲；',
                  '红色虚线（安全阈值）：只要预测下限始终位于红线上方，说明现有号池靠自动循环恢复即可平稳承载，无需额外补号。',
                ]"
              />
            </div>

            <div class="flex flex-wrap items-center gap-2.5">
              <div
                class="hidden sm:flex items-center gap-3 text-[11px]"
                style="color: var(--inv-muted)"
              >
                <span class="inline-flex items-center gap-1">
                  <span
                    class="inline-block h-0.5 w-3 rounded"
                    style="background: var(--inv-accent)"
                  ></span>
                  <span>剩余额度</span>
                </span>
                <span class="inline-flex items-center gap-1">
                  <span
                    class="inline-block h-2 w-1.5 rounded-xs"
                    style="background: var(--inv-emerald)"
                  ></span>
                  <span>窗口重置</span>
                </span>
                <span class="inline-flex items-center gap-1">
                  <span
                    class="inline-block h-0.5 w-3 border-t border-dashed"
                    style="border-color: var(--inv-rose)"
                  ></span>
                  <span>安全阈值</span>
                </span>
              </div>

              <div class="inv-segmented" role="tablist">
                <button
                  type="button"
                  class="inv-segmented-btn !py-0.5 !px-2.5 !text-[11px]"
                  :class="{ 'inv-segmented-btn--active': fluidMode === '5h' }"
                  @click="fluidMode = '5h'"
                >
                  5 小时窗口 (±6h)
                </button>
                <button
                  type="button"
                  class="inv-segmented-btn !py-0.5 !px-2.5 !text-[11px]"
                  :class="{ 'inv-segmented-btn--active': fluidMode === '7d' }"
                  @click="fluidMode = '7d'"
                >
                  7 日窗口 (-2天/+7天)
                </button>
              </div>

              <ChartFullscreenButton />
            </div>
          </div>

          <div class="inv-mini-readout">
            <template v-if="activeFluidPoint">
              <strong style="color: var(--inv-ink)">
                {{ activeFluidPoint.label }}
                <span v-if="activeFluidPoint.isFuture" style="color: var(--inv-muted)">(预估)</span>
              </strong>
              <span>
                剩余额度
                <strong style="color: var(--inv-ink)">
                  {{ formatUsd(activeFluidPoint.actualUsd ?? activeFluidPoint.p50Usd ?? 0) }}
                </strong>
              </span>
              <span v-if="activeFluidPoint.p90Usd !== null">
                峰值下限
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
                窗口重置 +{{ formatUsd(activeFluidPoint.inflowUsd) }}
              </span>
              <span v-if="activeFluidPoint.burnUsd > 0">
                时段消耗 -{{ formatUsd(activeFluidPoint.burnUsd) }}
              </span>
            </template>
          </div>

          <div ref="fluidBoxRef" class="relative flex-1 min-h-[188px]">
            <svg
              class="w-full h-full overflow-visible select-none"
              :viewBox="`0 0 ${fluidBoxW} ${fluidBoxH}`"
              @mouseleave="hoveredFluidIdx = null"
            >
              <defs>
                <linearGradient id="pool-past-grad-clean" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="var(--inv-accent)" stop-opacity="0.14" />
                  <stop offset="100%" stop-color="var(--inv-accent)" stop-opacity="0.0" />
                </linearGradient>
                <linearGradient id="pool-fan-grad-clean" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="var(--inv-accent)" stop-opacity="0.11" />
                  <stop offset="100%" stop-color="var(--inv-accent)" stop-opacity="0.02" />
                </linearGradient>
              </defs>

              <g v-for="tick in fluidGeom.yTicks" :key="tick.val">
                <line
                  :x1="fluidGeom.left"
                  :y1="tick.y"
                  :x2="fluidGeom.right"
                  :y2="tick.y"
                  stroke="var(--inv-hairline)"
                  stroke-width="1"
                />
                <text
                  :x="fluidGeom.left - 8"
                  :y="tick.y + 3.5"
                  text-anchor="end"
                  fill="var(--inv-faint)"
                  font-size="10.5"
                  style="font-family: var(--inv-font-mono)"
                >
                  ${{ tick.val }}
                </text>
              </g>

              <line
                :x1="fluidGeom.left"
                :y1="fluidGeom.floorY"
                :x2="fluidGeom.right"
                :y2="fluidGeom.floorY"
                stroke="var(--inv-rose)"
                stroke-width="1.15"
                stroke-dasharray="4 4"
                opacity="0.8"
              />
              <text
                :x="fluidGeom.right - 4"
                :y="Math.max(14, fluidGeom.floorY - 5)"
                text-anchor="end"
                fill="var(--inv-rose)"
                font-size="10"
              >
                安全阈值 ${{ activeFluid.safetyFloorUsd }}
              </text>

              <path
                v-if="fluidGeom.fanPolygonPath"
                :d="fluidGeom.fanPolygonPath"
                fill="url(#pool-fan-grad-clean)"
              />
              <path
                v-if="fluidGeom.pastAreaPath"
                :d="fluidGeom.pastAreaPath"
                fill="url(#pool-past-grad-clean)"
              />
              <path
                v-if="fluidGeom.pastLinePath"
                :d="fluidGeom.pastLinePath"
                fill="none"
                stroke="var(--inv-accent)"
                stroke-width="2.1"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
              <path
                v-if="fluidGeom.p50LinePath"
                :d="fluidGeom.p50LinePath"
                fill="none"
                stroke="var(--inv-accent)"
                stroke-width="1.9"
                stroke-dasharray="5 4"
                stroke-linecap="round"
                stroke-linejoin="round"
              />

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

              <line
                :x1="fluidGeom.nowX"
                :y1="fluidGeom.top"
                :x2="fluidGeom.nowX"
                :y2="fluidGeom.bottom"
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
                stroke-width="2.2"
              />

              <g v-if="fluidGeom.activeNode">
                <line
                  :x1="fluidGeom.activeNode.x"
                  :y1="fluidGeom.top"
                  :x2="fluidGeom.activeNode.x"
                  :y2="fluidGeom.bottom"
                  stroke="var(--inv-accent)"
                  stroke-opacity="0.3"
                  stroke-width="1"
                />
                <circle
                  :cx="fluidGeom.activeNode.x"
                  :cy="fluidGeom.activeNode.y"
                  r="4"
                  fill="var(--inv-accent)"
                />
              </g>

              <text
                v-for="xl in fluidGeom.xLabels"
                :key="xl.idx"
                :x="xl.x"
                :y="fluidGeom.bottom + 18"
                text-anchor="middle"
                fill="var(--inv-faint)"
                font-size="10.5"
                style="font-family: var(--inv-font-mono)"
              >
                {{ xl.label }}
              </text>

              <rect
                v-for="pt in fluidGeom.hitZones"
                :key="`hit-${pt.idx}`"
                :x="pt.hitX"
                :y="fluidGeom.top"
                :width="pt.hitW"
                :height="fluidGeom.bottom - fluidGeom.top + 8"
                fill="transparent"
                class="cursor-crosshair"
                @mouseenter="hoveredFluidIdx = pt.idx"
              />
            </svg>
          </div>
        </div>

        <!-- 右 4 列：账号窗口饱和度分布与代理节点巡检 -->
        <div class="inv-bento-card lg:col-span-4 justify-between">
          <div>
            <div class="inv-bento-head">
              <div class="inv-bento-title">
                <span>账号额度饱和度分布</span>
                <ChartHelpPopover
                  title="账号池窗口饱和度分层"
                  what="按每个账号当前窗口已用百分比，将全部账号划分为充裕、常规、高载、限流冷却与 401 凭证异常五档。"
                  :how="[
                    '充裕 / 常规负载占比越高，说明网关负载均衡越健康；',
                    '限流冷却账号并非故障，到达窗口重置时刻后会自动清零回归充裕档；',
                    '仅「凭证异常 (401)」需要人工重新登录授权或替换。',
                  ]"
                  align="right"
                />
              </div>
              <div class="flex items-center gap-2">
                <router-link to="/admin/accounts" class="inv-link-action !text-xs">
                  <span>账号管理 →</span>
                </router-link>
                <ChartFullscreenButton />
              </div>
            </div>

            <div class="flex flex-col gap-2.5 mt-1">
              <div v-for="band in distribution.bands" :key="band.key" class="flex flex-col gap-1">
                <div class="flex items-center justify-between text-xs tabular-nums">
                  <span class="inline-flex items-center gap-1.5 font-medium truncate">
                    <span
                      class="inv-dot"
                      :class="`inv-dot--${band.tone === 'slate' ? 'indigo' : band.tone}`"
                    ></span>
                    <span>{{ band.label }}</span>
                  </span>
                  <span class="shrink-0">
                    <strong style="color: var(--inv-ink)">{{ band.count }} 个</strong>
                    <span class="ml-1.5 font-mono text-[11px]" style="color: var(--inv-faint)">
                      {{ band.sharePct }}%
                    </span>
                  </span>
                </div>
                <div
                  class="h-1.5 w-full rounded-full overflow-hidden"
                  style="background: var(--inv-surface-subtle)"
                >
                  <div
                    class="h-full rounded-full transition-all duration-300"
                    :style="{
                      width: `${Math.max(band.count > 0 ? 4 : 0, band.sharePct)}%`,
                      background: bandColor(band.tone),
                    }"
                  ></div>
                </div>
              </div>
            </div>
          </div>

          <div
            class="mt-3 pt-2.5 border-t flex flex-wrap items-center justify-between gap-1.5 text-xs"
            style="border-color: var(--inv-hairline)"
          >
            <template v-if="distribution.contaminatedProxies.length > 0">
              <span style="color: var(--inv-muted)">需关注代理出口:</span>
              <div class="flex flex-wrap items-center gap-1.5">
                <span
                  v-for="px in distribution.contaminatedProxies.slice(0, 3)"
                  :key="px.proxyId"
                  class="inv-proxy-chip"
                >
                  <span class="font-mono">{{ px.proxyName }}</span>
                  <span v-if="px.error401Count > 0" style="color: var(--inv-rose)">
                    {{ px.error401Count }} 异常
                  </span>
                  <span v-else-if="px.cooldownCount > 0" style="color: var(--inv-muted)">
                    {{ px.cooldownCount }} 冷却
                  </span>
                </span>
              </div>
            </template>
            <template v-else>
              <span style="color: var(--inv-muted)">静态代理节点状态</span>
              <router-link to="/admin/proxies" class="font-medium" style="color: var(--inv-emerald)">
                全部节点正常 →
              </router-link>
            </template>
          </div>
        </div>
      </section>

      <!-- 第三排（宽屏弹性 6 + 6）：左「窗口重置时间分布」 + 右「并发容量与请求负载趋势」 -->
      <section class="grid grid-cols-1 lg:grid-cols-12 gap-3.5 lg:flex-1 min-h-0">
        <!-- 左 6 列：未来窗口重置时间分布 -->
        <div class="inv-bento-card lg:col-span-6">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>窗口重置时间分布</span>
              <ChartHelpPopover
                title="窗口重置回满时间表（双轴叠柱图）"
                what="展示未来 6 小时（或 7 日）内，各个时间段即将到点自动重置回满的窗口配额分布。"
                :how="[
                  '绿色实心柱（左轴）：当前已刷满暂停的「限流冷却账号」在该时段解封复活释放的配额；',
                  '蓝色叠柱（左轴）：当前仍在线正常接流、已消耗部分配额的账号在该时段到点清空回满的配额；',
                  '绿色阶梯虚线（右轴）：从现在起随时间推进累计回满的配额总额——阶梯爬升越快，说明号池配额恢复越密集。',
                ]"
              />
            </div>

            <div class="flex items-center gap-2">
              <div class="inv-segmented">
                <button
                  type="button"
                  class="inv-segmented-btn !py-0.5 !px-2.5 !text-[11px]"
                  :class="{ 'inv-segmented-btn--active': spectrumHorizon === '6h' }"
                  @click="spectrumHorizon = '6h'"
                >
                  未来 6 小时
                </button>
                <button
                  type="button"
                  class="inv-segmented-btn !py-0.5 !px-2.5 !text-[11px]"
                  :class="{ 'inv-segmented-btn--active': spectrumHorizon === '7d' }"
                  @click="spectrumHorizon = '7d'"
                >
                  未来 7 日
                </button>
              </div>
              <ChartFullscreenButton />
            </div>
          </div>

          <!-- 明确图例 + 悬停时段读数 -->
          <div class="inv-mini-readout justify-between">
            <div v-if="activeSpecBucket" class="flex flex-wrap items-center gap-x-3 gap-y-0.5">
              <strong style="color: var(--inv-ink)">{{ activeSpecBucket.label }}</strong>
              <span>
                单时段恢复
                <strong style="color: var(--inv-ink)">+${{ activeSpecBucket.totalUnlockUsd.toFixed(0) }}</strong>
              </span>
              <span v-if="activeSpecBucket.cooldownUnlockUsd > 0" style="color: var(--inv-emerald)">
                冷却解封 +${{ activeSpecBucket.cooldownUnlockUsd.toFixed(0) }}
              </span>
              <span v-if="activeSpecBucket.activeRefreshUsd > 0" style="color: var(--inv-accent)">
                在线重置 +${{ activeSpecBucket.activeRefreshUsd.toFixed(0) }}
              </span>
              <span style="color: var(--inv-emerald)">
                累计恢复 +${{ activeSpecBucket.cumulativeUsd.toFixed(0) }}
              </span>
            </div>
            <div class="flex flex-wrap items-center gap-2.5 text-[11px]" style="color: var(--inv-muted)">
              <span class="inline-flex items-center gap-1">
                <span class="inline-block h-2 w-2 rounded-xs" style="background: var(--inv-emerald)"></span>
                <span>冷却号解封 (左轴)</span>
              </span>
              <span class="inline-flex items-center gap-1">
                <span class="inline-block h-2 w-2 rounded-xs" style="background: var(--inv-accent); opacity: 0.75"></span>
                <span>在线号重置 (左轴)</span>
              </span>
              <span class="inline-flex items-center gap-1">
                <span class="inline-block h-0.5 w-3 border-t border-dashed" style="border-color: var(--inv-emerald)"></span>
                <span>累计恢复总额 (右轴)</span>
              </span>
            </div>
          </div>

          <div ref="specBoxRef" class="relative flex-1 min-h-[145px]">
            <svg
              class="w-full h-full overflow-visible select-none"
              :viewBox="`0 0 ${specBoxW} ${specBoxH}`"
              @mouseleave="hoveredSpecIdx = null"
            >
              <line
                :x1="spectrumGeom.left"
                :y1="spectrumGeom.top"
                :x2="spectrumGeom.right"
                :y2="spectrumGeom.top"
                stroke="var(--inv-hairline)"
              />
              <line
                :x1="spectrumGeom.left"
                :y1="(spectrumGeom.top + spectrumGeom.bottom) / 2"
                :x2="spectrumGeom.right"
                :y2="(spectrumGeom.top + spectrumGeom.bottom) / 2"
                stroke="var(--inv-hairline)"
              />
              <line
                :x1="spectrumGeom.left"
                :y1="spectrumGeom.bottom"
                :x2="spectrumGeom.right"
                :y2="spectrumGeom.bottom"
                stroke="var(--inv-hairline)"
              />

              <!-- 左轴：单时段柱高刻度 -->
              <text
                :x="spectrumGeom.left - 8"
                :y="spectrumGeom.top + 4"
                text-anchor="end"
                fill="var(--inv-faint)"
                font-size="10"
                style="font-family: var(--inv-font-mono)"
              >
                ${{ spectrumGeom.maxBar }}
              </text>
              <text
                :x="spectrumGeom.left - 8"
                :y="spectrumGeom.bottom + 3"
                text-anchor="end"
                fill="var(--inv-faint)"
                font-size="10"
                style="font-family: var(--inv-font-mono)"
              >
                $0
              </text>

              <!-- 右轴：阶梯虚线对应的累计恢复总额刻度 -->
              <text
                :x="spectrumGeom.right + 6"
                :y="spectrumGeom.top + 4"
                text-anchor="start"
                fill="var(--inv-emerald)"
                font-size="10"
                style="font-family: var(--inv-font-mono)"
              >
                累计+${{ spectrumGeom.maxCum }}
              </text>
              <text
                :x="spectrumGeom.right + 6"
                :y="spectrumGeom.bottom + 3"
                text-anchor="start"
                fill="var(--inv-faint)"
                font-size="10"
                style="font-family: var(--inv-font-mono)"
              >
                +$0
              </text>

              <g v-for="b in spectrumGeom.bars" :key="b.index">
                <rect
                  v-if="hoveredSpecIdx === b.index"
                  :x="b.slotX"
                  :y="spectrumGeom.top"
                  :width="b.slotW"
                  :height="spectrumGeom.bottom - spectrumGeom.top"
                  fill="var(--inv-accent-soft)"
                  rx="3"
                />
                <rect
                  v-if="b.hCooldown > 0.5"
                  :x="b.x"
                  :y="b.yCooldown"
                  :width="b.w"
                  :height="b.hCooldown"
                  rx="2.5"
                  fill="var(--inv-emerald)"
                />
                <rect
                  v-if="b.hRefresh > 0.5"
                  :x="b.x"
                  :y="b.yRefresh"
                  :width="b.w"
                  :height="b.hRefresh"
                  rx="2.5"
                  fill="var(--inv-accent)"
                  opacity="0.72"
                />
                <rect
                  :x="b.slotX"
                  :y="spectrumGeom.top"
                  :width="b.slotW"
                  :height="spectrumGeom.bottom - spectrumGeom.top + 8"
                  fill="transparent"
                  class="cursor-crosshair"
                  @mouseenter="hoveredSpecIdx = b.index"
                />
              </g>

              <path
                v-if="spectrumGeom.cumStepPath"
                :d="spectrumGeom.cumStepPath"
                fill="none"
                stroke="var(--inv-emerald)"
                stroke-width="1.6"
                stroke-dasharray="3 2.5"
                pointer-events="none"
              />

              <text
                v-for="xl in spectrumGeom.xLabels"
                :key="xl.index"
                :x="xl.x"
                :y="spectrumGeom.bottom + 17"
                text-anchor="middle"
                fill="var(--inv-faint)"
                font-size="10"
                style="font-family: var(--inv-font-mono)"
              >
                {{ xl.label }}
              </text>
            </svg>
          </div>

          <div class="inv-wave-footer">
            <template v-if="topResetWaves.length > 0">
              <span class="text-[11px] mr-1" style="color: var(--inv-muted)">重点恢复波峰:</span>
              <span v-for="w in topResetWaves" :key="w.index" class="inv-wave-pill">
                <span class="inv-dot inv-dot--emerald"></span>
                <span class="font-mono font-medium" style="color: var(--inv-ink)">{{ w.label }}</span>
                <span style="color: var(--inv-emerald)">+${{ w.totalUnlockUsd.toFixed(0) }}</span>
              </span>
            </template>
            <span v-else class="text-[11px]" style="color: var(--inv-faint)">
              当前窗口内在线账号余量充足，暂无限流冷却待恢复批次
            </span>
          </div>
        </div>

        <!-- 右 6 列：并发通道容量与在途请求趋势 -->
        <div class="inv-bento-card lg:col-span-6">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>并发通道容量与请求负载趋势</span>
              <ChartHelpPopover
                title="并发通道天花板 vs 实际同时请求数"
                what="对比号池健康账号提供的「最大同时并行通道数（顶部绿线）」与客户实际发起的「同时在途请求数（底部蓝线）」。"
                :how="[
                  '顶部绿色阶梯线（可用并发上限）：账号进入 429 冷却时会暂时摘除其并发路数（曲线下台阶），到点解封后自动加回（右侧阶梯回升）；',
                  '底部深蓝实线 / 浅蓝虚线：实际平均同时在跑的请求路数与突发峰值包络；',
                  '中间留白越大越好：代表并发通道余量极其宽裕、客户请求零排队（排队等待率 0.0%）；只有蓝线逼近顶部绿线时才需扩容并发。',
                ]"
                align="right"
              />
            </div>
            <div class="flex items-center gap-2">
              <span class="text-[11px] tabular-nums" style="color: var(--inv-faint)">
                总配置并发 {{ queuing.configuredCeiling }} 路
              </span>
              <ChartFullscreenButton />
            </div>
          </div>

          <!-- 并发悬停读数条 -->
          <div class="inv-mini-readout justify-between">
            <div v-if="activeConcPoint" class="flex flex-wrap items-center gap-x-3 gap-y-0.5">
              <strong style="color: var(--inv-ink)">
                {{ activeConcPoint.label }}
                <span v-if="activeConcPoint.isFuture" style="color: var(--inv-muted)">(预测)</span>
              </strong>
              <span>
                可用上限
                <strong style="color: var(--inv-emerald)">{{ activeConcPoint.effectiveCeiling }} 路</strong>
              </span>
              <span>
                平均在途
                <strong style="color: var(--inv-ink)">{{ activeConcPoint.meanInFlight.toFixed(1) }} 路</strong>
              </span>
              <span>
                突发峰值
                <strong style="color: var(--inv-accent)">{{ activeConcPoint.p95BurstInFlight.toFixed(1) }} 路</strong>
              </span>
              <span style="color: var(--inv-muted)">
                空闲余量
                {{
                  Math.max(
                    0,
                    100 - (activeConcPoint.meanInFlight / Math.max(1, activeConcPoint.effectiveCeiling)) * 100,
                  ).toFixed(1)
                }}%
              </span>
            </div>
          </div>

          <div ref="concBoxRef" class="relative flex-1 min-h-[145px]">
            <svg
              class="w-full h-full overflow-visible select-none"
              :viewBox="`0 0 ${concBoxW} ${concBoxH}`"
              @mouseleave="hoveredConcIdx = null"
            >
              <line
                :x1="concGeom.left"
                :y1="concGeom.top"
                :x2="concGeom.right"
                :y2="concGeom.top"
                stroke="var(--inv-hairline)"
              />
              <line
                :x1="concGeom.left"
                :y1="(concGeom.top + concGeom.bottom) / 2"
                :x2="concGeom.right"
                :y2="(concGeom.top + concGeom.bottom) / 2"
                stroke="var(--inv-hairline)"
              />
              <line
                :x1="concGeom.left"
                :y1="concGeom.bottom"
                :x2="concGeom.right"
                :y2="concGeom.bottom"
                stroke="var(--inv-hairline)"
              />

              <text
                :x="concGeom.left - 8"
                :y="concGeom.top + 4"
                text-anchor="end"
                fill="var(--inv-faint)"
                font-size="10"
                style="font-family: var(--inv-font-mono)"
              >
                {{ concGeom.maxSlots }}路
              </text>
              <text
                :x="concGeom.left - 8"
                :y="(concGeom.top + concGeom.bottom) / 2 + 3"
                text-anchor="end"
                fill="var(--inv-faint)"
                font-size="9.5"
                style="font-family: var(--inv-font-mono)"
              >
                {{ Math.round(concGeom.maxSlots / 2) }}路
              </text>
              <text
                :x="concGeom.left - 8"
                :y="concGeom.bottom + 3"
                text-anchor="end"
                fill="var(--inv-faint)"
                font-size="10"
                style="font-family: var(--inv-font-mono)"
              >
                0
              </text>

              <path
                :d="concGeom.ceilingStepPath"
                fill="none"
                stroke="var(--inv-emerald)"
                stroke-width="1.85"
              />
              <path :d="concGeom.burstAreaPath" fill="var(--inv-accent-soft)" />
              <path
                :d="concGeom.burstLinePath"
                fill="none"
                stroke="var(--inv-accent)"
                stroke-opacity="0.48"
                stroke-width="1.2"
                stroke-dasharray="3 3"
              />
              <path
                :d="concGeom.meanLinePath"
                fill="none"
                stroke="var(--inv-accent)"
                stroke-width="2"
                stroke-linecap="round"
              />

              <line
                :x1="concGeom.nowX"
                :y1="concGeom.top"
                :x2="concGeom.nowX"
                :y2="concGeom.bottom"
                stroke="var(--inv-ink)"
                stroke-opacity="0.22"
                stroke-dasharray="3 3"
              />
              <text
                :x="concGeom.nowX"
                :y="concGeom.top - 4"
                text-anchor="middle"
                fill="var(--inv-faint)"
                font-size="9.5"
              >
                ← 历史实测 | 冷却恢复预测 →
              </text>

              <g v-if="concGeom.activeNode">
                <line
                  :x1="concGeom.activeNode.x"
                  :y1="concGeom.top"
                  :x2="concGeom.activeNode.x"
                  :y2="concGeom.bottom"
                  stroke="var(--inv-accent)"
                  stroke-opacity="0.3"
                />
                <circle
                  :cx="concGeom.activeNode.x"
                  :cy="concGeom.activeNode.yCeil"
                  r="3.2"
                  fill="var(--inv-emerald)"
                />
                <circle
                  :cx="concGeom.activeNode.x"
                  :cy="concGeom.activeNode.yMean"
                  r="3.2"
                  fill="var(--inv-accent)"
                />
              </g>

              <text
                v-for="xl in concGeom.xLabels"
                :key="xl.idx"
                :x="xl.x"
                :y="concGeom.bottom + 17"
                text-anchor="middle"
                fill="var(--inv-faint)"
                font-size="10"
                style="font-family: var(--inv-font-mono)"
              >
                {{ xl.label }}
              </text>

              <rect
                v-for="hz in concGeom.hitZones"
                :key="`chz-${hz.idx}`"
                :x="hz.hitX"
                :y="concGeom.top"
                :width="hz.hitW"
                :height="concGeom.bottom - concGeom.top + 8"
                fill="transparent"
                class="cursor-crosshair"
                @mouseenter="hoveredConcIdx = hz.idx"
              />
            </svg>
          </div>

          <div class="inv-wave-footer justify-between">
            <div class="flex items-center gap-3.5 text-[11px]" style="color: var(--inv-muted)">
              <span class="inline-flex items-center gap-1">
                <span
                  class="inline-block h-0.5 w-2.5"
                  style="background: var(--inv-emerald)"
                ></span>
                <span>可用并发上限 ({{ queuing.effectiveCeiling }} 路)</span>
              </span>
              <span class="inline-flex items-center gap-1">
                <span
                  class="inline-block h-0.5 w-2.5"
                  style="background: var(--inv-accent)"
                ></span>
                <span>平均在途并发</span>
              </span>
              <span class="inline-flex items-center gap-1">
                <span
                  class="inline-block h-0.5 w-2.5 border-t border-dashed"
                  style="border-color: var(--inv-accent)"
                ></span>
                <span>突发并发包络</span>
              </span>
            </div>
            <span class="text-[11px] tabular-nums" style="color: var(--inv-faint)">
              排队等待率 {{ queuing.currentErlangCWaitPct.toFixed(1) }}%
            </span>
          </div>
        </div>
      </section>
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import ChartHelpPopover from '@/custom/shared/ChartHelpPopover.vue'
import ChartFullscreenButton from '@/custom/shared/ChartFullscreenButton.vue'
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
  loadPoolTelemetryTicks,
  recordPoolTelemetryTick,
  type PoolTelemetryTick,
  type SaturationBand,
} from '@/custom/shared/poolDynamics'
import { formatUsd } from '@/custom/shared/formatters'
import { useChartBox } from '@/custom/shared/useChartBox'

const authStore = useAuthStore()
const router = useRouter()
const isAdmin = computed(() => authStore.isAdmin)

const loading = ref(false)
const nowMs = ref(Date.now())
const fluidMode = ref<'5h' | '7d'>('5h')
const spectrumHorizon = ref<'6h' | '7d'>('6h')
const hoveredFluidIdx = ref<number | null>(null)
const hoveredSpecIdx = ref<number | null>(null)
const hoveredConcIdx = ref<number | null>(null)

const accounts = ref<AccountListItem[]>([])
const usageByAccountId = ref<Record<string, AccountUsageInfo>>({})
const proxies = ref<Proxy[]>([])
const hourlyTrend = ref<TrendDataPoint[]>([])
const opsThroughput = ref<OpsThroughputTrendPoint[]>([])
const opsConcurrency = ref<OpsConcurrencyStatsResponse | null>(null)
const avgDurationMs = ref<number>(11210)
const ringTicks = ref<PoolTelemetryTick[]>(loadPoolTelemetryTicks())

const {
  containerRef: fluidBoxRef,
  width: fluidBoxW,
  height: fluidBoxH,
} = useChartBox(760, 210, 175)

const {
  containerRef: specBoxRef,
  width: specBoxW,
  height: specBoxH,
} = useChartBox(520, 155, 138)

const {
  containerRef: concBoxRef,
  width: concBoxW,
  height: concBoxH,
} = useChartBox(520, 155, 138)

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
    burnMultiplier: 1,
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
    burnMultiplier: 1,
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
    .slice(0, 4),
)

const activeSpecBucket = computed(() => {
  const list = spectrumBuckets.value
  if (hoveredSpecIdx.value !== null && list[hoveredSpecIdx.value]) {
    return list[hoveredSpecIdx.value]
  }
  return topResetWaves.value[0] ?? list[list.length - 1] ?? null
})

const queuing = computed(() =>
  buildConcurrencyQueuingSeries({
    accounts: accounts.value,
    usageMap: usageByAccountId.value,
    opsThroughput: opsThroughput.value,
    opsConcurrency: opsConcurrency.value,
    hourlyTrend: hourlyTrend.value,
    avgDurationMs: avgDurationMs.value,
    demandMultiplier: 1,
    nowMs: nowMs.value,
  }),
)

const activeConcPoint = computed(() => {
  const pts = queuing.value.points
  if (hoveredConcIdx.value !== null && pts[hoveredConcIdx.value]) {
    return pts[hoveredConcIdx.value]
  }
  return pts.find((p) => p.isNow) ?? pts[0] ?? null
})

const distribution = computed(() =>
  analyzePoolDistribution(accounts.value, usageByAccountId.value, proxies.value, nowMs.value),
)

const capacityState = computed(() => {
  if (fluid5h.value.netTtdMinutesP90 !== null || queuing.value.currentErlangCWaitPct >= 10) {
    return {
      tone: 'rose' as const,
      label: '余量偏紧',
      summary: '窗口剩余额度或并发余量接近阈值，建议补充在线账号',
    }
  }
  if (headroom.value.errorAccounts > 0 || queuing.value.currentErlangCWaitPct >= 3) {
    return {
      tone: 'amber' as const,
      label: '关注凭证状态',
      summary: `当前有 ${headroom.value.errorAccounts} 个账号凭证异常，整体额度与并发余量平稳`,
    }
  }
  return {
    tone: 'emerald' as const,
    label: '容量充裕',
    summary: '窗口剩余额度、定时重置恢复与并发通道余量均处于健康区间',
  }
})

// ==================== 响应式 SVG 几何坐标映射 ====================

const fluidGeom = computed(() => {
  const pts = activeFluid.value.points
  const W = Math.max(360, fluidBoxW.value)
  const H = Math.max(175, fluidBoxH.value)
  const left = 50
  const right = W - 14
  const top = 16
  const bottom = H - 26
  const w = Math.max(100, right - left)
  const h = Math.max(80, bottom - top)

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
    .map(
      ({ p, idx }, i) =>
        `${i === 0 ? 'M' : 'L'} ${xOf(idx).toFixed(1)} ${yOf(p.actualUsd!).toFixed(1)}`,
    )
    .join(' ')
  const lastPastIdx = pastNodes[pastNodes.length - 1]?.idx ?? 0
  const pastAreaPath = pastLinePath
    ? `${pastLinePath} L ${xOf(lastPastIdx).toFixed(1)} ${bottom} L ${xOf(0).toFixed(1)} ${bottom} Z`
    : ''

  const futureNodes = pts
    .map((p, idx) => ({ p, idx }))
    .filter(({ p }) => p.p50Usd !== null)
  const p50LinePath = futureNodes
    .map(
      ({ p, idx }, i) =>
        `${i === 0 ? 'M' : 'L'} ${xOf(idx).toFixed(1)} ${yOf(p.p50Usd!).toFixed(1)}`,
    )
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
    left,
    right,
    top,
    bottom,
    yTicks,
    floorY: yOf(activeFluid.value.safetyFloorUsd),
    pastLinePath,
    pastAreaPath,
    p50LinePath,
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
  const W = Math.max(300, specBoxW.value)
  const H = Math.max(138, specBoxH.value)
  const left = 40
  const right = W - 56
  const top = 16
  const bottom = H - 24
  const w = Math.max(80, right - left)
  const h = Math.max(60, bottom - top)

  const maxBar = Math.max(
    18,
    Math.ceil(Math.max(...list.map((b) => b.totalUnlockUsd), 18) / 10) * 10,
  )
  const maxCum = Math.max(
    maxBar,
    Math.ceil(Math.max(list[list.length - 1]?.cumulativeUsd ?? 18, 18) / 10) * 10,
  )
  const slotW = w / Math.max(1, list.length)
  const barW = Math.max(6, Math.min(20, slotW * 0.58))

  const bars = list.map((b) => {
    const slotX = left + b.index * slotW
    const cx = slotX + slotW * 0.5
    const hCool = (b.cooldownUnlockUsd / maxBar) * h
    const hRef = (b.activeRefreshUsd / maxBar) * h
    const yCooldown = bottom - hCool
    const yRefresh = yCooldown - hRef
    return {
      index: b.index,
      slotX,
      slotW,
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

  return { left, right, top, bottom, maxBar, maxCum, bars, cumStepPath, xLabels }
})

const concGeom = computed(() => {
  const pts = queuing.value.points
  const W = Math.max(300, concBoxW.value)
  const H = Math.max(138, concBoxH.value)
  const left = 42
  const right = W - 14
  const top = 16
  const bottom = H - 24
  const w = Math.max(80, right - left)
  const h = Math.max(60, bottom - top)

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
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${ySlot(p.p95BurstInFlight).toFixed(1)}`,
    )
    .join(' ')
  const burstAreaPath =
    pts.length > 1
      ? `${burstLinePath} L ${xOf(pts.length - 1).toFixed(1)} ${bottom} L ${xOf(0).toFixed(1)} ${bottom} Z`
      : ''

  const nowIdx = pts.findIndex((p) => p.isNow)
  const nowX = xOf(nowIdx >= 0 ? nowIdx : 0)

  const stepW = w / Math.max(1, pts.length - 1)
  const hitZones = pts.map((_, idx) => ({
    idx,
    hitX: xOf(idx) - stepW / 2,
    hitW: stepW,
  }))
  const activeNode =
    hoveredConcIdx.value !== null && pts[hoveredConcIdx.value]
      ? {
          x: xOf(hoveredConcIdx.value),
          yCeil: ySlot(pts[hoveredConcIdx.value].effectiveCeiling),
          yMean: ySlot(pts[hoveredConcIdx.value].meanInFlight),
        }
      : null

  const xLabels = [0, Math.max(0, nowIdx), pts.length - 1]
    .filter((v, i, a) => a.indexOf(v) === i)
    .map((idx) => ({
      idx,
      x: xOf(idx),
      label: pts[idx]?.label ?? '',
    }))

  return {
    left,
    right,
    top,
    bottom,
    maxSlots,
    ceilingStepPath,
    meanLinePath,
    burstLinePath,
    burstAreaPath,
    nowX,
    hitZones,
    activeNode,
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

function formatLocalDate(ms: number): string {
  const d = new Date(ms)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

async function loadAllTelemetry() {
  if (!authStore.isAdmin) return
  loading.value = true
  nowMs.value = Date.now()
  try {
    const startDate = formatLocalDate(nowMs.value - 24 * 3_600_000)
    const endDate = formatLocalDate(nowMs.value)

    const [accRes, pxRes, dashRes, opsSnapRes, concRes] = await Promise.allSettled([
      adminAPI.accounts.list(1, 200),
      typeof adminAPI.proxies?.getAll === 'function'
        ? adminAPI.proxies.getAll()
        : Promise.resolve([]),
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
          // 保持当前快照
        }
      }
    }

    if (pxRes.status === 'fulfilled' && Array.isArray(pxRes.value)) {
      proxies.value = pxRes.value
    }

    if (dashRes.status === 'fulfilled' && dashRes.value) {
      hourlyTrend.value = dashRes.value.trend ?? []
      const st = dashRes.value.stats
      if (st && st.average_duration_ms > 0) {
        avgDurationMs.value = st.average_duration_ms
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
.inv-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.24rem 0.65rem;
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 550;
  background: var(--inv-surface-subtle);
  border: 1px solid var(--inv-border);
  color: var(--inv-ink-secondary);
}

.inv-mini-readout {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem 0.9rem;
  padding: 0.34rem 0.65rem;
  margin-bottom: 0.38rem;
  border-radius: 8px;
  background: var(--inv-surface-subtle);
  color: var(--inv-muted);
  font-size: 0.725rem;
  font-variant-numeric: tabular-nums;
}

.inv-wave-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
  margin-top: auto;
  padding-top: 0.5rem;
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
</style>
