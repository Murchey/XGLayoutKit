/**
 * XimeGboard 1.5.0 主题系统（KeyboardTheme.kt / KeyboardBackground.kt 的 TS 移植）。
 * 色值统一使用无符号 ARGB（0xAARRGGBB）。
 */

export interface BackgroundConfig {
  type?: string
  color?: number
  color_dark?: number
  colors?: number[]
  colors_dark?: number[]
  angle?: number
  src?: string
  src_dark?: string
  fit?: string
  overlay_alpha?: number
  overlay_alpha_dark?: number
  offset_x?: number
  offset_y?: number
  mask_blur_radius?: number
  [key: string]: any
}

export interface ThemePalette {
  background: number
  key: number
  specialKey: number
  keyText: number
  candidateText: number
  accent: number
  selectedText?: number
  container?: number
  functionKey?: number
  pressHighlight?: number
  accentKeyBg?: number
  accentKeyText?: number
  popupBg?: number
  popupText?: number
  commentText?: number
}

export interface ThemeScheme {
  id: string
  name: string
  specialKeyLight: number
  specialKeyDark: number
  accentLight: number
  accentDark: number
  primaryLight: number
  primaryDark: number
  primaryContainerLight: number
  primaryContainerDark: number
  surfaceLight: number
  surfaceDark: number
  keyboardBgLight: number
  keyboardBgDark: number
  keyBgLight: number
  keyBgDark: number
  candidateBarBgLight: number
  candidateBarBgDark: number
  keyTextColorLight: number
  keyTextColorDark: number
  candidateTextColorLight: number
  candidateTextColorDark: number
  candidateSelectedTextColorLight: number
  candidateSelectedTextColorDark: number
  candidateSelectedBgColorLight?: number
  candidateSelectedBgColorDark?: number
  dividerColorLight: number
  dividerColorDark: number
  keyPressHighlightColorLight?: number
  keyPressHighlightColorDark?: number
  functionKeyBackgroundLight?: number
  functionKeyBackgroundDark?: number
  accentKeyBackgroundLight?: number
  accentKeyBackgroundDark?: number
  accentKeyTextColorLight?: number
  accentKeyTextColorDark?: number
  popupBackgroundLight?: number
  popupBackgroundDark?: number
  popupTextColorLight?: number
  popupTextColorDark?: number
  candidateCommentColorLight?: number
  candidateCommentColorDark?: number
  keyboardBackground?: BackgroundConfig | null
  keyBackground?: BackgroundConfig | null
  candidateBarBackground?: BackgroundConfig | null
  isDynamic?: boolean
  hidden?: boolean
  highlightFirstCandidate?: boolean
}

// ── 颜色工具 ─────────────────────────────────────────────────────

export function toArgb(v: number | string | null | undefined): number | null {
  if (v === null || v === undefined) return null
  let n: number
  if (typeof v === 'string') {
    const t = v.trim()
    if (/^0x[0-9a-f]+$/i.test(t)) n = Number.parseInt(t.slice(2), 16)
    else if (/^#[0-9a-f]+$/i.test(t)) n = Number.parseInt(t.slice(1), 16)
    else if (/^[0-9a-f]{6,8}$/i.test(t)) n = Number.parseInt(t, 16)
    else return null
  } else {
    n = v
  }
  if (!Number.isFinite(n) || n < 0) return null
  n = Math.floor(n)
  return n > 0xffffff ? n >>> 0 : (0xff000000 | n) >>> 0
}

export function channelArgb(c: number): { a: number; r: number; g: number; b: number } {
  const u = c >>> 0
  return { a: (u >>> 24) & 0xff, r: (u >>> 16) & 0xff, g: (u >>> 8) & 0xff, b: u & 0xff }
}

export function makeArgb(r: number, g: number, b: number, a = 255): number {
  const cl = (x: number) => Math.max(0, Math.min(255, Math.round(x)))
  return ((cl(a) << 24) | (cl(r) << 16) | (cl(g) << 8) | cl(b)) >>> 0
}

export function rgbaCss(c: number | null | undefined, alphaOverride?: number): string {
  if (c === null || c === undefined) return 'transparent'
  const { a, r, g, b } = channelArgb(c)
  const alpha = alphaOverride !== undefined ? alphaOverride : a / 255
  return `rgba(${r}, ${g}, ${b}, ${Number(alpha.toFixed(4))})`
}

export function withAlpha(c: number, alpha01: number): number {
  const { r, g, b } = channelArgb(c)
  return makeArgb(r, g, b, Math.max(0, Math.min(1, alpha01)) * 255)
}

function srgbToLinear(v: number): number {
  const s = v / 255
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
}

/** 相对亮度（Compose Color.luminance 同口径，忽略 alpha）。 */
export function luminance(c: number): number {
  const { r, g, b } = channelArgb(c)
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b)
}

export function contrastRatio(fg: number, bg: number): number {
  const a = luminance(fg)
  const b = luminance(bg)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

export function lerpColor(a: number, b: number, t: number): number {
  const ca = channelArgb(a)
  const cb = channelArgb(b)
  const mix = (x: number, y: number) => x + (y - x) * t
  return makeArgb(mix(ca.r, cb.r), mix(ca.g, cb.g), mix(ca.b, cb.b), mix(ca.a, cb.a))
}

export function lightenColor(c: number, factor = 0.45): number {
  const { r, g, b } = channelArgb(c)
  return makeArgb(r + (255 - r) * factor, g + (255 - g) * factor, b + (255 - b) * factor, 255)
}

export function darkenColor(c: number, factor = 0.7): number {
  const { r, g, b } = channelArgb(c)
  return makeArgb(r * factor, g * factor, b * factor, 255)
}

export function ensureContrast(fg: number, bg: number, minRatio = 4.5): number {
  if (contrastRatio(fg, bg) >= minRatio) return fg
  const target = luminance(bg) > 0.5 ? 0xff000000 : 0xffffffff
  let low = 0
  let high = 1
  for (let i = 0; i < 12; i += 1) {
    const mid = (low + high) / 2
    if (contrastRatio(lerpColor(fg, target, mid), bg) >= minRatio) high = mid
    else low = mid
  }
  return lerpColor(fg, target, high)
}

const c = (hex: number) => (hex > 0xffffff ? hex >>> 0 : (0xff000000 | hex) >>> 0)

// ── 内置主题（对齐 KeyboardTheme.kt defaultThemes）────────────────

function buildTheme(
  id: string,
  name: string,
  light: ThemePalette,
  dark: ThemePalette,
  opts: { hidden?: boolean; highlightFirstCandidate?: boolean; keyboardBackground?: BackgroundConfig | null } = {},
): ThemeScheme {
  const lightSpecial = light.container ?? light.specialKey
  const darkSpecial = dark.container ?? dark.specialKey
  return {
    id,
    name,
    specialKeyLight: lightSpecial,
    specialKeyDark: darkSpecial,
    accentLight: light.accent,
    accentDark: dark.accent,
    primaryLight: light.accent,
    primaryDark: dark.accent,
    primaryContainerLight: lightSpecial,
    primaryContainerDark: darkSpecial,
    surfaceLight: light.background,
    surfaceDark: dark.background,
    keyboardBgLight: light.background,
    keyboardBgDark: dark.background,
    keyBgLight: light.key,
    keyBgDark: dark.key,
    keyTextColorLight: light.keyText,
    keyTextColorDark: dark.keyText,
    candidateTextColorLight: ensureContrast(light.candidateText, light.background, 4.5),
    candidateTextColorDark: ensureContrast(dark.candidateText, dark.background, 4.5),
    candidateSelectedTextColorLight: ensureContrast(light.selectedText ?? light.accent, light.background, 4.5),
    candidateSelectedTextColorDark: ensureContrast(dark.selectedText ?? dark.accent, dark.background, 4.5),
    candidateBarBgLight: 0x00000000,
    candidateBarBgDark: 0x00000000,
    dividerColorLight: c(0xdadce0),
    dividerColorDark: c(0x3c4043),
    functionKeyBackgroundLight: light.functionKey,
    functionKeyBackgroundDark: dark.functionKey,
    keyPressHighlightColorLight: light.pressHighlight,
    keyPressHighlightColorDark: dark.pressHighlight,
    accentKeyBackgroundLight: light.accentKeyBg,
    accentKeyBackgroundDark: dark.accentKeyBg,
    accentKeyTextColorLight: light.accentKeyText,
    accentKeyTextColorDark: dark.accentKeyText,
    popupBackgroundLight: light.popupBg,
    popupBackgroundDark: dark.popupBg,
    popupTextColorLight: light.popupText,
    popupTextColorDark: dark.popupText,
    candidateCommentColorLight: light.commentText,
    candidateCommentColorDark: dark.commentText,
    keyboardBackground: opts.keyboardBackground ?? null,
    hidden: opts.hidden ?? false,
    highlightFirstCandidate: opts.highlightFirstCandidate ?? false,
  }
}

function tonalTheme(
  id: string,
  name: string,
  light: number[],
  dark: number[],
  keyboardBackground?: BackgroundConfig,
): ThemeScheme {
  const palette = (v: number[]): ThemePalette => ({
    background: c(v[0]),
    key: c(v[1]),
    specialKey: c(v[2]),
    keyText: c(v[3]),
    accentKeyBg: c(v[4]),
    accent: c(v[5]),
    selectedText: c(v[5]),
    candidateText: c(v[6]),
    container: c(v[2]),
    functionKey: c(v[2]),
    accentKeyText: c(v[3]),
  })
  const scheme = buildTheme(id, name, palette(light), palette(dark))
  if (keyboardBackground) scheme.keyboardBackground = keyboardBackground
  return scheme
}

export const BUILTIN_THEMES: ThemeScheme[] = [
  buildTheme(
    'gboard_black',
    'Gboard 黑',
    {
      background: c(0xe0e2e6), key: c(0xffffff), keyText: c(0x202124), candidateText: c(0x000000),
      accent: c(0x1a73e8), selectedText: c(0x1a73e8), container: c(0xcfd4df), specialKey: c(0xcfd4df),
      functionKey: c(0xcfd4df), accentKeyBg: c(0x1a73e8), accentKeyText: c(0xffffff),
    },
    {
      background: c(0x161616), key: c(0x4e4e50), keyText: c(0xf2f2f2), candidateText: c(0xffffff),
      accent: c(0x8ab4f8), selectedText: c(0x8ab4f8), container: c(0x282828), specialKey: c(0x282828),
      functionKey: c(0x282828), accentKeyBg: c(0x282828), accentKeyText: c(0xf2f2f2),
    },
  ),
  buildTheme(
    'gboard_gray',
    'Gboard 灰',
    {
      background: c(0xedeef2), key: c(0xffffff), keyText: c(0x1f1f23), candidateText: c(0x000000),
      accent: c(0x1a73e8), selectedText: c(0x0b57d0), container: c(0xd7e2f4), specialKey: c(0xd7e2f4),
      functionKey: c(0xd7e2f4), accentKeyBg: c(0xd7e2f4), accentKeyText: c(0x46506b),
    },
    {
      background: c(0x1e1f24), key: c(0x38393e), keyText: c(0xe7e8ea), candidateText: c(0xffffff),
      accent: c(0xa8c7fa), selectedText: c(0xc9ddff), container: c(0x3b4956), specialKey: c(0x3b4956),
      functionKey: c(0x3b4956), accentKeyBg: c(0x3b4956), accentKeyText: c(0xdce6f5),
    },
  ),
  buildTheme(
    'mist_blue',
    '雾青',
    {
      background: c(0xeef1f5), key: c(0xffffff), keyText: c(0x1b2430), candidateText: c(0x111820),
      accent: c(0x4c6ef5), selectedText: c(0x2f4fd8), container: c(0xdde4ec), specialKey: c(0xdde4ec),
      functionKey: c(0xdde4ec), accentKeyBg: c(0x4c6ef5), accentKeyText: c(0xffffff),
    },
    {
      background: c(0x1b1f26), key: c(0x343b47), keyText: c(0xe6eaf0), candidateText: c(0xffffff),
      accent: c(0x8ca8f5), selectedText: c(0xb9ccff), container: c(0x232a33), specialKey: c(0x232a33),
      functionKey: c(0x232a33), accentKeyBg: c(0x8ca8f5), accentKeyText: c(0x10151c),
    },
  ),
  buildTheme(
    'indigo',
    '靛蓝',
    {
      background: c(0xe7eaf2), key: c(0xffffff), keyText: c(0x1a1c22), candidateText: c(0x101218),
      accent: c(0x3d4cd1), selectedText: c(0x2e3ab0), container: c(0xe3e6f2), specialKey: c(0xe3e6f2),
      functionKey: c(0xe3e6f2), accentKeyBg: c(0x3d4cd1), accentKeyText: c(0xffffff),
    },
    {
      background: c(0x14161c), key: c(0x323642), keyText: c(0xedeff4), candidateText: c(0xffffff),
      accent: c(0x9aa8f7), selectedText: c(0xbfc8ff), container: c(0x21252f), specialKey: c(0x21252f),
      functionKey: c(0x21252f), accentKeyBg: c(0x9aa8f7), accentKeyText: c(0x10131a),
    },
  ),
  buildTheme(
    'warm_sand',
    '暖砂',
    {
      background: c(0xebe4d8), key: c(0xffffff), keyText: c(0x241f18), candidateText: c(0x17130d),
      accent: c(0xa34f1f), selectedText: c(0x813d14), container: c(0xe8e0d2), specialKey: c(0xe8e0d2),
      functionKey: c(0xe8e0d2), accentKeyBg: c(0xa34f1f), accentKeyText: c(0xffffff),
    },
    {
      background: c(0x1b1712), key: c(0x2f2a23), keyText: c(0xf0eae0), candidateText: c(0xffffff),
      accent: c(0xe0a06a), selectedText: c(0xf0c39a), container: c(0x272119), specialKey: c(0x272119),
      functionKey: c(0x272119), accentKeyBg: c(0xe0a06a), accentKeyText: c(0x1a120a),
    },
  ),
  buildTheme(
    'glass_gradient',
    '流光渐变',
    {
      background: c(0xdce3ee), key: c(0xffffff), keyText: c(0x1b2430), candidateText: c(0x111820),
      accent: c(0x3d5afe), selectedText: c(0x2a3fc8), container: c(0xdce4f0), specialKey: c(0xdce4f0),
      functionKey: c(0xdce4f0), accentKeyBg: c(0x3d5afe), accentKeyText: c(0xffffff),
    },
    {
      background: c(0x232a36), key: c(0x3a404b), keyText: c(0xe8ebf1), candidateText: c(0xffffff),
      accent: c(0xa9b8ff), selectedText: c(0xc7d2ff), container: c(0x2e3540), specialKey: c(0x2e3540),
      functionKey: c(0x2e3540), accentKeyBg: c(0xa9b8ff), accentKeyText: c(0x10151c),
    },
    {
      keyboardBackground: {
        type: 'gradient', angle: 135,
        colors: [0x9caccc, 0xd6bcc9, 0x85bfbf],
        colors_dark: [0x232a36, 0x3b2e3a, 0x24404a],
      },
    },
  ),
  buildTheme(
    'glass_warm',
    '雾面暖阳',
    {
      background: c(0xf3e9da), key: c(0xffffff), keyText: c(0x241f18), candidateText: c(0x17130d),
      accent: c(0xa34f1f), selectedText: c(0x813d14), container: c(0xefe3d2), specialKey: c(0xefe3d2),
      functionKey: c(0xefe3d2), accentKeyBg: c(0xa34f1f), accentKeyText: c(0xffffff),
    },
    {
      background: c(0x241e18), key: c(0x3a3129), keyText: c(0xf0eae0), candidateText: c(0xffffff),
      accent: c(0xe0a06a), selectedText: c(0xf0c39a), container: c(0x2c241c), specialKey: c(0x2c241c),
      functionKey: c(0x2c241c), accentKeyBg: c(0xe0a06a), accentKeyText: c(0x1a120a),
    },
    {
      keyboardBackground: {
        type: 'gradient', angle: 120,
        colors: [0xf6e7d2, 0xead1cf, 0xcfe0e9],
        colors_dark: [0x2a2118, 0x33262a, 0x1e2a33],
      },
    },
  ),
  tonalTheme('sakura_pink', '樱花粉黛',
    [0xffdce0, 0xfffafb, 0xf9bdc5, 0x3e1820, 0xfc9aaa, 0x8b173b, 0x57494b, 0xdeccce, 0xfdd1d7],
    [0x250b10, 0x4b2d31, 0x3b191f, 0xfcebed, 0xe3125e, 0xffbdc6, 0xc4b2b4, 0x372a2c, 0x38191f]),
  tonalTheme('sunset_gradient', '落日余晖',
    [0xfbe8e2, 0xfffdfc, 0xeccfc6, 0x2e1913, 0xfe8e6c, 0x882700, 0x574a45, 0xdecdc8, 0xfdd3c7],
    [0x180a07, 0x3c2e2a, 0x2c1c17, 0xf7eeeb, 0xd0440d, 0xffc0ad, 0xc4b3ae, 0x372a27, 0x381b11],
    { type: 'gradient', angle: 90, colors: [0xf9e7e1, 0xfdcabb], colors_dark: [0x100402, 0x2d0800] }),
  tonalTheme('aurora_gradient', '极光青蓝',
    [0xddf2f0, 0xf9fffe, 0xbddeda, 0x072523, 0x2bc3ba, 0x005955, 0x41514f, 0xc3d5d3, 0xb9e9e5],
    [0x021210, 0x253534, 0x0f2523, 0xe9f2f1, 0x0a837d, 0x60eae1, 0xaabcba, 0x223130, 0x032a28],
    { type: 'gradient', angle: 90, colors: [0xdcf0ee, 0xa4e6e0], colors_dark: [0x000a09, 0x011b19] }),
  tonalTheme('mint_green', '薄荷浅绿',
    [0xd3f0d2, 0xf6fef6, 0xb4dcb3, 0x112e12, 0x7cca7c, 0x015e11, 0x475046, 0xc9d5c9, 0xcbe7ca],
    [0x071a07, 0x283d28, 0x132c13, 0xe9f4e9, 0x37853a, 0x98e898, 0xb0bbb0, 0x283128, 0x142a14]),
  tonalTheme('cream_beige', '奶油米白',
    [0xf7e1d9, 0xfffbf9, 0xe6c8bd, 0x34211a, 0xd1afa3, 0x62453b, 0x534b49, 0xd8cfcc, 0xefd9d1],
    [0x1e110c, 0x42332d, 0x32201a, 0xf6eeeb, 0x8e6f64, 0xebc8bc, 0xbeb5b2, 0x332c2a, 0x30201a]),
  tonalTheme('lavender_purple', '薰衣草紫',
    [0xeee8f4, 0xfffbf5, 0xd9ccf2, 0x2a2438, 0x8f73e2, 0x6e50c8, 0x4a4358, 0xd9d2e6, 0xe4d9f7],
    [0x211e28, 0x38333f, 0x40394e, 0xede9f5, 0xc7b8ff, 0xc7b8ff, 0xb7b1c4, 0x2c2836, 0x3a3450]),
  buildTheme(
    'wechat',
    '微信',
    {
      background: c(0xdcdcdc), key: c(0xffffff), keyText: c(0x17191a), candidateText: c(0x17191a),
      accent: c(0x059048), selectedText: c(0x06703e), container: c(0xd4f2e1), specialKey: c(0xd4f2e1),
    },
    {
      background: c(0x0a0a0a), key: c(0x2e2e2e), keyText: c(0xe7eae8), candidateText: c(0xe7eae8),
      accent: c(0x2bd96b), selectedText: c(0x8bf0b6), container: c(0x1a3b29), specialKey: c(0x1a3b29),
    },
  ),
  buildTheme(
    'qq',
    'QQ',
    {
      background: c(0xdce4ec), key: c(0xffffff), keyText: c(0x14181c), candidateText: c(0x57636e),
      accent: c(0x0085df), selectedText: c(0x0068b3), container: c(0xd6f2fd), specialKey: c(0xd6f2fd),
    },
    {
      background: c(0x080c10), key: c(0x242c34), keyText: c(0xe3eaf2), candidateText: c(0x94a2b0),
      accent: c(0x4cc9f0), selectedText: c(0x9adcf8), container: c(0x16354b), specialKey: c(0x16354b),
    },
    { hidden: true },
  ),
  buildTheme(
    'endfield',
    '终末地',
    {
      background: c(0xe6e7eb), key: c(0xffffff), keyText: c(0x1e1f21), candidateText: c(0x1e1f21),
      accent: c(0x202124), selectedText: c(0x202124), container: c(0xd5d6d8), specialKey: c(0xd5d6d8),
      functionKey: c(0xd5d6d8), accentKeyBg: c(0x202124), accentKeyText: c(0xffffff),
    },
    {
      background: c(0x141515), key: c(0x38393b), keyText: c(0xffffff), candidateText: c(0xf1f3f4),
      accent: c(0xffcc00), selectedText: c(0xffcc00), container: c(0x494a4c), specialKey: c(0x494a4c),
      functionKey: c(0x494a4c), accentKeyBg: c(0xffcc00), accentKeyText: c(0x202124),
    },
  ),
  buildTheme(
    'x',
    'X',
    {
      background: c(0xffffff), key: c(0xeff3f4), keyText: c(0x0f1419), candidateText: c(0x536471),
      accent: c(0x0f1419), selectedText: c(0x536471), container: c(0xeff3f4), specialKey: c(0xeff3f4),
    },
    {
      background: c(0x000000), key: c(0x38383d), keyText: c(0xe7e9ea), candidateText: c(0xb0b8c0),
      accent: c(0xe7e9ea), selectedText: c(0x8b98a5), container: c(0x16181c), specialKey: c(0x16181c),
    },
  ),
  buildTheme(
    'github',
    'GitHub',
    {
      background: c(0xdce2e8), key: c(0xffffff), keyText: c(0x1f2328), candidateText: c(0x1f2328),
      accent: c(0x1a7f37), selectedText: c(0x116329), container: c(0xdcfce7), specialKey: c(0xdcfce7),
    },
    {
      background: c(0x0a0e12), key: c(0x242a31), keyText: c(0xe6edf3), candidateText: c(0xe6edf3),
      accent: c(0x3fb950), selectedText: c(0x56d364), container: c(0x1b3a26), specialKey: c(0x1b3a26),
    },
  ),
  buildTheme(
    'chatgpt',
    'ChatGPT',
    {
      background: c(0xdce2e8), key: c(0xffffff), keyText: c(0x0b1f3a), candidateText: c(0x566270),
      accent: c(0x006efe), selectedText: c(0x0058cc), container: c(0xd0e0f8), specialKey: c(0xd0e0f8),
    },
    {
      background: c(0x080a0c), key: c(0x222628), keyText: c(0xf2f5f8), candidateText: c(0xa5adb8),
      accent: c(0x006efe), selectedText: c(0x7ab8ff), container: c(0x1c2e46), specialKey: c(0x1c2e46),
    },
    { hidden: true },
  ),
  buildTheme(
    'pixel',
    'Pixel',
    {
      background: c(0xf1f3f4), key: c(0xffffff), keyText: c(0x202124), candidateText: c(0x5f6368),
      accent: c(0x1a73e8), selectedText: c(0x0b57d0), container: c(0xe8f0fe), specialKey: c(0xe8f0fe),
      pressHighlight: c(0x1f000000), accentKeyBg: c(0x1a73e8), accentKeyText: c(0xffffff),
      popupBg: c(0xffffff), popupText: c(0x202124), commentText: c(0x5f6368),
    },
    {
      background: c(0x1e1f21), key: c(0x38393b), keyText: c(0xe8eaed), candidateText: c(0x9aa0a6),
      accent: c(0x8ab4f8), selectedText: c(0xa8c7fa), container: c(0x2d3b52), specialKey: c(0x2d3b52),
      pressHighlight: c(0x33ffffff), accentKeyBg: c(0x8ab4f8), accentKeyText: c(0x202124),
      popupBg: c(0x2e3033), popupText: c(0xe8eaed), commentText: c(0x9aa0a6),
    },
    { hidden: true },
  ),
  buildTheme(
    'amoled',
    'AMOLED',
    {
      background: c(0xffffff), key: c(0xf2f2f2), keyText: c(0x111111), candidateText: c(0x444444),
      accent: c(0x1a73e8), selectedText: c(0x0b57d0), container: c(0xe8eef6), specialKey: c(0xe8eef6),
      pressHighlight: c(0x14000000), accentKeyBg: c(0x1a73e8), accentKeyText: c(0xffffff),
      popupBg: c(0xffffff), popupText: c(0x111111), commentText: c(0x444444),
    },
    {
      background: c(0x000000), key: c(0x242424), keyText: c(0xf5f5f5), candidateText: c(0xd0d0d0),
      accent: c(0x8ab4f8), selectedText: c(0x8ab4f8), container: c(0x202020), specialKey: c(0x202020),
      pressHighlight: c(0x26ffffff), accentKeyBg: c(0x8ab4f8), accentKeyText: c(0x111111),
      popupBg: c(0x141414), popupText: c(0xf5f5f5), commentText: c(0xb0b0b0),
    },
  ),
  buildTheme(
    'claude',
    'Claude',
    {
      background: c(0xe0ddd8), key: c(0xffffff), keyText: c(0x222019), candidateText: c(0x5f5a4c),
      accent: c(0xd05831), selectedText: c(0x9e492b), container: c(0xf1e6dd), specialKey: c(0xf1e6dd),
    },
    {
      background: c(0x0e0e0d), key: c(0x2c2a28), keyText: c(0xf2efe7), candidateText: c(0xada89c),
      accent: c(0xe58a6c), selectedText: c(0xf2b49b), container: c(0x402d26), specialKey: c(0x402d26),
    },
  ),
  buildTheme(
    'material_you',
    'Material You',
    {
      background: c(0xf3edf7), key: c(0xffffff), keyText: c(0x1c1b1f), candidateText: c(0x49454f),
      accent: c(0x6750a4), selectedText: c(0x4f378b), container: c(0xeaddeff), specialKey: c(0xeaddeff),
      pressHighlight: c(0x1f6750a4), accentKeyBg: c(0x6750a4), accentKeyText: c(0xffffff),
      popupBg: c(0xffffff), popupText: c(0x1c1b1f), commentText: c(0x79747e),
    },
    {
      background: c(0x1c1b1f), key: c(0x33313a), keyText: c(0xe6e1e5), candidateText: c(0xcac4d0),
      accent: c(0xd0bcff), selectedText: c(0xeaddeff), container: c(0x4f378b), specialKey: c(0x4f378b),
      pressHighlight: c(0x33d0bcff), accentKeyBg: c(0xd0bcff), accentKeyText: c(0x381e72),
      popupBg: c(0x2b2930), popupText: c(0xe6e1e5), commentText: c(0x938f99),
    },
  ),
  buildTheme(
    'nord',
    'Nord 北境',
    {
      background: c(0xeceff4), key: c(0xffffff), keyText: c(0x2e3440), candidateText: c(0x4c566a),
      accent: c(0x5e81ac), selectedText: c(0x4c6a92), container: c(0xd8dee9), specialKey: c(0xd8dee9),
      pressHighlight: c(0x1f2e3440), accentKeyBg: c(0x5e81ac), accentKeyText: c(0xeceff4),
      popupBg: c(0xffffff), popupText: c(0x2e3440), commentText: c(0x4c566a),
    },
    {
      background: c(0x2e3440), key: c(0x3c4454), keyText: c(0xeceff4), candidateText: c(0xa3abb8),
      accent: c(0x88c0d0), selectedText: c(0x8fbcbb), container: c(0x434c5e), specialKey: c(0x434c5e),
      pressHighlight: c(0x3388c0d0), accentKeyBg: c(0x88c0d0), accentKeyText: c(0x2e3440),
      popupBg: c(0x3b4252), popupText: c(0xeceff4), commentText: c(0x8a93a5),
    },
  ),
  buildTheme(
    'fcitx5_classic',
    'fcitx5 经典',
    {
      background: c(0xf2f3f5), key: c(0xffffff), keyText: c(0x1f2328), candidateText: c(0x5b6570),
      accent: c(0x3c7dd9), selectedText: c(0x2e63ad), container: c(0xdce6f2), specialKey: c(0xdce6f2),
      pressHighlight: c(0x1f000000), accentKeyBg: c(0x3c7dd9), accentKeyText: c(0xffffff),
      popupBg: c(0xffffff), popupText: c(0x1f2328), commentText: c(0x5b6570),
    },
    {
      background: c(0x1f2226), key: c(0x33373e), keyText: c(0xe6e9ed), candidateText: c(0x9ba6b2),
      accent: c(0x5b9be8), selectedText: c(0x8fc0f0), container: c(0x34404e), specialKey: c(0x34404e),
      pressHighlight: c(0x33ffffff), accentKeyBg: c(0x5b9be8), accentKeyText: c(0x101418),
      popupBg: c(0x2b2f36), popupText: c(0xe6e9ed), commentText: c(0x9ba6b2),
    },
  ),
]

export const BUILTIN_THEME_MAP: Record<string, ThemeScheme> = Object.fromEntries(
  BUILTIN_THEMES.map((t) => [t.id, t]),
)

/** 动态配色（Android 壁纸取色）的预览近似：Material You 基线。 */
function dynamicScheme(id: string, name: string): ThemeScheme {
  const base = BUILTIN_THEME_MAP.material_you
  return {
    ...base,
    id,
    name: name || '动态配色',
    isDynamic: true,
    keyboardBackground: null,
  }
}

interface GlobalColors {
  keyBgColor: number
  keyBgColorDark: number
  keyTextColor: number
  keyTextColorDark: number
  candidateTextColor: number
  candidateTextColorDark: number
}

export function resolveGlobalColors(config: any): GlobalColors {
  const kc = config?.keyboard?.colors ?? {}
  const pick = (v: any, fallback: number) => toArgb(v) ?? fallback
  return {
    keyBgColor: pick(kc.key_bg_color, 0xffffffff),
    keyBgColorDark: pick(kc.key_bg_color_dark, 0xff4a4a4a),
    keyTextColor: pick(kc.key_text_color, 0xff202124),
    keyTextColorDark: pick(kc.key_text_color_dark, 0xffe8eaed),
    candidateTextColor: pick(kc.candidate_text_color, 0xff1a73e8),
    candidateTextColorDark: pick(kc.candidate_text_color_dark, 0xff8ab4f8),
  }
}

function resolveBgColor(entry: any, isDark: boolean): number | null {
  const bg: BackgroundConfig | undefined = entry?.keyboard_background
  if (bg) {
    if ((bg.type ?? 'solid') === 'solid') {
      const hex = isDark ? bg.color_dark ?? bg.color : bg.color
      if (hex !== null && hex !== undefined) return toArgb(hex)
    } else if (bg.type === 'gradient') {
      const hexes = isDark ? bg.colors_dark ?? bg.colors : bg.colors
      if (Array.isArray(hexes) && hexes.length > 0) return toArgb(hexes[0])
    }
  }
  if (entry?.keyboard_bg_color !== undefined && entry?.keyboard_bg_color !== null) {
    const col = toArgb(entry.keyboard_bg_color)
    if (col !== null) return isDark ? darkenColor(col, 0.7) : col
  }
  return null
}

function resolveKeyBgColor(entry: any, isDark: boolean): number | null {
  const bg: BackgroundConfig | undefined = entry?.key_background
  if (bg) {
    if ((bg.type ?? 'solid') === 'solid') {
      const hex = isDark ? bg.color_dark ?? bg.color : bg.color
      if (hex !== null && hex !== undefined) return toArgb(hex)
    } else if (bg.type === 'gradient') {
      const hexes = isDark ? bg.colors_dark ?? bg.colors : bg.colors
      if (Array.isArray(hexes) && hexes.length > 0) return toArgb(hexes[0])
    }
  }
  if (isDark) {
    if (entry?.key_bg_color_dark !== undefined && entry?.key_bg_color_dark !== null) return toArgb(entry.key_bg_color_dark)
    return null
  }
  if (entry?.key_bg_color !== undefined && entry?.key_bg_color !== null) return toArgb(entry.key_bg_color)
  return null
}

function resolveCandidateBarBg(entry: any, isDark: boolean): number | null {
  const v = isDark ? entry?.candidate_bar_bg_color_dark : entry?.candidate_bar_bg_color
  const a = toArgb(v)
  if (a !== null) return a
  const bg: BackgroundConfig | undefined = entry?.candidate_bar_background
  if (bg) {
    if ((bg.type ?? 'solid') === 'solid') {
      const hex = isDark ? bg.color_dark ?? bg.color : bg.color
      if (hex !== null && hex !== undefined) return toArgb(hex)
    } else if (bg.type === 'gradient') {
      const hexes = isDark ? bg.colors_dark ?? bg.colors : bg.colors
      if (Array.isArray(hexes) && hexes.length > 0) return toArgb(hexes[0])
    }
  }
  return null
}

function applyOverride(scheme: ThemeScheme, entry: any, global: GlobalColors): ThemeScheme {
  if (entry?.dynamic_color) return dynamicScheme(scheme.id, entry.name || scheme.name)
  const primary = toArgb(entry?.primary_color) ?? 0xff8f73e2
  const cfgColor = primary
  const pDark = toArgb(entry?.primary_color_dark)
  const cfgColorDark = pDark !== null && (pDark & 0xffffff) !== 0 ? pDark : lightenColor(cfgColor, 0.45)
  const pick = (v: any, fallback: number) => toArgb(v) ?? fallback
  return {
    ...scheme,
    name: entry?.name || scheme.name,
    specialKeyLight: pick(entry?.special_key_bg_color, scheme.specialKeyLight),
    specialKeyDark: pick(entry?.special_key_bg_color_dark, scheme.specialKeyDark),
    accentLight: cfgColor,
    accentDark: cfgColorDark,
    primaryLight: cfgColor,
    primaryDark: cfgColorDark,
    keyboardBgLight: resolveBgColor(entry, false) ?? scheme.keyboardBgLight,
    keyboardBgDark: resolveBgColor(entry, true) ?? scheme.keyboardBgDark,
    keyBgLight: resolveKeyBgColor(entry, false) ?? global.keyBgColor,
    keyBgDark: resolveKeyBgColor(entry, true) ?? global.keyBgColorDark,
    candidateBarBgLight: resolveCandidateBarBg(entry, false) ?? scheme.candidateBarBgLight,
    candidateBarBgDark: resolveCandidateBarBg(entry, true) ?? scheme.candidateBarBgDark,
    keyTextColorLight: pick(entry?.key_text_color, global.keyTextColor),
    keyTextColorDark: pick(entry?.key_text_color_dark, global.keyTextColorDark),
    candidateTextColorLight: pick(entry?.candidate_text_color, global.candidateTextColor),
    candidateTextColorDark: pick(entry?.candidate_text_color_dark, global.candidateTextColorDark),
    candidateSelectedTextColorLight: pick(entry?.candidate_selected_text_color, cfgColor),
    candidateSelectedTextColorDark: pick(entry?.candidate_selected_text_color_dark, cfgColorDark),
    candidateSelectedBgColorLight: entry?.candidate_selected_bg_color !== undefined && entry?.candidate_selected_bg_color !== null
      ? toArgb(entry.candidate_selected_bg_color) ?? undefined
      : scheme.candidateSelectedBgColorLight,
    candidateSelectedBgColorDark: entry?.candidate_selected_bg_color_dark !== undefined && entry?.candidate_selected_bg_color_dark !== null
      ? toArgb(entry.candidate_selected_bg_color_dark) ?? undefined
      : scheme.candidateSelectedBgColorDark,
    keyboardBackground: entry?.keyboard_background ?? scheme.keyboardBackground ?? null,
    keyBackground: entry?.key_background ?? scheme.keyBackground ?? null,
    candidateBarBackground: entry?.candidate_bar_background ?? scheme.candidateBarBackground ?? null,
  }
}

function buildFromConfig(id: string, entry: any, global: GlobalColors): ThemeScheme {
  if (entry?.dynamic_color) return dynamicScheme(id, entry.name || id)
  const primary = toArgb(entry?.primary_color) ?? 0xff8f73e2
  const cfgColor = primary
  const pDark = toArgb(entry?.primary_color_dark)
  const cfgColorDark = pDark !== null && (pDark & 0xffffff) !== 0 ? pDark : lightenColor(cfgColor, 0.45)
  const veryLight = lightenColor(cfgColor, 0.8)
  const pick = (v: any, fallback: number) => toArgb(v) ?? fallback
  const kbdBg = resolveBgColor(entry, false) ?? 0xffffffff
  const kbdBgDark = resolveBgColor(entry, true) ?? 0xff1c1b1f
  const candSelectedBgL = entry?.candidate_selected_bg_color !== undefined && entry?.candidate_selected_bg_color !== null
    ? toArgb(entry.candidate_selected_bg_color) ?? undefined
    : undefined
  const candSelectedBgD = entry?.candidate_selected_bg_color_dark !== undefined && entry?.candidate_selected_bg_color_dark !== null
    ? toArgb(entry.candidate_selected_bg_color_dark) ?? undefined
    : undefined
  return {
    id,
    name: entry?.name || id,
    specialKeyLight: pick(entry?.special_key_bg_color, veryLight),
    specialKeyDark: pick(entry?.special_key_bg_color_dark, cfgColor),
    accentLight: cfgColor,
    accentDark: cfgColorDark,
    primaryLight: cfgColor,
    primaryDark: cfgColorDark,
    primaryContainerLight: veryLight,
    primaryContainerDark: cfgColor,
    surfaceLight: 0xffffffff,
    surfaceDark: 0xff1c1b1f,
    keyboardBgLight: kbdBg,
    keyboardBgDark: kbdBgDark,
    keyBgLight: resolveKeyBgColor(entry, false) ?? global.keyBgColor,
    keyBgDark: resolveKeyBgColor(entry, true) ?? global.keyBgColorDark,
    keyTextColorLight: pick(entry?.key_text_color, global.keyTextColor),
    keyTextColorDark: pick(entry?.key_text_color_dark, global.keyTextColorDark),
    candidateTextColorLight: pick(entry?.candidate_text_color, global.candidateTextColor),
    candidateTextColorDark: pick(entry?.candidate_text_color_dark, global.candidateTextColorDark),
    candidateSelectedTextColorLight: pick(entry?.candidate_selected_text_color, cfgColor),
    candidateSelectedTextColorDark: pick(entry?.candidate_selected_text_color_dark, cfgColorDark),
    candidateSelectedBgColorLight: candSelectedBgL,
    candidateSelectedBgColorDark: candSelectedBgD,
    candidateBarBgLight: resolveCandidateBarBg(entry, false) ?? 0x00000000,
    candidateBarBgDark: resolveCandidateBarBg(entry, true) ?? 0x00000000,
    dividerColorLight: 0xffdadce0,
    dividerColorDark: 0xff3c4043,
    keyboardBackground: entry?.keyboard_background ?? null,
    keyBackground: entry?.key_background ?? null,
    candidateBarBackground: entry?.candidate_bar_background ?? null,
  }
}

export interface ThemeCatalog {
  themes: ThemeScheme[]
  map: Record<string, ThemeScheme>
  ids: string[]
  /** 当前配置是否把主题列表限定为 color_schemes 中声明的 id */
  scoped: boolean
}

/** 按 XimeGboard 1.5.0 规则解析当前配置可用的主题列表（含覆盖与自定义配色）。 */
export function resolveThemes(config: any): ThemeCatalog {
  const global = resolveGlobalColors(config)
  const overrides: Record<string, any> =
    config?.color_schemes && typeof config.color_schemes === 'object' && !Array.isArray(config.color_schemes)
      ? config.color_schemes
      : {}
  const overridden: ThemeScheme[] = []
  const seen = new Set<string>()
  for (const t of BUILTIN_THEMES) {
    const entry = overrides[t.id]
    overridden.push(entry ? applyOverride(t, entry, global) : t)
    seen.add(t.id)
  }
  for (const id of Object.keys(overrides)) {
    if (seen.has(id)) continue
    const scheme = buildFromConfig(id, overrides[id], global)
    overridden.push(scheme)
    seen.add(id)
  }
  const declared = Object.keys(overrides)
  const inherit = config?.style?.inherit_default_color_schemes === true
  const scoped = declared.length > 0 && !inherit
  let themes = overridden
  if (scoped) {
    const kept = overridden.filter((t) => declared.includes(t.id))
    themes = kept.length ? kept : overridden
  }
  // 展示顺序：非隐藏主题；隐藏主题仍可通过 id 解析但不进列表
  const visible = themes.filter((t) => !t.hidden)
  const map: Record<string, ThemeScheme> = {}
  for (const t of themes) map[t.id] = t
  return { themes: visible.length ? visible : themes, map, ids: (visible.length ? visible : themes).map((t) => t.id), scoped }
}

/** 解析当前明暗模式使用的主题 id 与主题。 */
export function resolveThemeForMode(
  config: any,
  catalog: ThemeCatalog,
  isDark: boolean,
): ThemeScheme {
  const cs = config?.style?.color_scheme
  let id: string | undefined
  if (typeof cs === 'string') id = cs
  else if (cs && typeof cs === 'object') id = isDark ? cs.dark ?? cs.light : cs.light
  const found = id ? catalog.map[id] : undefined
  if (found) return found
  if (id) {
    const builtin = BUILTIN_THEME_MAP[id]
    if (builtin) return builtin
  }
  const fallbackId = isDark ? 'gboard_black' : 'gboard_gray'
  return catalog.map[fallbackId] ?? catalog.themes[0] ?? BUILTIN_THEME_MAP.gboard_black
}

export function themeBackgroundConfig(scheme: ThemeScheme): BackgroundConfig | null {
  return scheme.keyboardBackground ?? null
}

/** 主题清单（UI 选择用）：内置 + 当前配置里可见配色。 */
export function listThemeChoices(config: any): Array<{ id: string; name: string; custom: boolean; dynamic?: boolean }> {
  const catalog = resolveThemes(config)
  const declared = new Set(Object.keys(config?.color_schemes ?? {}))
  return catalog.themes.map((t) => ({
    id: t.id,
    name: t.name,
    custom: declared.has(t.id),
    dynamic: t.isDynamic,
  }))
}
