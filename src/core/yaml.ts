import { parse, stringify, parseDocument, Document, isMap, isSeq, isScalar } from 'yaml'

export interface ParseResult<T = any> {
  ok: boolean
  value?: T
  error?: string
  line?: number
  column?: number
}

/** 解析 YAML 文本（YAML 1.2 core schema；y/n 保持字符串）。 */
export function parseYaml<T = Record<string, any>>(text: string): ParseResult<T> {
  try {
    const doc = parseDocument(text, { strict: false, prettyErrors: true, uniqueKeys: false })
    if (doc.errors && doc.errors.length > 0) {
      const e = doc.errors[0]
      return {
        ok: false,
        error: e.message,
        line: e.linePos?.[0]?.line,
        column: e.linePos?.[0]?.col,
      }
    }
    const value = doc.toJS({ maxAliasCount: 100 }) as T
    if (value === null || value === undefined) {
      return { ok: false, error: 'YAML 内容为空' }
    }
    return { ok: true, value }
  } catch (e: any) {
    return {
      ok: false,
      error: String(e?.message ?? e),
      line: e?.linePos?.[0]?.line,
      column: e?.linePos?.[0]?.col,
    }
  }
}

/** 规范化输出 YAML（不保留注释，字段顺序保持文档顺序）。 */
export function stringifyYaml(value: unknown): string {
  return stringify(value, {
    lineWidth: 0,
    indent: 2,
    minContentWidth: 0,
    aliasDuplicateObjects: false,
    nullStr: 'null',
  })
}

const BINDING_COLOR_FIELDS = new Set(['background', 'background_dark', 'text_color', 'text_color_dark'])

function isColorPath(path: string[]): boolean {
  const last = path[path.length - 1] ?? ''
  if (/(^|_)color(_dark)?$/.test(last)) return true
  if ((last === 'colors' || last === 'colors_dark' || last === 'color' || last === 'color_dark') && path.some((p) => p.includes('background'))) {
    return true
  }
  if (path[0] === 'keyboard' && BINDING_COLOR_FIELDS.has(last) && !path.slice(0, -1).some((p) => p === 'colors' || p === 'background')) {
    return true
  }
  return false
}

function markHexScalars(node: any, path: string[]): void {
  if (isMap(node)) {
    for (const pair of node.items) {
      const key = isScalar(pair.key) ? String(pair.key.value) : String(pair.key)
      const child = pair.value
      if (isScalar(child) && typeof child.value === 'number' && isColorPath([...path, key])) {
        child.format = 'HEX'
      } else {
        markHexScalars(child, [...path, key])
      }
    }
  } else if (isSeq(node)) {
    node.items.forEach((item: any, i: number) => {
      if (isScalar(item) && typeof item.value === 'number' && isColorPath(path)) {
        item.format = 'HEX'
      } else {
        markHexScalars(item, [...path, String(i)])
      }
    })
  }
}

function setFlowDeep(node: any): void {
  if (!node || typeof node !== 'object') return
  if (isMap(node) || isSeq(node)) {
    node.flow = true
    if (isMap(node)) {
      for (const pair of node.items) setFlowDeep(pair.value)
    } else if (isSeq(node)) {
      for (const item of node.items) setFlowDeep(item)
    }
  }
}

/**
 * Kaml（XimeGboard 的 YAML 解析器，基于 SnakeYAML Engine）比 yaml 库更严格：
 * flow 集合中的 `:)` / `:(` 等含冒号的裸字符串会被拒绝，因此对可能触发
 * YAML 指示符 / 类型歧义的字符串强制双引号。
 */
export function needsKamlQuote(s: string): boolean {
  if (s === '') return true
  if (/^[\s\-?:,\[\]{}#&*!|>'"%@`]/.test(s)) return true
  if (/[,\[\]{}:#&*!|>'"%@`\\]/.test(s)) return true
  if (/[\n\r\t]/.test(s)) return true
  if (/^(true|false|null|~|yes|no|on|off)$/i.test(s)) return true
  if (/^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/.test(s)) return true
  if (/^0[xX][0-9a-fA-F]+$/.test(s)) return true
  return false
}

function quoteKamlScalars(node: any): void {
  if (isMap(node)) {
    for (const pair of node.items) {
      if (isScalar(pair.key) && typeof pair.key.value === 'string' && needsKamlQuote(pair.key.value)) {
        pair.key.type = 'QUOTE_DOUBLE'
      }
      if (isScalar(pair.value) && typeof pair.value.value === 'string' && needsKamlQuote(pair.value.value)) {
        pair.value.type = 'QUOTE_DOUBLE'
      } else {
        quoteKamlScalars(pair.value)
      }
    }
  } else if (isSeq(node)) {
    for (const item of node.items) {
      if (isScalar(item) && typeof item.value === 'string' && needsKamlQuote(item.value)) {
        item.type = 'QUOTE_DOUBLE'
      } else {
        quoteKamlScalars(item)
      }
    }
  }
}

function markFlow(node: any, path: string[]): void {
  if (!node || typeof node !== 'object') return
  const last = path[path.length - 1] ?? ''
  const inKeysBinding =
    path.length === 4 && path[0] === 'keyboard' && path[2] === 'keys'
  const inRows = last === 'rows' || path.includes('rows')
  const isLayoutList = last === 'left' || last === 'right'
  const isPreset = path.length === 3 && path[0] === 'keyboard' && path[1] === 'actions'
  const isSchemaList = last === 'schemas'
  if (inKeysBinding || inRows || isLayoutList || isPreset || isSchemaList) {
    setFlowDeep(node)
    return
  }
  if (isMap(node)) {
    for (const pair of node.items) {
      const key = isScalar(pair.key) ? String(pair.key.value) : String(pair.key)
      markFlow(pair.value, [...path, key])
    }
  } else if (isSeq(node)) {
    node.items.forEach((item: any, i: number) => markFlow(item, [...path, String(i)]))
  }
}

/** 输出配置 YAML：颜色数值格式化为大写 0xRRGGBB，键位/行布局使用 flow 风格保持紧凑可读。 */
export function stringifyConfigYaml(value: unknown): string {
  const doc = new Document(value)
  markHexScalars(doc.contents, [])
  quoteKamlScalars(doc.contents)
  markFlow(doc.contents, [])
  const text = stringify(doc, {
    lineWidth: 0,
    indent: 2,
    minContentWidth: 0,
    nullStr: 'null',
  })
  return text.replace(/\b0x([0-9a-f]+)\b/g, (_m, hex: string) => '0x' + hex.toUpperCase())
}

/** 快速判断文本是否为合法 YAML 对象。 */
export function isValidYamlText(text: string): boolean {
  const r = parseYaml(text)
  return r.ok && typeof r.value === 'object' && r.value !== null
}
