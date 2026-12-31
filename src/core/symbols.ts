import {
  isSimpleSymbol,
  normalizeLongPress,
  simpleSymbolValue,
  type NormalizedAction,
  type NormalizedLongPress,
} from './gestures'
import { KEYBOARD_GLOBAL_KEYS } from './constants'

/**
 * 符号模式：
 * - symbol：长按只有一个简单符号（可附带智能引号等特殊动作），与划动符号保持一致
 * - variants：长按为多候选（如英文字母变体 / 标点多候选气泡），不随划动符号改写
 * - action：长按为动作列表或单动作（如语音、表情菜单）
 * - none：未配置长按
 * - invalid：结构非法
 */
export type SymbolMode = 'none' | 'symbol' | 'variants' | 'action' | 'invalid'

export type SymbolSwipeSlot = 'swipe_up' | 'swipe_down'

export function symbolSwipeSlot(binding: any, fallback: SymbolSwipeSlot = 'swipe_up'): SymbolSwipeSlot {
  const down = simpleSymbolValue(binding?.swipe_down)
  const up = simpleSymbolValue(binding?.swipe_up)
  return down !== null && up === null ? 'swipe_down' : up !== null && down === null ? 'swipe_up' : fallback
}

export interface SymbolAnalysis {
  slot: SymbolSwipeSlot
  mode: SymbolMode
  swipeSymbol: string | null
  longPressSymbol: string | null
  specials: any[]
  consistent: boolean
  longPress: NormalizedLongPress
}

function normalizeActionLite(raw: any): string | null {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const a = (raw as Record<string, any>).action
    return a === undefined ? 'commit' : a === null ? null : String(a)
  }
  return typeof raw === 'string' || typeof raw === 'number' ? 'commit' : null
}

export function analyzeKeySymbols(binding: any, slot = symbolSwipeSlot(binding)): SymbolAnalysis {
  const swipeRaw = binding?.[slot]
  const swipeSymbol = simpleSymbolValue(swipeRaw)
  const lp = normalizeLongPress(binding?.long_press)
  if (lp.form === 'invalid') {
    return { slot, mode: 'invalid', swipeSymbol, longPressSymbol: null, specials: [], consistent: false, longPress: lp }
  }
  if (lp.form === 'none' || (lp.form === 'values' && lp.values.length === 0)) {
    return {
      slot, mode: 'none',
      swipeSymbol,
      longPressSymbol: null,
      specials: [],
      consistent: swipeSymbol === null,
      longPress: lp,
    }
  }
  const simple: NormalizedAction[] = []
  const specials: any[] = []
  for (const v of lp.values) {
    if (isSimpleSymbol(v.raw)) simple.push(v)
    else if (v.action && v.action !== 'commit') specials.push(v.raw)
    else specials.push(v.raw)
  }
  let mode: SymbolMode
  if (lp.form === 'single') {
    mode = simple.length === 1 && specials.length === 0 ? 'symbol' : 'action'
  } else if (simple.length === 1) {
    mode = 'symbol'
  } else if (simple.length >= 2) {
    mode = 'variants'
  } else if (
    lp.values.length > 0 &&
    specials.every((raw) => {
      const act = normalizeActionLite(raw)
      return act === 'smart_quote' || act === 'smart_single_quote'
    })
  ) {
    // 长按只含智能引号等特殊动作（如中文 z / c）：视为符号型长按，可在其前追加符号
    mode = 'symbol'
  } else {
    mode = 'action'
  }
  const firstSimple = simple[0]
  const longPressSymbol = firstSimple ? simpleSymbolValue(firstSimple.raw) : null
  if (mode !== 'symbol') {
    return { slot, mode, swipeSymbol, longPressSymbol, specials, consistent: true, longPress: lp }
  }
  const consistent =
    swipeSymbol === null || longPressSymbol === null || swipeSymbol === longPressSymbol
  return { slot, mode, swipeSymbol, longPressSymbol, specials, consistent, longPress: lp }
}

export interface SetSymbolResult {
  binding: Record<string, any> | null
  changed: boolean
  /** 是否同步更新了 long_press */
  longPressSynced: boolean
  note?: string
}

/**
 * 编辑所选划动方向的符号，空字符串移除该方向。
 * - 默认识别现有符号方向；
 * - 当长按处于 symbol 模式（单符号 + 可能附带智能引号等特殊动作）时，长按符号同步为首项，
 *   特殊动作保留在后；
 * - 长按为字母变体（variants）或动作菜单（action）时不改写长按，避免破坏英文变体 / 表情菜单。
 */
export function setKeySymbol(
  binding: Record<string, any> | null | undefined,
  symbol: string,
  opts: { syncVariants?: boolean; slot?: SymbolSwipeSlot } = {},
): SetSymbolResult {
  const base: Record<string, any> = binding && typeof binding === 'object' ? { ...binding } : {}
  const slot = opts.slot ?? symbolSwipeSlot(base)
  const analysis = analyzeKeySymbols(base, slot)
  const sym = symbol.trim()
  const hadSwipe = Object.prototype.hasOwnProperty.call(base, slot)
  const target = base[slot]
  const targetAction = normalizeActionLite(target)
  const targetValue = simpleSymbolValue(target)
  if (hadSwipe && targetValue === null && targetAction !== 'none') {
    return { binding: binding ?? null, changed: false, longPressSynced: false, note: '该方向已有其他手势，请在手势编辑器中调整' }
  }
  let changed = false
  let longPressSynced = false
  let note: string | undefined

  if (sym === '') {
    if (hadSwipe) {
      delete base[slot]
      changed = true
    }
  } else {
    if (base[slot] !== sym) {
      base[slot] = sym
      changed = true
    }
  }

  const effectiveMode = analysis.mode === 'variants' && opts.syncVariants ? 'symbol' : analysis.mode
  if (effectiveMode === 'symbol') {
    const specials = analysis.specials
    const newValues = sym === '' ? [...specials] : [sym, ...specials]
    if (newValues.length === 0) {
      if (Object.prototype.hasOwnProperty.call(base, 'long_press')) {
        delete base.long_press
        longPressSynced = true
        changed = true
      }
    } else {
      const lp: Record<string, any> = {}
      const rawLp = analysis.longPress.raw as Record<string, any>
      const display = rawLp && typeof rawLp.display === 'string' ? rawLp.display : 'bubble'
      if (display !== 'bubble') lp.display = display
      if (analysis.longPress.defaultIndex !== undefined) {
        lp.default_index = Math.min(analysis.longPress.defaultIndex, newValues.length - 1)
      }
      lp.values = newValues
      const oldValues = Array.isArray(rawLp?.values) ? rawLp.values : []
      const same =
        oldValues.length === newValues.length &&
        oldValues.every((v: any, i: number) => JSON.stringify(v) === JSON.stringify(newValues[i]))
      if (!same) {
        base.long_press = lp
        longPressSynced = true
        changed = true
      }
    }
  } else if (analysis.mode === 'variants' || analysis.mode === 'action') {
    note = analysis.mode === 'variants' ? '长按为多候选项，未改写长按' : '长按为动作菜单，未改写长按'
  } else if (analysis.mode === 'invalid') {
    note = 'long_press 结构非法，未改写长按'
  } else if (analysis.mode === 'none' && sym !== '') {
    // 没有长按时不强行创建（避免给九键/笔画/面板键塞入多余长按）
  }

  return { binding: changed ? base : binding ?? null, changed, longPressSynced, note }
}

export interface SymbolChange {
  section: string
  key: string
  path: string
  action: 'sync-long-press' | 'fill-swipe-up' | 'fill-swipe-down'
  from: string | null
  to: string | null
}

/**
 * 规范化符号一致性：
 * 按已有划动方向同步单符号长按，缺失方向按布局声明补齐。
 */
export function syncSymbolsInConfig(config: any, sections?: string[]): { config: any; changes: SymbolChange[] } {
  const next = structuredClone(config)
  const changes: SymbolChange[] = []
  const kb = next?.keyboard
  if (!kb || typeof kb !== 'object') return { config: next, changes }
  for (const section of Object.keys(kb)) {
    if (KEYBOARD_GLOBAL_KEYS.has(section)) continue
    if (sections && sections.length && !sections.includes(section)) continue
    const keys = kb[section]?.keys
    if (!keys || typeof keys !== 'object') continue
    for (const key of Object.keys(keys)) {
      const binding = keys[key]
      if (!binding || typeof binding !== 'object') continue
      const a = analyzeKeySymbols(binding, symbolSwipeSlot(binding, kb.symbol_swipe_direction === 'down' ? 'swipe_down' : 'swipe_up'))
      if (a.mode === 'symbol' && a.longPressSymbol !== null) {
        if (a.swipeSymbol === null && binding[a.slot] === undefined && kb.symbol_swipe_direction !== 'disabled') {
          binding[a.slot] = a.longPressSymbol
          changes.push({
            section,
            key,
            path: `/keyboard/${section}/keys/${key}/${a.slot}`,
            action: a.slot === 'swipe_down' ? 'fill-swipe-down' : 'fill-swipe-up',
            from: null,
            to: a.longPressSymbol,
          })
        } else if (a.swipeSymbol !== null && a.swipeSymbol !== a.longPressSymbol &&
          (a.slot === 'swipe_down' || binding.swipe_up === undefined || simpleSymbolValue(binding.swipe_up) !== null)) {
          const res = setKeySymbol(binding, a.swipeSymbol, { slot: a.slot })
          if (res.binding) keys[key] = res.binding
          changes.push({
            section,
            key,
            path: `/keyboard/${section}/keys/${key}/long_press/values/0`,
            action: 'sync-long-press',
            from: a.longPressSymbol,
            to: a.swipeSymbol,
          })
        }
      }
    }
  }
  return { config: next, changes }
}

/** Gboard 风格角标符号表（与 XimeGboard SymbolHintStyles.GBOARD 一致）。 */
export const GBOARD_SYMBOL_MAP: Record<string, string> = {
  q: '1', w: '2', e: '3', r: '4', t: '5',
  y: '6', u: '7', i: '8', o: '9', p: '0',
  a: '@', s: '#', d: '$', f: '_', g: '&',
  h: '-', j: '+', k: '(', l: ')',
  z: '、', x: '"', c: '.', v: ':', b: ';',
  n: '!', m: '?',
}

/** 返回可用符号候选（供 UI 快捷输入）。 */
export const COMMON_SYMBOLS = [
  '1', '2', '3', '4', '5', '6', '7', '8', '9', '0',
  '@', '#', '$', '_', '&', '-', '+', '(', ')', '=',
  '/', '#', '（', '）', '：', '；', '？', '！', '～', '、',
  "'", '"', '。', '，', '\\', '*', '…', '·',
]
