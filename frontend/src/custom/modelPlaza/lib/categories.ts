import type { AdaptedModel } from './adapter'

export const isImage = (model: AdaptedModel) => model.outputModalities.includes('image') || model.name.includes('image')
export const hasVision = (model: AdaptedModel) => model.capabilities.includes('vision') || model.inputModalities.includes('image')

export const categories: Array<{ key: string; label: string; test: (model: AdaptedModel) => boolean }> = [
  { key: 'all', label: '全部', test: () => true },
  { key: 'reasoning', label: '深度推理', test: m => m.capabilities.includes('reasoning') },
  { key: 'tools', label: '代码与工具', test: m => m.capabilities.includes('tool_call') },
  { key: 'image', label: '图像生成', test: isImage },
  { key: 'vision', label: '视觉理解', test: hasVision },
  { key: 'long', label: '长上下文阶梯', test: m => m.intervals.length > 1 || m.contextLength >= 1_000_000 },
]
