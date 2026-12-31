import { toArgb } from './theme'

export const BUBBLE_SHAPES = ['auto', 'circle', 'rounded', 'attached', 'none'] as const
export const BUBBLE_RANGES: Record<string, readonly [number, number]> = {
  width: [24, 160], height: [24, 100], corner_radius: [0, 50], gap: [0, 24],
  tail_ratio: [0, 1], shadow: [0, 12], text_size: [8, 48],
}

export function resolvePressBubble(config: any, binding: any, label: string, isDark = false) {
  const raw = config?.keyboard?.bubble ?? {}
  const number = (key: string, fallback: number) => {
    const value = raw[key]
    const [min, max] = BUBBLE_RANGES[key]
    return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : fallback
  }
  const shape = BUBBLE_SHAPES.includes(raw.shape) ? raw.shape as typeof BUBBLE_SHAPES[number] : 'auto'
  const circular = shape === 'circle' || (shape === 'auto' && /^\p{L}$/u.test(binding?.press_bubble_text ?? label))
  const diameter = number('width', number('height', 48))
  const text = String(binding?.press_bubble_text ?? label)
  return {
    visible: shape !== 'none' && binding?.tap?.bubble !== false && text.length > 0,
    shape, circular, text,
    width: circular ? diameter : number('width', Math.max(40, text.length * 15 + 20)),
    height: circular ? diameter : number('height', 40),
    cornerRadius: number('corner_radius', 10),
    gap: number('gap', 4),
    tailRatio: shape === 'rounded' || circular ? 0 : number('tail_ratio', 0.62),
    shadow: number('shadow', 3), textSize: number('text_size', 20), bold: raw.bold !== false,
    background: toArgb(isDark ? raw.background_dark ?? raw.background : raw.background),
    textColor: toArgb(isDark ? raw.text_color_dark ?? raw.text_color : raw.text_color),
  }
}
