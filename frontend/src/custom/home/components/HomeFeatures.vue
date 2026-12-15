<template>
  <section id="features" class="relative py-24 lg:py-32">
    <div class="max-w-[1400px] mx-auto px-6 lg:px-12">
      <div class="mb-16 lg:mb-24">
        <span class="inline-flex items-center gap-3 text-sm font-mono text-muted-foreground mb-10">
          <span class="w-8 h-px bg-foreground/30" />
          核心能力
        </span>
        <h2 class="text-4xl lg:text-6xl font-display tracking-tight leading-[1.3]">
          你需要的，全都有。
          <br />
          <span class="text-muted-foreground line-through decoration-2 decoration-foreground/40">
            多余的，一概没有。
          </span>
        </h2>
      </div>

      <div>
        <div
          v-for="(feature, index) in features"
          :key="feature.index"
          class="group relative transition-all duration-700"
          :style="{ transitionDelay: `${index * 100}ms` }"
        >
          <div class="flex flex-col lg:flex-row gap-8 lg:gap-16 py-12 lg:py-20 border-b border-foreground/10">
            <div class="shrink-0">
              <span class="font-mono text-sm text-muted-foreground">{{ feature.index }}</span>
            </div>
            <div class="flex-1 grid lg:grid-cols-2 gap-8 items-center">
              <div>
                <h3 class="text-3xl lg:text-4xl font-display mb-4 group-hover:translate-x-2 transition-transform duration-500">
                  {{ feature.title }}
                </h3>
                <p class="text-lg text-muted-foreground leading-relaxed">
                  {{ feature.description }}
                </p>
              </div>
              <div class="flex justify-center lg:justify-end">
                <div class="w-48 h-40 text-foreground">
                  <!-- 01 账号池调度：多条请求流 -->
                  <svg v-if="feature.visual === 'pool'" class="w-full h-full" viewBox="0 0 200 160" aria-hidden="true">
                    <defs>
                      <clipPath id="hmPoolClip">
                        <rect x="30" y="20" width="140" height="120" rx="4" />
                      </clipPath>
                    </defs>
                    <rect x="30" y="20" width="140" height="120" rx="4" fill="none" stroke="currentColor" stroke-width="2" />
                    <g clip-path="url(#hmPoolClip)">
                      <rect
                        v-for="line in poolStreams"
                        :key="line.y"
                        x="40"
                        :y="line.y"
                        width="120"
                        height="10"
                        rx="2"
                        fill="currentColor"
                        opacity="0.15"
                      >
                        <animate
                          attributeName="opacity"
                          :begin="`${line.delay}s`"
                          dur="2s"
                          repeatCount="indefinite"
                          values="0.15;0.8;0.15"
                        />
                        <animate
                          attributeName="width"
                          :begin="`${line.delay}s`"
                          dur="2s"
                          repeatCount="indefinite"
                          values="20;120;20"
                        />
                      </rect>
                    </g>
                    <circle cx="100" cy="155" r="3" fill="currentColor" opacity="0.3">
                      <animate attributeName="opacity" dur="1s" repeatCount="indefinite" values="0.3;1;0.3" />
                    </circle>
                  </svg>

                  <!-- 02 OpenAI 兼容：中心节点与六条连接 -->
                  <svg v-else-if="feature.visual === 'compatible'" class="w-full h-full" viewBox="0 0 200 160" aria-hidden="true">
                    <circle cx="100" cy="80" r="12" fill="currentColor">
                      <animate attributeName="r" dur="2s" repeatCount="indefinite" values="12;14;12" />
                    </circle>
                    <g v-for="node in hubNodes" :key="node.index">
                      <line
                        x1="100"
                        y1="80"
                        :x2="node.x"
                        :y2="node.y"
                        stroke="currentColor"
                        stroke-width="1"
                        opacity="0.3"
                      >
                        <animate
                          attributeName="opacity"
                          :begin="`${node.delay}s`"
                          dur="2s"
                          repeatCount="indefinite"
                          values="0.3;0.8;0.3"
                        />
                      </line>
                      <circle :cx="node.x" :cy="node.y" r="6" fill="none" stroke="currentColor" stroke-width="2">
                        <animate
                          attributeName="r"
                          :begin="`${node.delay}s`"
                          dur="2s"
                          repeatCount="indefinite"
                          values="6;8;6"
                        />
                      </circle>
                    </g>
                    <circle cx="100" cy="80" r="30" fill="none" stroke="currentColor" stroke-width="1" opacity="0">
                      <animate attributeName="r" dur="2s" repeatCount="indefinite" values="20;60" />
                      <animate attributeName="opacity" dur="2s" repeatCount="indefinite" values="0.5;0" />
                    </circle>
                  </svg>

                  <!-- 03 长上下文阶梯：双线路与数据流 -->
                  <svg v-else-if="feature.visual === 'tiered'" class="w-full h-full" viewBox="0 0 200 160" aria-hidden="true">
                    <g>
                      <rect x="30" y="50" width="50" height="60" rx="4" fill="none" stroke="currentColor" stroke-width="2" />
                      <text x="55" y="85" fill="currentColor" font-family="monospace" font-size="20" text-anchor="middle">A</text>
                      <circle cx="55" cy="35" r="12" fill="none" stroke="currentColor" stroke-width="2" />
                    </g>
                    <g>
                      <rect x="120" y="50" width="50" height="60" rx="4" fill="none" stroke="currentColor" stroke-width="2" />
                      <text x="145" y="85" fill="currentColor" font-family="monospace" font-size="20" text-anchor="middle">B</text>
                      <circle cx="145" cy="35" r="12" fill="none" stroke="currentColor" stroke-width="2" />
                    </g>
                    <line x1="80" y1="80" x2="120" y2="80" stroke="currentColor" stroke-width="2" stroke-dasharray="4 4">
                      <animate attributeName="stroke-dashoffset" dur="0.5s" repeatCount="indefinite" values="0;-8" />
                    </line>
                    <circle r="4" fill="currentColor">
                      <animateMotion dur="1.5s" repeatCount="indefinite" path="M 80 80 L 120 80" />
                    </circle>
                    <g transform="translate(100, 130)">
                      <circle r="6" fill="none" stroke="currentColor" stroke-width="2">
                        <animate attributeName="r" dur="1s" repeatCount="indefinite" values="6;10;6" />
                        <animate attributeName="opacity" dur="1s" repeatCount="indefinite" values="1;0.3;1" />
                      </circle>
                    </g>
                  </svg>

                  <!-- 04 按量计费：计费盾牌 -->
                  <svg v-else class="w-full h-full" viewBox="0 0 200 160" aria-hidden="true">
                    <path
                      d="M 100 20 L 150 40 L 150 90 Q 150 130 100 145 Q 50 130 50 90 L 50 40 Z"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                    />
                    <path
                      d="M 100 35 L 135 50 L 135 85 Q 135 115 100 128 Q 65 115 65 85 L 65 50 Z"
                      fill="currentColor"
                      opacity="0.1"
                    >
                      <animate attributeName="opacity" dur="2s" repeatCount="indefinite" values="0.1;0.2;0.1" />
                    </path>
                    <rect x="85" y="70" width="30" height="25" rx="3" fill="currentColor" />
                    <path
                      d="M 90 70 L 90 60 Q 90 50 100 50 Q 110 50 110 60 L 110 70"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="3"
                      stroke-linecap="round"
                    />
                    <circle cx="100" cy="80" r="4" fill="white" />
                    <rect x="98" y="82" width="4" height="8" fill="white" />
                    <line x1="60" y1="60" x2="140" y2="60" stroke="currentColor" stroke-width="1" opacity="0">
                      <animate attributeName="y1" dur="3s" repeatCount="indefinite" values="40;120;40" />
                      <animate attributeName="y2" dur="3s" repeatCount="indefinite" values="40;120;40" />
                      <animate attributeName="opacity" dur="3s" repeatCount="indefinite" values="0;0.5;0" />
                    </line>
                  </svg>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { features } from '../lib/content'

const poolStreams = [35, 51, 67, 83, 99, 115].map((y, index) => ({
  y,
  delay: Number((index * 0.15).toFixed(2))
}))

const hubNodes = Array.from({ length: 6 }, (_, index) => {
  const angle = (index * Math.PI) / 3
  return {
    index,
    x: Number((100 + Math.cos(angle) * 50).toFixed(2)),
    y: Number((80 + Math.sin(angle) * 50).toFixed(2)),
    delay: Number((index * 0.3).toFixed(2))
  }
})
</script>
