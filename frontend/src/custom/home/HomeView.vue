<template>
  <div class="inv-home" :class="{ 'inv-home--dark': isDark }">
    <!-- 顶部环境建筑网格与钴靛蓝柔光 -->
    <div class="inv-home-ambient" aria-hidden="true"></div>
    <div class="inv-home-grid" aria-hidden="true"></div>

    <!-- 悬浮极简玻璃顶栏 -->
    <header class="inv-home-header">
      <div class="inv-home-nav">
        <RouterLink to="/home" class="inline-flex items-center">
          <InvergeLogo :size="25" subtitle="转反智能" />
        </RouterLink>

        <nav class="hidden md:flex items-center gap-8 text-[13px] font-medium inv-home-navlinks">
          <a href="#features">架构特性</a>
          <RouterLink to="/model-plaza">模型广场</RouterLink>
          <a href="#how-it-works">接入指南</a>
          <RouterLink to="/key-usage">额度查询</RouterLink>
        </nav>

        <div class="flex items-center gap-2.5">
          <button
            type="button"
            class="inv-home-theme-btn"
            :title="isDark ? '切换浅色模式' : '切换深色模式'"
            @click="toggleTheme"
          >
            <svg v-if="isDark" class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
            </svg>
            <svg v-else class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
              <path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />
            </svg>
          </button>

          <RouterLink :to="authTarget" class="inv-home-cta-sm">
            <span>{{ authLabel }}</span>
            <span aria-hidden="true">→</span>
          </RouterLink>
        </div>
      </div>
    </header>

    <!-- 首屏双栏建筑级主舞台（Hero Stage） -->
    <main class="inv-home-container">
      <section class="inv-hero">
        <!-- 左栏：企业级品牌叙事与核心行动点 -->
        <div class="inv-hero-copy">
          <div class="inv-hero-pill">
            <span class="inv-dot inv-dot--emerald"></span>
            <span>INVERGE COMPUTE FABRIC · 生产集群 99.91% 在线</span>
          </div>

          <h1 class="inv-hero-title">
            面向工程团队的高可用<br />
            <span class="inv-hero-title-accent">GPT 与 Codex</span> 算力网关
          </h1>

          <p class="inv-hero-desc">
            多账号池智能并发调度与独立静态住宅代理隔离，完整兼容 OpenAI Responses 与 Chat 接口协议。生产实测 95.1% Prompt 缓存命中率，按官方等价 0.30x 分组倍率透明结算。
          </p>

          <div class="inv-hero-actions">
            <RouterLink :to="authTarget" class="inv-btn-hero-primary">
              <span>{{ isAuthenticated ? '进入工作台' : '登录并获取密钥' }}</span>
              <span aria-hidden="true">→</span>
            </RouterLink>
            <RouterLink to="/model-plaza" class="inv-btn-hero-ghost">
              <span>浏览 12 款在线模型</span>
            </RouterLink>
          </div>

          <!-- 4 栏精密核心指标 -->
          <div class="inv-hero-metrics">
            <div v-for="item in heroMetrics" :key="item.label" class="inv-hero-metric">
              <div class="inv-hero-metric-val">{{ item.value }}</div>
              <div class="inv-hero-metric-label">{{ item.label }}</div>
            </div>
          </div>
        </div>

        <!-- 右栏：深色阳极氧化代码接入终端 + 实时路由遥测卡 -->
        <div class="inv-hero-showcase">
          <div class="inv-terminal">
            <div class="inv-terminal-bar">
              <div class="flex items-center gap-1.5">
                <span class="inv-term-dot"></span>
                <span class="inv-term-dot"></span>
                <span class="inv-term-dot"></span>
              </div>
              <div class="inv-terminal-tabs" role="tablist">
                <button
                  v-for="tab in codeTabs"
                  :key="tab.key"
                  type="button"
                  class="inv-terminal-tab"
                  :class="{ 'inv-terminal-tab--active': activeCodeTab === tab.key }"
                  @click="activeCodeTab = tab.key"
                >
                  {{ tab.label }}
                </button>
              </div>
              <button type="button" class="inv-terminal-copy" @click="copySnippet">
                {{ copied ? '已复制' : '复制' }}
              </button>
            </div>

            <pre class="inv-terminal-code"><code>{{ currentSnippet }}</code></pre>

            <div class="inv-terminal-footer">
              <div class="flex items-center gap-2">
                <span class="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400"></span>
                <span>TLS 1.3 · HTTP/2 Keep-Alive</span>
              </div>
              <span>272K 长上下文阶梯 · Prompt Cache 直通</span>
            </div>
          </div>

          <!-- 悬浮路由遥测底座卡 -->
          <div class="inv-telemetry-strip">
            <div class="inv-telemetry-cell">
              <span class="inv-telemetry-k">调度架构</span>
              <span class="inv-telemetry-v">37 节点负载均衡 · 429/503 无感切号</span>
            </div>
            <div class="inv-telemetry-cell">
              <span class="inv-telemetry-k">主力模型</span>
              <span class="inv-telemetry-v font-mono text-xs">gpt-6.3-astra · gpt-5.4 · o3-pro</span>
            </div>
          </div>
        </div>
      </section>

      <!-- 核心架构能力矩阵 (#features) -->
      <section id="features" class="inv-section">
        <div class="inv-section-head">
          <div class="inv-eyebrow">ARCHITECTURE &amp; RELIABILITY</div>
          <h2 class="inv-h2">为高强度 AI 编码与 Agent 负载而设计</h2>
        </div>

        <div class="inv-feature-grid">
          <article v-for="feat in features" :key="feat.index" class="inv-feature-card">
            <div class="inv-feature-idx">{{ feat.index }}</div>
            <h3 class="inv-feature-title">{{ feat.title }}</h3>
            <p class="inv-feature-desc">{{ feat.description }}</p>
          </article>
        </div>
      </section>

      <!-- 在线旗舰模型预览带 -->
      <section class="inv-section">
        <div class="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <div class="inv-eyebrow">MODEL CATALOG · CODEX-PRO 0.30X</div>
            <h2 class="inv-h2">12 款 GPT 与 Codex 模型即刻可用</h2>
          </div>
          <RouterLink to="/model-plaza" class="inv-link-action text-sm">
            <span>查看完整阶梯单价与上下文规格</span>
            <span aria-hidden="true">→</span>
          </RouterLink>
        </div>

        <div class="inv-models-grid">
          <RouterLink
            v-for="m in homeModels"
            :key="m.name"
            to="/model-plaza"
            class="inv-model-pill"
          >
            <span class="inline-flex items-center gap-2 font-mono text-xs font-medium">
              <span class="inv-dot inv-dot--indigo"></span>
              <span>{{ m.name }}</span>
            </span>
            <span class="inv-model-tag">{{ m.tag }}</span>
          </RouterLink>
        </div>
      </section>

      <!-- 三步极简接入 (#how-it-works) -->
      <section id="how-it-works" class="inv-section">
        <div class="inv-section-head">
          <div class="inv-eyebrow">QUICK INTEGRATION</div>
          <h2 class="inv-h2">三步完成零侵入迁移</h2>
        </div>

        <div class="inv-steps-grid">
          <div v-for="step in steps" :key="step.roman" class="inv-step-item">
            <span class="inv-step-num">0{{ step.roman === 'I' ? 1 : step.roman === 'II' ? 2 : 3 }}</span>
            <h3 class="inv-feature-title mt-3">{{ step.title }}</h3>
            <p class="inv-feature-desc mt-2">{{ step.description }}</p>
          </div>
        </div>
      </section>
    </main>

    <!-- 极简页脚 -->
    <footer class="inv-home-footer">
      <div class="inv-home-footer-inner">
        <div class="flex items-center gap-3">
          <InvergeLogo :size="20" :show-wordmark="false" />
          <span class="text-xs font-medium">{{ displayBrand }} · 转反智能</span>
          <span v-if="contactInfo" class="text-xs" style="color: var(--inv-faint)">
            · {{ contactInfo }}
          </span>
        </div>

        <div class="flex items-center gap-6 text-xs" style="color: var(--inv-muted)">
          <RouterLink to="/model-plaza" class="hover:opacity-80">模型广场</RouterLink>
          <RouterLink to="/key-usage" class="hover:opacity-80">额度查询</RouterLink>
          <RouterLink :to="authTarget" class="hover:opacity-80">{{ authLabel }}</RouterLink>
        </div>
      </div>
    </footer>
  </div>
</template>

<script setup lang="ts">
import '@/custom/shared/executive.css'
import { computed, onMounted, ref } from 'vue'
import { useAppStore, useAuthStore } from '@/stores'
import InvergeLogo from '@/custom/shared/InvergeLogo.vue'
import { INVERGE_BRAND, resolveBrandDisplayName } from '@/custom/shared/brand'
import { features, homeModels, steps } from './lib/content'

const authStore = useAuthStore()
const appStore = useAppStore()

const isDark = ref(document.documentElement.classList.contains('dark'))
const activeCodeTab = ref<'cli' | 'python' | 'ts'>('cli')
const copied = ref(false)

const displayBrand = computed(() =>
  resolveBrandDisplayName(appStore.cachedPublicSettings?.site_name || appStore.siteName),
)
const contactInfo = computed(
  () => appStore.cachedPublicSettings?.contact_info || appStore.contactInfo || '',
)
const isAuthenticated = computed(() => authStore.isAuthenticated)
const dashboardPath = computed(() =>
  authStore.isAdmin ? '/admin/dashboard' : '/dashboard',
)
const authTarget = computed(() => (isAuthenticated.value ? dashboardPath.value : '/login'))
const authLabel = computed(() => (isAuthenticated.value ? '进入控制台' : '登录控制台'))

const endpointUrl = computed(() => {
  const configured = appStore.cachedPublicSettings?.api_base_url?.trim()
  if (!configured) return INVERGE_BRAND.defaultEndpoint
  return configured.endsWith('/v1') ? configured : `${configured.replace(/\/+$/, '')}/v1`
})

const heroMetrics = [
  { value: '0.30x', label: '分组透明倍率' },
  { value: '95.1%', label: '实测缓存命中' },
  { value: '12 款', label: 'GPT / Codex 模型' },
  { value: '99.9%', label: '无感故障自愈' },
]

const codeTabs = [
  { key: 'cli' as const, label: 'Codex / T3' },
  { key: 'python' as const, label: 'Python' },
  { key: 'ts' as const, label: 'TypeScript' },
]

const currentSnippet = computed(() => {
  const base = endpointUrl.value
  if (activeCodeTab.value === 'cli') {
    return `# ~/.codex/config.toml 或环境变量直连
export OPENAI_BASE_URL="${base}"
export OPENAI_API_KEY="sk-inv-your-api-key"

codex --model gpt-6.3-astra "审计并优化当前仓库性能瓶颈"`
  }
  if (activeCodeTab.value === 'python') {
    return `from openai import OpenAI

client = OpenAI(
    base_url="${base}",
    api_key="sk-inv-your-api-key",
)

resp = client.responses.create(
    model="gpt-6.3-astra",
    input="构建生产级高并发算力成本分析模型",
)`
  }
  return `import OpenAI from 'openai'

const client = new OpenAI({
  baseURL: '${base}',
  apiKey: process.env.INVERGE_API_KEY,
})

const response = await client.responses.create({
  model: 'gpt-5.4',
  input: '分析 272K 长上下文缓存命中效率',
})`
})

async function copySnippet() {
  try {
    await navigator.clipboard.writeText(currentSnippet.value)
    copied.value = true
    setTimeout(() => {
      copied.value = false
    }, 1600)
  } catch {
    // 忽略剪切板权限异常
  }
}

function initTheme() {
  const savedTheme = localStorage.getItem('theme')
  isDark.value =
    savedTheme === 'dark' ||
    (!savedTheme && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', isDark.value)
}

function toggleTheme() {
  isDark.value = !isDark.value
  document.documentElement.classList.toggle('dark', isDark.value)
  localStorage.setItem('theme', isDark.value ? 'dark' : 'light')
}

onMounted(() => {
  initTheme()
  authStore.checkAuth()
  if (!appStore.publicSettingsLoaded) {
    appStore.fetchPublicSettings()
  }
})
</script>

<style scoped>
.inv-home {
  position: relative;
  min-height: 100vh;
  background-color: var(--inv-stage-bg);
  color: var(--inv-ink);
  font-family: var(--inv-font-sans);
  overflow-x: clip;
}

.inv-home-ambient {
  pointer-events: none;
  position: absolute;
  inset: 0 0 auto 0;
  height: 620px;
  background:
    radial-gradient(880px 380px at 22% 0%, rgba(67, 56, 202, 0.09), transparent 72%),
    radial-gradient(700px 340px at 82% 8%, rgba(79, 70, 229, 0.06), transparent 70%);
}

.inv-home--dark .inv-home-ambient {
  background:
    radial-gradient(880px 420px at 22% 0%, rgba(99, 102, 241, 0.18), transparent 72%),
    radial-gradient(700px 340px at 82% 8%, rgba(67, 56, 202, 0.14), transparent 70%);
}

.inv-home-grid {
  pointer-events: none;
  position: absolute;
  inset: 0 0 auto 0;
  height: 640px;
  background-image:
    linear-gradient(var(--inv-hairline) 1px, transparent 1px),
    linear-gradient(90deg, var(--inv-hairline) 1px, transparent 1px);
  background-size: 64px 64px;
  opacity: 0.55;
  mask-image: radial-gradient(ellipse at 50% 15%, black 25%, transparent 78%);
}

.inv-home-header {
  position: sticky;
  top: 0;
  z-index: 40;
  backdrop-filter: blur(16px);
  background-color: color-mix(in oklab, var(--inv-stage-bg) 82%, transparent);
  border-bottom: 1px solid var(--inv-hairline);
}

.inv-home-nav {
  max-width: 1280px;
  margin: 0 auto;
  height: 4.25rem;
  padding: 0 1.5rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.inv-home-navlinks a {
  color: var(--inv-muted);
  transition: color 0.15s ease;
}

.inv-home-navlinks a:hover {
  color: var(--inv-ink);
}

.inv-home-theme-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.125rem;
  height: 2.125rem;
  border-radius: 9px;
  border: 1px solid var(--inv-border);
  color: var(--inv-ink-secondary);
  background: var(--inv-stage-bg);
  transition: border-color 0.15s ease;
}

.inv-home-theme-btn:hover {
  border-color: var(--inv-border-strong);
}

.inv-home-cta-sm {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.45rem 0.95rem;
  border-radius: 9px;
  font-size: 0.8125rem;
  font-weight: 560;
  background: var(--inv-ink);
  color: var(--inv-stage-bg);
  transition: opacity 0.15s ease;
}

.inv-home-cta-sm:hover {
  opacity: 0.88;
}

.inv-home-container {
  position: relative;
  z-index: 10;
  max-width: 1280px;
  margin: 0 auto;
  padding: 0 1.5rem;
}

.inv-hero {
  padding: 4.25rem 0 4.5rem;
  display: grid;
  grid-template-columns: 1fr;
  gap: 3rem;
  align-items: center;
}

@media (min-width: 1040px) {
  .inv-hero {
    padding: 5.5rem 0 5.5rem;
    grid-template-columns: minmax(0, 1.08fr) minmax(0, 0.96fr);
    gap: 3.75rem;
  }
}

.inv-hero-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.35rem 0.75rem;
  border-radius: 9999px;
  background: var(--inv-surface-subtle);
  border: 1px solid var(--inv-border);
  font-family: var(--inv-font-mono);
  font-size: 0.6875rem;
  font-weight: 560;
  letter-spacing: 0.08em;
  color: var(--inv-ink-secondary);
}

.inv-hero-title {
  margin-top: 1.375rem;
  font-size: clamp(2.125rem, 3.8vw, 3.25rem);
  font-weight: 650;
  letter-spacing: -0.035em;
  line-height: 1.16;
  color: var(--inv-ink);
}

.inv-hero-title-accent {
  color: var(--inv-accent);
}

.inv-hero-desc {
  margin-top: 1.25rem;
  max-width: 34rem;
  font-size: 0.96875rem;
  line-height: 1.72;
  color: var(--inv-muted);
}

.inv-hero-actions {
  margin-top: 2rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.875rem;
}

.inv-btn-hero-primary {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1.35rem;
  border-radius: 11px;
  font-size: 0.875rem;
  font-weight: 580;
  background: var(--inv-ink);
  color: var(--inv-stage-bg);
  box-shadow: 0 4px 14px rgba(15, 23, 42, 0.12);
  transition: opacity 0.15s ease;
}

.inv-btn-hero-primary:hover {
  opacity: 0.9;
}

.inv-btn-hero-ghost {
  display: inline-flex;
  align-items: center;
  padding: 0.75rem 1.25rem;
  border-radius: 11px;
  font-size: 0.875rem;
  font-weight: 530;
  background: var(--inv-stage-bg);
  color: var(--inv-ink-secondary);
  border: 1px solid var(--inv-border-strong);
  transition: background-color 0.15s ease, color 0.15s ease;
}

.inv-btn-hero-ghost:hover {
  background: var(--inv-surface-subtle);
  color: var(--inv-ink);
}

.inv-hero-metrics {
  margin-top: 2.75rem;
  padding-top: 1.75rem;
  border-top: 1px solid var(--inv-hairline);
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.25rem 1.5rem;
}

@media (min-width: 640px) {
  .inv-hero-metrics {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.inv-hero-metric-val {
  font-size: 1.5rem;
  font-weight: 630;
  letter-spacing: -0.03em;
  color: var(--inv-ink);
  font-variant-numeric: tabular-nums;
}

.inv-hero-metric-label {
  margin-top: 0.25rem;
  font-size: 0.75rem;
  color: var(--inv-muted);
}

/* 右侧深色代码与遥测展示舱 */
.inv-hero-showcase {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
}

.inv-terminal {
  border-radius: 18px;
  background: #0b0d14;
  border: 1px solid rgba(255, 255, 255, 0.1);
  box-shadow:
    0 24px 54px -18px rgba(15, 23, 42, 0.28),
    0 1px 3px rgba(15, 23, 42, 0.08);
  overflow: hidden;
  color: #e2e8f0;
}

.inv-terminal-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.75rem 1.125rem;
  background: rgba(255, 255, 255, 0.03);
  border-bottom: 1px solid rgba(255, 255, 255, 0.07);
}

.inv-term-dot {
  width: 9px;
  height: 9px;
  border-radius: 9999px;
  background: rgba(255, 255, 255, 0.16);
}

.inv-terminal-tabs {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.inv-terminal-tab {
  padding: 0.25rem 0.65rem;
  border-radius: 6px;
  font-size: 0.72rem;
  font-weight: 520;
  color: #94a3b8;
  transition: color 0.14s ease, background-color 0.14s ease;
}

.inv-terminal-tab:hover {
  color: #f1f5f9;
}

.inv-terminal-tab--active {
  background: rgba(99, 102, 241, 0.2);
  color: #c7d2fe;
}

.inv-terminal-copy {
  font-size: 0.72rem;
  font-weight: 540;
  color: #818cf8;
}

.inv-terminal-code {
  padding: 1.35rem 1.35rem;
  margin: 0;
  font-family: var(--inv-font-mono);
  font-size: 0.78125rem;
  line-height: 1.7;
  color: #e2e8f0;
  overflow-x: auto;
}

.inv-terminal-footer {
  padding: 0.65rem 1.125rem;
  background: rgba(255, 255, 255, 0.02);
  border-top: 1px solid rgba(255, 255, 255, 0.06);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  font-size: 0.7rem;
  color: #64748b;
}

.inv-telemetry-strip {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.75rem;
}

.inv-telemetry-cell {
  padding: 0.85rem 1rem;
  border-radius: 13px;
  background: var(--inv-surface-subtle);
  border: 1px solid var(--inv-border);
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.inv-telemetry-k {
  font-size: 0.6875rem;
  color: var(--inv-faint);
}

.inv-telemetry-v {
  font-size: 0.8125rem;
  font-weight: 540;
  color: var(--inv-ink);
}

/* 下方内容区块 */
.inv-section {
  padding: 4rem 0;
  border-top: 1px solid var(--inv-hairline);
}

.inv-section-head {
  margin-bottom: 2.25rem;
}

.inv-h2 {
  margin-top: 0.45rem;
  font-size: clamp(1.375rem, 2.2vw, 1.75rem);
  font-weight: 620;
  letter-spacing: -0.025em;
  color: var(--inv-ink);
}

.inv-feature-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.25rem;
}

@media (min-width: 768px) {
  .inv-feature-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (min-width: 1120px) {
  .inv-feature-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.inv-feature-card {
  padding: 1.5rem;
  border-radius: 16px;
  background: var(--inv-surface-subtle);
  border: 1px solid var(--inv-border);
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.inv-feature-idx {
  font-family: var(--inv-font-mono);
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--inv-accent);
}

.inv-feature-title {
  font-size: 0.96875rem;
  font-weight: 600;
  letter-spacing: -0.015em;
  color: var(--inv-ink);
}

.inv-feature-desc {
  font-size: 0.825rem;
  line-height: 1.65;
  color: var(--inv-muted);
}

.inv-models-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 0.75rem;
}

.inv-model-pill {
  padding: 0.8rem 1rem;
  border-radius: 12px;
  background: var(--inv-stage-bg);
  border: 1px solid var(--inv-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.inv-model-pill:hover {
  border-color: var(--inv-accent);
  background: var(--inv-surface-subtle);
}

.inv-model-tag {
  font-size: 0.6875rem;
  color: var(--inv-faint);
}

.inv-steps-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 2rem;
}

@media (min-width: 768px) {
  .inv-steps-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 2.5rem;
  }
}

.inv-step-item {
  padding-top: 1.25rem;
  border-top: 2px solid var(--inv-hairline);
}

.inv-step-num {
  font-family: var(--inv-font-mono);
  font-size: 0.75rem;
  font-weight: 650;
  color: var(--inv-accent);
}

.inv-home-footer {
  border-top: 1px solid var(--inv-hairline);
  padding: 2rem 1.5rem;
}

.inv-home-footer-inner {
  max-width: 1280px;
  margin: 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}
</style>
