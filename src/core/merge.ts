import { KEYBOARD_GLOBAL_KEYS, KEY_STYLE_FIELDS } from './constants'

function isPlainObject(v: any): v is Record<string, any> {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}

const STYLE_ONLY_FIELDS = new Set<string>(KEY_STYLE_FIELDS as readonly string[])

function isStyleOnlyOverride(binding: any): boolean {
  if (!isPlainObject(binding) || Object.keys(binding).length === 0) return false
  return Object.keys(binding).every((k) => STYLE_ONLY_FIELDS.has(k))
}

/** 深合并普通对象：数组整段替换（除 schemas 并集外）。 */
function deepMergeMaps(base: any, custom: any): any {
  if (!isPlainObject(base) || !isPlainObject(custom)) return custom === undefined ? base : clone(custom)
  const out: Record<string, any> = clone(base)
  for (const k of Object.keys(custom)) {
    const cv = custom[k]
    if (cv === undefined) continue
    if (isPlainObject(cv) && isPlainObject(out[k])) out[k] = deepMergeMaps(out[k], cv)
    else out[k] = clone(cv)
  }
  return out
}

function unionStrings(base: any, custom: any): string[] {
  const a = Array.isArray(base) ? base : []
  const b = Array.isArray(custom) ? custom : []
  const seen = new Set<string>()
  const out: string[] = []
  for (const s of [...a, ...b]) {
    const t = String(s)
    if (!seen.has(t)) {
      seen.add(t)
      out.push(t)
    }
  }
  return out
}

function mergeKeys(baseKeys: any, customKeys: any): Record<string, any> {
  const out: Record<string, any> = isPlainObject(baseKeys) ? clone(baseKeys) : {}
  if (!isPlainObject(customKeys)) return out
  for (const id of Object.keys(customKeys)) {
    const custom = customKeys[id]
    const base = out[id]
    if (isPlainObject(base) && isStyleOnlyOverride(custom)) {
      out[id] = { ...base, ...clone(custom) }
    } else {
      out[id] = clone(custom)
    }
  }
  return out
}

function mergeSection(base: any, custom: any): any {
  if (!isPlainObject(custom)) return clone(custom)
  if (!isPlainObject(base)) return clone(custom)
  const out: Record<string, any> = clone(base)
  for (const k of Object.keys(custom)) {
    const cv = custom[k]
    if (k === 'keys') {
      out.keys = mergeKeys(base.keys, cv)
    } else if (k === 'schemas') {
      out.schemas = unionStrings(base.schemas, cv)
    } else if (k === 'layout') {
      if (isPlainObject(cv) && isPlainObject(base.layout)) {
        const layout = clone(base.layout)
        for (const lk of Object.keys(cv)) layout[lk] = clone(cv[lk])
        out.layout = layout
      } else {
        out.layout = clone(cv)
      }
    } else {
      out[k] = clone(cv)
    }
  }
  return out
}

function mergeKeyboard(base: any, custom: any): any {
  if (!isPlainObject(base) || !isPlainObject(custom)) return clone(custom)
  const out: Record<string, any> = clone(base)
  for (const k of Object.keys(custom)) {
    const cv = custom[k]
    if (k === 'actions') {
      out.actions = deepMergeMaps(base.actions ?? {}, cv)
    } else if (KEYBOARD_GLOBAL_KEYS.has(k)) {
      if (isPlainObject(cv) && isPlainObject(out[k])) out[k] = deepMergeMaps(out[k], cv)
      else out[k] = clone(cv)
    } else if (isPlainObject(cv)) {
      out[k] = mergeSection(base[k], cv)
    } else {
      out[k] = clone(cv)
    }
  }
  return out
}

function mergeStyle(base: any, custom: any): any {
  const b = isPlainObject(base) ? clone(base) : {}
  const out: Record<string, any> = b
  if (!isPlainObject(custom)) return out
  for (const k of Object.keys(custom)) {
    const cv = custom[k]
    if (k === 'color_scheme') {
      if (typeof cv === 'string') {
        const prevDark = isPlainObject(base?.color_scheme) ? base.color_scheme.dark : undefined
        out.color_scheme = { light: cv, dark: prevDark ?? cv }
      } else if (isPlainObject(cv)) {
        const prev = isPlainObject(base?.color_scheme) ? base.color_scheme : typeof base?.color_scheme === 'string' ? { light: base.color_scheme } : {}
        out.color_scheme = { light: cv.light ?? prev.light ?? null, dark: cv.dark ?? prev.dark ?? null }
      } else {
        out.color_scheme = clone(cv)
      }
    } else {
      out[k] = clone(cv)
    }
  }
  return out
}

function mergeSchemasHolder(base: any, custom: any): any {
  const out = isPlainObject(base) ? clone(base) : {}
  if (!isPlainObject(custom)) return out
  for (const k of Object.keys(custom)) {
    if (k === 'schemas') out.schemas = unionStrings(base?.schemas, custom.schemas)
    else out[k] = clone(custom[k])
  }
  return out
}

/**
 * 按 XimeGboard 语义合并基座（xime.yaml）与自定义层（xime.custom.yaml）。
 * 规则要点：section 内 layout 字段级回退、rows 整段替换；keys 按键级整体替换
 * （仅外观/音效字段时与基座键合并）；schemas 并集追加；样式颜色字段级回退。
 */
export function mergeConfigs(base: any, custom: any): any {
  const b = isPlainObject(base) ? base : {}
  if (!isPlainObject(custom)) return clone(custom ?? b)
  const out: Record<string, any> = clone(b)
  for (const k of Object.keys(custom)) {
    const cv = custom[k]
    if (cv === undefined) continue
    if (k === 'keyboard' && isPlainObject(cv) && isPlainObject(b.keyboard)) out.keyboard = mergeKeyboard(b.keyboard, cv)
    else if (k === 'candidate_bar_icons' && isPlainObject(cv)) out[k] = deepMergeMaps(b[k] ?? {}, cv)
    else if (k === 'style' && isPlainObject(cv)) out.style = mergeStyle(b.style, cv)
    else if (k === 'color_schemes' && isPlainObject(cv) && isPlainObject(b.color_schemes)) {
      out.color_schemes = deepMergeMaps(b.color_schemes, cv)
    } else if ((k === 'correction' || k === 'fuzzy_pinyin') && isPlainObject(cv)) {
      out[k] = mergeSchemasHolder(b[k], cv)
    } else if (k === 'metadata' && isPlainObject(cv) && isPlainObject(b.metadata)) {
      out.metadata = { ...b.metadata, ...clone(cv) }
    } else if (k === 'xime_index' && isPlainObject(cv) && isPlainObject(b.xime_index)) {
      out.xime_index = deepMergeMaps(b.xime_index, cv)
    } else {
      out[k] = clone(cv)
    }
  }
  return out
}

function deepEqual(a: any, b: any): boolean {
  if (a === b) return true
  if (typeof a !== typeof b) return false
  if (a === null || b === null) return false
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
    return a.every((v, i) => deepEqual(v, b[i]))
  }
  if (typeof a === 'object') {
    const ka = Object.keys(a)
    const kb = Object.keys(b)
    if (ka.length !== kb.length) return false
    return ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && deepEqual(a[k], b[k]))
  }
  return false
}

/**
 * 相对基座求最小差异（用于导出增量 xime.custom.yaml）。
 * keys 内按「整键」输出差异，保证与 XimeGboard 按键级覆盖语义一致。
 */
export function diffFromBase(base: any, effective: any): any {
  const diff = diffNode(base, effective, [])
  return diff ?? {}
}

function diffNode(base: any, eff: any, path: string[]): any {
  if (deepEqual(base, eff)) return undefined
  const last = path[path.length - 1]
  if (last === 'keys' && path.length >= 3 && path[0] === 'keyboard') {
    const out: Record<string, any> = {}
    const bKeys = isPlainObject(base) ? base : {}
    const eKeys = isPlainObject(eff) ? eff : {}
    for (const id of Object.keys(eKeys)) {
      if (deepEqual(bKeys[id], eKeys[id])) continue
      const b = bKeys[id]
      const e = eKeys[id]
      if (isPlainObject(b) && isPlainObject(e)) {
        const allKeys = new Set([...Object.keys(b), ...Object.keys(e)])
        const behaviorEqual = [...allKeys]
          .filter((k) => !STYLE_ONLY_FIELDS.has(k))
          .every((k) => deepEqual(b[k], e[k]))
        if (behaviorEqual) {
          // 仅外观/音效覆盖：只输出有变化的样式字段（XimeGboard 会对样式-only 覆盖做保留合并）
          const styleDiff: Record<string, any> = {}
          for (const k of STYLE_ONLY_FIELDS) {
            if (!deepEqual(b[k], e[k])) styleDiff[k] = clone(e[k])
          }
          if (Object.keys(styleDiff).length) out[id] = styleDiff
          continue
        }
      }
      out[id] = clone(e)
    }
    return Object.keys(out).length ? out : undefined
  }
  if (last === 'schemas') {
    const b = Array.isArray(base) ? base.map(String) : []
    const e = Array.isArray(eff) ? eff.map(String) : []
    const added = e.filter((s) => !b.includes(s))
    return added.length ? added : undefined
  }
  if (isPlainObject(base) && isPlainObject(eff)) {
    const out: Record<string, any> = {}
    for (const k of Object.keys(eff)) {
      if (!Object.prototype.hasOwnProperty.call(base, k)) {
        out[k] = clone(eff[k])
      } else {
        const d = diffNode(base[k], eff[k], [...path, k])
        if (d !== undefined) out[k] = d
      }
    }
    return Object.keys(out).length ? out : undefined
  }
  return clone(eff)
}

export function clone<T>(v: T): T {
  if (v === undefined) return v
  return structuredClone(v)
}
