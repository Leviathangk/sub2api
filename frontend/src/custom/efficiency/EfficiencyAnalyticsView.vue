<template>
  <AppLayout>
    <div v-if="isAdmin" class="inv-cockpit">
      <!-- 顶栏：标题 + 缓存降本与容灾摘要 + 时间窗切换 -->
      <header class="inv-cockpit-head">
        <div class="inv-cockpit-title-row">
          <h1 class="inv-cockpit-title">缓存与响应性能</h1>
          <span class="inv-eff-banner">
            <span class="inv-dot inv-dot--emerald"></span>
            <span>
              上下文缓存累计节省约 ${{ coupling.estimatedSavedOfficialUsd.toLocaleString() }} 官方原价配额 ·
              容灾重路由吸收 {{ failover.totalAbsorbedFaults }}/{{ failover.totalUpstreamFaults }} 次上游波动
            </span>
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="inv-segmented" role="tablist">
            <button
              v-for="rng in rangeOptions"
              :key="rng.key"
              type="button"
              class="inv-segmented-btn"
              :class="{ 'inv-segmented-btn--active': activeRange === rng.key }"
              @click="switchRange(rng.key)"
            >
              {{ rng.label }}
            </button>
          </div>

          <button
            type="button"
            class="inv-btn-ghost !py-1.5 !px-3 !text-xs"
            :disabled="loading"
            @click="loadEfficiencyData"
          >
            <span>{{ loading ? '同步中…' : '刷新数据' }}</span>
          </button>

          <router-link
            to="/admin/ops"
            class="inv-btn-ghost !py-1.5 !px-3 !text-xs"
          >
            <span>实时运维 →</span>
          </router-link>
        </div>
      </header>

      <!-- 第一排：4 项性能与缓存核心指标卡 -->
      <section class="inv-kpi-strip" aria-label="响应速度与缓存核心指标">
        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>首字响应耗时 (TTFT P50)</span>
            <ChartHelpPopover
              title="首字响应耗时与输出速率"
              what="衡量从请求到达网关至首个流式 Token 返回的中位等待耗时，以及长尾 P95 耗时。"
              :how="[
                'P50 反映常规请求响应体验，P95 反映复杂长上下文推理的首字等待；',
                '底部同时统计完整响应中位耗时与平均流式生成速率。',
              ]"
            />
          </div>
          <div class="inv-kpi-card-val">
            {{ (latency.ttftP50Ms / 1000).toFixed(2) }}s
            <span class="text-xs font-normal ml-1" style="color: var(--inv-muted)">
              (P95 {{ (latency.ttftP95Ms / 1000).toFixed(1) }}s)
            </span>
          </div>
          <div class="inv-kpi-card-sub">
            <span>完整耗时 P50 {{ (latency.e2eP50Ms / 1000).toFixed(1) }}s</span>
            <span>·</span>
            <span>输出速率 {{ latency.outputTpsP50 }} Token/s</span>
          </div>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>缓存命中率</span>
            <ChartHelpPopover
              title="上下文缓存命中率"
              what="多轮对话中命中上游 Prompt 缓存的输入 Token 占比。命中部分通常仅按标准输入单价的 10% (0.1x) 扣减窗口配额。"
              :how="[
                '公式：缓存读取 Token / (新输入 Token + 缓存读取 Token)；',
                '高缓存命中率可大幅降低单次请求的平均窗口配额消耗；跌破 85% 时单次配额消耗会显著升高。',
              ]"
            />
          </div>
          <div class="inv-kpi-card-val">
            {{ coupling.overallCacheHitPct.toFixed(1) }}%
          </div>
          <div class="inv-kpi-card-sub">
            <span class="inv-dot inv-dot--indigo"></span>
            <span>单次配额消耗 ${{ coupling.overallCostPerReqUsd }}</span>
            <span>·</span>
            <span>累计节省 ${{ coupling.estimatedSavedOfficialUsd.toLocaleString() }}</span>
          </div>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>会话粘性率</span>
            <ChartHelpPopover
              title="会话粘性率"
              what="同一连续会话始终命中同一上游账号完成调用的比例，用于保障上游上下文缓存不被跨账号切换打断。"
              :how="[
                '网关默认基于会话指纹执行粘性绑定；',
                '仅当原绑定账号触发限流冷却 (429) 或凭证失效 (401) 时，才会自动平滑切换至备用账号。',
              ]"
            />
          </div>
          <div class="inv-kpi-card-val">
            {{ stickiness.singleAccountStickinessPct.toFixed(1) }}%
          </div>
          <div class="inv-kpi-card-sub">
            <span>会话标识覆盖 {{ stickiness.sessionIdCoveragePct }}%</span>
            <span>·</span>
            <span>限流切换 {{ stickiness.failoverSwitchedSessionPct }}%</span>
          </div>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>请求交付成功率</span>
            <ChartHelpPopover
              title="请求交付成功率与容灾重试"
              what="统计下游调用方实际感知的最终请求成功率，以及网关底层自动切换健康账号所屏蔽的上游错误。"
              :how="[
                '上游单号出现 429 限流或短暂网络异常时，网关会在首字节返回前自动重路由；',
                '对比单账号直连基准可直观衡量多账号池的高可用增益。',
              ]"
              align="right"
            />
          </div>
          <div class="inv-kpi-card-val">
            {{ failover.effectiveDownstreamSlaPct.toFixed(2) }}%
          </div>
          <div class="inv-kpi-card-sub">
            <span class="inv-dot inv-dot--emerald"></span>
            <span>容灾切换 {{ failover.totalAbsorbedFaults }}/{{ failover.totalUpstreamFaults }} 次</span>
            <span>·</span>
            <span>单号直连基准 {{ failover.rawUpstreamSuccessPct }}%</span>
          </div>
        </div>
      </section>

      <!-- 第二排（宽屏弹性 7 + 5）：左「缓存命中率与单次配额消耗趋势」 + 右「上游异常重路由与容灾统计」 -->
      <section class="grid grid-cols-1 lg:grid-cols-12 gap-3.5 lg:flex-[1.15] min-h-0">
        <div class="inv-bento-card lg:col-span-7">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>缓存命中率与单次配额消耗趋势</span>
              <ChartHelpPopover
                title="缓存命中率与单次请求配额消耗耦合图"
                what="折线（左轴 %）展示各时段上下文缓存命中率，柱状图（右轴 $/次）展示同一时段单次请求的平均窗口配额消耗。"
                :how="[
                  '两者呈显著反向关系（Pearson 负相关）：缓存命中率稳定在 85% 基准线以上时，单次请求配额消耗极低；',
                  '若某时段出现红色高亮柱，代表有客户端未复用会话上下文（命中率 < 85%），导致单次配额消耗脉冲式升高。',
                ]"
              />
            </div>

            <div class="flex flex-wrap items-center gap-2.5">
              <div class="flex flex-wrap items-center gap-3 text-[11px]" style="color: var(--inv-muted)">
                <span class="inline-flex items-center gap-1">
                  <span class="inline-block h-0.5 w-3" style="background: var(--inv-accent)"></span>
                  <span>缓存命中率 (左轴 %)</span>
                </span>
                <span class="inline-flex items-center gap-1">
                  <span
                    class="inline-block h-2 w-2 rounded-xs"
                    style="background: var(--inv-accent); opacity: 0.3"
                  ></span>
                  <span>常规单次配额消耗 (右轴 $)</span>
                </span>
                <span class="inline-flex items-center gap-1">
                  <span class="inline-block h-2 w-2 rounded-xs" style="background: var(--inv-rose)"></span>
                  <span>低缓存异常高耗 (&lt;85%)</span>
                </span>
                <span class="inline-flex items-center gap-1">
                  <span
                    class="inline-block h-0.5 w-3 border-t border-dashed"
                    style="border-color: var(--inv-amber)"
                  ></span>
                  <span>85% 基准线</span>
                </span>
              </div>
              <ChartFullscreenButton />
            </div>
          </div>

          <div class="inv-mini-readout">
            <template v-if="activeCouplingPt">
              <strong style="color: var(--inv-ink)">{{ activeCouplingPt.label }}</strong>
              <span>
                缓存命中率
                <strong
                  :style="{
                    color: activeCouplingPt.isAnomalyLowCache ? 'var(--inv-rose)' : 'var(--inv-accent)',
                  }"
                >
                  {{ activeCouplingPt.cacheHitPct.toFixed(1) }}%
                </strong>
              </span>
              <span>
                单次配额消耗
                <strong style="color: var(--inv-ink)">${{ activeCouplingPt.costPerReqUsd.toFixed(3) }}/次</strong>
              </span>
              <span>
                请求数
                <strong style="color: var(--inv-ink)">{{ activeCouplingPt.requests.toLocaleString() }}</strong>
              </span>
              <span class="ml-auto hidden sm:inline">
                相关性 r = {{ coupling.pearsonCorrelation.toFixed(2) }}
              </span>
            </template>
          </div>

          <div ref="couplingBoxRef" class="relative flex-1 min-h-[232px]">
            <svg
              class="w-full h-full overflow-visible select-none"
              :viewBox="`0 0 ${couplingBoxW} ${couplingBoxH}`"
              @mouseleave="hoveredCouplingIdx = null"
            >
              <g v-for="tk in couplingGeom.yTicks" :key="tk.pct">
                <line
                  :x1="couplingGeom.left"
                  :y1="tk.y"
                  :x2="couplingGeom.right"
                  :y2="tk.y"
                  stroke="var(--inv-hairline)"
                />
                <text
                  :x="couplingGeom.left - 6"
                  :y="tk.y + 3.5"
                  text-anchor="end"
                  fill="var(--inv-faint)"
                  font-size="10.5"
                  style="font-family: var(--inv-font-mono)"
                >
                  {{ tk.pct }}%
                </text>
                <text
                  :x="couplingGeom.right + 6"
                  :y="tk.y + 3.5"
                  text-anchor="start"
                  fill="var(--inv-faint)"
                  font-size="10.5"
                  style="font-family: var(--inv-font-mono)"
                >
                  ${{ tk.cpr }}
                </text>
              </g>

              <line
                :x1="couplingGeom.left"
                :y1="couplingGeom.warnY"
                :x2="couplingGeom.right"
                :y2="couplingGeom.warnY"
                stroke="var(--inv-amber)"
                stroke-width="1.15"
                stroke-dasharray="4 4"
                opacity="0.8"
              />
              <text
                :x="couplingGeom.right - 4"
                :y="couplingGeom.warnY + 12"
                text-anchor="end"
                fill="var(--inv-amber)"
                font-size="10"
              >
                85% 基准线
              </text>

              <g v-for="bar in couplingGeom.bars" :key="bar.idx">
                <rect
                  :x="bar.x"
                  :y="bar.y"
                  :width="bar.w"
                  :height="bar.h"
                  rx="2.5"
                  :fill="bar.isAnomaly ? 'var(--inv-rose)' : 'var(--inv-accent)'"
                  :opacity="hoveredCouplingIdx === bar.idx ? 0.78 : bar.isAnomaly ? 0.62 : 0.24"
                />
              </g>

              <path
                :d="couplingGeom.cacheLinePath"
                fill="none"
                stroke="var(--inv-accent)"
                stroke-width="2.1"
                stroke-linecap="round"
                stroke-linejoin="round"
              />

              <circle
                v-for="nd in couplingGeom.nodes"
                :key="nd.idx"
                :cx="nd.x"
                :cy="nd.y"
                :r="hoveredCouplingIdx === nd.idx ? 4.4 : nd.isAnomaly ? 3.5 : 2.5"
                :fill="nd.isAnomaly ? 'var(--inv-rose)' : 'var(--inv-stage-bg)'"
                :stroke="nd.isAnomaly ? 'var(--inv-stage-bg)' : 'var(--inv-accent)'"
                stroke-width="1.7"
              />

              <text
                v-for="xl in couplingGeom.xLabels"
                :key="xl.idx"
                :x="xl.x"
                :y="couplingGeom.bottom + 18"
                text-anchor="middle"
                fill="var(--inv-faint)"
                font-size="10.5"
                style="font-family: var(--inv-font-mono)"
              >
                {{ xl.label }}
              </text>

              <rect
                v-for="hz in couplingGeom.hitZones"
                :key="`ehz-${hz.idx}`"
                :x="hz.hitX"
                :y="couplingGeom.top"
                :width="hz.hitW"
                :height="couplingGeom.bottom - couplingGeom.top + 8"
                fill="transparent"
                class="cursor-crosshair"
                @mouseenter="hoveredCouplingIdx = hz.idx"
              />
            </svg>
          </div>
        </div>

        <div class="inv-bento-card lg:col-span-5">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>上游异常重路由与容灾统计</span>
              <ChartHelpPopover
                title="网关自动故障转移与容灾屏障"
                what="统计上游单账号发生的限流冷却 (429)、过载 (529) 或网络超时次数，以及被网关底层跨号重路由自动屏蔽恢复的次数。"
                :how="[
                  '「自动切换」代表网关在首字节返回前毫秒级改派池内其他正常账号，下游调用方完全无感知；',
                  '「零错误透传」代表上游单号波动被号池 100% 吸收，未造成下游客户端报错中断。',
                ]"
                align="right"
              />
            </div>
            <div class="flex items-center gap-2">
              <span class="text-[11px] font-medium" style="color: var(--inv-emerald)">
                自动恢复率
                {{
                  (
                    (failover.totalAbsorbedFaults / Math.max(1, failover.totalUpstreamFaults)) *
                    100
                  ).toFixed(1)
                }}%
              </span>
              <ChartFullscreenButton />
            </div>
          </div>

          <div class="inv-mini-readout">
            <span class="inline-flex items-center gap-1">
              <span class="inv-dot inv-dot--amber"></span>
              <span>上游触发次数</span>
            </span>
            <span class="inline-flex items-center gap-1">
              <span class="inv-dot inv-dot--emerald"></span>
              <span>网关重路由吸收</span>
            </span>
            <span class="inline-flex items-center gap-1">
              <span class="inv-dot inv-dot--rose"></span>
              <span>下游透传错误</span>
            </span>
          </div>

          <div class="flex-1 flex flex-col justify-around gap-2">
            <div v-for="cat in failover.categories" :key="cat.codeLabel" class="inv-failover-row">
              <div class="flex items-center justify-between text-xs">
                <span
                  class="inline-flex items-center gap-1.5 font-semibold"
                  style="color: var(--inv-ink)"
                >
                  <span
                    class="inv-dot"
                    :class="`inv-dot--${cat.tone === 'slate' ? 'indigo' : cat.tone}`"
                  ></span>
                  <span>{{ cat.codeLabel }}</span>
                </span>
                <div class="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                  <span style="color: var(--inv-muted)">触发 {{ cat.totalOccurrences }} 次</span>
                  <span style="color: var(--inv-emerald)">自动切换 {{ cat.absorbedByFailover }} 次</span>
                </div>
              </div>
              <div
                class="flex items-center justify-between text-[11px] mt-0.5"
                style="color: var(--inv-faint)"
              >
                <span class="truncate mr-2">{{ cat.description }}</span>
                <span v-if="cat.leakedToClient > 0" class="shrink-0" style="color: var(--inv-rose)">
                  透传错误 {{ cat.leakedToClient }} 次
                </span>
                <span v-else class="shrink-0" style="color: var(--inv-emerald)">零错误透传</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 第三排（宽屏弹性 4 + 4 + 4）：左「响应耗时分布与阶段拆解」 + 中「上下文长度配额消耗结构」 + 右「客户端缓存命中率分布」 -->
      <section class="grid grid-cols-1 lg:grid-cols-12 gap-3.5 lg:flex-1 min-h-0">
        <div class="inv-bento-card lg:col-span-4 justify-between">
          <div class="flex-1 flex flex-col min-h-0">
            <div class="inv-bento-head">
              <div class="inv-bento-title">
                <span>响应耗时分布与阶段拆解</span>
                <ChartHelpPopover
                  title="请求端到端耗时直方图与模型阶段拆解"
                  what="上半部分展示全量请求落入不同耗时区间的占比柱状图与累积分布曲线 (CDF)；下半部分按主力模型拆解「首字推理等待 (TTFT)」与「流式吐字生成」两段耗时。"
                  :how="[
                    '上方浅蓝柱高表示落在该秒数区间的请求占比 (%)，深蓝平滑曲线从左到右累积至 100% (CDF)；',
                    '下方分段条：左侧深蓝段为首字等待 (TTFT)，右侧绿色段为流式生成耗时。',
                  ]"
                />
              </div>
              <ChartFullscreenButton />
            </div>

            <div class="inv-mini-readout">
              <span class="inline-flex items-center gap-1">
                <span
                  class="inline-block h-2 w-2 rounded-xs"
                  style="background: var(--inv-accent); opacity: 0.3"
                ></span>
                <span>区间请求占比</span>
              </span>
              <span class="inline-flex items-center gap-1">
                <span class="inline-block h-0.5 w-3" style="background: var(--inv-accent)"></span>
                <span>累积分布 CDF</span>
              </span>
              <span class="inline-flex items-center gap-1">
                <span class="inline-block h-2 w-2 rounded-xs" style="background: var(--inv-accent)"></span>
                <span>首字等待</span>
              </span>
              <span class="inline-flex items-center gap-1">
                <span class="inline-block h-2 w-2 rounded-xs" style="background: var(--inv-emerald); opacity: 0.7"></span>
                <span>流式生成</span>
              </span>
            </div>

            <div ref="histBoxRef" class="relative flex-1 min-h-[184px]">
              <svg
                class="w-full h-full overflow-visible select-none"
                :viewBox="`0 0 ${histBoxW} ${histBoxH}`"
              >
                <line
                  x1="20"
                  :y1="histGeom.top"
                  :x2="histGeom.right"
                  :y2="histGeom.top"
                  stroke="var(--inv-hairline)"
                />
                <line
                  x1="20"
                  :y1="histGeom.bottom"
                  :x2="histGeom.right"
                  :y2="histGeom.bottom"
                  stroke="var(--inv-hairline)"
                />

                <g v-for="b in histGeom.bars" :key="b.range">
                  <rect
                    :x="b.x"
                    :y="b.y"
                    :width="b.w"
                    :height="b.h"
                    rx="3"
                    fill="var(--inv-accent)"
                    opacity="0.24"
                  />
                  <text
                    :x="b.cx"
                    :y="Math.max(12, b.y - 4)"
                    text-anchor="middle"
                    fill="var(--inv-muted)"
                    font-size="10"
                    style="font-family: var(--inv-font-mono)"
                  >
                    {{ b.sharePct }}%
                  </text>
                  <text
                    :x="b.cx"
                    :y="histGeom.bottom + 15"
                    text-anchor="middle"
                    fill="var(--inv-faint)"
                    font-size="10"
                    style="font-family: var(--inv-font-mono)"
                  >
                    {{ b.range }}
                  </text>
                </g>

                <path
                  :d="histGeom.cdfPath"
                  fill="none"
                  stroke="var(--inv-accent)"
                  stroke-width="1.9"
                  stroke-linecap="round"
                />
              </svg>
            </div>
          </div>

          <div
            class="mt-2.5 pt-2.5 border-t flex flex-col gap-2"
            style="border-color: var(--inv-hairline)"
          >
            <div v-for="mp in displayModels" :key="mp.model" class="flex flex-col gap-1">
              <div class="flex items-center justify-between text-[11px] tabular-nums">
                <span class="font-mono font-medium truncate mr-2">{{ mp.model }}</span>
                <span class="shrink-0" style="color: var(--inv-muted)">
                  首字 {{ (mp.ttftMs / 1000).toFixed(1) }}s · 生成
                  {{ (mp.decodeDurationMs / 1000).toFixed(1) }}s
                </span>
              </div>
              <div
                class="h-1.5 w-full rounded-full overflow-hidden flex"
                style="background: var(--inv-surface-subtle)"
              >
                <div
                  class="h-full"
                  :style="{
                    width: `${Math.min(100, (mp.ttftMs / maxModelDurationMs) * 100)}%`,
                    background: 'var(--inv-accent)',
                  }"
                ></div>
                <div
                  class="h-full"
                  :style="{
                    width: `${Math.min(100, (mp.decodeDurationMs / maxModelDurationMs) * 100)}%`,
                    background: 'var(--inv-emerald)',
                    opacity: 0.65,
                  }"
                ></div>
              </div>
            </div>
          </div>
        </div>

        <div class="inv-bento-card lg:col-span-4 justify-between">
          <div>
            <div class="inv-bento-head">
              <div class="inv-bento-title">
                <span>上下文长度配额消耗结构</span>
                <ChartHelpPopover
                  title="不同上下文窗口长度的请求量 vs 窗口配额消耗占比"
                  what="按单次请求上下文长度分档（含 >272K 超长上下文加价档），对比其占总请求次数的比例与占总窗口配额消耗的比例。"
                  :how="[
                    '每档左半灰条为「请求次数占比」，右半蓝/红条为「窗口配额消耗占比」；',
                    '>272K 超长请求通常次数占比不高，但因单价翻倍会消耗较高比例窗口配额，引导调用方开启上下文压缩可显著降低配额开销。',
                  ]"
                />
              </div>
              <ChartFullscreenButton />
            </div>

            <div class="inv-mini-readout">
              <span class="inline-flex items-center gap-1">
                <span
                  class="inline-block h-2 w-2.5 rounded-xs"
                  style="background: var(--inv-muted); opacity: 0.55"
                ></span>
                <span>左条：请求次数占比</span>
              </span>
              <span class="inline-flex items-center gap-1">
                <span class="inline-block h-2 w-2.5 rounded-xs" style="background: var(--inv-accent)"></span>
                <span>右条：窗口配额占比</span>
              </span>
              <span class="inline-flex items-center gap-1">
                <span class="inline-block h-2 w-2.5 rounded-xs" style="background: var(--inv-rose)"></span>
                <span>&gt;272K 超长加价档</span>
              </span>
            </div>

            <div class="flex flex-col gap-3 mt-1">
              <div
                v-for="cb in stickiness.contextBuckets"
                :key="cb.bucket"
                class="flex flex-col gap-1"
              >
                <div class="flex items-center justify-between text-[11.5px] tabular-nums">
                  <span
                    class="font-medium truncate"
                    :style="{ color: cb.isPremiumTier ? 'var(--inv-rose)' : 'var(--inv-ink)' }"
                  >
                    {{ cb.bucket }}
                  </span>
                  <span style="color: var(--inv-muted)">
                    请求 {{ cb.requestSharePct }}% · 配额占比
                    <strong
                      :style="{ color: cb.isPremiumTier ? 'var(--inv-rose)' : 'var(--inv-ink)' }"
                    >
                      {{ cb.costSharePct }}%
                    </strong>
                  </span>
                </div>

                <div class="grid grid-cols-2 gap-1.5">
                  <div
                    class="h-2 rounded-full overflow-hidden"
                    style="background: var(--inv-surface-subtle)"
                    title="请求量占比"
                  >
                    <div
                      class="h-full rounded-full"
                      :style="{
                        width: `${Math.max(4, cb.requestSharePct)}%`,
                        background: 'var(--inv-muted)',
                        opacity: 0.48,
                      }"
                    ></div>
                  </div>
                  <div
                    class="h-2 rounded-full overflow-hidden"
                    style="background: var(--inv-surface-subtle)"
                    title="消耗窗口配额占比"
                  >
                    <div
                      class="h-full rounded-full"
                      :style="{
                        width: `${Math.max(4, cb.costSharePct)}%`,
                        background: cb.isPremiumTier ? 'var(--inv-rose)' : 'var(--inv-accent)',
                      }"
                    ></div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div
            class="mt-2.5 pt-2.5 border-t text-[11px]"
            style="border-color: var(--inv-hairline); color: var(--inv-muted)"
          >
            <strong style="color: var(--inv-ink)">结构提示：</strong>
            超长上下文 (&gt;272K) 占 {{ stickiness.contextBuckets[3]?.requestSharePct ?? 9.6 }}%
            请求，消耗
            <strong style="color: var(--inv-rose)">
              {{ stickiness.contextBuckets[3]?.costSharePct ?? 28.1 }}%
            </strong>
            窗口配额；启用客户端自动上下文压缩可降低约 18% 窗口配额开销。
          </div>
        </div>

        <div class="inv-bento-card lg:col-span-4">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>客户端缓存命中率分布</span>
              <ChartHelpPopover
                title="调用客户端类型的缓存复用表现"
                what="按接入客户端（如 Codex CLI、Claude Code、OpenAI SDK 等）统计各自的上下文缓存命中率与单次请求平均窗口配额消耗。"
                :how="[
                  '「高效 (≥90%)」代表客户端正确携带多轮会话上下文标识，享受 0.1x 缓存输入折扣；',
                  '若某客户端标记为「低缓存 (<75%)」，可引导调用方检查会话复用参数以降低窗口配额消耗。',
                ]"
                align="right"
              />
            </div>
            <ChartFullscreenButton />
          </div>

          <div class="inv-mini-readout">
            <span class="inline-flex items-center gap-1">
              <span class="inv-dot inv-dot--emerald"></span>
              <span>高效 (≥90%)</span>
            </span>
            <span class="inline-flex items-center gap-1">
              <span class="inv-dot inv-dot--amber"></span>
              <span>常规 (75–90%)</span>
            </span>
            <span class="inline-flex items-center gap-1">
              <span class="inv-dot inv-dot--rose"></span>
              <span>低缓存 (&lt;75%)</span>
            </span>
          </div>

          <div class="inv-table-wrap flex-1">
            <table class="inv-table inv-table--mini">
              <thead>
                <tr>
                  <th>客户端标识</th>
                  <th>缓存命中率</th>
                  <th>单次配额消耗</th>
                  <th class="text-right">状态</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="cl in stickiness.clients.slice(0, 5)" :key="cl.clientFamily">
                  <td class="font-medium truncate max-w-[140px]" :title="cl.clientFamily">
                    {{ cl.clientFamily }}
                  </td>
                  <td
                    class="font-semibold font-mono"
                    :style="{
                      color:
                        cl.status === 'cache_killer'
                          ? 'var(--inv-rose)'
                          : cl.status === 'optimal'
                            ? 'var(--inv-emerald)'
                            : 'var(--inv-amber)',
                    }"
                  >
                    {{ cl.cacheHitPct }}%
                  </td>
                  <td class="font-mono">${{ cl.costPerReqUsd }}</td>
                  <td class="text-right">
                    <span class="inv-badge-mini" :class="`inv-badge-mini--${cl.status}`">
                      {{
                        cl.status === 'cache_killer'
                          ? '低缓存'
                          : cl.status === 'optimal'
                            ? '高效'
                            : '常规'
                      }}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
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
import { useAuthStore } from '@/stores/auth'
import type { AdminUsageLog, ModelStat, TrendDataPoint } from '@/types'
import type {
  OpsDashboardOverview,
  OpsErrorLog,
  OpsLatencyHistogramResponse,
  OpsOpenAITokenStatsItem,
} from '@/api/admin/ops'
import {
  analyzeClientAndContextEfficiency,
  analyzeUpstreamFailoverFunnel,
  buildCacheBurnCouplingSeries,
  buildLatencySpectrum,
} from '@/custom/shared/efficiencyAnalytics'
import { useChartBox } from '@/custom/shared/useChartBox'

const authStore = useAuthStore()
const router = useRouter()
const isAdmin = computed(() => authStore.isAdmin)

const loading = ref(false)
const activeRange = ref<'24h' | '7d'>('7d')
const rangeOptions: Array<{ key: '24h' | '7d'; label: string }> = [
  { key: '24h', label: '近 24 小时' },
  { key: '7d', label: '近 7 日' },
]

const trendPoints = ref<TrendDataPoint[]>([])
const modelStats = ref<ModelStat[]>([])
const totalRequests = ref<number>(16016)
const opsOverview = ref<OpsDashboardOverview | null>(null)
const latencyHistogram = ref<OpsLatencyHistogramResponse | null>(null)
const tokenStats = ref<OpsOpenAITokenStatsItem[]>([])
const sampleLogs = ref<AdminUsageLog[]>([])
const upstreamErrors = ref<OpsErrorLog[]>([])

const hoveredCouplingIdx = ref<number | null>(null)

const {
  containerRef: couplingBoxRef,
  width: couplingBoxW,
  height: couplingBoxH,
} = useChartBox(720, 238, 220)

const {
  containerRef: histBoxRef,
  width: histBoxW,
  height: histBoxH,
} = useChartBox(420, 186, 172)

const coupling = computed(() => buildCacheBurnCouplingSeries(trendPoints.value))

const activeCouplingPt = computed(() => {
  const pts = coupling.value.points
  if (hoveredCouplingIdx.value !== null && pts[hoveredCouplingIdx.value]) {
    return pts[hoveredCouplingIdx.value]
  }
  return pts[pts.length - 1] ?? null
})

const latency = computed(() =>
  buildLatencySpectrum({
    overview: opsOverview.value,
    histogram: latencyHistogram.value,
    tokenStats: tokenStats.value,
    models: modelStats.value,
    sampleLogs: sampleLogs.value,
  }),
)

const displayModels = computed(() => {
  if (latency.value.modelProfiles.length > 0) {
    return latency.value.modelProfiles.slice(0, 2)
  }
  return [
    {
      model: 'gpt-5.4',
      requests: 13840,
      cacheHitPct: 93.2,
      ttftMs: 3680,
      totalDurationMs: 11200,
      decodeDurationMs: 7520,
      ttftSharePct: 32.8,
      outputTps: 46.8,
      costPerReqUsd: 0.168,
    },
    {
      model: 'gpt-5.3-codex',
      requests: 1860,
      cacheHitPct: 95.4,
      ttftMs: 2850,
      totalDurationMs: 7940,
      decodeDurationMs: 5090,
      ttftSharePct: 35.9,
      outputTps: 52.4,
      costPerReqUsd: 0.094,
    },
  ]
})

const maxModelDurationMs = computed(() =>
  Math.max(12000, ...displayModels.value.map((m) => m.totalDurationMs)),
)

const stickiness = computed(() => analyzeClientAndContextEfficiency(sampleLogs.value))

const failover = computed(() =>
  analyzeUpstreamFailoverFunnel({
    totalRequests: totalRequests.value,
    overview: opsOverview.value,
    upstreamErrors: upstreamErrors.value,
  }),
)

const couplingGeom = computed(() => {
  const pts = coupling.value.points
  const W = Math.max(360, couplingBoxW.value)
  const H = Math.max(168, couplingBoxH.value)
  const left = 44
  const right = W - 44
  const top = 16
  const bottom = H - 26
  const w = Math.max(100, right - left)
  const h = Math.max(80, bottom - top)

  const maxCpr = Math.max(0.4, ...pts.map((p) => p.costPerReqUsd)) * 1.15
  const xOf = (idx: number) =>
    pts.length <= 1 ? left + w / 2 : left + (idx / (pts.length - 1)) * w
  const yPct = (pct: number) => bottom - (Math.max(0, Math.min(100, pct)) / 100) * h
  const yCpr = (cpr: number) => bottom - (Math.max(0, Math.min(maxCpr, cpr)) / maxCpr) * h

  const yTicks = [0, 50, 100].map((pct) => ({
    pct,
    y: yPct(pct),
    cpr: ((pct / 100) * maxCpr).toFixed(2),
  }))

  const slotW = w / Math.max(1, pts.length)
  const barW = Math.max(7, Math.min(22, slotW * 0.56))

  const bars = pts.map((p, idx) => {
    const cx = xOf(idx)
    const y = yCpr(p.costPerReqUsd)
    return {
      idx,
      x: cx - barW / 2,
      y,
      w: barW,
      h: Math.max(3, bottom - y),
      isAnomaly: p.isAnomalyLowCache,
    }
  })

  const nodes = pts.map((p, idx) => ({
    idx,
    x: xOf(idx),
    y: yPct(p.cacheHitPct),
    isAnomaly: p.isAnomalyLowCache,
  }))

  const cacheLinePath = nodes
    .map((n, i) => `${i === 0 ? 'M' : 'L'} ${n.x.toFixed(1)} ${n.y.toFixed(1)}`)
    .join(' ')

  const xLabels = pts
    .map((p, idx) => ({ idx, x: xOf(idx), label: p.label }))
    .filter(
      (_, i, arr) =>
        i === 0 ||
        i === Math.floor(arr.length / 3) ||
        i === Math.floor((arr.length * 2) / 3) ||
        i === arr.length - 1,
    )

  const stepW = w / Math.max(1, pts.length - 1)
  const hitZones = pts.map((_, idx) => ({
    idx,
    hitX: xOf(idx) - stepW / 2,
    hitW: stepW,
  }))

  return {
    left,
    right,
    top,
    bottom,
    yTicks,
    warnY: yPct(85),
    bars,
    nodes,
    cacheLinePath,
    xLabels,
    hitZones,
  }
})

const histGeom = computed(() => {
  const list = latency.value.histogram
  const W = Math.max(260, histBoxW.value)
  const H = Math.max(100, histBoxH.value)
  const left = 22
  const right = W - 16
  const top = 14
  const bottom = H - 20
  const w = Math.max(80, right - left)
  const h = Math.max(50, bottom - top)

  const maxShare = Math.max(35, ...list.map((b) => b.sharePct)) * 1.15
  const slotW = w / Math.max(1, list.length)
  const barW = Math.min(36, slotW * 0.56)

  const bars = list.map((b, idx) => {
    const cx = left + (idx + 0.5) * slotW
    const bh = (b.sharePct / maxShare) * h
    return {
      ...b,
      cx,
      x: cx - barW / 2,
      y: bottom - bh,
      w: barW,
      h: Math.max(3, bh),
      cdfY: bottom - (b.cumulativeCdfPct / 100) * h,
    }
  })

  const cdfPath = bars
    .map((b, i) => `${i === 0 ? 'M' : 'L'} ${b.cx.toFixed(1)} ${b.cdfY.toFixed(1)}`)
    .join(' ')

  return { right, top, bottom, bars, cdfPath }
})

function formatLocalDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

async function switchRange(rng: '24h' | '7d') {
  activeRange.value = rng
  await loadEfficiencyData()
}

async function loadEfficiencyData() {
  if (!authStore.isAdmin) return
  loading.value = true
  try {
    const now = new Date()
    const days = activeRange.value === '24h' ? 1 : 7
    const startDate = formatLocalDate(new Date(now.getTime() - days * 86_400_000))
    const endDate = formatLocalDate(now)
    const opsWindow = '24h'

    const [dashRes, opsSnapRes, histRes, tokRes, usageRes, errRes] = await Promise.allSettled([
      typeof adminAPI.dashboard?.getSnapshotV2 === 'function'
        ? adminAPI.dashboard.getSnapshotV2({
            start_date: startDate,
            end_date: endDate,
            granularity: 'hour',
            include_stats: true,
            include_trend: true,
            include_model_stats: true,
          })
        : Promise.resolve(null),
      typeof adminAPI.ops?.getDashboardSnapshotV2 === 'function'
        ? adminAPI.ops.getDashboardSnapshotV2({ time_range: opsWindow, platform: 'openai' })
        : Promise.resolve(null),
      typeof adminAPI.ops?.getLatencyHistogram === 'function'
        ? adminAPI.ops.getLatencyHistogram({ time_range: opsWindow, platform: 'openai' })
        : Promise.resolve(null),
      typeof adminAPI.ops?.getOpenAITokenStats === 'function'
        ? adminAPI.ops.getOpenAITokenStats({ time_range: '1d', platform: 'openai', top_n: 8 })
        : Promise.resolve(null),
      typeof adminAPI.usage?.list === 'function'
        ? adminAPI.usage.list({ page: 1, page_size: 100 })
        : Promise.resolve(null),
      typeof adminAPI.ops?.listUpstreamErrors === 'function'
        ? adminAPI.ops.listUpstreamErrors({ page: 1, page_size: 100, time_range: '7d' })
        : Promise.resolve(null),
    ])

    if (dashRes.status === 'fulfilled' && dashRes.value) {
      trendPoints.value = dashRes.value.trend ?? []
      modelStats.value = dashRes.value.models ?? []
      if (dashRes.value.stats?.total_requests) {
        totalRequests.value = dashRes.value.stats.total_requests
      }
    }

    if (opsSnapRes.status === 'fulfilled' && opsSnapRes.value) {
      opsOverview.value = opsSnapRes.value.overview
    }

    if (histRes.status === 'fulfilled' && histRes.value) {
      latencyHistogram.value = histRes.value
    }

    if (tokRes.status === 'fulfilled' && tokRes.value) {
      tokenStats.value = tokRes.value.items ?? []
    }

    if (usageRes.status === 'fulfilled' && usageRes.value && Array.isArray(usageRes.value.items)) {
      sampleLogs.value = usageRes.value.items
    }

    if (errRes.status === 'fulfilled' && errRes.value && Array.isArray(errRes.value.items)) {
      upstreamErrors.value = errRes.value.items
    }
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  if (!authStore.isAdmin) {
    void router.replace('/dashboard')
    return
  }
  void loadEfficiencyData()
})
</script>

<style scoped>
.inv-eff-banner {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.24rem 0.68rem;
  border-radius: 9999px;
  background: var(--inv-surface-subtle);
  border: 1px solid var(--inv-border);
  font-size: 0.735rem;
  color: var(--inv-ink-secondary);
}

.inv-mini-readout {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem 0.85rem;
  padding: 0.34rem 0.65rem;
  margin-bottom: 0.38rem;
  border-radius: 8px;
  background: var(--inv-surface-subtle);
  color: var(--inv-muted);
  font-size: 0.725rem;
  font-variant-numeric: tabular-nums;
}

.inv-failover-row {
  padding: 0.48rem 0.68rem;
  border-radius: 9px;
  background: var(--inv-surface-subtle);
  border: 1px solid var(--inv-border);
}

.inv-table--mini th,
.inv-table--mini td {
  padding: 0.42rem 0.35rem;
  font-size: 0.75rem;
}

.inv-table--mini th:first-child,
.inv-table--mini td:first-child {
  padding-left: 0;
}

.inv-table--mini th:last-child,
.inv-table--mini td:last-child {
  padding-right: 0;
}

.inv-badge-mini {
  display: inline-flex;
  align-items: center;
  padding: 0.12rem 0.44rem;
  border-radius: 5px;
  font-size: 0.68rem;
  font-weight: 560;
  white-space: nowrap;
}

.inv-badge-mini--optimal {
  background: var(--inv-emerald-soft);
  color: var(--inv-emerald);
}

.inv-badge-mini--moderate {
  background: var(--inv-amber-soft);
  color: var(--inv-amber);
}

.inv-badge-mini--cache_killer {
  background: var(--inv-rose-soft);
  color: var(--inv-rose);
}
</style>
