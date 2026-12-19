<template>
  <section class="space-y-4 rounded-xl border p-4">
    <PlazaSectionTitle>请求示例</PlazaSectionTitle>
    <p class="break-all font-mono text-xs">{{ endpoint }}/{{ path }}</p>
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="inv-segmented" role="group" aria-label="请求示例语言">
        <button v-for="lang in languages" :key="lang" type="button" class="inv-segmented-btn"
          :class="{ 'inv-segmented-btn--active': language === lang }"
          :aria-pressed="language === lang" @click="language = lang"
        >{{ lang }}</button>
      </div>
      <PlazaCopyButton :value="snippet" size="icon-sm" variant="outline" :title="`复制 ${language} 示例`" />
    </div>
    <pre class="overflow-x-auto rounded-lg border p-4 font-mono text-xs leading-5" style="background: var(--inv-surface-subtle)"><code>{{ snippet }}</code></pre>
    <p class="text-muted-foreground text-xs leading-relaxed">
      请在「API 密钥」创建密钥，并在本地环境变量 <code>INVERGE_API_KEY</code> 中设置。请勿将密钥写入前端代码。
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useAppStore } from '@/stores/app'
import { apiEndpoint } from '@/custom/shared/brand'
import type { AdaptedModel } from '../lib/adapter'
import { isImage } from '../lib/categories'
import PlazaCopyButton from './PlazaCopyButton.vue'
import PlazaSectionTitle from './PlazaSectionTitle.vue'

const props = defineProps<{ model: AdaptedModel }>()
const app = useAppStore()
const endpoint = computed(() => apiEndpoint(app.cachedPublicSettings?.api_base_url))
const languages = ['cURL', 'Python', 'TypeScript'] as const
const language = ref<typeof languages[number]>('cURL')
const path = computed(() => {
  if (isImage(props.model)) return 'images/generations'
  return props.model.name.includes('embedding') ? 'embeddings' : 'responses'
})
const shellQuote = (text: string) => "'" + text.replace(/'/g, "'\\''") + "'"

const snippet = computed(() => {
  const image = path.value === 'images/generations'
  const method = image ? 'images.generate' : `${path.value}.create`
  const field = image ? 'prompt' : 'input'
  const input = image ? '一座雪山的日出' : '你好，请介绍一下自己'
  const model = props.model.name
  const base = JSON.stringify(endpoint.value)
  const payload = JSON.stringify({ model, [field]: input }, null, 2)
  if (language.value === 'cURL') return `curl ${shellQuote(`${endpoint.value}/${path.value}`)} \\
  -H "Authorization: Bearer $INVERGE_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d ${shellQuote(payload)}`
  if (language.value === 'Python') return `import os
from openai import OpenAI

client = OpenAI(
    base_url=${base},
    api_key=os.environ["INVERGE_API_KEY"],
)
response = client.${method}(
    model=${JSON.stringify(model)},
    ${field}=${JSON.stringify(input)},
)
print(response.${path.value === 'responses' ? 'output_text' : 'data'})`

  return `import OpenAI from "openai"

const client = new OpenAI({
  baseURL: ${base},
  apiKey: process.env.INVERGE_API_KEY,
})
const response = await client.${method}(${payload})
console.log(response.${path.value === 'responses' ? 'output_text' : 'data'})`
})
</script>
