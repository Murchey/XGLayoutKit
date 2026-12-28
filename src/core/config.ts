import {
  KEYBOARD_GLOBAL_KEYS,
  SECTION_META,
  SECTION_META_MAP,
  type SectionMeta,
} from './constants'
import { FUNCTION_KEY_LABELS } from './actions'
import { normalizeAction } from './gestures'

export function isPlainObject(v: any): v is Record<string, any> {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}

export function getKeyboard(config: any): Record<string, any> {
  return isPlainObject(config?.keyboard) ? config.keyboard : {}
}

/** 列出全部键盘段（内置段在前，其余自定义段随后）。 */
export function listSections(config: any): SectionMeta[] {
  const kb = getKeyboard(config)
  const ids = Object.keys(kb).filter((k) => !KEYBOARD_GLOBAL_KEYS.has(k) && isPlainObject(kb[k]))
  const order = new Map(SECTION_META.map((s, i) => [s.id, i]))
  ids.sort((a, b) => {
    const ia = order.get(a) ?? Number.MAX_SAFE_INTEGER
    const ib = order.get(b) ?? Number.MAX_SAFE_INTEGER
    if (ia !== ib) return ia - ib
    return a.localeCompare(b)
  })
  return ids.map((id) => SECTION_META_MAP[id] ?? { id, label: id, group: '其他' as const })
}

export function getSection(config: any, section: string): Record<string, any> | undefined {
  const s = getKeyboard(config)[section]
  return isPlainObject(s) ? s : undefined
}

export function sectionTypeOf(config: any, section: string): string {
  const s = getSection(config, section)
  if (typeof s?.type === 'string' && s.type) return s.type
  if (section === 't9') return 't9'
  if (section === 'stroke') return 'stroke'
  if (section === 'handwriting') return 'handwriting'
  if (section === 'number' || section === 'number_tablet') return 'columns'
  return 'full'
}

export function getRows(config: any, section: string): any[] {
  const rows = getSection(config, section)?.layout?.rows
  return Array.isArray(rows) ? rows : []
}

/** 行条目（字符串或合并键数组）→ 键位 id（合并键拼接组内字母）。 */
export function rowEntryId(entry: any): string {
  if (Array.isArray(entry)) return entry.map((x) => String(x)).join('')
  return String(entry ?? '')
}

export function rowEntryParts(entry: any): string[] {
  if (Array.isArray(entry)) return entry.map((x) => String(x))
  return [String(entry ?? '')]
}

export function getKeyBinding(config: any, section: string, keyId: string): Record<string, any> | undefined {
  const keys = getSection(config, section)?.keys
  if (!isPlainObject(keys)) return undefined
  const b = keys[keyId]
  return isPlainObject(b) ? b : undefined
}

/** 列出段内已配置的键位 id。 */
export function listKeyIds(config: any, section: string): string[] {
  const keys = getSection(config, section)?.keys
  if (!isPlainObject(keys)) return []
  return Object.keys(keys)
}

const FALLBACK_LABELS: Record<string, string> = {
  earth: '中/英',
  language: '中/英',
  languages: '中/英',
}

/** 键面主文案（用于预览与 UI 按钮）。 */
export function keyDisplayLabel(config: any, section: string, keyId: string): string {
  const binding = getKeyBinding(config, section, keyId)
  const tap = normalizeAction(binding?.tap, 'tap')
  let explicitLabel = ''
  let tapValue = ''
  if (binding?.tap !== undefined) {
    if (binding.tap && typeof binding.tap === 'object' && !Array.isArray(binding.tap)) {
      const t = binding.tap as Record<string, any>
      if (Array.isArray(t.label)) explicitLabel = t.label.filter(Boolean).join(' ')
      else if (t.label !== undefined && t.label !== null && t.label !== '') explicitLabel = String(t.label)
      if (t.value !== undefined && t.value !== null && t.value !== '') tapValue = String(t.value)
    } else if (typeof binding.tap === 'string' || typeof binding.tap === 'number') {
      tapValue = String(binding.tap)
    }
  }
  const functionDefault = FALLBACK_LABELS[keyId] ?? FUNCTION_KEY_LABELS[keyId] ?? ''
  let text = explicitLabel || functionDefault || tapValue || tap.icon || keyId
  if (text.startsWith('@')) {
    const icon = text.slice(1)
    text = FALLBACK_LABELS[icon] ?? icon
  }
  // 单字母 / 合并键字母组大写显示
  if (/^[a-z]+$/i.test(text)) text = text.toUpperCase()
  return text
}

/** 上滑角标提示（仅显示可画在键面的短提示）。 */
export function keySwipeUpHint(config: any, section: string, keyId: string): string | null {
  const binding = getKeyBinding(config, section, keyId)
  if (!binding || binding.swipe_up === undefined) return null
  const a = normalizeAction(binding.swipe_up, 'swipe_up')
  if (a.use) return `@${a.use}`
  if (a.action === 'none' || !a.action) return null
  if (a.display === 'bubble') return null
  const text = a.value || a.label || a.icon
  if (!text) return null
  if (a.action === 'commit' || a.action === 'send_rime') {
    return text.length <= 2 ? text : null
  }
  // 动作类上滑（如删除键「上滑清空」）只在短文本时显示
  return text.length <= 2 ? text : null
}

/** 下滑提示（仅 display 为 key/both 且有 label 时显示在键面底部）。 */
export function keySwipeDownHint(config: any, section: string, keyId: string): string | null {
  const binding = getKeyBinding(config, section, keyId)
  if (!binding || binding.swipe_down === undefined) return null
  const raw = binding.swipe_down
  const a = normalizeAction(raw, 'swipe_down')
  if (a.display === 'bubble') return null
  if (!a.label) return null
  return a.label.length <= 12 ? a.label : null
}

/** 长按符号提示（symbol 模式下显示在键面？用于 UI 展示，不渲染到预览角标）。 */
export function sectionLabel(section: string): string {
  return SECTION_META_MAP[section]?.label ?? section
}

export function isTabletSection(section: string): boolean {
  return section.endsWith('_tablet')
}

/** 找到当前文档对应「中文主键盘」段（用于校验/预览默认选中）。 */
export function defaultSectionForConfig(config: any): string {
  const sections = listSections(config).map((s) => s.id)
  return sections.includes('qwerty') ? 'qwerty' : sections[0] ?? 'qwerty'
}
