import { provide, shallowRef, type InjectionKey, type Ref } from 'vue'

export const INV_STAGE_MASTHEAD_KEY: InjectionKey<Ref<HTMLElement | null>> = Symbol('INV_STAGE_MASTHEAD')

export function useStageMasthead() {
  const target = shallowRef<HTMLElement | null>(null)
  provide(INV_STAGE_MASTHEAD_KEY, target)
  return target
}
