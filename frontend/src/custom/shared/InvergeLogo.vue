<template>
  <span class="inv-brand-lockup" :class="{ 'inv-brand-lockup--compact': compact }">
    <InvergeLogoMark :size="size" :monochrome="monochrome" />
    <span v-if="showWordmark && !compact" class="inv-brand-text">
      <span class="inv-brand-wordmark">Inverge</span>
      <span v-if="subtitle" class="inv-brand-subtitle">{{ subtitle }}</span>
    </span>
  </span>
</template>

<script setup lang="ts">
import InvergeLogoMark from './InvergeLogoMark.vue'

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
