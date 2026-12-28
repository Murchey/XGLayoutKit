import { ACTION_MAP, defaultActionForSlot } from './actions'

export type GestureSlot = 'tap' | 'double_tap' | 'swipe_up' | 'swipe_down' | 'swipe_left' | 'swipe_right'

export const GESTURE_SLOTS: GestureSlot[] = [
  'tap',
  'double_tap',
  'swipe_up',
  'swipe_down',
  'swipe_left',
  'swipe_right',
]

export interface NormalizedAction {
  raw: any
  origString: boolean
  use?: string
  label: string
  icon: string
  action: string | null
  actionSpecified: boolean
  value: string
  display: string
  displaySpecified: boolean
  bubble: boolean
  bubbleSpecified: boolean
  invalid?: boolean
  /** 表单构造时允许输出字符串简写 */
  shorthand?: boolean
}

const EMPTY_ACTION: NormalizedAction = {
  raw: undefined,
  origString: false,
  label: '',
  icon: '',
  action: null,
  actionSpecified: false,
  value: '',
  display: 'key',
  displaySpecified: false,
  bubble: true,
  bubbleSpecified: false,
}

function toText(v: any): string {
  if (v === null || v === undefined) return ''
  if (Array.isArray(v)) return v.map((x) => toText(x)).filter(Boolean).join('\n')
  return String(v)
}

/** 归一化单个手势动作（对齐 KeysConfigHelper.parseKeyAction 语义）。 */
export function normalizeAction(raw: any, slot: string): NormalizedAction {
  const defaultAction = defaultActionForSlot(slot)
  if (raw === undefined) return { ...EMPTY_ACTION, raw, action: defaultAction }
  if (raw === null) return { ...EMPTY_ACTION, raw, action: null, actionSpecified: true }
  if (typeof raw === 'string') {
    const icon = raw.startsWith('@') ? raw.slice(1) : ''
    return {
      ...EMPTY_ACTION,
      raw,
      origString: true,
      label: icon ? '' : raw,
      icon,
      action: defaultAction,
      value: raw,
      display: 'both',
    }
  }
  if (typeof raw === 'number' || typeof raw === 'boolean') {
    const text = String(raw)
    return {
      ...EMPTY_ACTION,
      raw,
      origString: true,
      label: text,
      value: text,
      action: defaultAction,
      display: 'both',
    }
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...EMPTY_ACTION, raw, invalid: true }
  }
  const obj = raw as Record<string, any>
  if (typeof obj.use === 'string' && obj.use) {
    return { ...EMPTY_ACTION, raw, use: obj.use, action: defaultAction, display: 'key' }
  }
  let label = toText(obj.label)
  let icon = toText(obj.icon).replace(/^@/, '')
  if (label.startsWith('@') && label.length > 1) {
    icon = label.slice(1)
    label = ''
  }
  let action: string | null = defaultAction
  let actionSpecified = false
  if (Object.prototype.hasOwnProperty.call(obj, 'action')) {
    actionSpecified = true
    const a = obj.action
    if (a === null || a === undefined || a === 'null') action = null
    else action = String(a)
  }
  return {
    raw,
    origString: false,
    label,
    icon,
    action,
    actionSpecified,
    value: toText(obj.value),
    display: typeof obj.display === 'string' && obj.display ? obj.display : 'key',
    displaySpecified: typeof obj.display === 'string' && !!obj.display,
    bubble: typeof obj.bubble === 'boolean' ? obj.bubble : true,
    bubbleSpecified: typeof obj.bubble === 'boolean',
  }
}

export interface ActionInput {
  label?: string
  icon?: string
  action?: string | null
  value?: string
  display?: string
  bubble?: boolean
  use?: string
  shorthand?: boolean
}

/** 由表单字段构造归一化动作。 */
export function actionFromInput(input: ActionInput, slot: string): NormalizedAction {
  const def = defaultActionForSlot(slot)
  const action = input.action === undefined ? def : input.action
  return {
    raw: undefined,
    origString: false,
    use: input.use,
    label: input.label ?? '',
    icon: (input.icon ?? '').replace(/^@/, ''),
    action,
    actionSpecified: action !== def,
    value: input.value ?? '',
    display: input.display ?? (input.display !== undefined ? input.display : ''),
    displaySpecified: input.display !== undefined && input.display !== '',
    bubble: input.bubble ?? true,
    bubbleSpecified: input.bubble !== undefined && input.bubble !== true,
    shorthand: input.shorthand,
  }
}

function buildObject(a: NormalizedAction, slot: string): Record<string, any> {
  const def = defaultActionForSlot(slot)
  const obj: Record<string, any> = {}
  if (a.label) obj.label = a.label
  else if (a.icon) obj.icon = a.icon
  if (a.action !== def || a.actionSpecified) {
    if (a.action === null) obj.action = null
    else if (a.action !== def) obj.action = a.action
  }
  if (a.value) obj.value = a.value
  if (a.displaySpecified && a.display && a.display !== 'key') obj.display = a.display
  if (a.bubbleSpecified && a.bubble === false) obj.bubble = false
  return obj
}

/**
 * 序列化单槽位动作。字符串简写仅在语义安全时使用（produces defaultAction + value=label，
 * display 为 both）。对象默认 display 为 key，因此解析自对象的动作不会无故变成字符串。
 */
export function serializeAction(slot: string, input: NormalizedAction | ActionInput): any | null {
  const a: NormalizedAction =
    input && typeof (input as any).origString === 'boolean'
      ? (input as NormalizedAction)
      : actionFromInput(input as ActionInput, slot)
  if (a.use) return { use: a.use }
  if (a.invalid) return a.raw ?? null
  const def = defaultActionForSlot(slot)
  const hasAny =
    a.label !== '' ||
    a.value !== '' ||
    a.icon !== '' ||
    (a.action !== null && a.action !== def) ||
    a.action === null ||
    a.displaySpecified ||
    a.bubbleSpecified
  if (!hasAny) return null

  const canShorthand =
    a.action === def &&
    a.icon === '' &&
    a.value !== '' &&
    a.label === a.value &&
    !(a.value.startsWith('@') && a.value.length > 1) &&
    a.bubble === true &&
    ((a.origString && !a.displaySpecified) ||
      (a.displaySpecified && a.display === 'both') ||
      (a.shorthand === true && !a.displaySpecified && !a.bubbleSpecified))
  if (canShorthand) return a.value
  return buildObject(a, slot)
}

export interface NormalizedLongPress {
  raw: any
  form: 'none' | 'values' | 'single' | 'invalid'
  display: string
  values: NormalizedAction[]
  defaultIndex?: number
  bubble?: boolean
  invalidReason?: string
}

export function normalizeLongPress(raw: any): NormalizedLongPress {
  if (raw === undefined || raw === null) {
    return { raw, form: 'none', display: 'bubble', values: [] }
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      raw,
      form: 'invalid',
      display: 'bubble',
      values: [],
      invalidReason: 'long_press 需要 { display?, values: [...] } 对象（数组简写已不支持）',
    }
  }
  const obj = raw as Record<string, any>
  if (Array.isArray(obj.values)) {
    return {
      raw,
      form: 'values',
      display: typeof obj.display === 'string' && obj.display ? obj.display : 'bubble',
      values: obj.values.map((v: any) => normalizeAction(v, 'long_press')),
      defaultIndex: typeof obj.default_index === 'number' ? obj.default_index : undefined,
    }
  }
  const directFields = ['action', 'value', 'label', 'icon', 'use']
  if (directFields.some((f) => Object.prototype.hasOwnProperty.call(obj, f))) {
    const act = normalizeAction(obj, 'long_press')
    return { raw, form: 'single', display: 'bubble', values: [act], bubble: act.bubble }
  }
  return { raw, form: 'values', display: 'bubble', values: [] }
}

function serializeLongPressValue(v: NormalizedAction): any {
  // long_press 气泡内的值：字符串简写（commit + label=value）等价于字符串
  if (v.use) return { use: v.use }
  const canString =
    v.action === 'commit' &&
    v.icon === '' &&
    v.value !== '' &&
    v.label === v.value &&
    !(v.value.startsWith('@') && v.value.length > 1) &&
    v.bubble === true &&
    ((v.origString && !v.displaySpecified) || v.origString)
  if (canString) return v.value
  const obj: Record<string, any> = {}
  if (v.label) obj.label = v.label
  else if (v.icon) obj.icon = v.icon
  if (v.action !== 'commit') obj.action = v.action
  else if (v.actionSpecified && v.action === 'commit' && v.origString === false && v.raw && typeof v.raw === 'object' && Object.prototype.hasOwnProperty.call(v.raw, 'action')) {
    obj.action = 'commit'
  }
  if (v.value) obj.value = v.value
  if (v.displaySpecified && v.display && v.display !== 'key' && v.display !== 'bubble') {
    obj.display = v.display
  }
  if (v.bubbleSpecified && v.bubble === false) obj.bubble = false
  return obj
}

export function serializeLongPress(lp: NormalizedLongPress | any): any | null {
  const n: NormalizedLongPress =
    lp && typeof lp === 'object' && 'form' in lp && 'values' in lp ? lp : normalizeLongPress(lp)
  if (n.form === 'none' || n.form === 'invalid') return n.raw ?? null
  if (n.form === 'single') {
    const a = n.values[0]
    if (!a) return null
    const obj: Record<string, any> = {}
    if (a.label) obj.label = a.label
    else if (a.icon) obj.icon = a.icon
    if (a.action && a.action !== 'commit') obj.action = a.action
    if (a.value) obj.value = a.value
    if (n.bubble === false) obj.bubble = false
    return obj
  }
  const out: Record<string, any> = {}
  if (n.display && n.display !== 'bubble') out.display = n.display
  if (n.defaultIndex !== undefined) out.default_index = n.defaultIndex
  out.values = n.values.map(serializeLongPressValue)
  return out
}

/** 简单符号判定：commit 动作、无图标、value 非空、label 为空或等于 value。 */
export function isSimpleSymbol(raw: any): boolean {
  if (typeof raw === 'string') return raw.length > 0 && !(raw.startsWith('@') && raw.length > 1)
  if (typeof raw === 'number') return true
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false
  const obj = raw as Record<string, any>
  if (obj.use !== undefined) return false
  if (obj.icon) return false
  const action = obj.action === undefined ? 'commit' : obj.action
  if (action !== 'commit') return false
  if (obj.bubble === false) return false
  const value = toText(obj.value)
  const label = toText(obj.label)
  if (!value && !label) return false
  if (label && value && label !== value) return false
  if (label && !value) return false
  if (obj.display && obj.display !== 'both' && obj.display !== 'bubble' && obj.display !== 'key') return false
  return true
}

/** 提取简单符号文本。 */
export function simpleSymbolValue(raw: any): string | null {
  if (!isSimpleSymbol(raw)) return null
  if (typeof raw === 'string' || typeof raw === 'number') return String(raw)
  const obj = raw as Record<string, any>
  return toText(obj.value) || toText(obj.label) || null
}

/** 生成动作的描述文本（用于 UI 展示）。 */
export function describeAction(raw: any, slot: string): string {
  const a = normalizeAction(raw, slot)
  if (a.use) return `@${a.use}`
  if (a.invalid) return '（非法）'
  const name = a.action ? ACTION_MAP[a.action]?.label ?? a.action : '无动作'
  const shown = a.value || a.label || a.icon
  if (!a.action || a.action === 'none') return a.label || name
  return shown ? shown : name
}
