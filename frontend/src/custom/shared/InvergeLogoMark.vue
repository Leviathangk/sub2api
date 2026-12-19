<template>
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
</template>

<script setup lang="ts">
withDefaults(defineProps<{ size?: number; monochrome?: boolean }>(), { size: 24 })
</script>

<style scoped>
.inv-brand-mark {
  flex-shrink: 0;
  display: block;
  color: var(--inv-ink, #0a0a0c);
}
</style>
