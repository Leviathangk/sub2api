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
        <linearGradient :id="`${uid}-v`" x1="10" y1="18" x2="56" y2="74" gradientUnits="userSpaceOnUse">
          <stop offset="0%" class="inv-stop-deep" />
          <stop offset="100%" class="inv-stop-bright" />
        </linearGradient>
        <linearGradient :id="`${uid}-a`" x1="44" y1="26" x2="90" y2="82" gradientUnits="userSpaceOnUse">
          <stop offset="0%" class="inv-stop-bright" />
          <stop offset="100%" class="inv-stop-deep" />
        </linearGradient>
      </defs>
      <path d="M 1.67 18 L 15.53 18 L 34.0 50.0 L 52.47 18 L 66.33 18 L 34.0 74.0 Z" :fill="`url(#${uid}-v)`" />
      <path d="M 98.33 82 L 84.47 82 L 66.0 50.0 L 47.53 82 L 33.67 82 L 66.0 26.0 Z" :fill="`url(#${uid}-a)`" />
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
let prismInstanceSeq = 0
</script>

<script setup lang="ts">
const uid = `inv-prism-${++prismInstanceSeq}`

withDefaults(
  defineProps<{
    size?: number
    showWordmark?: boolean
    compact?: boolean
    subtitle?: string
  }>(),
  {
    size: 24,
    showWordmark: true,
    compact: false,
    subtitle: '转反智能',
  },
)
</script>

<style scoped>
.inv-brand-lockup {
  display: inline-flex;
  align-items: center;
  gap: 0.6875rem;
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
  stop-color: #3730a3;
}

.inv-stop-bright {
  stop-color: #4f46e5;
}

:global(html.dark) .inv-stop-deep {
  stop-color: #6366f1;
}

:global(html.dark) .inv-stop-bright {
  stop-color: #818cf8;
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
  gap: 0.25rem;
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
