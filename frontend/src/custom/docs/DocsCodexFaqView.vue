<template>
  <DocsShell active="faq">
    <h1>Codex 常见问题</h1>
    <p class="docs-lede">使用 Inverge AI 配置 Codex 时的常见问题。</p>

    <h2 id="install-update">安装与更新</h2>

    <h3>提示命令未找到</h3>
    <p>
      安装完成后需要<strong>打开一个新的终端窗口</strong>再运行 <code>codex</code>。
      使用官方安装脚本或 Homebrew 安装的，重新运行一次安装命令即可。
      使用 npm 安装的，确认 npm 全局目录已加入 PATH：
    </p>
    <DocsCodeBlock :code="npmPathCommands" />

    <h3>如何更新 Codex</h3>
    <p><strong>官方安装脚本：</strong>重新运行安装命令即可更新到最新版</p>
    <p><strong>Homebrew：</strong><code>brew upgrade --cask codex</code></p>
    <p><strong>npm：</strong><code>npm i -g @openai/codex@latest --registry=https://registry.npmmirror.com</code></p>

    <h3>安装失败</h3>
    <p>
      官方安装脚本需要访问 <code>chatgpt.com</code>，无法访问时改用 npm 国内镜像。
      npm 方式需要 Node.js 18 或更高版本。
    </p>

    <h2 id="configuration">配置问题</h2>

    <h3>配置文件在哪里</h3>
    <p>
      <strong>macOS/Linux：</strong><code>~/.codex/</code><br />
      <strong>Windows：</strong><code>C:\Users\你的用户名\.codex\</code>
      （在 WSL 中使用时为 WSL 内的 <code>~/.codex/</code>）
    </p>
    <p>
      需要 <code>config.toml</code> 和 <code>auth.json</code> 两个文件。
      Windows 下用记事本新建文件时，注意文件名不要变成 <code>config.toml.txt</code>。
    </p>

    <h3>请求地址要不要加 /v1</h3>
    <p>
      要。Codex 使用 OpenAI 格式，请求地址<strong>必须</strong>以 <code>/v1</code> 结尾，且只写一次：
    </p>
    <DocsCodeBlock code='base_url = "https://api.zhuanfan.top/v1"' />
    <p class="docs-muted">
      如需 CF 优化线路，可使用 <code>https://apicf.zhuanfan.top/v1</code>。
      报错中出现 <code>/v1/v1/responses</code>，说明 <code>/v1</code> 写了两次。
    </p>

    <h3>auth.json 怎么写</h3>
    <p><code>auth.json</code> 中填写完整的 API Key，不是环境变量名：</p>
    <DocsCodeBlock :code="authJsonExample" />

    <h3>修改配置后不生效</h3>
    <p>
      <code>model_provider</code>、<code>model</code> 等顶层配置必须写在
      <code>[model_providers.custom]</code> 这一行<strong>之前</strong>，写在后面会被当作
      <code>custom</code> 的子配置
    </p>
    <p>
      <code>model_provider</code> 的值必须和 <code>[model_providers.xxx]</code> 中的名称完全一致
    </p>
    <p>
      服务商配置只在用户目录的 <code>~/.codex/config.toml</code> 中生效，写在项目目录
      <code>.codex/config.toml</code> 中会被忽略
    </p>
    <p>修改后需要退出并重新启动 Codex</p>

    <h3>开启联网搜索</h3>
    <p>在 <code>config.toml</code> 开头加入：</p>
    <DocsCodeBlock code='web_search = "live"' />
    <p class="docs-muted">
      可选值：<code>"live"</code>（实时联网搜索）、<code>"cached"</code>（默认，使用缓存索引）、
      <code>"disabled"</code>（关闭搜索）。
    </p>

    <h3>配置全局提示词</h3>
    <p>
      在 <code>~/.codex/</code> 目录下新建 <code>AGENTS.md</code>，写入你的提示词，重启 Codex 后生效。
    </p>

    <h2 id="models">模型使用</h2>

    <h3>如何切换模型</h3>
    <p><strong>修改配置文件：</strong>修改 <code>config.toml</code> 中 <code>model</code> 的值，保存后重启 Codex</p>
    <p>
      <strong>启动时指定：</strong>
      <code>codex -m gpt-6.1-sol -c model_reasoning_effort="high"</code>
    </p>
    <p><strong>会话中切换：</strong>在对话界面输入 <code>/model</code></p>
    <p>
      可用的模型 ID 以 <RouterLink to="/model-plaza">模型广场</RouterLink> 为准。
    </p>

    <h3>常用命令</h3>
    <table class="docs-config-table" aria-label="Codex 常用命令">
      <thead>
        <tr>
          <th>命令</th>
          <th>说明</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>/model</td>
          <td>切换模型和思考强度</td>
        </tr>
        <tr>
          <td>/review</td>
          <td>审查当前改动</td>
        </tr>
        <tr>
          <td>/resume</td>
          <td>继续历史会话</td>
        </tr>
        <tr>
          <td>/compact</td>
          <td>压缩上下文</td>
        </tr>
        <tr>
          <td>/mcp</td>
          <td>查看 MCP 工具</td>
        </tr>
      </tbody>
    </table>

    <h2 id="troubleshooting">错误排查</h2>

    <h3>401 Unauthorized</h3>
    <p><strong>检查环境变量冲突：</strong>系统中已有的 <code>OPENAI_API_KEY</code>、<code>OPENAI_BASE_URL</code> 环境变量可能覆盖配置文件。</p>
    <DocsCodeBlock filename="macOS / Linux" code="env | grep OPENAI" />
    <DocsCodeBlock filename="Windows CMD" :code="winEnvCheck" />
    <p>
      如有输出，macOS/Linux 从 <code>~/.zshrc</code> 或 <code>~/.bashrc</code> 中删除对应的
      <code>export</code> 行；Windows 运行 <code>setx OPENAI_API_KEY ""</code> 和
      <code>setx OPENAI_BASE_URL ""</code> 清除。然后重新打开终端。
    </p>
    <p><strong>检查配置文件：</strong></p>
    <p><code>auth.json</code> 中的 API Key 是否完整、没有多余空格</p>
    <p>Key 所在分组是否包含当前使用的模型</p>

    <h3>提示模型不存在</h3>
    <p>
      <code>model</code> 填写的模型 ID 不在 Key 所在分组中。到
      <RouterLink to="/model-plaza">模型广场</RouterLink> 核对准确的模型 ID 和可用分组。
    </p>

    <h3>Connection failed 或 stream disconnected</h3>
    <p>检查本机网络是否通畅</p>
    <p>关闭代理工具后重试</p>
    <p>只在 VS Code 扩展中出错时，先在命令行中测试，再重启 VS Code</p>

    <h3>Windows 终端中文乱码</h3>
    <p>按 <code>Win + R</code>，输入 <code>intl.cpl</code> 回车</p>
    <p>切换到「管理」选项卡，点击「更改系统区域设置」</p>
    <p>勾选「Beta 版: 使用 Unicode UTF-8 提供全球语言支持」</p>
    <p>确定后重启电脑</p>

    <h2 id="contact">仍未解决？</h2>
    <RouterLink to="/dashboard" class="docs-cta-card">
      <div>
        <div class="docs-cta-title">返回控制台</div>
        <div class="docs-cta-desc">以上方法都无法解决时，请联系站点管理员</div>
      </div>
      <span>返回 →</span>
    </RouterLink>
  </DocsShell>
</template>

<script setup lang="ts">
import DocsShell from './components/DocsShell.vue'
import DocsCodeBlock from './components/DocsCodeBlock.vue'

const npmPathCommands = `npm config get prefix
# 把输出目录下的 bin 加入 PATH，例如：
echo 'export PATH="$(npm config get prefix)/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc`

const authJsonExample = `{
  "OPENAI_API_KEY": "your-api-key-here"
}`

const winEnvCheck = `echo %OPENAI_API_KEY%
echo %OPENAI_BASE_URL%`
</script>
