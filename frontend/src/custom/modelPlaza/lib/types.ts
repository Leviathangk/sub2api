export interface PlazaFilters {
  group: string
  vendor: string
  tag: string
  pricing: string
  context: string
}

export type TokenUnit = 'M' | 'K'
export type ViewMode = 'card' | 'table'
export type PlazaTheme = 'light' | 'dark' | 'system'

export interface FilterOption {
  value: string
  label: string
  count?: number
  suffix?: string
  vendorIcon?: {
    icon: string
    name: string
  }
}
