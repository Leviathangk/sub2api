<template>
  <div class="flex min-h-[360px] items-center justify-center">
    <div :class="CARD_AUTH">
      <div data-slot="card-header" :class="HEADER_AUTH">
        <div class="bg-muted/50 mb-2 flex size-12 items-center justify-center rounded-xl">
          <PlazaIcon name="Search" class="text-muted-foreground size-5" />
        </div>
        <h2 class="text-lg font-semibold">登录后查看模型广场</h2>
        <p class="text-muted-foreground text-sm leading-relaxed">
          {{ siteName }} 的模型广场仅对登录用户开放，登录后即可查看模型、价格、分组倍率和上下文阶梯。
        </p>
      </div>
      <div data-slot="card-content" :class="CONTENT_AUTH">
        <RouterLink :to="loginTarget" :class="AUTH_BUTTON">去登录</RouterLink>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import PlazaIcon from './PlazaIcon.vue'

const props = defineProps<{
  siteName: string
  redirect: string
}>()

const loginTarget = computed(() => ({
  path: '/login',
  query: { redirect: props.redirect }
}))

const CARD_AUTH =
  'group/card bg-card text-card-foreground ring-foreground/10 flex flex-col gap-4 overflow-hidden rounded-xl py-4 text-sm ring-1 has-data-[slot=card-footer]:pb-0 has-[>img:first-child]:pt-0 data-[size=sm]:gap-3 data-[size=sm]:py-3 data-[size=sm]:has-data-[slot=card-footer]:pb-0 *:[img:first-child]:rounded-t-xl *:[img:last-child]:rounded-b-xl w-full max-w-md'

const HEADER_AUTH =
  'group/card-header @container/card-header grid auto-rows-min gap-1 rounded-t-xl px-4 group-data-[size=sm]/card:px-3 has-data-[slot=card-action]:grid-cols-[1fr_auto] has-data-[slot=card-description]:grid-rows-[auto_auto] [.border-b]:pb-4 group-data-[size=sm]/card:[.border-b]:pb-3 items-center text-center'

const CONTENT_AUTH = 'px-4 group-data-[size=sm]/card:px-3 flex justify-center'

const AUTH_BUTTON =
  'group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*=\'size-\'])]:size-4 bg-primary text-primary-foreground hover:bg-primary/80 gap-1.5 h-9 px-4'
</script>
