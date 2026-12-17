<template>
  <AppLayout>
    <div v-if="isAdmin" class="inv-page">
      <!-- 顶部主标题与压力情景仿真器 -->
      <header class="inv-masthead">
        <div>
          <div class="inv-eyebrow">
            <span class="inv-dot inv-dot--indigo"></span>
            <span>CAPACITY FLUID DYNAMICS &amp; AUTOSCALING · 水库动力学与排队控制论</span>
          </div>
          <h1 class="inv-title">容量与扩容预测</h1>
          <p class="inv-subtitle">
            融合单节点重置时钟、EWMA 燃尽扩散扇区与 Erlang-C 多服务台排队模型，量化净耗竭谷底并驱动自动扩容告警。
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <div class="inv-segmented" role="group" aria-label="流量负载压力情景">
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

          <button type="button" class="inv-btn-ghost" :disabled="loading" @click="loadAllTelemetry">
            <span>{{ loading ? '同步中…' : '刷新遥测' }}</span>
          </button>

          <a
            href="/admin/transparent-pool"
            class="inv-btn-ghost"
            @click.prevent="router.push('/admin/transparent-pool')"
          >
            <span>号池清单 ({{ accounts.length }}) →</span>
          </a>
        </div>
      </header>

      <!-- 4 栏核心控制论指标带 -->
      <section class="inv-kpi-band" aria-label="容量动力学与扩容核心指标">
        <div class="inv-kpi-item">
          <span class="inv-kpi-label">5H 水库实时余量 / P90 压力谷底</span>
          <div class="inv-kpi-value">
            {{ formatUsd(fluid5h.currentUsd) }}
            <span class="inv-kpi-unit">/ 谷底 ${{ fluid5h.minFutureP90Usd.toFixed(0) }}</span>
          </div>
          <div class="inv-kpi-meta">
            <span
              class="inv-dot"
              :class="
                fluid5h.netTtdMinutesP90 !== null
                  ? 'inv-dot--rose'
                  : fluid5h.rescuedByWave
                    ? 'inv-dot--indigo'
                    : 'inv-dot--emerald'
              "
            ></span>
            <span v-if="fluid5h.netTtdMinutesP90 !== null" style="color: var(--inv-rose)">
              预计 {{ fluid5h.netTtdMinutesP90 }}m 触及安全底线 ${{ fluid5h.safetyFloorUsd }}
            </span>
            <span v-else>
              全程高于安全红线 ${{ fluid5h.safetyFloorUsd }} · 燃尽 ${{ fluid5h.burn.ewmaHourlyUsd }}/h
            </span>
          </div>
        </div>

        <div class="inv-kpi-item">
          <span class="inv-kpi-label">未来 6H 确定性窗口回血脉冲</span>
          <div class="inv-kpi-value">
            +{{ formatUsd(fluid5h.totalUpcomingInflowUsd) }}
          </div>
          <div class="inv-kpi-meta">
            <span class="inv-dot inv-dot--emerald"></span>
            <span>解封恢复 +{{ fluid5h.totalUpcomingUnlockSlots }} 路并发</span>
            <span>·</span>
            <span>7D 储备 {{ formatUsd(headroom.remaining7dUsd, 0) }}</span>
          </div>
        </div>

        <div class="inv-kpi-item">
          <span class="inv-kpi-label">Little's Law 并发水位 &amp; Erlang-C</span>
          <div class="inv-kpi-value">
            {{ queuing.currentInFlight }}
            <span class="inv-kpi-unit">/ {{ queuing.effectiveCeiling }} 路</span>
          </div>
          <div class="inv-kpi-meta">
            <span>P95 突发 {{ queuing.peakBurstInFlight }} 路</span>
            <span>·</span>
            <span
              :style="{
                color:
                  queuing.currentErlangCWaitPct >= 5 ? 'var(--inv-amber)' : 'var(--inv-muted)',
              }"
            >
              排队阻塞率 {{ queuing.currentErlangCWaitPct.toFixed(1) }}%
            </span>
          </div>
        </div>

        <div class="inv-kpi-item">
          <span class="inv-kpi-label">自动扩容控制决策 (Autoscaler)</span>
          <div class="flex items-center gap-2.5 mt-1">
            <span class="inv-action-pill" :class="`inv-action-pill--${autoscale.severity}`">
              {{ autoscale.actionLabel }}
            </span>
          </div>
          <div class="inv-kpi-meta">
            <template v-if="autoscale.recommendedPlusDelta > 0">
              <span>+{{ autoscale.recommendedPlusDelta }} Plus</span>
              <span>·</span>
              <span>+{{ autoscale.recommendedProxyDelta }} 住宅 IP</span>
              <span>·</span>
              <span>边际 ¥{{ autoscale.estimatedIncrementalCny }}</span>
            </template>
            <span v-else>水库回血自平衡 · 零扩容开支</span>
          </div>
        </div>
      </section>

      <!-- 图表 1：号池剩余额度水库动力学与回血锯齿预测主曲线 -->
      <section class="inv-chart-panel" aria-label="号池剩余额度动力学与回血锯齿预测曲线">
        <div class="inv-chart-head">
          <div>
            <div class="flex items-center gap-2">
              <h2 class="inv-section-title">
                号池实时剩余额度轨迹与回血锯齿预测曲线
              </h2>
              <span class="inv-formula-tag">
                R(t+Δt) = R(t) + ΣΔQ_reset − μ·Δt ± 1.28σ√Δt
              </span>
            </div>
            <p class="text-xs mt-0.5" style="color: var(--inv-faint)">
              左侧实线为实测回溯轨迹，右侧虚线与阴影为融合单号精确重置时刻后的 P10–P90 扩散置信扇区；底部绿柱为回血脉冲事件。
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-3">
            <div class="flex items-center gap-3 text-xs" style="color: var(--inv-muted)">
              <span class="inline-flex items-center gap-1.5">
                <span class="inline-block h-0.5 w-3.5 rounded" style="background: var(--inv-accent)"></span>
                <span>实测 / P50 中位</span>
              </span>
              <span class="inline-flex items-center gap-1.5">
                <span
                  class="inline-block h-2.5 w-3.5 rounded-sm"
                  style="background: rgba(67, 56, 202, 0.16); border: 1px dashed var(--inv-accent)"
                ></span>
                <span>P10–P90 置信扇区</span>
              </span>
              <span class="inline-flex items-center gap-1.5">
                <span class="inline-block h-2.5 w-1.5 rounded-xs" style="background: var(--inv-emerald)"></span>
                <span>重置回血脉冲</span>
              </span>
              <span class="inline-flex items-center gap-1.5">
                <span class="inline-block h-0.5 w-3.5 border-t border-dashed" style="border-color: var(--inv-rose)"></span>
                <span>扩容安全底线</span>
              </span>
            </div>

            <div class="inv-segmented" role="tablist">
              <button
                type="button"
                class="inv-segmented-btn"
                :class="{ 'inv-segmented-btn--active': fluidMode === '5h' }"
                @click="fluidMode = '5h'"
              >
                5H 瞬时池 (±6h)
              </button>
              <button
                type="button"
                class="inv-segmented-btn"
                :class="{ 'inv-segmented-btn--active': fluidMode === '7d' }"
                @click="fluidMode = '7d'"
              >
                7D 储备池 (-2d/+7d)
              </button>
            </div>
          </div>
        </div>

        <!-- 悬停精密读数条 -->
        <div class="inv-readout-strip">
          <template v-if="activeFluidPoint">
            <span class="font-medium" style="color: var(--inv-ink)">
              时刻：{{ activeFluidPoint.label }}
              <span v-if="activeFluidPoint.isFuture" style="color: var(--inv-accent)">(预测)</span>
              <span v-else-if="activeFluidPoint.isNow" style="color: var(--inv-emerald)">(当前锚点)</span>
              <span v-else style="color: var(--inv-faint)">(实测)</span>
            </span>
            <span>
              余量：
              <strong style="color: var(--inv-ink)">
                {{
                  formatUsd(
                    activeFluidPoint.actualUsd ?? activeFluidPoint.p50Usd ?? 0,
                  )
                }}
              </strong>
            </span>
            <span v-if="activeFluidPoint.p90Usd !== null">
              P90 高压下界：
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
              当步回血脉冲：+{{ formatUsd(activeFluidPoint.inflowUsd) }}
              <template v-if="activeFluidPoint.unlockedSlots > 0">
                (+{{ activeFluidPoint.unlockedSlots }} 路解封)
              </template>
            </span>
            <span v-if="activeFluidPoint.burnUsd > 0">
              步长燃尽：-{{ formatUsd(activeFluidPoint.burnUsd) }}
            </span>
          </template>
        </div>

        <div class="relative w-full">
          <svg
            class="w-full h-[256px] overflow-visible select-none"
            viewBox="0 0 920 256"
            @mouseleave="hoveredFluidIdx = null"
          >
            <!-- Y 轴水平参考线与刻度 -->
            <g v-for="tick in fluidGeom.yTicks" :key="tick.val">
              <line
                x1="54"
                :y1="tick.y"
                x2="904"
                :y2="tick.y"
                stroke="var(--inv-hairline)"
                stroke-width="1"
              />
              <text
                x="46"
                :y="tick.y + 4"
                text-anchor="end"
                class="fill-[var(--inv-faint)] text-[10.5px]"
                style="font-family: var(--inv-font-mono)"
              >
                ${{ tick.val }}
              </text>
            </g>

            <!-- 扩容安全红线 R_floor -->
            <line
              x1="54"
              :y1="fluidGeom.floorY"
              x2="904"
              :y2="fluidGeom.floorY"
              stroke="var(--inv-rose)"
              stroke-width="1.3"
              stroke-dasharray="5 4"
              opacity="0.82"
            />
            <text
              x="898"
              :y="Math.max(16, fluidGeom.floorY - 5)"
              text-anchor="end"
              class="fill-[var(--inv-rose)] text-[10px] font-medium"
              style="font-family: var(--inv-font-mono)"
            >
              安全红线 ${{ activeFluid.safetyFloorUsd }}
            </text>

            <!-- 历史实测淡淡面积底衬 -->
            <path :d="fluidGeom.pastAreaPath" fill="var(--inv-accent)" opacity="0.06" />

            <!-- 预测 P10 - P90 扩散置信扇区 -->
            <path :d="fluidGeom.fanPolygonPath" fill="var(--inv-accent)" opacity="0.12" />

            <!-- P90 高压风险下界点划线 -->
            <path
              :d="fluidGeom.p90LinePath"
              fill="none"
              stroke="var(--inv-rose)"
              stroke-width="1.35"
              stroke-dasharray="2.5 3.5"
              opacity="0.78"
            />

            <!-- 历史实测主线 -->
            <path
              :d="fluidGeom.pastLinePath"
              fill="none"
              stroke="var(--inv-accent)"
              stroke-width="2.25"
              stroke-linecap="round"
              stroke-linejoin="round"
            />

            <!-- 未来 P50 中位锯齿预测线 -->
            <path
              :d="fluidGeom.p50LinePath"
              fill="none"
              stroke="var(--inv-accent)"
              stroke-width="2.1"
              stroke-dasharray="5 3.5"
              stroke-linecap="round"
              stroke-linejoin="round"
            />

            <!-- 底部窗口回血脉冲柱 -->
            <g v-for="bar in fluidGeom.inflowBars" :key="bar.idx">
              <rect
                :x="bar.x - 2.5"
                :y="bar.y"
                width="5"
                :height="bar.h"
                rx="1.5"
                fill="var(--inv-emerald)"
                opacity="0.85"
              />
            </g>

            <!-- NOW 当前时刻垂直标尺 -->
            <line
              :x1="fluidGeom.nowX"
              y1="14"
              :x2="fluidGeom.nowX"
              y2="222"
              stroke="var(--inv-ink)"
              stroke-opacity="0.26"
              stroke-width="1.2"
              stroke-dasharray="3 3"
            />
            <rect
              :x="fluidGeom.nowX - 20"
              y="3"
              width="40"
              height="15"
              rx="4"
              fill="var(--inv-ink)"
            />
            <text
              :x="fluidGeom.nowX"
              y="13.5"
              text-anchor="middle"
              fill="var(--inv-stage-bg)"
              class="text-[9.5px] font-semibold"
            >
              NOW
            </text>
            <circle
              :cx="fluidGeom.nowX"
              :cy="fluidGeom.nowY"
              r="4.2"
              fill="var(--inv-stage-bg)"
              stroke="var(--inv-accent)"
              stroke-width="2.4"
            />

            <!-- 悬停十字准星 -->
            <g v-if="fluidGeom.activeNode">
              <line
                :x1="fluidGeom.activeNode.x"
                y1="16"
                :x2="fluidGeom.activeNode.x"
                y2="222"
                stroke="var(--inv-accent)"
                stroke-width="1"
                stroke-dasharray="2 2"
              />
              <circle
                :cx="fluidGeom.activeNode.x"
                :cy="fluidGeom.activeNode.y"
                r="4.5"
                fill="var(--inv-accent)"
              />
            </g>

            <!-- X 轴时间标签 -->
            <text
              v-for="xl in fluidGeom.xLabels"
              :key="xl.idx"
              :x="xl.x"
              y="244"
              text-anchor="middle"
              class="fill-[var(--inv-faint)] text-[10.5px]"
              style="font-family: var(--inv-font-mono)"
            >
              {{ xl.label }}
            </text>

            <!-- 透明交互热区列 -->
            <rect
              v-for="node in fluidGeom.hitZones"
              :key="node.idx"
              :x="node.hitX"
              y="10"
              :width="node.hitW"
              height="220"
              fill="transparent"
              class="cursor-crosshair"
              @mouseenter="hoveredFluidIdx = node.idx"
            />
          </svg>
        </div>
      </section>

      <!-- 中部双栏：左「额度刷新脉冲曲线」 + 右「并发负载与 Erlang-C 排队拥塞曲线」 -->
      <section class="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <!-- 左图：额度刷新脉冲谱与累积回血阶梯曲线 -->
        <div class="inv-chart-panel">
          <div class="inv-chart-head">
            <div>
              <h2 class="inv-section-title">额度刷新脉冲与累积回血曲线</h2>
              <p class="text-xs mt-0.5" style="color: var(--inv-faint)">
                柱高为单时间桶释放美金（区分限流解封与常规重置），折线为右轴累积回血总额 ΣΔQ(t)。
              </p>
            </div>
            <div class="inv-segmented" role="tablist">
              <button
                type="button"
                class="inv-segmented-btn"
                :class="{ 'inv-segmented-btn--active': spectrumHorizon === '6h' }"
                @click="spectrumHorizon = '6h'"
              >
                6H 脉冲
              </button>
              <button
                type="button"
                class="inv-segmented-btn"
                :class="{ 'inv-segmented-btn--active': spectrumHorizon === '7d' }"
                @click="spectrumHorizon = '7d'"
              >
                7D 周周期
              </button>
            </div>
          </div>

          <svg class="w-full h-[212px] overflow-visible select-none" viewBox="0 0 460 212">
            <line
              v-for="gy in [28, 76, 124, 172]"
              :key="gy"
              x1="40"
              :y1="gy"
              x2="420"
              :y2="gy"
              stroke="var(--inv-hairline)"
              stroke-width="1"
            />

            <!-- 左轴刻度（单桶脉冲） -->
            <text
              x="35"
              y="32"
              text-anchor="end"
              class="fill-[var(--inv-faint)] text-[10px]"
              style="font-family: var(--inv-font-mono)"
            >
              ${{ spectrumGeom.maxBar }}
            </text>
            <text
              x="35"
              y="175"
              text-anchor="end"
              class="fill-[var(--inv-faint)] text-[10px]"
              style="font-family: var(--inv-font-mono)"
            >
              $0
            </text>

            <!-- 右轴刻度（累积阶梯回血） -->
            <text
              x="425"
              y="32"
              text-anchor="start"
              class="fill-[var(--inv-emerald)] text-[10px] font-medium"
              style="font-family: var(--inv-font-mono)"
            >
              Σ${{ spectrumGeom.maxCum }}
            </text>

            <!-- 堆叠脉冲柱：底部钴靛蓝=冷却解封，上部翠绿=活跃重置 -->
            <g v-for="b in spectrumGeom.bars" :key="b.index">
              <rect
                :x="b.x"
                :y="b.yCooldown"
                :width="b.w"
                :height="b.hCooldown"
                rx="2"
                fill="var(--inv-accent)"
              />
              <rect
                :x="b.x"
                :y="b.yRefresh"
                :width="b.w"
                :height="b.hRefresh"
                rx="2"
                fill="var(--inv-emerald)"
                opacity="0.72"
              />
            </g>

            <!-- 累积回血阶梯线 -->
            <path
              :d="spectrumGeom.cumStepPath"
              fill="none"
              stroke="var(--inv-ink)"
              stroke-width="1.85"
              stroke-opacity="0.82"
            />

            <text
              v-for="xl in spectrumGeom.xLabels"
              :key="xl.index"
              :x="xl.x"
              y="196"
              text-anchor="middle"
              class="fill-[var(--inv-faint)] text-[10px]"
              style="font-family: var(--inv-font-mono)"
            >
              {{ xl.label }}
            </text>
          </svg>

          <!-- 近期前 3 波回血脉冲摘要 -->
          <div class="inv-wave-footer">
            <div v-for="wave in topResetWaves" :key="wave.index" class="inv-wave-pill">
              <span class="font-medium tabular-nums" style="color: var(--inv-ink)">
                {{ wave.label }}
              </span>
              <span class="tabular-nums" style="color: var(--inv-emerald)">
                +${{ wave.totalUnlockUsd.toFixed(0) }}
              </span>
              <span v-if="wave.unlockSlots > 0" class="tabular-nums" style="color: var(--inv-accent)">
                +{{ wave.unlockSlots }}路
              </span>
              <span style="color: var(--inv-faint)">({{ wave.accountCount }}号)</span>
            </div>
            <span v-if="topResetWaves.length === 0" class="text-xs" style="color: var(--inv-faint)">
              当前时间窗内全池满血在线，无待解锁积压窗口
            </span>
          </div>
        </div>

        <!-- 右图：实时并发曲线、有效容量天花板与 Erlang-C 排队拥塞概率 -->
        <div class="inv-chart-panel">
          <div class="inv-chart-head">
            <div>
              <h2 class="inv-section-title">并发占用、有效天花板与 Erlang-C 拥塞曲线</h2>
              <p class="text-xs mt-0.5" style="color: var(--inv-faint)">
                绿阶梯线为有效并发上限 C_eff(t)，蓝带为 P95 突发并发包络，琥珀线为右轴排队概率 P(W&gt;0)。
              </p>
            </div>
            <span class="inv-formula-tag">L = λ·W̄ ({{ queuing.avgServiceDurationSec }}s)</span>
          </div>

          <svg class="w-full h-[212px] overflow-visible select-none" viewBox="0 0 460 212">
            <line
              v-for="gy in [28, 76, 124, 172]"
              :key="gy"
              x1="40"
              :y1="gy"
              x2="420"
              :y2="gy"
              stroke="var(--inv-hairline)"
              stroke-width="1"
            />

            <text
              x="35"
              y="32"
              text-anchor="end"
              class="fill-[var(--inv-faint)] text-[10px]"
              style="font-family: var(--inv-font-mono)"
            >
              {{ concGeom.maxSlots }}路
            </text>
            <text
              x="35"
              y="175"
              text-anchor="end"
              class="fill-[var(--inv-faint)] text-[10px]"
              style="font-family: var(--inv-font-mono)"
            >
              0
            </text>
            <text
              x="425"
              y="32"
              text-anchor="start"
              class="fill-[var(--inv-amber)] text-[10px] font-medium"
              style="font-family: var(--inv-font-mono)"
            >
              100%
            </text>

            <!-- 有效健康并发天花板阶梯线 C_eff(t) -->
            <path
              :d="concGeom.ceilingStepPath"
              fill="none"
              stroke="var(--inv-emerald)"
              stroke-width="1.9"
            />

            <!-- P95 突发并发阴影包络 -->
            <path :d="concGeom.burstAreaPath" fill="var(--inv-accent)" opacity="0.13" />
            <path
              :d="concGeom.burstLinePath"
              fill="none"
              stroke="var(--inv-accent)"
              stroke-width="1.2"
              stroke-dasharray="3 3"
              opacity="0.7"
            />

            <!-- Little's Law 平均在途并发主线 -->
            <path
              :d="concGeom.meanLinePath"
              fill="none"
              stroke="var(--inv-accent)"
              stroke-width="2.1"
              stroke-linecap="round"
            />

            <!-- Erlang-C 排队等待概率曲线 (右轴 0..100%) -->
            <path
              :d="concGeom.erlangLinePath"
              fill="none"
              stroke="var(--inv-amber)"
              stroke-width="1.75"
            />

            <!-- NOW 垂直分隔 -->
            <line
              :x1="concGeom.nowX"
              y1="24"
              :x2="concGeom.nowX"
              y2="172"
              stroke="var(--inv-ink)"
              stroke-opacity="0.24"
              stroke-dasharray="3 3"
            />

            <text
              v-for="xl in concGeom.xLabels"
              :key="xl.idx"
              :x="xl.x"
              y="196"
              text-anchor="middle"
              class="fill-[var(--inv-faint)] text-[10px]"
              style="font-family: var(--inv-font-mono)"
            >
              {{ xl.label }}
            </text>
          </svg>

          <div class="inv-wave-footer justify-between">
            <div class="flex items-center gap-4 text-xs" style="color: var(--inv-muted)">
              <span class="inline-flex items-center gap-1.5">
                <span class="inline-block h-0.5 w-3" style="background: var(--inv-emerald)"></span>
                <span>有效上限 C_eff ({{ queuing.effectiveCeiling }}路)</span>
              </span>
              <span class="inline-flex items-center gap-1.5">
                <span class="inline-block h-0.5 w-3" style="background: var(--inv-accent)"></span>
                <span>在途并发 L / P95 突发</span>
              </span>
              <span class="inline-flex items-center gap-1.5">
                <span class="inline-block h-0.5 w-3" style="background: var(--inv-amber)"></span>
                <span>Erlang-C 排队率</span>
              </span>
            </div>
            <span class="text-xs tabular-nums" style="color: var(--inv-faint)">
              总配置 {{ queuing.configuredCeiling }} 路
            </span>
          </div>
        </div>
      </section>

      <!-- 底部双栏：左 62%「自动扩容状态机与五维异常告警矩阵」 + 右 38%「37 节点饱和度谱与 Gini 均衡度」 -->
      <section class="inv-split-main">
        <!-- 左：五维量化告警与自动扩容 Webhook 载荷 -->
        <div>
          <div class="inv-section-header">
            <div>
              <h2 class="inv-section-title">自动扩容触发评估与五维异常告警矩阵</h2>
              <p class="text-xs mt-0.5" style="color: var(--inv-faint)">
                {{ autoscale.headline }}
              </p>
            </div>
            <button
              type="button"
              class="inv-btn-ghost !py-1.5 !px-3 !text-xs"
              @click="showWebhookJson = !showWebhookJson"
            >
              <span>{{ showWebhookJson ? '收起扩容载荷' : '扩容 Webhook JSON' }}</span>
            </button>
          </div>

          <!-- 可折叠自动扩容机器信号载荷预览 -->
          <div v-if="showWebhookJson" class="inv-webhook-box mb-4">
            <div class="flex items-center justify-between mb-2">
              <span class="text-[11px] font-mono" style="color: var(--inv-faint)">
                POST /webhook/autoscale · schema: inverge.autoscale.v1 (可直接对接 cpa_add_account.py)
              </span>
              <button
                type="button"
                class="text-xs font-medium"
                style="color: var(--inv-accent)"
                @click="copyWebhookJson"
              >
                {{ copiedJson ? '已复制' : '复制 JSON' }}
              </button>
            </div>
            <pre class="inv-webhook-pre">{{ JSON.stringify(autoscale.webhookPayload, null, 2) }}</pre>
          </div>

          <div class="inv-signal-list">
            <div
              v-for="sig in autoscale.signals"
              :key="sig.id"
              class="inv-signal-card"
              :class="`inv-signal-card--${sig.severity}`"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2">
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
                  <span class="text-sm font-semibold" style="color: var(--inv-ink)">
                    {{ sig.title }}
                  </span>
                </div>
                <div class="flex items-center gap-3 text-xs tabular-nums">
                  <span class="font-semibold" style="color: var(--inv-ink)">
                    {{ sig.currentValue }}
                  </span>
                  <span class="inv-formula-tag">{{ sig.thresholdText }}</span>
                </div>
              </div>
              <div class="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span style="color: var(--inv-muted)">{{ sig.diagnosis }}</span>
                <span class="font-mono text-[11px]" style="color: var(--inv-faint)">
                  {{ sig.formulaNote }}
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- 右：37 节点窗口饱和度分布直方谱 & 代理关联风险 -->
        <aside class="inv-panel-subtle flex flex-col gap-5 self-start">
          <div class="flex items-center justify-between">
            <div>
              <h2 class="inv-section-title">节点窗口饱和度分布谱</h2>
              <p class="text-xs mt-0.5" style="color: var(--inv-faint)">
                共 {{ accounts.length }} 个账号节点 · 7D 负载 Gini 系数
                <strong class="tabular-nums" style="color: var(--inv-ink)">
                  {{ distribution.giniCoefficient.toFixed(3) }}
                </strong>
              </p>
            </div>
            <span class="inv-formula-tag">
              {{ distribution.giniCoefficient < 0.35 ? '调度均衡' : '粘性偏斜' }}
            </span>
          </div>

          <div class="flex flex-col gap-3">
            <div v-for="band in distribution.bands" :key="band.key" class="flex flex-col gap-1">
              <div class="flex items-center justify-between text-xs tabular-nums">
                <span class="inline-flex items-center gap-1.5 font-medium">
                  <span class="inv-dot" :class="`inv-dot--${band.tone === 'slate' ? 'indigo' : band.tone}`"></span>
                  <span>{{ band.label }}</span>
                  <span style="color: var(--inv-faint)">({{ band.rangeText }})</span>
                </span>
                <span>
                  <strong style="color: var(--inv-ink)">{{ band.count }} 号</strong>
                  <span class="ml-1.5" style="color: var(--inv-faint)">{{ band.sharePct }}%</span>
                </span>
              </div>
              <div class="h-2 w-full rounded-full overflow-hidden" style="background: var(--inv-border)">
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

          <!-- 静态住宅代理出口 401 关联巡检 -->
          <div v-if="distribution.contaminatedProxies.length > 0" class="pt-3 border-t" style="border-color: var(--inv-hairline)">
            <div class="flex items-center justify-between mb-2.5">
              <span class="text-xs font-semibold" style="color: var(--inv-ink)">
                静态住宅代理风控关联 (Top 5)
              </span>
              <a
                href="/admin/proxies"
                class="inv-link-action"
                @click.prevent="router.push('/admin/proxies')"
              >
                <span>代理管理 →</span>
              </a>
            </div>
            <div class="flex flex-col gap-1.5">
              <div
                v-for="px in distribution.contaminatedProxies.slice(0, 5)"
                :key="px.proxyId"
                class="flex items-center justify-between text-xs py-1.5 px-2.5 rounded-lg"
                style="background: var(--inv-stage-bg); border: 1px solid var(--inv-border)"
              >
                <span class="font-medium font-mono">{{ px.proxyName }}</span>
                <div class="flex items-center gap-2.5 tabular-nums">
                  <span style="color: var(--inv-muted)">绑 {{ px.boundCount }} 号</span>
                  <span v-if="px.error401Count > 0" style="color: var(--inv-amber)">
                    {{ px.error401Count }}×401
                  </span>
                  <span v-else-if="px.cooldownCount > 0" style="color: var(--inv-faint)">
                    {{ px.cooldownCount }} 冷却
                  </span>
                  <span v-else style="color: var(--inv-emerald)">100% 健康</span>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </section>
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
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
  { mult: 1, label: '1.0× 实测基线' },
  { mult: 1.8, label: '1.8× 研发高峰' },
  { mult: 2.8, label: '2.8× 突发洪峰' },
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

// ==================== SVG 几何坐标映射 ====================

const fluidGeom = computed(() => {
  const pts = activeFluid.value.points
  const left = 54
  const right = 904
  const top = 22
  const bottom = 222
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

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => {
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
      const bh = Math.max(5, Math.min(44, (p.inflowUsd / maxInflow) * 44))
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
  const left = 42
  const right = 418
  const top = 28
  const bottom = 172
  const w = right - left
  const h = bottom - top

  const maxBar = Math.max(18, Math.ceil(Math.max(...list.map((b) => b.totalUnlockUsd), 18) / 10) * 10)
  const maxCum = Math.max(
    maxBar,
    Math.ceil(Math.max(list[list.length - 1]?.cumulativeUsd ?? 18, 18) / 10) * 10,
  )
  const slotW = w / Math.max(1, list.length)
  const barW = Math.max(6, Math.min(18, slotW * 0.62))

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

  // 阶梯累积线 M x0 y0 H x1 V y1 ...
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
  const left = 42
  const right = 418
  const top = 28
  const bottom = 172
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
.inv-chart-panel {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  padding: 1.25rem 1.35rem;
  border-radius: var(--inv-radius-lg);
  border: 1px solid var(--inv-border);
  background: var(--inv-stage-bg);
}

.inv-chart-head {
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

.inv-readout-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 1.35rem;
  padding: 0.5rem 0.8rem;
  border-radius: 9px;
  background: var(--inv-surface-subtle);
  color: var(--inv-muted);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}

.inv-wave-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  padding-top: 0.5rem;
  border-top: 1px solid var(--inv-hairline);
}

.inv-wave-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.22rem 0.55rem;
  border-radius: 7px;
  background: var(--inv-surface-subtle);
  border: 1px solid var(--inv-border);
  font-size: 0.72rem;
}

.inv-action-pill {
  display: inline-flex;
  align-items: center;
  padding: 0.28rem 0.7rem;
  border-radius: 8px;
  font-size: 0.8125rem;
  font-weight: 600;
  letter-spacing: -0.01em;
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

.inv-signal-list {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.inv-signal-card {
  padding: 0.85rem 1rem;
  border-radius: 12px;
  background: var(--inv-surface-subtle);
  border: 1px solid var(--inv-border);
}

.inv-signal-card--warning {
  border-color: rgba(245, 158, 11, 0.35);
}

.inv-signal-card--critical {
  border-color: rgba(225, 29, 72, 0.42);
}

.inv-webhook-box {
  padding: 0.85rem 1rem;
  border-radius: 12px;
  background: #0b0e14;
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: #e2e8f0;
}

.inv-webhook-pre {
  max-height: 210px;
  overflow: auto;
  font-family: var(--inv-font-mono);
  font-size: 0.72rem;
  line-height: 1.45;
  color: #cbd5e1;
}
</style>
