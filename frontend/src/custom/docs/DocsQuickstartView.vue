<template>
  <DocsShell active="quickstart">
    <h1>快速开始</h1>
    <p class="docs-lede">注册账号、创建 API Key，并为 Codex 完成配置。</p>
    <p>只需四步，就能让 Codex 通过 Inverge AI 调用模型。</p>

    <div class="docs-steps" aria-label="快速开始步骤">
      <div>
        <div class="docs-step-head">
          <span class="docs-step-num">1</span>
          <span class="docs-step-title">注册账号</span>
        </div>
        <p>访问 <RouterLink to="/login">登录页</RouterLink> 注册并登录账号。</p>
      </div>

      <div>
        <div class="docs-step-head">
          <span class="docs-step-num">2</span>
          <span class="docs-step-title">账户充值</span>
        </div>
        <p>
          在 <RouterLink to="/redeem">充值与订阅</RouterLink> 页面为账户充值。各分组的倍率与价格见
          <RouterLink to="/model-plaza">模型广场</RouterLink>，实际扣费以控制台为准。
        </p>
      </div>

      <div>
        <div class="docs-step-head">
          <span class="docs-step-num">3</span>
          <span class="docs-step-title">创建 API Key</span>
        </div>
        <p>
          打开 <RouterLink to="/keys">API 密钥</RouterLink> 页面，新建一个 API Key，并选择包含你所需模型的分组。
        </p>
        <p>
          不确定选哪个分组？先在 <RouterLink to="/model-plaza">模型广场</RouterLink> 确认模型所在的分组，再创建 Key。
        </p>
        <div class="docs-note">API Key 相当于账户密码。请勿泄露，也不要提交到公开的代码仓库。</div>
      </div>

      <div>
        <div class="docs-step-head">
          <span class="docs-step-num">4</span>
          <span class="docs-step-title">配置 CLI 工具</span>
        </div>
        <p>选择你要使用的工具，按对应页面完成安装和配置。</p>
      </div>
    </div>

    <h2 id="tools">选择你的工具</h2>
    <RouterLink to="/docs/codex" class="docs-cta-card">
      <div>
        <div class="docs-cta-title">Codex</div>
        <div class="docs-cta-desc">OpenAI 官方编程助手，支持命令行与桌面应用</div>
      </div>
      <span>查看教程 →</span>
    </RouterLink>

    <h2 id="endpoints">请求地址</h2>
    <p>Codex 使用 OpenAI Responses 接口格式，配置时请注意请求地址：</p>
    <table class="docs-config-table" aria-label="请求地址">
      <thead>
        <tr>
          <th>工具</th>
          <th>接口格式</th>
          <th>请求地址</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Codex</td>
          <td>OpenAI Responses</td>
          <td><code>https://api.zhuanfan.top/v1</code></td>
        </tr>
      </tbody>
    </table>
    <p class="docs-muted">Codex 的请求地址需要在末尾加 <code>/v1</code>。</p>

    <h2 id="lines">选择线路</h2>
    <p>
      Inverge AI 提供两个域名，接口和 API Key 完全通用。上表以默认地址为例，换成其他域名时，只替换域名部分，路径保持不变：
    </p>
    <table class="docs-config-table" aria-label="线路选择">
      <thead>
        <tr>
          <th>线路</th>
          <th>域名</th>
          <th>适合场景</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>默认</td>
          <td><code>https://api.zhuanfan.top</code></td>
          <td>大多数情况</td>
        </tr>
        <tr>
          <td>CF 优化</td>
          <td><code>https://apicf.zhuanfan.top</code></td>
          <td>经 Cloudflare 加速，适合海外网络或开着代理时使用</td>
        </tr>
      </tbody>
    </table>
    <p>
      例如 Codex 使用 CF 优化线路时，请求地址填 <code>https://apicf.zhuanfan.top/v1</code>。
    </p>
    <p class="docs-muted">默认地址连接慢或不稳定时，换另一条试试，选延迟最低的即可。</p>

    <h2 id="direct-api">直接调用 API</h2>
    <p>
      如果你在自己的代码中调用模型，可以使用 OpenAI 官方 SDK，把 <code>base_url</code>
      换成 Inverge AI 即可：
    </p>

    <div class="docs-os-tabs" role="tablist" aria-label="示例语言">
      <button
        v-for="lang in languages"
        :key="lang.key"
        type="button"
        role="tab"
        class="docs-os-tab"
        :class="{ 'docs-os-tab--active': activeLang === lang.key }"
        :aria-selected="activeLang === lang.key"
        @click="activeLang = lang.key"
      >
        {{ lang.label }}
      </button>
    </div>

    <DocsCodeBlock v-if="activeLang === 'python'" :code="pythonExample" />
    <DocsCodeBlock v-else :code="curlExample" />

    <p class="docs-muted">
      可用的模型 ID 以 <RouterLink to="/model-plaza">模型广场</RouterLink> 为准。
    </p>
  </DocsShell>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import DocsShell from './components/DocsShell.vue'
import DocsCodeBlock from './components/DocsCodeBlock.vue'

const languages = [
  { key: 'python', label: 'Python' },
  { key: 'curl', label: 'cURL' }
] as const

const activeLang = ref<'python' | 'curl'>('python')

const pythonExample = `from openai import OpenAI

client = OpenAI(
    base_url="https://api.zhuanfan.top/v1",
    api_key="your-api-key-here",
)
resp = client.chat.completions.create(
    model="gpt-6.1-sol",
    messages=[{"role": "user", "content": "你好"}],
)
print(resp.choices[0].message.content)`

const curlExample = `curl https://api.zhuanfan.top/v1/chat/completions \\
  -H "Authorization: Bearer $INVERGE_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"gpt-6.1-sol","messages":[{"role":"user","content":"你好"}]}'`
</script>
