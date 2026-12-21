<template>
  <DocsShell active="install">
    <h1>Codex 安装与配置</h1>
    <p class="docs-lede">安装 Codex，并配置为使用 Inverge AI。</p>

    <h2 id="install">安装</h2>

    <div class="docs-os-tabs" role="tablist" aria-label="操作系统">
      <button
        v-for="os in osTabs"
        :key="os.key"
        type="button"
        role="tab"
        class="docs-os-tab"
        :class="{ 'docs-os-tab--active': activeOs === os.key }"
        :aria-selected="activeOs === os.key"
        @click="activeOs = os.key"
      >
        {{ os.label }}
      </button>
    </div>

    <template v-if="activeOs === 'macos'">
      <div class="docs-method-title">方法一：官方安装脚本（推荐）</div>
      <DocsCodeBlock :code="installMacos[0]" />

      <div class="docs-method-title">方法二：Homebrew</div>
      <DocsCodeBlock :code="installMacos[1]" />

      <div class="docs-method-title">方法三：npm（国内镜像）</div>
      <DocsCodeBlock :code="installMacos[2]" />
    </template>

    <template v-else-if="activeOs === 'windows'">
      <div class="docs-method-title">方法一：官方安装脚本（推荐）</div>
      <p>在 PowerShell 中运行：</p>
      <DocsCodeBlock :code="installWindows[0]" />

      <div class="docs-method-title">方法二：npm（国内镜像）</div>
      <DocsCodeBlock :code="installWindows[1]" />

      <div class="docs-note">
        习惯在 WSL 中开发，也可以在 WSL 终端里按 Linux 方式安装，此时配置文件位于 WSL 内的 <code>~/.codex/</code>。
      </div>
    </template>

    <template v-else>
      <div class="docs-method-title">方法一：官方安装脚本（推荐）</div>
      <DocsCodeBlock :code="installLinux[0]" />

      <div class="docs-method-title">方法二：npm（国内镜像）</div>
      <DocsCodeBlock :code="installLinux[1]" />
    </template>

    <p>
      官方安装脚本从 <code>chatgpt.com</code> 下载。网络无法访问时改用 npm 国内镜像，npm 方式需要先准备 Node.js 环境。
    </p>

    <h3>确认安装</h3>
    <p>安装完成后，<strong>打开一个新的终端窗口</strong>，确认安装成功：</p>
    <DocsCodeBlock code="codex --version" />

    <h2 id="create-key">创建 API Key</h2>
    <p>
      在 <RouterLink to="/keys">API 密钥</RouterLink> 页面新建一个 Key，分组选择包含 Codex 模型的分组，例如
      <code>Codex-Pro</code>。各分组区别见 <RouterLink to="/model-plaza">模型广场</RouterLink>。
    </p>

    <h2 id="configure">配置</h2>
    <p>配置文件位于：</p>
    <p>
      <strong>macOS/Linux：</strong><code>~/.codex/</code><br />
      <strong>Windows：</strong><code>C:\Users\你的用户名\.codex\</code>
    </p>
    <p>需要两个文件，目录或文件不存在时新建。</p>

    <div class="docs-note">
      <strong>如果 <code>config.toml</code> 里已经有 <code>model_provider</code>：</strong>
      沿用原来的值（多数是 <code>custom</code>）；没有 <code>model_provider</code> 时才新增
      <code>model_provider = "custom"</code>。下方 <code>[model_providers.custom]</code>
      的表名要与 <code>model_provider</code> 保持一致。
    </div>

    <div class="docs-step-head">
      <span class="docs-step-num">1</span>
      <span class="docs-step-title">创建 config.toml</span>
    </div>
    <DocsCodeBlock filename="config.toml" :code="configToml" />

    <div class="docs-note">
      需要 CF 优化线路时，把 <code>base_url</code> 改为 <code>https://apicf.zhuanfan.top/v1</code>。
    </div>

    <div class="docs-step-head">
      <span class="docs-step-num">2</span>
      <span class="docs-step-title">创建 auth.json</span>
    </div>
    <DocsCodeBlock filename="auth.json" :code="authJson" />
    <p>将 <code>your-api-key-here</code> 替换为你的 API Key。</p>

    <table class="docs-config-table" aria-label="Codex 配置项说明">
      <thead>
        <tr>
          <th>配置项</th>
          <th>说明</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>model_provider</td>
          <td>
            使用的服务商，必须和下方 <code>[model_providers.custom]</code> 中的名称一致
          </td>
        </tr>
        <tr>
          <td>base_url</td>
          <td>Inverge AI 请求地址，<strong>必须</strong>以 <code>/v1</code> 结尾</td>
        </tr>
        <tr>
          <td>wire_api</td>
          <td>接口格式，固定为 <code>responses</code></td>
        </tr>
        <tr>
          <td>requires_openai_auth</td>
          <td>从 <code>auth.json</code> 读取 API Key</td>
        </tr>
      </tbody>
    </table>

    <h2 id="verify">验证</h2>
    <p>
      在终端运行 <code>codex</code>，看到对话界面并能正常回复即配置完成：
    </p>
    <DocsCodeBlock code="codex" />
    <p class="docs-muted">
      ChatGPT 桌面应用的 Codex 模式、Codex 的 VS Code 扩展与命令行共用
      <code>~/.codex/</code> 下的这份配置，配置一次即可通用。
    </p>

    <h2 id="troubleshoot">遇到问题</h2>
    <RouterLink to="/docs/codex/faq" class="docs-cta-card">
      <div>
        <div class="docs-cta-title">Codex 常见问题</div>
        <div class="docs-cta-desc">安装、配置与错误排查</div>
      </div>
      <span>查看 →</span>
    </RouterLink>
  </DocsShell>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import DocsShell from './components/DocsShell.vue'
import DocsCodeBlock from './components/DocsCodeBlock.vue'

const osTabs = [
  { key: 'macos', label: 'macOS' },
  { key: 'windows', label: 'Windows' },
  { key: 'linux', label: 'Linux' }
] as const

const activeOs = ref<'macos' | 'windows' | 'linux'>('macos')

const installMacos = [
  'curl -fsSL https://chatgpt.com/codex/install.sh | sh',
  'brew install --cask codex',
  'npm i -g @openai/codex --registry=https://registry.npmmirror.com'
]

const installWindows = [
  'powershell -ExecutionPolicy ByPass -c "irm https://chatgpt.com/codex/install.ps1 | iex"',
  'npm i -g @openai/codex --registry=https://registry.npmmirror.com'
]

const installLinux = [
  'curl -fsSL https://chatgpt.com/codex/install.sh | sh',
  'npm i -g @openai/codex --registry=https://registry.npmmirror.com'
]

const configToml = `model_provider = "custom"

[model_providers.custom]
name = "custom"
base_url = "https://api.zhuanfan.top/v1"
wire_api = "responses"
requires_openai_auth = true`

const authJson = `{
  "OPENAI_API_KEY": "your-api-key-here"
}`
</script>
