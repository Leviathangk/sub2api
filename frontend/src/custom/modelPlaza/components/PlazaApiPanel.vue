<template>
  <div class="space-y-4">
    <section class="bg-card/60 space-y-3 rounded-xl border p-4 shadow-sm">
      <PlazaSectionTitle>请求示例</PlazaSectionTitle>
      <div class="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
        <span class="text-foreground font-mono">POST /v1/responses</span>
        <span class="text-muted-foreground/40">·</span>
        <span>兼容 OpenAI Responses API</span>
      </div>
      <div class="relative">
        <div class="text-muted-foreground mb-1 text-[10px] font-medium tracking-wider uppercase">
          cURL
        </div>
        <pre class="bg-muted/20 overflow-x-auto rounded-lg border p-3 font-mono text-xs leading-5"><code>{{ curl }}</code></pre>
        <PlazaCopyButton
          :value="curl"
          variant="outline"
          size="icon-sm"
          class-name="absolute top-5 right-2"
          title="复制 cURL"
        />
      </div>
      <div class="relative">
        <div class="text-muted-foreground mb-1 text-[10px] font-medium tracking-wider uppercase">
          Python
        </div>
        <pre class="bg-muted/20 overflow-x-auto rounded-lg border p-3 font-mono text-xs leading-5"><code>{{ python }}</code></pre>
        <PlazaCopyButton
          :value="python"
          variant="outline"
          size="icon-sm"
          class-name="absolute top-5 right-2"
          title="复制 Python 示例"
        />
      </div>
      <p class="text-muted-foreground text-xs leading-relaxed">
        API Key 请在控制台的 API 密钥页面创建；实际地址以站点公开设置为准。
      </p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { AdaptedModel } from '../lib/adapter'
import PlazaCopyButton from './PlazaCopyButton.vue'
import PlazaSectionTitle from './PlazaSectionTitle.vue'

const props = defineProps<{
  model: AdaptedModel
}>()

const origin = computed(() =>
  typeof window !== 'undefined' ? window.location.origin : 'https://api.zhuanfan.top'
)

const curl = computed(() => {
  const requestUrl = `${origin.value}/v1/responses`
  return `curl ${requestUrl} \\
  -H "Authorization: Bearer $SUB2API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${props.model.name}",
    "input": "你好，请介绍一下自己"
  }'`
})

const python = computed(() => {
  const baseUrl = `${origin.value}/v1`
  return `from openai import OpenAI

client = OpenAI(
    base_url="${baseUrl}",
    api_key="<YOUR_API_KEY>",
)

response = client.responses.create(
    model="${props.model.name}",
    input="你好，请介绍一下自己",
)

print(response.output_text)`
})
</script>
