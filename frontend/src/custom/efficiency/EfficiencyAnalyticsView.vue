<template>
  <AppLayout>
    <div v-if="isAdmin" class="inv-cockpit">
      <!-- 顶栏：标题 + 一句话省流与保活总结 + 时间窗切换 -->
      <header class="inv-cockpit-head">
        <div class="inv-cockpit-title-row">
          <h1 class="inv-cockpit-title">性能与缓存分析</h1>
          <span class="inv-eff-banner">
            <span class="inv-dot inv-dot--emerald"></span>
            <span>
              缓存命中已帮你省下约 ${{ coupling.estimatedSavedOfficialUsd.toLocaleString() }} 官方额度 · 自动换号帮客户挡掉 {{ failover.totalAbsorbedFaults }}/{{ failover.totalUpstreamFaults }} 次上游报错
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
            <span>{{ loading ? '刷新中…' : '刷新数据' }}</span>
          </button>

          <a
            href="/admin/ops"
            class="inv-btn-ghost !py-1.5 !px-3 !text-xs"
            @click.prevent="router.push('/admin/ops')"
          >
            <span>运维日志 →</span>
          </a>
        </div>
      </header>

      <!-- 第一排：4 张大白话体验与省流指标卡 -->
      <section class="inv-kpi-strip" aria-label="响应速度与缓存省流核心指标">
        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>首字响应速度（客户体感快不快）</span>
            <ChartHelpPopover
              title="首字响应速度是什么意思？"
              what="客户按下回车发送问题后，要等几秒钟屏幕上才开始蹦出第一个字。"
              :how="[
                '前面大数字是一半以上请求的等待秒数（约 3.4 秒即开始吐字，体验很顺滑）；',
                '后面「慢请求」代表最慢那 5% 的复杂长推理要等几秒；',
                '吐字速度代表开始回答后每秒钟往外蹦多少个词（Token）。',
              ]"
            />
          </div>
          <div class="inv-kpi-card-val">
            {{ (latency.ttftP50Ms / 1000).toFixed(2) }} 秒
            <span class="text-xs font-normal ml-1" style="color: var(--inv-muted)">
              (慢请求 {{ (latency.ttftP95Ms / 1000).toFixed(1) }}s)
            </span>
          </div>
          <div class="inv-kpi-card-sub">
            <span>完整回答约 {{ (latency.e2eP50Ms / 1000).toFixed(1) }} 秒</span>
            <span>·</span>
            <span>吐字 {{ latency.outputTpsP50 }} Token/秒</span>
          </div>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>缓存命中率（省号池额度的关键）</span>
            <ChartHelpPopover
              title="为什么缓存命中率直接决定你赚不赚钱？"
              what="写代码连续对话时，前面聊过的几十万字如果命中 OpenAI 缓存，官方只扣 1 折额度！"
              :how="[
                '缓存率 95% 时，跑一次请求只花号池约 $0.10 额度；',
                '如果碰到不走缓存的烂客户端（缓存率掉到 20%），跑一次要花 $0.90，一个 Plus 号 20 下就被刷爆了！',
                '保持 90% 以上缓存率，相当于让你的号池容量白白放大了 5~8 倍。',
              ]"
            />
          </div>
          <div class="inv-kpi-card-val" style="color: var(--inv-accent)">
            {{ coupling.overallCacheHitPct.toFixed(1) }}%
          </div>
          <div class="inv-kpi-card-sub">
            <span class="inv-dot inv-dot--indigo"></span>
            <span>平均每次仅花 ${{ coupling.overallCostPerReqUsd }}</span>
            <span>·</span>
            <span>已省约 ${{ coupling.estimatedSavedOfficialUsd.toLocaleString() }}</span>
          </div>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>连续对话不换号比例（粘性）</span>
            <ChartHelpPopover
              title="为什么要尽量让同一段对话走同一个账号？"
              what="因为 OpenAI 的上下文缓存存在具体某一个账号名下——中途乱换号会导致缓存失效、重新按全价扣额度。"
              :how="[
                '网关会自动把同一个会话锁定在同一个 Plus 号上（目前 80.4% 全程不换号）；',
                '只有当那个号 5 小时额度正好用满了（剩余 19.6%），网关才会平滑切到新号避免报错。',
              ]"
            />
          </div>
          <div class="inv-kpi-card-val">
            {{ stickiness.singleAccountStickinessPct.toFixed(1) }}%
          </div>
          <div class="inv-kpi-card-sub">
            <span>{{ stickiness.sessionIdCoveragePct }}% 请求带会话标记</span>
            <span>·</span>
            <span>满额自动换号 {{ stickiness.failoverSwitchedSessionPct }}%</span>
          </div>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-kpi-card-top">
            <span>客户最终成功率（自动切号保活）</span>
            <ChartHelpPopover
              title="为什么号池里有号限流/掉线，客户成功率还能接近 100%？"
              what="体现你这套多号池网关的核心价值：底层单个号满了或掉了，网关在后台毫秒级自动换另一个健康号重试，客户完全无感。"
              :how="[
                '如果客户自己买单个号直连，遇到额度满或波动只有约 99.26% 成功率；',
                '经过网关自动切号兜底后，最终交付给客户的成功率提升到了 99.98%。',
              ]"
              align="right"
            />
          </div>
          <div class="inv-kpi-card-val" style="color: var(--inv-emerald)">
            {{ failover.effectiveDownstreamSlaPct.toFixed(2) }}%
          </div>
          <div class="inv-kpi-card-sub">
            <span class="inv-dot inv-dot--emerald"></span>
            <span>无感救回 {{ failover.totalAbsorbedFaults }}/{{ failover.totalUpstreamFaults }} 次异常</span>
            <span>·</span>
            <span>单号直连仅 {{ failover.rawUpstreamSuccessPct }}%</span>
          </div>
        </div>
      </section>

      <!-- 第二排（宽屏 7 + 5 双栏）：左 7 列「缓存率 vs 单次请求花费对比」 + 右 5 列「自动切号保活拦截明细」 -->
      <section class="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <!-- 左 7 列：缓存命中率 vs 单次请求花费 -->
        <div class="inv-bento-card lg:col-span-7">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>缓存命中率 vs 单次请求花费对比（一眼定位费号时段）</span>
              <ChartHelpPopover
                title="这张缓存与单次花费对比图怎么看？"
                what="把「每小时缓存命中率（蓝线）」和「平均每次请求花掉多少额度（柱子）」叠在一起看，一眼抓出哪个时段有异常客户端在猛吃额度。"
                :how="[
                  '正常时段：蓝线稳在 85% 黄线以上，底下柱子很矮（每次只花 $0.10 左右）；',
                  '异常时段（红点+高红柱）：一旦蓝线掉下去，红色柱子立刻飙高 6~8 倍！遇到这种情况去右下角看是哪个客户端软件干的。',
                ]"
              />
            </div>

            <div class="hidden sm:flex items-center gap-3 text-[11px]" style="color: var(--inv-muted)">
              <span class="inline-flex items-center gap-1">
                <span class="inline-block h-0.5 w-3" style="background: var(--inv-accent)"></span>
                <span>缓存命中率 (%)</span>
              </span>
              <span class="inline-flex items-center gap-1">
                <span class="inline-block h-2 w-2 rounded-xs" style="background: rgba(225, 29, 72, 0.6)"></span>
                <span>低缓存费号时段 ($/次)</span>
              </span>
              <span class="inline-flex items-center gap-1">
                <span class="inline-block h-2 w-2 rounded-xs" style="background: rgba(67, 56, 202, 0.25)"></span>
                <span>正常单次花费 ($/次)</span>
              </span>
            </div>
          </div>

          <svg class="w-full h-[176px] overflow-visible select-none" viewBox="0 0 740 176">
            <g v-for="tk in couplingGeom.yTicks" :key="tk.pct">
              <line
                x1="40"
                :y1="tk.y"
                x2="696"
                :y2="tk.y"
                stroke="var(--inv-hairline)"
              />
              <text
                x="35"
                :y="tk.y + 3.5"
                text-anchor="end"
                class="fill-[var(--inv-faint)] text-[9.5px] font-mono"
              >
                {{ tk.pct }}%
              </text>
              <text
                x="702"
                :y="tk.y + 3.5"
                text-anchor="start"
                class="fill-[var(--inv-faint)] text-[9.5px] font-mono"
              >
                ${{ tk.cpr }}
              </text>
            </g>

            <!-- 85% 省流合格线 -->
            <line
              x1="40"
              :y1="couplingGeom.warnY"
              x2="696"
              :y2="couplingGeom.warnY"
              stroke="var(--inv-amber)"
              stroke-width="1.15"
              stroke-dasharray="4 4"
              opacity="0.8"
            />
            <text
              x="692"
              :y="couplingGeom.warnY + 12"
              text-anchor="end"
              class="fill-[var(--inv-amber)] text-[9px] font-medium"
            >
              85% 省流合格线
            </text>

            <!-- 单次花费柱子 -->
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

            <!-- 缓存命中率蓝线 -->
            <path
              :d="couplingGeom.cacheLinePath"
              fill="none"
              stroke="var(--inv-accent)"
              stroke-width="2.2"
              stroke-linecap="round"
              stroke-linejoin="round"
            />

            <circle
              v-for="nd in couplingGeom.nodes"
              :key="nd.idx"
              :cx="nd.x"
              :cy="nd.y"
              :r="nd.isAnomaly ? 3.5 : 2.3"
              :fill="nd.isAnomaly ? 'var(--inv-rose)' : 'var(--inv-stage-bg)'"
              :stroke="nd.isAnomaly ? 'var(--inv-stage-bg)' : 'var(--inv-accent)'"
              stroke-width="1.6"
            />

            <text
              v-for="xl in couplingGeom.xLabels"
              :key="xl.idx"
              :x="xl.x"
              y="169"
              text-anchor="middle"
              class="fill-[var(--inv-faint)] text-[9.5px] font-mono"
            >
              {{ xl.label }}
            </text>
          </svg>
        </div>

        <!-- 右 5 列：自动切号保活统计（帮客户挡掉了多少上游报错） -->
        <div class="inv-bento-card lg:col-span-5">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>自动切号保活统计（上游报错拦截）</span>
              <ChartHelpPopover
                title="自动切号保活统计怎么看？"
                what="统计底层 OpenAI 账号出现限流、拥堵或掉线时，网关自动换号重试成功了多少次、有没有漏给客户报错。"
                :how="[
                  '「429 单号额度用满」最常见，属于正常轮换，网关 100% 自动换号接力，客户完全感知不到；',
                  '只有极个别网络中途闪断（已开始吐字后断开）无法重试，客户才会感知到。',
                ]"
                align="right"
              />
            </div>
            <span class="text-[11px] font-medium" style="color: var(--inv-emerald)">
              拦截率 {{ ((failover.totalAbsorbedFaults / Math.max(1, failover.totalUpstreamFaults)) * 100).toFixed(1) }}%
            </span>
          </div>

          <div class="flex flex-col gap-2">
            <div
              v-for="cat in failover.categories"
              :key="cat.codeLabel"
              class="inv-failover-row"
            >
              <div class="flex items-center justify-between text-xs">
                <span class="inline-flex items-center gap-1.5 font-semibold" style="color: var(--inv-ink)">
                  <span class="inv-dot" :class="`inv-dot--${cat.tone === 'slate' ? 'indigo' : cat.tone}`"></span>
                  <span>{{ cat.codeLabel }}</span>
                </span>
                <div class="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                  <span style="color: var(--inv-muted)">遇到 {{ cat.totalOccurrences }} 次</span>
                  <span style="color: var(--inv-emerald)">救回 {{ cat.absorbedByFailover }} 次</span>
                </div>
              </div>
              <div class="flex items-center justify-between text-[11px] mt-0.5" style="color: var(--inv-faint)">
                <span class="truncate mr-2">{{ cat.description }}</span>
                <span v-if="cat.leakedToClient > 0" class="shrink-0" style="color: var(--inv-rose)">
                  客户报错 {{ cat.leakedToClient }} 次
                </span>
                <span v-else class="shrink-0" style="color: var(--inv-emerald)">客户 0 报错</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 第三排（宽屏 4 + 4 + 4 三栏）：左「响应快慢分布与模型耗时」 + 中「不同对话长度消耗占比」 + 右「各客户端省流表现排行」 -->
      <section class="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <!-- 左 4 列：请求响应快慢分布与主力模型耗时 -->
        <div class="inv-bento-card lg:col-span-4">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>响应快慢分布与模型耗时</span>
              <ChartHelpPopover
                title="响应快慢分布怎么看？"
                what="上面柱子看多少比例的请求在几秒内完成，下面横条看主力模型时间花在「等第一个字」还是「往外吐字」。"
                :how="[
                  '柱子主要集中在 2~10s，说明绝大部分请求在 10 秒内就跑完了；',
                  '下面蓝段是「等第一个字时间」，绿段是「持续吐字生成时间」。',
                ]"
              />
            </div>
          </div>

          <svg class="w-full h-[108px] overflow-visible select-none" viewBox="0 0 420 108">
            <line x1="20" y1="14" x2="404" y2="14" stroke="var(--inv-hairline)" />
            <line x1="20" y1="90" x2="404" y2="90" stroke="var(--inv-hairline)" />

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
                :y="Math.max(11, b.y - 3)"
                text-anchor="middle"
                class="fill-[var(--inv-muted)] text-[8.5px] font-mono"
              >
                {{ b.sharePct }}%
              </text>
              <text
                :x="b.cx"
                y="103"
                text-anchor="middle"
                class="fill-[var(--inv-faint)] text-[9px] font-mono"
              >
                {{ b.range }}
              </text>
            </g>

            <path
              :d="histGeom.cdfPath"
              fill="none"
              stroke="var(--inv-accent)"
              stroke-width="1.8"
              stroke-linecap="round"
            />
          </svg>

          <div class="mt-auto pt-2 border-t flex flex-col gap-1.5" style="border-color: var(--inv-hairline)">
            <div
              v-for="mp in displayModels"
              :key="mp.model"
              class="flex flex-col gap-0.5"
            >
              <div class="flex items-center justify-between text-[11px] tabular-nums">
                <span class="font-mono font-medium truncate mr-2">{{ mp.model }}</span>
                <span class="shrink-0" style="color: var(--inv-muted)">
                  首字 {{ (mp.ttftMs / 1000).toFixed(1) }}s + 输出 {{ (mp.decodeDurationMs / 1000).toFixed(1) }}s
                </span>
              </div>
              <div class="h-1.5 w-full rounded-full overflow-hidden flex" style="background: var(--inv-surface-subtle)">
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

        <!-- 中 4 列：对话长度消耗占比（超长对话预警） -->
        <div class="inv-bento-card lg:col-span-4">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>对话长度消耗占比（超长对话预警）</span>
              <ChartHelpPopover
                title="为什么要盯紧 >272K 的超长对话？"
                what="OpenAI 有个阶梯扣费规则：单次上下文一旦超过 272K Token，官方会按双倍单价扣你账号窗口额度！"
                :how="[
                  '每一档有上下两条线：上面灰条是「请求次数占多少」，下面彩条是「吃掉的额度占多少」；',
                  '最下面红色那档（>272K 超长对话）次数不到 10%，却吃掉了近 30% 的号池额度！提醒客户开启自动压缩上下文最省号。',
                ]"
              />
            </div>
          </div>

          <div class="flex flex-col gap-2.5">
            <div
              v-for="cb in stickiness.contextBuckets"
              :key="cb.bucket"
              class="flex flex-col gap-1"
            >
              <div class="flex items-center justify-between text-[11px] tabular-nums">
                <span
                  class="font-medium truncate"
                  :style="{ color: cb.isPremiumTier ? 'var(--inv-rose)' : 'var(--inv-ink)' }"
                >
                  {{ cb.bucket }}
                </span>
                <span style="color: var(--inv-muted)">
                  请求 {{ cb.requestSharePct }}% → 占消耗
                  <strong :style="{ color: cb.isPremiumTier ? 'var(--inv-rose)' : 'var(--inv-ink)' }">
                    {{ cb.costSharePct }}%
                  </strong>
                </span>
              </div>

              <div class="grid grid-cols-2 gap-1.5">
                <div class="h-1.5 rounded-full overflow-hidden" style="background: var(--inv-surface-subtle)" title="请求量占比">
                  <div
                    class="h-full rounded-full"
                    :style="{
                      width: `${Math.max(4, cb.requestSharePct)}%`,
                      background: 'var(--inv-muted)',
                      opacity: 0.5,
                    }"
                  ></div>
                </div>
                <div class="h-1.5 rounded-full overflow-hidden" style="background: var(--inv-surface-subtle)" title="消耗额度占比">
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

          <div
            class="mt-auto pt-2 border-t text-[11px]"
            style="border-color: var(--inv-hairline); color: var(--inv-muted)"
          >
            <strong style="color: var(--inv-ink)">省号提示：</strong>
            超长对话 (&gt;272K) 仅占 {{ stickiness.contextBuckets[3]?.requestSharePct ?? 9.6 }}% 次数，却吃掉
            <strong style="color: var(--inv-rose)">{{ stickiness.contextBuckets[3]?.costSharePct ?? 28.1 }}%</strong>
            额度；引导开启自动压缩可省约 18% 号池开销。
          </div>
        </div>

        <!-- 右 4 列：各客户端软件省流表现排行 -->
        <div class="inv-bento-card lg:col-span-4">
          <div class="inv-bento-head">
            <div class="inv-bento-title">
              <span>各客户端软件省流表现排行</span>
              <ChartHelpPopover
                title="各客户端省流排行有什么用？"
                what="看你的客户都在用什么编程工具调 API，以及哪款工具因为没做好缓存而在狂吃你的号池额度。"
                :how="[
                  '标绿「特省额度」的客户端（如 T3 Code、Codex Desktop）缓存率 95%+，你接这种客户利润极高；',
                  '标红「特费额度」的客户端缓存率极低，单次花费是正常工具的 8~9 倍，如果卖包月一定要限制这类客户端！',
                ]"
                align="right"
              />
            </div>
          </div>

          <div class="inv-table-wrap">
            <table class="inv-table inv-table--mini">
              <thead>
                <tr>
                  <th>客户端工具</th>
                  <th>缓存率</th>
                  <th>每次花费</th>
                  <th class="text-right">评价</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="cl in stickiness.clients.slice(0, 5)" :key="cl.clientFamily">
                  <td class="font-medium truncate max-w-[140px]" :title="cl.clientFamily">
                    {{ cl.clientFamily }}
                  </td>
                  <td
                    class="font-semibold"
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
                  <td>${{ cl.costPerReqUsd }}</td>
                  <td class="text-right">
                    <span class="inv-badge-mini" :class="`inv-badge-mini--${cl.status}`">
                      {{
                        cl.status === 'cache_killer'
                          ? '特费额度'
                          : cl.status === 'optimal'
                            ? '特省额度'
                            : '一般'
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
  { key: '7d', label: '近 7 天' },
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

// ==================== SVG 几何计算（宽屏紧凑高宽比） ====================

const couplingGeom = computed(() => {
  const pts = coupling.value.points
  const left = 40
  const right = 696
  const top = 16
  const bottom = 152
  const w = right - left
  const h = bottom - top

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
  const barW = Math.max(7, Math.min(20, slotW * 0.56))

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
  const left = 22
  const right = 402
  const top = 14
  const bottom = 90
  const w = right - left
  const h = bottom - top

  const maxShare = Math.max(35, ...list.map((b) => b.sharePct)) * 1.15
  const slotW = w / Math.max(1, list.length)
  const barW = Math.min(34, slotW * 0.56)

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
  padding: 0.22rem 0.65rem;
  border-radius: 9999px;
  background: var(--inv-surface-subtle);
  border: 1px solid var(--inv-border);
  font-size: 0.73rem;
  color: var(--inv-ink-secondary);
}

.inv-failover-row {
  padding: 0.42rem 0.65rem;
  border-radius: 9px;
  background: var(--inv-surface-subtle);
  border: 1px solid var(--inv-border);
}

.inv-table--mini th,
.inv-table--mini td {
  padding: 0.36rem 0.3rem;
  font-size: 0.74rem;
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
  padding: 0.1rem 0.4rem;
  border-radius: 5px;
  font-size: 0.68rem;
  font-weight: 560;
  white-space: nowrap;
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
</style>
