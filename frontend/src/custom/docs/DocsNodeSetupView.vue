<template>
  <DocsShell active="nodejs">
    <h1>Node.js 环境配置</h1>
    <p class="docs-lede">通过 npm 安装 Codex 前的 Node.js 环境准备。</p>
    <p>
      通过 npm 方式安装的 Codex 需要 Node.js 18 或更高版本。使用官方安装脚本或 Homebrew 安装时不需要 Node.js。
    </p>

    <h2 id="check">检查是否已安装</h2>
    <DocsCodeBlock :code="checkCommands" />
    <p>
      能输出版本号且 Node.js 版本不低于 <code>v18</code>，即可跳过本页。
    </p>

    <h2 id="install">安装 Node.js</h2>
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
      <div class="docs-method-title">方法一：Homebrew（推荐）</div>
      <DocsCodeBlock code="brew install node" />

      <div class="docs-method-title">方法二：官方安装包</div>
      <p>
        从 <a href="https://nodejs.org/" target="_blank" rel="noopener noreferrer">Node.js 官网</a>
        下载 LTS 版本的 <code>.pkg</code> 安装包，双击安装。
      </p>
    </template>

    <template v-else-if="activeOs === 'windows'">
      <div class="docs-method-title">方法一：WinGet（推荐）</div>
      <DocsCodeBlock code="winget install OpenJS.NodeJS.LTS" />

      <div class="docs-method-title">方法二：官方安装包</div>
      <p>
        从 <a href="https://nodejs.org/" target="_blank" rel="noopener noreferrer">Node.js 官网</a>
        下载 LTS 版本的 <code>.msi</code> 安装包，按提示安装。
      </p>
    </template>

    <template v-else>
      <div class="docs-method-title">推荐使用 nvm 安装，不需要 sudo：</div>
      <DocsCodeBlock :code="linuxInstall" />
    </template>

    <div class="docs-note">
      安装完成后，<strong>打开一个新的终端窗口</strong>，再运行 <code>node -v</code> 确认安装成功。
    </div>

    <h2 id="mirror">使用国内镜像</h2>
    <p>npm 默认从海外源下载，速度较慢时可以切换到国内镜像：</p>
    <DocsCodeBlock code="npm config set registry https://registry.npmmirror.com" />
    <p>也可以只在安装时临时指定，例如：</p>
    <DocsCodeBlock code="npm i -g @openai/codex --registry=https://registry.npmmirror.com" />

    <h2 id="next">下一步</h2>
    <RouterLink to="/docs/codex" class="docs-cta-card">
      <div>
        <div class="docs-cta-title">Codex 安装与配置</div>
        <div class="docs-cta-desc">安装 Codex 并完成 API Key 配置</div>
      </div>
      <span>查看教程 →</span>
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

const checkCommands = `node -v
npm -v`

const linuxInstall = `curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
# 重新打开终端后执行
nvm install --lts`
</script>
