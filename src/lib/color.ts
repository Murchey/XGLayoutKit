/** 颜色工具：支持 0xRRGGBB / 0xAARRGGBB / #RRGGBB / 十进制数字。 */

export function parseColorNumber(input: string | number | null | undefined): number | null {
  if (typeof input === 'number') return Number.isFinite(input) && input >= 0 ? input : null
  if (input === null || input === undefined) return null
  const t = String(input).trim()
  if (!t) return null
  let hex = ''
  if (/^0x[0-9a-f]+$/i.test(t)) hex = t.slice(2)
  else if (/^#[0-9a-f]+$/i.test(t)) hex = t.slice(1)
  else if (/^[0-9a-f]+$/i.test(t) && t.length >= 6) hex = t
  if (hex) {
    if (![6, 8].includes(hex.length)) return null
    const n = Number.parseInt(hex, 16)
    return Number.isFinite(n) ? n : null
  }
  const n = Number(t)
  return Number.isFinite(n) && n >= 0 ? n : null
}

export function formatColorHex(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return ''
  const v = Math.max(0, Math.floor(n))
  if (v > 0xffffff) return '0x' + v.toString(16).toUpperCase().padStart(8, '0')
  return '0x' + v.toString(16).toUpperCase().padStart(6, '0')
}

/** CSS #rrggbb（忽略 alpha，原生取色器不支持 alpha）。 */
export function toCssColor(n: number | null | undefined, fallback = '#8b5cf6'): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return fallback
  const rgb = (Math.floor(n) & 0xffffff).toString(16).padStart(6, '0')
  return `#${rgb}`
}

export function fromCssColor(css: string, previous?: number | null): number {
  const t = css.replace(/^#/, '')
  if (!/^[0-9a-fA-F]{6}$/.test(t)) return previous ?? 0
  const rgb = Number.parseInt(t, 16)
  const alpha = previous !== null && previous !== undefined && previous > 0xffffff ? (Math.floor(previous) >>> 24) & 0xff : 255
  return alpha < 255 ? ((alpha << 24) | rgb) >>> 0 : rgb
}
