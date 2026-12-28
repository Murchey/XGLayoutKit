/** JSON Pointer（RFC 6901）与点分「YAML 键路径」工具。 */

const MAP_CONTAINER_KEYS = new Set(['keys', 'actions', 'color_schemes'])

export function escapeToken(token: string): string {
  return token.replace(/~/g, '~0').replace(/\//g, '~1')
}

export function unescapeToken(token: string): string {
  return token.replace(/~1/g, '/').replace(/~0/g, '~')
}

/** 解析 JSON Pointer（以 / 开头）；空串或 "/" 表示根。 */
export function parsePointer(pointer: string): string[] {
  const p = String(pointer ?? '')
  if (p === '' || p === '/') return []
  if (!p.startsWith('/')) {
    throw new Error(`JSON Pointer 必须以 / 开头：${pointer}`)
  }
  return p
    .slice(1)
    .split('/')
    .map(unescapeToken)
}

export function pointerToTokens(path: string): string[] {
  const text = String(path ?? '')
  if (text === '' || text === '/') return []
  if (text.startsWith('/')) return parsePointer(text)
  // 点分路径：a.b.0.c；支持反斜杠转义 \.
  const tokens: string[] = []
  let cur = ''
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (ch === '\\' && i + 1 < text.length) {
      cur += text[i + 1]
      i += 1
    } else if (ch === '.') {
      tokens.push(cur)
      cur = ''
    } else {
      cur += ch
    }
  }
  tokens.push(cur)
  return tokens
}

export function buildPointer(tokens: string[]): string {
  return tokens.length ? '/' + tokens.map(escapeToken).join('/') : ''
}

export function getAt(doc: any, tokens: string[]): any {
  let cur = doc
  for (const t of tokens) {
    if (cur === null || cur === undefined) return undefined
    if (Array.isArray(cur)) {
      const idx = Number(t)
      if (!Number.isInteger(idx) || idx < 0 || idx >= cur.length) return undefined
      cur = cur[idx]
    } else if (typeof cur === 'object') {
      cur = cur[t]
    } else {
      return undefined
    }
  }
  return cur
}

export function hasAt(doc: any, tokens: string[]): boolean {
  if (tokens.length === 0) return true
  const parent = getAt(doc, tokens.slice(0, -1))
  if (parent === null || parent === undefined || typeof parent !== 'object') return false
  const last = tokens[tokens.length - 1]
  if (Array.isArray(parent)) {
    const idx = Number(last)
    return Number.isInteger(idx) && idx >= 0 && idx < parent.length
  }
  return Object.prototype.hasOwnProperty.call(parent, last)
}

function clone<T>(v: T): T {
  if (v === undefined) return v
  return structuredClone(v)
}

function createContainer(nextToken: string, parentKey: string | undefined): any {
  if (/^\d+$/.test(nextToken) && !MAP_CONTAINER_KEYS.has(parentKey ?? '')) return []
  return {}
}

function assignAt(container: any, token: string, value: any): void {
  if (Array.isArray(container)) {
    const idx = Number(token)
    if (!Number.isInteger(idx) || idx < 0) {
      throw new Error(`数组下标非法：${token}`)
    }
    if (idx > container.length) {
      while (container.length < idx) container.push(null)
    }
    if (idx === container.length) container.push(value)
    else container[idx] = value
  } else {
    container[token] = value
  }
}

/** 不可变 set：自动创建中间容器。 */
export function setAt(doc: any, tokens: string[], value: any): any {
  if (tokens.length === 0) return clone(value)
  const root = doc === undefined || doc === null ? {} : clone(doc)
  let cur: any = root
  for (let i = 0; i < tokens.length - 1; i += 1) {
    const t = tokens[i]
    const next = tokens[i + 1]
    let child: any
    if (Array.isArray(cur)) {
      const idx = Number(t)
      if (!Number.isInteger(idx) || idx < 0) throw new Error(`数组下标非法：${t}`)
      if (cur[idx] === undefined || cur[idx] === null || typeof cur[idx] !== 'object') {
        cur[idx] = createContainer(next, t)
      }
      child = cur[idx]
    } else {
      if (cur[t] === undefined || cur[t] === null || typeof cur[t] !== 'object') {
        cur[t] = createContainer(next, t)
      }
      child = cur[t]
    }
    cur = child
  }
  assignAt(cur, tokens[tokens.length - 1], clone(value))
  return root
}

/** 不可变 remove；路径不存在返回原文档的克隆。 */
export function removeAt(doc: any, tokens: string[]): any {
  if (tokens.length === 0) return undefined
  const root = clone(doc)
  const parent = getAt(root, tokens.slice(0, -1))
  if (parent === null || parent === undefined || typeof parent !== 'object') return root
  const last = tokens[tokens.length - 1]
  if (Array.isArray(parent)) {
    const idx = Number(last)
    if (Number.isInteger(idx) && idx >= 0 && idx < parent.length) parent.splice(idx, 1)
  } else if (Object.prototype.hasOwnProperty.call(parent, last)) {
    delete parent[last]
  }
  return root
}

/** 不可变 insert（数组为插入，对象为赋值）。 */
export function insertAt(doc: any, tokens: string[], value: any, mode: 'insert' | 'replace' = 'insert'): any {
  if (tokens.length === 0) return clone(value)
  const root = clone(doc)
  let parent = getAt(root, tokens.slice(0, -1))
  if (parent === null || parent === undefined || typeof parent !== 'object') {
    // 通过 setAt 创建父级后再插入
    return setAt(root, tokens, value)
  }
  const last = tokens[tokens.length - 1]
  if (Array.isArray(parent)) {
    if (last === '-') {
      parent.push(clone(value))
    } else {
      const idx = Number(last)
      if (!Number.isInteger(idx) || idx < 0) throw new Error(`数组下标非法：${last}`)
      if (mode === 'replace') {
        if (idx >= parent.length) throw new Error(`replace 目标不存在：${buildPointer(tokens)}`)
        parent[idx] = clone(value)
      } else {
        if (idx > parent.length) {
          while (parent.length < idx) parent.push(null)
        }
        parent.splice(idx, 0, clone(value))
      }
    }
  } else {
    if (mode === 'replace' && !Object.prototype.hasOwnProperty.call(parent, last)) {
      throw new Error(`replace 目标不存在：${buildPointer(tokens)}`)
    }
    parent[last] = clone(value)
  }
  return root
}

export interface ConfigOp {
  op: 'set' | 'remove' | 'add' | 'insert' | 'replace' | 'rename'
  path: string
  value?: any
}

export interface ApplyResult {
  ok: boolean
  doc?: any
  error?: string
}

/** 批量应用 ops（顺序执行，任一失败整体不生效）。 */
export function applyOps(doc: any, ops: ConfigOp[]): ApplyResult {
  let cur = doc
  try {
    for (const raw of ops) {
      if (!raw || typeof raw !== 'object') throw new Error('无效的 op 项')
      const { op, path, value } = raw
      const tokens = pointerToTokens(path)
      switch (op) {
        case 'set':
          cur = setAt(cur, tokens, value)
          break
        case 'remove':
          cur = removeAt(cur, tokens)
          break
        case 'add':
        case 'insert':
          cur = insertAt(cur, tokens, value, 'insert')
          break
        case 'replace':
          cur = insertAt(cur, tokens, value, 'replace')
          break
        case 'rename': {
          if (typeof value !== 'string') throw new Error('rename 的 value 必须是新路径')
          const oldVal = getAt(cur, tokens)
          cur = removeAt(cur, tokens)
          cur = setAt(cur, pointerToTokens(value), oldVal)
          break
        }
        default:
          throw new Error(`未知 op：${String((raw as any).op)}`)
      }
    }
    return { ok: true, doc: cur }
  } catch (e: any) {
    return { ok: false, error: String(e?.message ?? e) }
  }
}
