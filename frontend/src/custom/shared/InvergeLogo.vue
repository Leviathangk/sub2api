<template>
  <span class="inv-brand-lockup" :class="{ 'inv-brand-lockup--compact': compact }">
    <svg
      class="inv-brand-mark"
      :style="{ width: `${size}px`, height: `${size}px` }"
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient :id="`${uid}-grad`" x1="14" y1="14" x2="86" y2="86" gradientUnits="userSpaceOnUse">
          <stop offset="0%" class="inv-stop-bright" />
          <stop offset="100%" class="inv-stop-deep" />
        </linearGradient>

        <!-- 方案 02: 转反方印 (Inversion Seal) -->
        <mask v-if="variant === '02'" :id="`${uid}-m02`">
          <rect x="0" y="0" width="100" height="100" fill="white" />
          <g transform="skewX(-12) translate(10.6 0)">
            <rect x="28.5" y="40" width="11.5" height="53" rx="5.75" fill="black" />
            <rect x="60" y="7" width="11.5" height="53" rx="5.75" fill="black" />
          </g>
        </mask>

        <!-- 方案 04: 莫比乌斯环 (Möbius Hex) -->
        <template v-if="variant === '04'">
          <clipPath :id="`${uid}-c04`">
            <path
              d="M 46 13.5 Q 50 11.2 54 13.5 L 80 28.5 Q 84 30.8 84 35.5 V 64.5 Q 84 69.2 80 71.5 L 54 86.5 Q 50 88.8 46 86.5 L 20 71.5 Q 16 69.2 16 64.5 V 35.5 Q 16 30.8 20 28.5 Z"
            />
          </clipPath>
          <mask :id="`${uid}-m04`">
            <rect x="0" y="0" width="100" height="100" fill="white" />
            <polygon points="50,32.5 65.2,41.2 65.2,58.8 50,67.5 34.8,58.8 34.8,41.2" fill="black" />
            <line x1="86" y1="30" x2="65.2" y2="58.8" stroke="black" stroke-width="4.5" />
            <line x1="14" y1="70" x2="34.8" y2="41.2" stroke="black" stroke-width="4.5" />
          </mask>
        </template>

        <!-- 方案 05: 错位折镜 (Refracted Crystal) -->
        <template v-if="variant === '05'">
          <clipPath :id="`${uid}-c05t`">
            <rect x="0" y="0" width="100" height="50.3" />
          </clipPath>
          <clipPath :id="`${uid}-c05b`">
            <rect x="0" y="49.7" width="100" height="50.3" />
          </clipPath>
          <mask :id="`${uid}-m05`">
            <rect x="0" y="0" width="100" height="100" fill="white" />
            <g :clip-path="`url(#${uid}-c05t)`">
              <rect x="39.5" y="35.5" width="29" height="29" rx="4" transform="rotate(45 54 50)" fill="black" />
            </g>
            <g :clip-path="`url(#${uid}-c05b)`">
              <rect x="31.5" y="35.5" width="29" height="29" rx="4" transform="rotate(45 46 50)" fill="black" />
            </g>
          </mask>
        </template>

        <!-- 方案 06: 无尽双菱桥 (Infinity Nexus) -->
        <mask v-if="variant === '06'" :id="`${uid}-m06`">
          <rect x="0" y="0" width="100" height="100" fill="white" />
          <rect x="26.5" y="26.5" width="16" height="16" rx="4" fill="black" />
          <rect x="57.5" y="57.5" width="16" height="16" rx="4" fill="black" />
        </mask>
      </defs>

      <!-- 01: 旋光圆核 -->
      <g v-if="variant === '01'" transform="rotate(-74 50 50)">
        <path
          d="M 17.09 31 A 38 38 0 0 1 87.15 58 L 29.51 58 A 22 22 0 0 0 61.09 69 L 82.91 69 A 38 38 0 0 1 12.85 42 L 70.49 42 A 22 22 0 0 0 38.91 31 Z"
          :fill="monochrome ? 'currentColor' : `url(#${uid}-grad)`"
        />
      </g>

      <!-- 02: 转反方印 (默认上屏预览) -->
      <rect
        v-else-if="variant === '02'"
        x="13"
        y="13"
        width="74"
        height="74"
        rx="19"
        :fill="monochrome ? 'currentColor' : `url(#${uid}-grad)`"
        :mask="`url(#${uid}-m02)`"
      />

      <!-- 03: 棱镜合流 -->
      <path
        v-else-if="variant === '03'"
        fill-rule="evenodd"
        clip-rule="evenodd"
        d="M 13 19 L 51 19 L 82 50 L 65 67 L 87 67 L 73 81 L 49 81 L 18 50 L 35 33 L 27 33 Z M 50 36 L 64 50 L 50 64 L 36 50 Z"
        :fill="monochrome ? 'currentColor' : `url(#${uid}-grad)`"
      />

      <!-- 04: 莫比乌斯环 -->
      <g v-else-if="variant === '04'" :clip-path="`url(#${uid}-c04)`" :mask="`url(#${uid}-m04)`">
        <rect x="10" y="10" width="80" height="80" :fill="monochrome ? 'currentColor' : `url(#${uid}-grad)`" />
        <polygon points="86,30 86,90 50,90 50,67.5 65.2,58.8" fill="black" fill-opacity="0.22" />
      </g>

      <!-- 05: 错位折镜 -->
      <g v-else-if="variant === '05'" :mask="`url(#${uid}-m05)`">
        <g :clip-path="`url(#${uid}-c05t)`">
          <rect
            x="26.5"
            y="22.5"
            width="55"
            height="55"
            rx="10"
            transform="rotate(45 54 50)"
            :fill="monochrome ? 'currentColor' : `url(#${uid}-grad)`"
          />
        </g>
        <g :clip-path="`url(#${uid}-c05b)`">
          <rect
            x="18.5"
            y="22.5"
            width="55"
            height="55"
            rx="10"
            transform="rotate(45 46 50)"
            :fill="monochrome ? 'currentColor' : `url(#${uid}-grad)`"
          />
        </g>
      </g>

      <!-- 06: 无尽双菱桥 -->
      <g
        v-else
        transform="translate(50 50) rotate(-45) scale(0.92) translate(-50 -50)"
        :mask="`url(#${uid}-m06)`"
      >
        <rect x="13" y="13" width="45" height="45" rx="12" :fill="monochrome ? 'currentColor' : `url(#${uid}-grad)`" />
        <rect x="42" y="42" width="45" height="45" rx="12" :fill="monochrome ? 'currentColor' : `url(#${uid}-grad)`" />
      </g>
    </svg>
    <span v-if="showWordmark && !compact" class="inv-brand-text">
      <span class="inv-brand-wordmark">
        <span class="inv-brand-wordmark-main">Inverge</span>
        <span class="inv-brand-wordmark-ai">AI</span>
      </span>
      <span v-if="subtitle" class="inv-brand-subtitle">{{ subtitle }}</span>
    </span>
  </span>
</template>

<script lang="ts">
let logoInstanceSeq = 0
export type InvergeLogoVariant = '01' | '02' | '03' | '04' | '05' | '06'
</script>

<script setup lang="ts">
const uid = `inv-mark-${++logoInstanceSeq}`

withDefaults(
  defineProps<{
    size?: number
    showWordmark?: boolean
    compact?: boolean
    subtitle?: string
    variant?: InvergeLogoVariant
    monochrome?: boolean
  }>(),
  {
    size: 24,
    showWordmark: true,
    compact: false,
    subtitle: '转反智能',
    variant: '02',
    monochrome: false,
  },
)
</script>

<style scoped>
.inv-brand-lockup {
  display: inline-flex;
  align-items: center;
  gap: 0.65rem;
  min-width: 0;
  user-select: none;
}

.inv-brand-lockup--compact {
  gap: 0;
  justify-content: center;
}

.inv-brand-mark {
  flex-shrink: 0;
  display: block;
}

.inv-stop-deep {
  stop-color: var(--inv-logo-deep, #3730a3);
}

.inv-stop-bright {
  stop-color: var(--inv-logo-bright, #4f46e5);
}

.inv-brand-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.12;
}

.inv-brand-wordmark {
  display: inline-flex;
  align-items: baseline;
  gap: 0.22rem;
  font-size: 0.96875rem;
  font-weight: 650;
  letter-spacing: -0.022em;
  color: var(--inv-ink, #090d16);
}

.inv-brand-wordmark-ai {
  color: var(--inv-accent, #4338ca);
  font-weight: 700;
}

.inv-brand-subtitle {
  margin-top: 2px;
  font-size: 0.6875rem;
  font-weight: 450;
  letter-spacing: 0.04em;
  color: var(--inv-muted, #64748b);
}
</style>
