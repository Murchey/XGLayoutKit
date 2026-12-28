/** 版本约束比较：对齐 XimeGboard KeysConfigHelper.checkVersionConstraint。 */

export type VersionTriple = [number, number, number]

export function parseVersion(v: string): VersionTriple {
  const parts = String(v ?? '')
    .trim()
    .replace(/^[vV]/, '')
    .split('.')
    .map((p) => Number.parseInt(p.replace(/[^0-9].*$/, ''), 10))
    .filter((n) => Number.isFinite(n))
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0]
}

export function compareVersions(a: VersionTriple, b: VersionTriple): number {
  for (let i = 0; i < 3; i += 1) {
    if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1
  }
  return 0
}

/**
 * 判定 current 是否满足 constraint（>= / <= / > / < / ^ / ~）。
 * 无操作符或无法解析时返回 true（与 XimeGboard 一致）。
 */
export function checkVersionConstraint(current: string, constraint: string): boolean {
  const text = String(constraint ?? '').trim()
  let operator = ''
  for (const op of ['>=', '<=', '>', '<', '^', '~']) {
    if (text.startsWith(op)) {
      operator = op
      break
    }
  }
  if (!operator) return true
  const targetText = text.slice(operator.length).trim().replace(/^["']|["']$/g, '')
  const targetParts = targetText
    .split('.')
    .map((p) => Number.parseInt(p, 10))
    .filter((n) => Number.isFinite(n))
  if (targetParts.length < 2) return true
  const t: VersionTriple = [targetParts[0], targetParts[1] ?? 0, targetParts[2] ?? 0]
  const c = parseVersion(current)
  const cmp = compareVersions(c, t)
  switch (operator) {
    case '>=':
      return cmp >= 0
    case '<=':
      return cmp <= 0
    case '>':
      return cmp > 0
    case '<':
      return cmp < 0
    case '^':
      return c[0] === t[0] && (c[0] !== 0 || cmp >= 0)
    case '~':
      return c[0] === t[0] && c[1] >= t[1]
    default:
      return true
  }
}
