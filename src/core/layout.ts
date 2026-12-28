import { getRows, getSection, isPlainObject, rowEntryId } from './config'
import type { ConfigOp } from './pointer'

export function rowsPointer(section: string): string {
  return `/keyboard/${section}/layout/rows`
}

export function keyBindingPointer(section: string, keyId: string): string {
  return `/keyboard/${section}/keys/${escapePointer(keyId)}`
}

export function escapePointer(token: string): string {
  return token.replace(/~/g, '~0').replace(/\//g, '~1')
}

/** 解析 rows 输入：支持 JSON 数组或 YAML flow 数组（如 [[q,w],...]）。 */
export function parseRowsInput(input: string, fallbackParseYaml: (t: string) => { ok: boolean; value?: any; error?: string }): any[] {
  const text = input.trim()
  if (!text) throw new Error('rows 输入为空')
  try {
    const json = JSON.parse(text)
    if (Array.isArray(json)) return json
  } catch {
    /* 继续按 YAML 解析 */
  }
  const r = fallbackParseYaml(text)
  if (!r.ok) throw new Error(`rows 解析失败：${r.error}`)
  if (!Array.isArray(r.value)) throw new Error('rows 必须是二维数组')
  return r.value
}

export function replaceRowsOp(section: string, rows: any[]): ConfigOp {
  return { op: 'set', path: rowsPointer(section), value: rows }
}

export function moveKeyOp(config: any, section: string, rowIndex: number, keyIndex: number, dir: -1 | 1): ConfigOp | null {
  const rows = getRows(config, section).map((r: any) => (Array.isArray(r) ? [...r] : []))
  const row = rows[rowIndex]
  if (!row) return null
  const target = keyIndex + dir
  if (target < 0 || target >= row.length) return null
  ;[row[keyIndex], row[target]] = [row[target], row[keyIndex]]
  return replaceRowsOp(section, rows)
}

export function removeKeyOp(config: any, section: string, rowIndex: number, keyIndex: number): ConfigOp | null {
  const rows = getRows(config, section).map((r: any) => (Array.isArray(r) ? [...r] : []))
  const row = rows[rowIndex]
  if (!row || keyIndex < 0 || keyIndex >= row.length) return null
  row.splice(keyIndex, 1)
  return replaceRowsOp(section, rows)
}

export function addKeyOp(
  config: any,
  section: string,
  rowIndex: number,
  entry: string | string[],
  index?: number,
): ConfigOp[] {
  const rows = getRows(config, section).map((r: any) => (Array.isArray(r) ? [...r] : []))
  if (!rows[rowIndex]) throw new Error(`行 ${rowIndex} 不存在`)
  const e = Array.isArray(entry) ? entry.map(String) : String(entry)
  if (index !== undefined && index >= 0 && index <= rows[rowIndex].length) rows[rowIndex].splice(index, 0, e)
  else rows[rowIndex].push(e)
  const ops: ConfigOp[] = [{ op: 'set', path: rowsPointer(section), value: rows }]
  const id = rowEntryId(e)
  const keys = getSection(config, section)?.keys
  if (!isPlainObject(keys) || keys[id] === undefined) {
    const label = id
    ops.push({
      op: 'set',
      path: `${keyBindingPointer(section, id)}`,
      value: { tap: { label, value: id.length > 1 ? id : id } },
    })
  }
  return ops
}

export function addRowOp(config: any, section: string, row?: any[]): ConfigOp {
  const rows = getRows(config, section).map((r: any) => (Array.isArray(r) ? [...r] : []))
  const next = row ?? []
  return replaceRowsOp(section, [...rows, next])
}

export function removeRowOp(config: any, section: string, rowIndex: number): ConfigOp | null {
  const rows = getRows(config, section).map((r: any) => (Array.isArray(r) ? [...r] : []))
  if (rowIndex < 0 || rowIndex >= rows.length) return null
  rows.splice(rowIndex, 1)
  return replaceRowsOp(section, rows)
}

export function setRowAlignOp(section: string, align: 'uniform' | 'stretch'): ConfigOp {
  return { op: 'set', path: `/keyboard/${section}/layout/row_align`, value: align }
}

export function setColumnsOp(section: string, columns: number | null): ConfigOp {
  if (columns === null) return { op: 'remove', path: `/keyboard/${section}/layout/columns` }
  return { op: 'set', path: `/keyboard/${section}/layout/columns`, value: columns }
}

/** 面板列布局（t9 / number）的 left / rows / right 摘要。 */
export interface PanelLayout {
  left: any[]
  rows: any[]
  right: any[]
}

export function getPanelLayout(config: any, section: string): PanelLayout {
  const layout = getSection(config, section)?.layout
  return {
    left: Array.isArray(layout?.left) ? layout.left : [],
    rows: Array.isArray(layout?.rows) ? layout.rows : [],
    right: Array.isArray(layout?.right) ? layout.right : [],
  }
}
