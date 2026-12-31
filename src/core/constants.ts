/** 目标宿主：XimeGboard（Xime-Gboardlike）1.5.0+。 */
export const TARGET_APP = 'XimeGboard'
export const TARGET_VERSION = '1.5.0'
export const TARGET_CONSTRAINT = '>=1.5.0'
export const APP_VERSION = '0.1.0'
export const GENERATOR = 'XGLayoutKit'
export const CLI_SCHEMA_VERSION = 'xglayoutkit.cli/1'

export const KEY_STYLE_FIELDS = [
  'corner_radius',
  'background',
  'background_dark',
  'text_color',
  'text_color_dark',
  'sound',
  'icon',
  'press_bubble_text',
] as const

export const KEY_BEHAVIOR_FIELDS = [
  'tap',
  'double_tap',
  'long_press',
  'swipe_up',
  'swipe_down',
  'swipe_left',
  'swipe_right',
] as const

export const KEY_ALL_FIELDS = [...KEY_BEHAVIOR_FIELDS, 'width', ...KEY_STYLE_FIELDS] as const

export const DISPLAY_MODES = ['key', 'bubble', 'both'] as const

export const ROW_ALIGNS = ['uniform', 'stretch'] as const

export const SECTION_TYPES = ['full', 't9', 'stroke', 'handwriting', 'columns'] as const

export const MAX_LONG_PRESS_VALUES = 16

/** 键盘全局配置段（非布局段）。 */
export const KEYBOARD_GLOBAL_KEYS = new Set([
  'actions',
  'bubble',
  'symbol_swipe_direction',
  'colors',
  'key',
  'shadow',
  'fonts',
  'background',
])

export interface SectionMeta {
  id: string
  label: string
  group: '主键盘' | '英文' | '平板' | '合并键' | '九键 / 笔画 / 手写' | '面板' | '其他'
  builtin?: boolean
}

/** XimeGboard 1.5.0 内置段清单与中文显示名。 */
export const SECTION_META: SectionMeta[] = [
  { id: 'qwerty', label: '中文 26 键', group: '主键盘', builtin: true },
  { id: 'qwerty_en', label: '英文 26 键', group: '英文', builtin: true },
  { id: 'qwerty_tablet', label: '中文平板 26 键', group: '平板', builtin: true },
  { id: 'qwerty_en_tablet', label: '英文平板 26 键', group: '平板', builtin: true },
  { id: 'qwerty_14', label: '拼音 14 键', group: '合并键', builtin: true },
  { id: 'qwerty_17', label: '拼音 17 键', group: '合并键', builtin: true },
  { id: 'qwerty_18', label: '拼音 18 键', group: '合并键', builtin: true },
  { id: 'qwerty_14_abcde', label: '14 键 · ABCDE', group: '合并键', builtin: true },
  { id: 'qwerty_17_abcde', label: '17 键 · ABCDE', group: '合并键', builtin: true },
  { id: 'qwerty_18_abcde', label: '18 键 · ABCDE', group: '合并键', builtin: true },
  { id: 't9', label: '九键（T9）', group: '九键 / 笔画 / 手写', builtin: true },
  { id: 'stroke', label: '笔画', group: '九键 / 笔画 / 手写', builtin: true },
  { id: 'handwriting', label: '手写', group: '九键 / 笔画 / 手写', builtin: true },
  { id: 'number', label: '数字键盘', group: '面板', builtin: true },
  { id: 'numbers_pad', label: '大写数字键盘', group: '面板', builtin: true },
  { id: 'common_symbols', label: '常用符号', group: '面板', builtin: true },
  { id: 'number_tablet', label: '数字键盘（平板）', group: '平板', builtin: true },
  { id: 'common_symbols_tablet', label: '常用符号（平板）', group: '平板', builtin: true },
]

export const SECTION_META_MAP: Record<string, SectionMeta> = Object.fromEntries(
  SECTION_META.map((s) => [s.id, s]),
)

/** 仅全键盘（含合并键、numbers_pad、common_symbols）支持的按键布局模式。 */
export function sectionSupportsButtonLayout(section: string): boolean {
  return !['t9', 'stroke', 'handwriting', 'number', 'number_tablet'].includes(section)
}
