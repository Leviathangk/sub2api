<template>
  <AppLayout>
    <div v-if="isAdmin" class="inv-page">
      <!-- 页眉 -->
      <header class="inv-masthead">
        <div>
          <div class="inv-eyebrow">
            <span class="inv-dot inv-dot--indigo"></span>
            <span>INFERENCE SLO &amp; PROMPT CACHE TELEMETRY · 推理性能与缓存效能工程</span>
          </div>
          <h1 class="inv-title">性能与缓存分析</h1>
          <p class="inv-subtitle">
            联合诊断流式首字延迟 (TTFT)、耗时累积分布 CDF、Prompt 缓存命中对额度燃尽的负相关抑制效应，以及 272K 长上下文阶梯放大与无感切号自愈率。
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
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

          <button type="button" class="inv-btn-ghost" :disabled="loading" @click="loadEfficiencyData">
            <span>{{ loading ? '采样中…' : '刷新诊断' }}</span>
          </button>

          <a
            href="/admin/ops"
            class="inv-btn-ghost"
            @click.prevent="router.push('/admin/ops')"
          >
            <span>实时运维日志 →</span>
          </a>
        </div>
      </header>

      <!-- 4 栏核心推理效能与缓存指标 -->
      <section class="inv-kpi-band" aria-label="推理性能与缓存核心指标">
        <div class="inv-kpi-item">
          <span class="inv-kpi-label">流式首字延迟 (TTFT P50 / P95)</span>
          <div class="inv-kpi-value">
            {{ (latency.ttftP50Ms / 1000).toFixed(2) }}<span class="inv-kpi-unit">s</span>
            <span class="inv-kpi-unit">/ P95 {{ (latency.ttftP95Ms / 1000).toFixed(1) }}s</span>
          </div>
          <div class="inv-kpi-meta">
            <span>端到端 P50 {{ (latency.e2eP50Ms / 1000).toFixed(1) }}s</span>
            <span>·</span>
            <span>解码速率 {{ latency.outputTpsP50 }} tok/s</span>
          </div>
        </div>

        <div class="inv-kpi-item">
          <span class="inv-kpi-label">Prompt 缓存命中率 &amp; 燃尽耦合</span>
          <div class="inv-kpi-value">
            {{ coupling.overallCacheHitPct.toFixed(1) }}<span class="inv-kpi-unit">%</span>
          </div>
          <div class="inv-kpi-meta">
            <span class="inv-dot inv-dot--indigo"></span>
            <span>Pearson r = {{ coupling.pearsonCorrelation }}</span>
            <span>·</span>
            <span>单笔均耗 ${{ coupling.overallCostPerReqUsd }}</span>
          </div>
        </div>

        <div class="inv-kpi-item">
          <span class="inv-kpi-label">会话同号粘性锁定 (Stickiness)</span>
          <div class="inv-kpi-value">
            {{ stickiness.singleAccountStickinessPct.toFixed(1) }}<span class="inv-kpi-unit">%</span>
          </div>
          <div class="inv-kpi-meta">
            <span>Session-ID 携带 {{ stickiness.sessionIdCoveragePct }}%</span>
            <span>·</span>
            <span>切号漂移 {{ stickiness.failoverSwitchedSessionPct }}%</span>
          </div>
        </div>

        <div class="inv-kpi-item">
          <span class="inv-kpi-label">网关无感切号自愈可用率 (SLA)</span>
          <div class="inv-kpi-value">
            {{ failover.effectiveDownstreamSlaPct.toFixed(2) }}<span class="inv-kpi-unit">%</span>
          </div>
          <div class="inv-kpi-meta">
            <span class="inv-dot inv-dot--emerald"></span>
            <span>
              消化 {{ failover.totalAbsorbedFaults }}/{{ failover.totalUpstreamFaults }} 次上游异常
            </span>
            <span>·</span>
            <span>裸号 {{ failover.rawUpstreamSuccessPct }}%</span>
          </div>
        </div>
      </section>

      <!-- 图 1：Prompt 缓存命中率漂移 vs 单请求官方等价燃尽成本负相关主曲线 -->
      <section class="inv-eff-panel" aria-label="Prompt 缓存命中率与单笔成本负相关曲线">
        <div class="inv-eff-head">
          <div>
            <div class="flex items-center gap-2">
              <h2 class="inv-section-title">
                Prompt 缓存命中率漂移 vs 单请求官方燃尽成本负相关耦合曲线
              </h2>
              <span class="inv-formula-tag">
                Pearson r = {{ coupling.pearsonCorrelation }} (强负相关抑制)
              </span>
            </div>
            <p class="text-xs mt-0.5" style="color: var(--inv-faint)">
              钴靛蓝曲线为左轴 Prompt 缓存命中率 (%)，玫红柱为右轴单笔官方等价消耗 ($/笔)；当低缓存客户端介入（&lt;75%）时，单笔窗口燃尽瞬间放大 6~8 倍。
            </p>
          </div>

          <div class="flex items-center gap-4 text-xs" style="color: var(--inv-muted)">
            <span class="inline-flex items-center gap-1.5">
              <span class="inline-block h-0.5 w-3.5" style="background: var(--inv-accent)"></span>
              <span>缓存命中率 η_cache (%)</span>
            </span>
            <span class="inline-flex items-center gap-1.5">
              <span class="inline-block h-2.5 w-2.5 rounded-xs" style="background: rgba(225, 29, 72, 0.55)"></span>
              <span>低缓存高燃尽异常桶 ($/笔)</span>
            </span>
            <span class="inline-flex items-center gap-1.5">
              <span class="inline-block h-2.5 w-2.5 rounded-xs" style="background: rgba(67, 56, 202, 0.24)"></span>
              <span>常态单笔燃尽 ($/笔)</span>
            </span>
          </div>
        </div>

        <svg class="w-full h-[236px] overflow-visible select-none" viewBox="0 0 920 236">
          <g v-for="tk in couplingGeom.yTicks" :key="tk.pct">
            <line
              x1="48"
              :y1="tk.y"
              x2="868"
              :y2="tk.y"
              stroke="var(--inv-hairline)"
            />
            <text
              x="42"
              :y="tk.y + 3.5"
              text-anchor="end"
              class="fill-[var(--inv-faint)] text-[10px]"
              style="font-family: var(--inv-font-mono)"
            >
              {{ tk.pct }}%
            </text>
            <text
              x="875"
              :y="tk.y + 3.5"
              text-anchor="start"
              class="fill-[var(--inv-faint)] text-[10px]"
              style="font-family: var(--inv-font-mono)"
            >
              ${{ tk.cpr }}
            </text>
          </g>

          <!-- 85% 缓存健康红线 -->
          <line
            x1="48"
            :y1="couplingGeom.warnY"
            x2="868"
            :y2="couplingGeom.warnY"
            stroke="var(--inv-amber)"
            stroke-width="1.15"
            stroke-dasharray="4 4"
            opacity="0.78"
          />
          <text
            x="864"
            :y="couplingGeom.warnY - 5"
            text-anchor="end"
            class="fill-[var(--inv-amber)] text-[9.5px] font-medium"
            style="font-family: var(--inv-font-mono)"
          >
            85% 缓存健康阈值
          </text>

          <!-- 单笔燃尽成本柱 ($/Req) -->
          <g v-for="bar in couplingGeom.bars" :key="bar.idx">
            <rect
              :x="bar.x"
              :y="bar.y"
              :width="bar.w"
              :height="bar.h"
              rx="2.5"
              :fill="bar.isAnomaly ? 'var(--inv-rose)' : 'var(--inv-accent)'"
              :opacity="bar.isAnomaly ? 0.62 : 0.22"
            />
          </g>

          <!-- 缓存命中率折线 -->
          <path
            :d="couplingGeom.cacheLinePath"
            fill="none"
            stroke="var(--inv-accent)"
            stroke-width="2.3"
            stroke-linecap="round"
            stroke-linejoin="round"
          />

          <circle
            v-for="nd in couplingGeom.nodes"
            :key="nd.idx"
            :cx="nd.x"
            :cy="nd.y"
            :r="nd.isAnomaly ? 3.8 : 2.5"
            :fill="nd.isAnomaly ? 'var(--inv-rose)' : 'var(--inv-stage-bg)'"
            :stroke="nd.isAnomaly ? 'var(--inv-stage-bg)' : 'var(--inv-accent)'"
            stroke-width="1.8"
          />

          <text
            v-for="xl in couplingGeom.xLabels"
            :key="xl.idx"
            :x="xl.x"
            y="226"
            text-anchor="middle"
            class="fill-[var(--inv-faint)] text-[10px]"
            style="font-family: var(--inv-font-mono)"
          >
            {{ xl.label }}
          </text>
        </svg>
      </section>

      <!-- 中部双栏：左「耗时分布直方图 & CDF + 模型 TTFT/解码拆解」 + 右「上下文阶梯成本放大效应」 -->
      <section class="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <!-- 左：延迟分布与模型分阶段耗时拆解 -->
        <div class="inv-eff-panel">
          <div class="inv-eff-head">
            <div>
              <h2 class="inv-section-title">响应耗时概率密度与累积分布函数 (CDF)</h2>
              <p class="text-xs mt-0.5" style="color: var(--inv-faint)">
                直方柱为各延迟区间请求占比，折线为右轴累积完成率 CDF (%)；下方拆解各模型首字预填充与流式解码耗时。
              </p>
            </div>
          </div>

          <svg class="w-full h-[176px] overflow-visible select-none" viewBox="0 0 460 176">
            <line
              v-for="gy in [22, 66, 110, 148]"
              :key="gy"
              x1="36"
              :y1="gy"
              x2="424"
              :y2="gy"
              stroke="var(--inv-hairline)"
            />

            <g v-for="b in histGeom.bars" :key="b.range">
              <rect
                :x="b.x"
                :y="b.y"
                :width="b.w"
                :height="b.h"
                rx="3.5"
                fill="var(--inv-accent)"
                opacity="0.24"
              />
              <text
                :x="b.cx"
                :y="Math.max(15, b.y - 4)"
                text-anchor="middle"
                class="fill-[var(--inv-muted)] text-[9.5px]"
                style="font-family: var(--inv-font-mono)"
              >
                {{ b.sharePct }}%
              </text>
              <text
                :x="b.cx"
                y="166"
                text-anchor="middle"
                class="fill-[var(--inv-faint)] text-[10px]"
                style="font-family: var(--inv-font-mono)"
              >
                {{ b.range }}
              </text>
            </g>

            <!-- 累积 CDF 曲线 -->
            <path
              :d="histGeom.cdfPath"
              fill="none"
              stroke="var(--inv-accent)"
              stroke-width="2"
              stroke-linecap="round"
            />
            <circle
              v-for="b in histGeom.bars"
              :key="`c-${b.range}`"
              :cx="b.cx"
              :cy="b.cdfY"
              r="3"
              fill="var(--inv-stage-bg)"
              stroke="var(--inv-accent)"
              stroke-width="1.8"
            />
          </svg>

          <!-- 模型级 TTFT (排队+预填充) vs Decode (流式生成) 横向分解条 -->
          <div class="flex flex-col gap-2.5 pt-2 border-t" style="border-color: var(--inv-hairline)">
            <div class="flex items-center justify-between text-[11px]" style="color: var(--inv-muted)">
              <span class="font-medium">主力模型耗时阶段分解 (首字 TTFT vs 流式解码)</span>
              <div class="flex items-center gap-3">
                <span class="inline-flex items-center gap-1">
                  <span class="inline-block h-2 w-2 rounded-xs" style="background: var(--inv-accent)"></span>
                  <span>首字 TTFT</span>
                </span>
                <span class="inline-flex items-center gap-1">
                  <span class="inline-block h-2 w-2 rounded-xs" style="background: var(--inv-emerald); opacity: 0.65"></span>
                  <span>流式生成 Decode</span>
                </span>
              </div>
            </div>

            <div
              v-for="mp in latency.modelProfiles.slice(0, 3)"
              :key="mp.model"
              class="flex flex-col gap-1"
            >
              <div class="flex items-center justify-between text-xs tabular-nums">
                <span class="font-mono font-medium">{{ mp.model }}</span>
                <span style="color: var(--inv-muted)">
                  TTFT {{ (mp.ttftMs / 1000).toFixed(1) }}s + 解码 {{ (mp.decodeDurationMs / 1000).toFixed(1) }}s · {{ mp.outputTps }} tok/s
                </span>
              </div>
              <div class="h-2 w-full rounded-full overflow-hidden flex" style="background: var(--inv-surface-subtle)">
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
                    opacity: 0.62,
                  }"
                ></div>
              </div>
            </div>
          </div>
        </div>

        <!-- 右：上下文长度阶梯成本放大归因 (>272K 2x/1.5x 溢价诊断) -->
        <div class="inv-eff-panel justify-between">
          <div>
            <div class="inv-eff-head mb-3">
              <div>
                <h2 class="inv-section-title">上下文窗口阶梯成本放大归因 (272K 阶梯效应)</h2>
                <p class="text-xs mt-0.5" style="color: var(--inv-faint)">
                  对比各上下文档位「请求量占比」与「官方额度消耗占比」；超过 272K 触发 2× 输入 / 1.5× 输出阶梯溢价。
                </p>
              </div>
            </div>

            <div class="flex flex-col gap-4">
              <div
                v-for="cb in stickiness.contextBuckets"
                :key="cb.bucket"
                class="flex flex-col gap-1.5"
              >
                <div class="flex items-center justify-between text-xs tabular-nums">
                  <span class="font-medium" :style="{ color: cb.isPremiumTier ? 'var(--inv-rose)' : 'var(--inv-ink)' }">
                    {{ cb.bucket }}
                  </span>
                  <div class="flex items-center gap-2">
                    <span style="color: var(--inv-muted)">
                      {{ cb.requests.toLocaleString() }} 笔 · 缓存 {{ cb.cacheHitPct }}%
                    </span>
                    <span
                      class="inv-formula-tag"
                      :style="
                        cb.amplificationFactor >= 1.5
                          ? 'color: var(--inv-rose); border-color: rgba(225,29,72,0.3)'
                          : undefined
                      "
                    >
                      {{ cb.amplificationFactor }}× 成本权重
                    </span>
                  </div>
                </div>

                <!-- 双轨平行对比条：上轨=请求占比，下轨=成本消耗占比 -->
                <div class="flex flex-col gap-1">
                  <div class="flex items-center gap-2 text-[10.5px] tabular-nums">
                    <span class="w-12 shrink-0" style="color: var(--inv-faint)">请求量</span>
                    <div class="flex-1 h-2 rounded-full overflow-hidden" style="background: var(--inv-surface-subtle)">
                      <div
                        class="h-full rounded-full"
                        :style="{
                          width: `${Math.max(2, cb.requestSharePct)}%`,
                          background: 'var(--inv-muted)',
                          opacity: 0.55,
                        }"
                      ></div>
                    </div>
                    <span class="w-10 text-right font-mono" style="color: var(--inv-muted)">
                      {{ cb.requestSharePct }}%
                    </span>
                  </div>

                  <div class="flex items-center gap-2 text-[10.5px] tabular-nums">
                    <span class="w-12 shrink-0" style="color: var(--inv-faint)">消耗额</span>
                    <div class="flex-1 h-2 rounded-full overflow-hidden" style="background: var(--inv-surface-subtle)">
                      <div
                        class="h-full rounded-full"
                        :style="{
                          width: `${Math.max(2, cb.costSharePct)}%`,
                          background: cb.isPremiumTier ? 'var(--inv-rose)' : 'var(--inv-accent)',
                        }"
                      ></div>
                    </div>
                    <span
                      class="w-10 text-right font-mono font-semibold"
                      :style="{ color: cb.isPremiumTier ? 'var(--inv-rose)' : 'var(--inv-ink)' }"
                    >
                      {{ cb.costSharePct }}%
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div
            class="mt-3 p-3 rounded-xl text-xs"
            style="background: var(--inv-surface-subtle); color: var(--inv-muted)"
          >
            <strong style="color: var(--inv-ink)">优化建议：</strong>
            &gt;272K 超长上下文请求虽然仅占总调用量的
            <strong class="font-mono" style="color: var(--inv-ink)">
              {{ stickiness.contextBuckets[3]?.requestSharePct ?? 9.6 }}%
            </strong>
            ，却吞噬了号池
            <strong class="font-mono" style="color: var(--inv-rose)">
              {{ stickiness.contextBuckets[3]?.costSharePct ?? 28.1 }}%
            </strong>
            的官方窗口美金；引导客户端开启自动压缩（Compaction）可释放约 18% 号池余量。
          </div>
        </div>
      </section>

      <!-- 底部双栏：左「客户端 UA 缓存效能与异常检测」 + 右「上游故障无感切号自愈漏斗」 -->
      <section class="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <!-- 左：Client UA Cache Efficiency Audit -->
        <div class="inv-eff-panel">
          <div class="inv-eff-head">
            <div>
              <h2 class="inv-section-title">客户端指纹 (User-Agent) 缓存效能审计</h2>
              <p class="text-xs mt-0.5" style="color: var(--inv-faint)">
                自动识别不带会话状态、频繁破坏前缀缓存从而消耗巨额窗口额度的「缓存杀手」客户端。
              </p>
            </div>
          </div>

          <div class="inv-table-wrap">
            <table class="inv-table">
              <thead>
                <tr>
                  <th>客户端类型</th>
                  <th>调用占比</th>
                  <th>缓存率</th>
                  <th>单笔消耗</th>
                  <th class="text-right">消耗占比 / 诊断</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="cl in stickiness.clients" :key="cl.clientFamily">
                  <td class="font-medium text-xs">{{ cl.clientFamily }}</td>
                  <td class="text-xs">{{ cl.requestSharePct }}%</td>
                  <td
                    class="text-xs font-semibold"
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
                  <td class="text-xs">${{ cl.costPerReqUsd }}</td>
                  <td class="text-right text-xs">
                    <span class="font-semibold mr-2">{{ cl.costSharePct }}%</span>
                    <span
                      class="inv-badge-mini"
                      :class="`inv-badge-mini--${cl.status}`"
                    >
                      {{
                        cl.status === 'cache_killer'
                          ? '缓存杀手'
                          : cl.status === 'optimal'
                            ? '高粘性'
                            : '一般'
                      }}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- 右：Upstream Failover Absorption Funnel -->
        <div class="inv-eff-panel">
          <div class="inv-eff-head">
            <div>
              <h2 class="inv-section-title">上游故障拦截与毫秒级无感切号自愈漏斗</h2>
              <p class="text-xs mt-0.5" style="color: var(--inv-faint)">
                量化多号池网关相对于单账号直连的可用性增益：将 {{ failover.rawUpstreamSuccessPct }}% 裸号成功率抬升至 {{ failover.effectiveDownstreamSlaPct }}%。
              </p>
            </div>
          </div>

          <div class="flex flex-col gap-3">
            <div
              v-for="cat in failover.categories"
              :key="cat.codeLabel"
              class="p-3 rounded-xl flex flex-col gap-1.5"
              style="background: var(--inv-surface-subtle); border: 1px solid var(--inv-border)"
            >
              <div class="flex items-center justify-between text-xs">
                <span class="inline-flex items-center gap-1.5 font-semibold" style="color: var(--inv-ink)">
                  <span class="inv-dot" :class="`inv-dot--${cat.tone === 'slate' ? 'indigo' : cat.tone}`"></span>
                  <span>{{ cat.codeLabel }}</span>
                </span>
                <div class="flex items-center gap-2.5 font-mono tabular-nums">
                  <span style="color: var(--inv-muted)">发生 {{ cat.totalOccurrences }} 次</span>
                  <span style="color: var(--inv-emerald)">
                    自愈消化 {{ cat.absorbedByFailover }} 次 ({{ cat.absorptionRatePct }}%)
                  </span>
                </div>
              </div>
              <div class="flex items-center justify-between text-[11px]" style="color: var(--inv-faint)">
                <span>{{ cat.description }}</span>
                <span v-if="cat.leakedToClient > 0" style="color: var(--inv-rose)">
                  客户端感知 {{ cat.leakedToClient }} 次
                </span>
                <span v-else style="color: var(--inv-emerald)">客户端 0 报错</span>
              </div>
            </div>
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

const authStore = useAuthStore()
const router = useRouter()
const isAdmin = computed(() => authStore.isAdmin)

const loading = ref(false)
const activeRange = ref<'24h' | '7d'>('7d')
const rangeOptions: Array<{ key: '24h' | '7d'; label: string }> = [
  { key: '24h', label: '近 24 小时' },
  { key: '7d', label: '近 7 天 (按小时)' },
]

const trendPoints = ref<TrendDataPoint[]>([])
const modelStats = ref<ModelStat[]>([])
const totalRequests = ref<number>(16016)
const opsOverview = ref<OpsDashboardOverview | null>(null)
const latencyHistogram = ref<OpsLatencyHistogramResponse | null>(null)
const tokenStats = ref<OpsOpenAITokenStatsItem[]>([])
const sampleLogs = ref<AdminUsageLog[]>([])
const upstreamErrors = ref<OpsErrorLog[]>([])

const coupling = computed(() => buildCacheBurnCouplingSeries(trendPoints.value))

const latency = computed(() =>
  buildLatencySpectrum({
    overview: opsOverview.value,
    histogram: latencyHistogram.value,
    tokenStats: tokenStats.value,
    models: modelStats.value,
    sampleLogs: sampleLogs.value,
  }),
)

const maxModelDurationMs = computed(() =>
  Math.max(
    12000,
    ...latency.value.modelProfiles.map((m) => m.totalDurationMs),
  ),
)

const stickiness = computed(() => analyzeClientAndContextEfficiency(sampleLogs.value))

const failover = computed(() =>
  analyzeUpstreamFailoverFunnel({
    totalRequests: totalRequests.value,
    overview: opsOverview.value,
    upstreamErrors: upstreamErrors.value,
  }),
)

// ==================== SVG 几何计算 ====================

const couplingGeom = computed(() => {
  const pts = coupling.value.points
  const left = 48
  const right = 868
  const top = 20
  const bottom = 202
  const w = right - left
  const h = bottom - top

  const maxCpr = Math.max(0.4, ...pts.map((p) => p.costPerReqUsd)) * 1.15
  const xOf = (idx: number) =>
    pts.length <= 1 ? left + w / 2 : left + (idx / (pts.length - 1)) * w
  const yPct = (pct: number) => bottom - (Math.max(0, Math.min(100, pct)) / 100) * h
  const yCpr = (cpr: number) => bottom - (Math.max(0, Math.min(maxCpr, cpr)) / maxCpr) * h

  const yTicks = [0, 25, 50, 75, 100].map((pct) => ({
    pct,
    y: yPct(pct),
    cpr: ((pct / 100) * maxCpr).toFixed(2),
  }))

  const slotW = w / Math.max(1, pts.length)
  const barW = Math.max(8, Math.min(24, slotW * 0.56))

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

  return {
    yTicks,
    warnY: yPct(85),
    bars,
    nodes,
    cacheLinePath,
    xLabels,
  }
})

const histGeom = computed(() => {
  const list = latency.value.histogram
  const left = 38
  const right = 422
  const top = 22
  const bottom = 148
  const w = right - left
  const h = bottom - top

  const maxShare = Math.max(35, ...list.map((b) => b.sharePct)) * 1.15
  const slotW = w / Math.max(1, list.length)
  const barW = Math.min(38, slotW * 0.58)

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

  return { bars, cdfPath }
})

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
    const startDate = new Date(now.getTime() - days * 86_400_000).toISOString().slice(0, 10)
    const endDate = now.toISOString().slice(0, 10)
    const opsWindow = activeRange.value === '24h' ? '24h' : '24h'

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
.inv-eff-panel {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  padding: 1.25rem 1.35rem;
  border-radius: var(--inv-radius-lg);
  border: 1px solid var(--inv-border);
  background: var(--inv-stage-bg);
}

.inv-eff-head {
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

.inv-badge-mini {
  display: inline-flex;
  align-items: center;
  padding: 0.1rem 0.42rem;
  border-radius: 5px;
  font-size: 0.68rem;
  font-weight: 560;
}

.inv-badge-mini--optimal {
  background: rgba(16, 185, 129, 0.12);
  color: var(--inv-emerald);
}

.inv-badge-mini--moderate {
  background: rgba(245, 158, 11, 0.13);
  color: var(--inv-amber);
}

.inv-badge-mini--cache_killer {
  background: rgba(225, 29, 72, 0.13);
  color: var(--inv-rose);
}

.inv-eff-panel .inv-table th,
.inv-eff-panel .inv-table td {
  padding-left: 0.4rem;
  padding-right: 0.4rem;
}

.inv-eff-panel .inv-table th:first-child,
.inv-eff-panel .inv-table td:first-child {
  padding-left: 0;
}

.inv-eff-panel .inv-table th:last-child,
.inv-eff-panel .inv-table td:last-child {
  padding-right: 0;
}
</style>
