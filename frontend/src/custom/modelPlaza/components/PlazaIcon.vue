<template>
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    :class="className"
    aria-hidden="true"
    v-html="ICON_HTML[name] || ''"
  />
</template>

<script setup lang="ts">
import { ICON_HTML } from '../lib/icons'

defineProps<{
  name: string
  className?: string
}>()
</script>
