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
      <polygon
        points="42.41,66.94 37.63,75.22 86.89,75.22 50.00,11.32 45.22,19.60 72.55,66.94"
        fill="currentColor"
      />
      <polygon
        points="58.94,64.60 68.50,64.60 43.87,21.94 6.98,85.84 16.54,85.84 43.87,38.50"
        fill="currentColor"
        :fill-opacity="monochrome ? 1 : 0.72"
      />
      <polygon
        points="48.65,51.46 43.87,43.18 19.24,85.84 93.02,85.84 88.24,77.56 33.58,77.56"
        fill="currentColor"
        :fill-opacity="monochrome ? 1 : 0.46"
      />
    </svg>
    <span v-if="showWordmark && !compact" class="inv-brand-text">
      <span class="inv-brand-wordmark">Inverge</span>
      <span v-if="subtitle" class="inv-brand-subtitle">{{ subtitle }}</span>
    </span>
  </span>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    size?: number
    showWordmark?: boolean
    compact?: boolean
    subtitle?: string
    monochrome?: boolean
  }>(),
  {
    size: 24,
    showWordmark: true,
    compact: false,
    subtitle: '转反智能',
    monochrome: false,
  },
)
</script>

<style scoped>
.inv-brand-lockup {
  display: inline-flex;
  align-items: center;
  gap: 0.625rem;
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
  color: var(--inv-ink, #0a0a0c);
}

.inv-brand-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.1;
}

.inv-brand-wordmark {
  font-size: 0.98rem;
  font-weight: 650;
  letter-spacing: -0.03em;
  color: var(--inv-ink, #0a0a0c);
}

.inv-brand-subtitle {
  margin-top: 2px;
  font-size: 0.6875rem;
  font-weight: 450;
  letter-spacing: 0.03em;
  color: var(--inv-muted, #71717a);
}
</style>
