<template>
  <div class="space-y-3" role="status" aria-busy="true">
    <span class="sr-only">正在加载模型</span>
    <div v-for="i in 6" :key="i" class="h-16 rounded-xl motion-safe:animate-pulse" style="background: var(--inv-surface-subtle)"></div>
  </div>
</template>
