/**
 * XimeGboard 1.5.0 键盘外观解析（分辨率与 KeyboardLayout/KeyboardLayoutScreen/KeyboardTheme/KeyStyle 对齐）。
 * 供预览渲染、校验与 CLI 共享。
 */
import {
  type BackgroundConfig,
  type ThemeScheme,
  toArgb,
  lightenColor,
  darkenColor,
  luminance,
  contrastRatio,
  lerpColor,
  withAlpha,
  channelArgb,
} from './theme'
import { normalizeAction, normalizeLongPress } from './gestures'
import { isPlainObject } from './config'

export interface KeyboardPalette {
  /** 主题键盘底色（无 background 配置时的回退色） */
  keyboardBgColor: number
  keyboardBackground: BackgroundConfig | null
  keyBg: number
  keyText: number
  /** 主键盘功能键底色（resolveFunctionKeyColor） */
  specialKeyBg: number
  specialKeyText: number
  /** 面板/九键/笔画使用的主题原始 specialKey 色 */
  rawSpecialKeyBg: number
  rawSpecialKeyText: number
  accentKeyBg: number
  accentKeyText: number
  accent: number
  primaryContainer: number
  popupBg: number
  popupText: number
  pressHighlight?: number
  candidateBarBgColor: number
  candidateBarBackground: BackgroundConfig | null
  candidateText: number
  candidateSelectedText: number
  candidateSelectedBg: number
  candidateComment: number
  divider: number
}

export function resolveFunctionKeyColor(scheme: ThemeScheme, isDark: boolean, keyBg: number): number {
  const token = isDark ? scheme.functionKeyBackgroundDark : scheme.functionKeyBackgroundLight
  if (token !== undefined && token !== null) return token
  return isDark ? lerpColor(keyBg, 0xffffffff, 0.1) : lerpColor(keyBg, 0xff000000, 0.06)
}

export function resolveEnterKeyColor(scheme: ThemeScheme, isDark: boolean): number {
  const token = isDark ? scheme.accentKeyBackgroundDark : scheme.accentKeyBackgroundLight
  if (token !== undefined && token !== null) return token
  return isDark ? scheme.accentDark : scheme.accentLight
}

export function resolveEnterKeyTextColor(scheme: ThemeScheme, isDark: boolean): number {
  const token = isDark ? scheme.accentKeyTextColorDark : scheme.accentKeyTextColorLight
  if (token !== undefined && token !== null) return token
  const bg = resolveEnterKeyColor(scheme, isDark)
  return luminance(bg) > 0.5 ? 0xff1f1f23 : 0xfff2f5f8
}

/** 功能键文字色：按功能键背景对比度自适应（KeyboardTheme.getSpecialKeyTextColorForBackground）。 */
export function specialKeyTextColorForBackground(bgColor: number, onLightBgText: number): number {
  const softWhite = 0xffe8eaed
  const chosen = contrastRatio(onLightBgText, bgColor) >= contrastRatio(softWhite, bgColor) ? onLightBgText : softWhite
  if ((chosen >>> 0) === 0xffffffff) return softWhite
  return chosen
}

export function resolvePalette(config: any, scheme: ThemeScheme, isDark: boolean): KeyboardPalette {
  const kc = isPlainObject(config?.keyboard?.colors) ? config.keyboard.colors : {}
  const keyBg = isDark ? scheme.keyBgDark : scheme.keyBgLight
  const keyText = isDark ? scheme.keyTextColorDark : scheme.keyTextColorLight
  const rawSpecialKeyBg = isDark ? scheme.specialKeyDark : scheme.specialKeyLight
  const specialKeyBg = resolveFunctionKeyColor(scheme, isDark, keyBg)
  const specialKeyText = specialKeyTextColorForBackground(specialKeyBg, keyText)
  const rawSpecialKeyText = specialKeyTextColorForBackground(rawSpecialKeyBg, keyText)
  const accentKeyBg = resolveEnterKeyColor(scheme, isDark)
  const accentKeyText = resolveEnterKeyTextColor(scheme, isDark)
  const accent = isDark ? scheme.accentDark : scheme.accentLight
  const popupBg = (isDark ? scheme.popupBackgroundDark : scheme.popupBackgroundLight) ?? keyBg
  const popupText = (isDark ? scheme.popupTextColorDark : scheme.popupTextColorLight) ?? keyText
  const candidateText = isDark ? scheme.candidateTextColorDark : scheme.candidateTextColorLight
  const candidateSelectedText = isDark ? scheme.candidateSelectedTextColorDark : scheme.candidateSelectedTextColorLight
  const candidateSelectedBg =
    (isDark ? scheme.candidateSelectedBgColorDark : scheme.candidateSelectedBgColorLight) ?? withAlpha(accent, 0.2)
  const candidateComment = (isDark ? scheme.candidateCommentColorDark : scheme.candidateCommentColorLight) ?? candidateText
  const candBarScheme = isDark ? scheme.candidateBarBgDark : scheme.candidateBarBgLight
  let candidateBarBgColor = candBarScheme
  if ((candidateBarBgColor >>> 24) === 0) {
    const globalHex = isDark ? kc.candidate_bar_bg_color_dark : kc.candidate_bar_bg_color
    candidateBarBgColor = toArgb(globalHex) ?? 0x00000000
  }
  return {
    keyboardBgColor: isDark ? scheme.keyboardBgDark : scheme.keyboardBgLight,
    keyboardBackground: scheme.keyboardBackground ?? null,
    keyBg,
    keyText,
    specialKeyBg,
    specialKeyText,
    rawSpecialKeyBg,
    rawSpecialKeyText,
    accentKeyBg,
    accentKeyText,
    accent,
    primaryContainer: isDark ? scheme.primaryContainerDark : scheme.primaryContainerLight,
    popupBg,
    popupText,
    pressHighlight: isDark ? scheme.keyPressHighlightColorDark : scheme.keyPressHighlightColorLight,
    candidateBarBgColor,
    candidateBarBackground: scheme.candidateBarBackground ?? null,
    candidateText,
    candidateSelectedText,
    candidateSelectedBg,
    candidateComment,
    divider: isDark ? scheme.dividerColorDark : scheme.dividerColorLight,
  }
}

// ── 玻璃（keyboard.background / keyboard.key.alpha|rim）────────────

export interface ResolvedGlass {
  configured: boolean
  active: boolean
  /** 背景层不透明度（0..1） */
  backgroundOpacity: number
  blurRadiusDp: number
  topCornerRadiusDp: number
  /** 键帽不透明度上限（0..1） */
  keyOpacity: number
  rimStrength: number
}

export function resolveGlass(config: any, isDark: boolean): ResolvedGlass {
  const kb = isPlainObject(config?.keyboard) ? config.keyboard : {}
  const bg = isPlainObject(kb.background) ? kb.background : null
  const key = isPlainObject(kb.key) ? kb.key : null
  const num = (v: any): number | undefined => {
    if (v === undefined || v === null || v === '') return undefined
    const n = Number(v)
    return Number.isFinite(n) ? n : undefined
  }
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
  const bgAlphaRaw = num(bg?.alpha)
  const bgAlphaDarkRaw = num(bg?.alpha_dark)
  const blurRaw = num(bg?.blur_radius)
  const cornerRaw = num(bg?.corner_radius)
  const keyAlphaRaw = num(key?.alpha)
  const keyAlphaDarkRaw = num(key?.alpha_dark)
  const rimRaw = num(key?.rim)

  const bgConfigured = bgAlphaRaw !== undefined || bgAlphaDarkRaw !== undefined || blurRaw !== undefined || cornerRaw !== undefined
  const keyConfigured = keyAlphaRaw !== undefined || keyAlphaDarkRaw !== undefined || rimRaw !== undefined
  const configured = bgConfigured || keyConfigured

  const alpha = clamp(bgAlphaRaw ?? 100, 0, 100)
  const alphaDark = clamp(bgAlphaDarkRaw ?? bgAlphaRaw ?? 100, 0, 100)
  const blur = clamp(blurRaw ?? 0, 0, 150)
  const corner = clamp(cornerRaw ?? 0, 0, 96)
  const kAlpha = clamp(keyAlphaRaw ?? 100, 10, 100)
  const kAlphaDark = clamp(keyAlphaDarkRaw ?? keyAlphaRaw ?? 100, 10, 100)
  const rim = clamp(rimRaw ?? 0, 0, 1)

  const backgroundOpacity = (isDark ? alphaDark : alpha) / 100
  const keyOpacity = (isDark ? kAlphaDark : kAlpha) / 100
  const active = configured && (backgroundOpacity < 0.999 || keyOpacity < 0.999 || blur > 0 || rim > 0)
  return {
    configured,
    active,
    backgroundOpacity,
    blurRadiusDp: blur,
    topCornerRadiusDp: corner,
    keyOpacity,
    rimStrength: configured ? rim : 0.6,
  }
}

/** 键帽背景图解析（主题配色 key_background image 优先于全局 keyboard.key.background_image）。 */
export function resolveKeyImageSources(config: any, scheme: ThemeScheme, isDark: boolean): { regular?: string; special?: string } {
  const kbKey = isPlainObject(config?.keyboard?.key) ? config.keyboard.key : {}
  const schemeBg = scheme.keyBackground
  let regular: string | undefined
  if (schemeBg && schemeBg.type === 'image') {
    const s = isDark ? schemeBg.src_dark ?? schemeBg.src : schemeBg.src
    if (typeof s === 'string' && s.trim()) regular = s.trim()
  }
  if (!regular) {
    const s = isDark ? kbKey.background_image_dark ?? kbKey.background_image : kbKey.background_image
    if (typeof s === 'string' && s.trim()) regular = s.trim()
  }
  const sp = isDark
    ? kbKey.background_image_special_dark ?? kbKey.background_image_special
    : kbKey.background_image_special
  const special = typeof sp === 'string' && sp.trim() ? sp.trim() : undefined
  return { regular, special }
}

/** 加载本地图片资源时的路径归一化（与 XimeGboard resolveThemeImagePath 相对 rime/ 的写法对齐）。 */
export function normalizeAssetPath(src: string): string | null {
  let s = String(src ?? '').trim()
  if (!s) return null
  s = s.replace(/\\/g, '/')
  if (s.startsWith('/')) s = s.slice(1)
  if (s.startsWith('rime/')) s = s.slice(5)
  const parts = s.split('/').filter((p) => p !== '' && p !== '.')
  if (!parts.length || parts.some((p) => p === '..')) return null
  return parts.join('/')
}

// ── 键盘尺寸/圆角/间距 ────────────────────────────────────────────

export interface ShadowParams {
  enabled: boolean
  elevation: number
  shapeRadius: number
}

export interface SectionMetrics {
  keyName: string
  isTablet: boolean
  spacingX: number
  spacingY: number
  cornerRadius: number
  shadow: ShadowParams
}

export interface PreviewRow {
  keys: string[]
  align?: 'uniform' | 'stretch'
  width?: number
}

export const DEFAULT_QWERTY_ROWS: PreviewRow[] = [
  { keys: ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'] },
  { keys: ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'] },
  { keys: ['z', 'x', 'c', 'v', 'b', 'n', 'm'] },
  { keys: ['mode_change', 'comma', 'earth', 'space', 'period', 'enter'] },
]

export function qwertyKeyNameForSection(section: string): string {
  if (section === 't9') return 't9'
  if (section === 'stroke') return 'stroke'
  if (section === 'number' || section === 'number_tablet') return 'number'
  if (section === 'common_symbols' || section === 'common_symbols_tablet') return 'symbol'
  if (section === 'handwriting') return 'handwriting'
  return 'qwerty'
}

export function isNumberField(v: any): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

/** 解析当前段（手机/平板档）的间距、圆角与阴影参数。 */
export function resolveSectionMetrics(config: any, section: string, isTablet: boolean): SectionMetrics {
  const kb = isPlainObject(config?.keyboard) ? config.keyboard : {}
  const keyCfg = isPlainObject(kb.key) ? kb.key : {}
  const shadowCfg = isPlainObject(kb.shadow) ? kb.shadow : {}
  const keyName = qwertyKeyNameForSection(section)
  const overlay = (name: string): Record<string, any> => {
    const base = isPlainObject(keyCfg[name]) ? keyCfg[name] : {}
    if (!isTablet) return base
    const tablet = isPlainObject(keyCfg[`${name}_tablet`]) ? keyCfg[`${name}_tablet`] : {}
    return { ...base, ...tablet }
  }
  const ov = overlay(keyName)
  const num = (v: any): number | undefined => (v === undefined || v === null || v === '' ? undefined : Number.isFinite(Number(v)) ? Number(v) : undefined)

  // XimeGboard 主键盘：平板固定 4/6dp；手机读取 keyboard.key.qwerty.spacing_x/y → 全局 → 2/4.25dp
  const defaultSpacingX = isTablet ? 4 : 2
  const defaultSpacingY = isTablet ? 6 : keyName === 'qwerty' ? 4.25 : keyName === 'symbol' ? 4 : 2
  let spacingX: number
  let spacingY: number
  if (isTablet && keyName === 'qwerty') {
    spacingX = 4
    spacingY = 6
  } else {
    spacingX = num(ov.spacing_x) ?? num(keyCfg.spacing_x) ?? defaultSpacingX
    spacingY = num(ov.spacing_y) ?? num(keyCfg.spacing_y) ?? defaultSpacingY
  }

  const shadowShapeRadius = num(shadowCfg.shape_radius) ?? 8
  const globalCorner = num(keyCfg.corner_radius) ?? shadowShapeRadius ?? 8
  const overrideCorner = num(ov.corner_radius)
  let cornerRadius: number
  if (overrideCorner !== undefined) cornerRadius = overrideCorner
  else {
    const configured = isTablet ? Math.max(globalCorner, 14) : globalCorner
    cornerRadius = Math.max(configured, isTablet ? 14 : 6)
  }
  return {
    keyName,
    isTablet,
    spacingX,
    spacingY,
    cornerRadius,
    shadow: {
      enabled: shadowCfg.enabled !== false,
      elevation: num(shadowCfg.elevation) ?? 1,
      shapeRadius: isTablet ? Math.max(shadowShapeRadius, 14) : shadowShapeRadius,
    },
  }
}

/** 规范化全键盘行（与 XimeGboard normalizeQwertyRows 一致：补齐至 4 行默认控制行，最多 5 行）。 */
export function normalizePreviewRows(config: any, section: string): PreviewRow[] {
  const raw = config?.keyboard?.[section]?.layout?.rows
  const parsed: PreviewRow[] = []
  if (Array.isArray(raw)) {
    for (const r of raw) {
      if (Array.isArray(r)) parsed.push({ keys: r.map((e: any) => (Array.isArray(e) ? e.map(String).join('') : String(e))) })
      else if (isPlainObject(r) && Array.isArray(r.keys)) {
        parsed.push({
          keys: r.keys.map((e: any) => (Array.isArray(e) ? e.map(String).join('') : String(e))),
          align: r.align === 'stretch' || r.align === 'uniform' ? r.align : undefined,
          width: isNumberField(r.width) ? r.width : undefined,
        })
      } else if (isPlainObject(r)) {
        parsed.push({ keys: [] })
      }
    }
  }
  const out: PreviewRow[] = []
  for (let i = 0; i < 5; i += 1) {
    const row = parsed[i] ?? DEFAULT_QWERTY_ROWS[i]
    if (!row || row.keys.length === 0) break
    out.push(row)
  }
  return out.length ? out : DEFAULT_QWERTY_ROWS
}

export function normalizePreviewRowsForMerged(config: any, section: string): PreviewRow[] {
  return normalizePreviewRows(config, section)
}

export function rowWidthFraction(row: PreviewRow, columns: number, defaultAlign: 'uniform' | 'stretch'): number {
  if (isNumberField(row.width)) return Math.max(0, Math.min(1, row.width))
  if (row.keys.some((k) => FUNCTION_KEY_IDS.has(k))) return 1
  const align = row.align ?? defaultAlign
  if (align === 'stretch') return 1
  return columns > 0 ? Math.max(0, Math.min(1, row.keys.length / columns)) : 1
}

// ── 键位配色/分类/字体 ────────────────────────────────────────────

export type KeyCategory = 'normal' | 'special' | 'accent'

const SPECIAL_FUNCTION_KEYS = new Set([
  'shift', 'shift_left', 'shift_right', 'caps', 'delete', 'mode_change', 'comma', 'period',
  'symbol', 'emoji', 'voice', 'tab', 'cursor_left', 'cursor_right',
  'back', 'back_right', 'number', 'open_symbols', 'space_bar', 'clear',
])

/** 按键默认分类：普通值键 / 功能键（特殊底色）/ 强调查键（回车）。空间、中英、space_key 为普通底色。 */
export function keyCategory(section: string, keyId: string): KeyCategory {
  if (keyId === 'enter') return 'accent'
  if (section === 'stroke') {
    if (keyId === 'delete' || keyId === 'clear' || keyId === '符号' || keyId === '123' || keyId === '英' || keyId === '分词') {
      return 'special'
    }
    return 'normal'
  }
  if (SPECIAL_FUNCTION_KEYS.has(keyId)) return 'special'
  return 'normal'
}

const FUNCTION_KEY_IDS = new Set([
  'shift', 'delete', 'enter', 'space', 'mode_change', 'symbol', 'emoji', 'earth', 'voice', 'comma', 'period',
  'cursor_left', 'cursor_right', 'tab', 'caps', 'shift_left', 'shift_right',
  'back', 'back_right', 'number', 'open_symbols', 'space_bar', 'space_key',
])

export const FUNCTION_KEY_ID_SET = FUNCTION_KEY_IDS

const KEY_COLOR_TOKENS = new Set(['accent', 'primary', 'special', 'key', 'keyboard'])

/** 解析快捷键级颜色（0xRRGGBB / 主题色记号），与 KeyStyle.kt 一致。 */
export function resolveKeyColorSpec(raw: any, palette: KeyboardPalette): number | undefined {
  if (raw === undefined || raw === null) return undefined
  if (typeof raw === 'number') return toArgb(raw) ?? undefined
  const t = String(raw).trim()
  if (!t) return undefined
  const hex = /^0x[0-9a-f]+$/i.test(t) || /^#[0-9a-f]+$/i.test(t) || /^[0-9a-f]{6,8}$/i.test(t)
  if (hex) {
    const n = toArgb(t)
    return n ?? undefined
  }
  const token = t.toLowerCase().replace(/^theme\./, '')
  if (!KEY_COLOR_TOKENS.has(token)) return undefined
  switch (token) {
    case 'accent':
    case 'primary':
      return palette.accent
    case 'special':
      return palette.rawSpecialKeyBg
    case 'key':
      return palette.keyBg
    case 'keyboard':
      return palette.keyboardBgColor
    default:
      return undefined
  }
}

export interface ResolvedKeyStyle {
  bg?: number
  fg?: number
  cornerRadius?: number
}

export function resolveKeyStyle(binding: any, isDark: boolean, palette: KeyboardPalette): ResolvedKeyStyle {
  if (!isPlainObject(binding)) return {}
  const bgSpecRaw = isDark ? binding.background_dark ?? binding.background : binding.background
  const fgSpecRaw = isDark ? binding.text_color_dark ?? binding.text_color : binding.text_color
  const bg = resolveKeyColorSpec(bgSpecRaw, palette)
  const fgConfigured = resolveKeyColorSpec(fgSpecRaw, palette)
  const contrastFg = bg !== undefined ? (luminance(bg) > 0.5 ? 0xff202124 : 0xffe8eaed) : undefined
  const fg = fgConfigured ?? contrastFg
  const corner = typeof binding.corner_radius === 'number' && binding.corner_radius >= 0 ? binding.corner_radius : undefined
  return { bg, fg, cornerRadius: corner }
}

/**
 * 键面提示文本（对齐 KeyboardLayout.kt 键面提示口径）：
 * - 字母/合并键段：角标优先取长按首项（中文 fcitx5 风格）或上滑（英文 / Gboard 风格），
 *   下滑只显示 label（display 非 bubble）；左右滑不绘制在键面；
 * - 功能键（逗号/句号/?123 等文字键）：上滑显示 label||value，下滑显示 label；
 * - 图标键（shift/delete/enter/emoji/tab/cursor 等）不显示上滑/下滑键面提示（delete 另有「清空」提示，由预览单独处理）。
 */
export function keyFaceGestureHints(
  binding: any,
  opts: { isAsciiMode?: boolean; isFunctionKey?: boolean } = {},
): { swipeUp?: string; swipeDown?: string; cornerHint?: string } {
  if (!isPlainObject(binding)) return {}
  const isFn = opts.isFunctionKey === true
  // 上滑
  let rawSwipeUpLabel: string | undefined
  let upDisplayBubble = false
  if (binding.swipe_up !== undefined && binding.swipe_up !== null) {
    const a = normalizeAction(binding.swipe_up, 'swipe_up')
    if (a.use) rawSwipeUpLabel = `@${a.use}`
    else if (a.label || a.value) rawSwipeUpLabel = a.label || a.value
    if (a.display === 'bubble') upDisplayBubble = true
  }
  // 下滑：只取 label（value 仅用于动作，不作为键面提示）
  let swipeDownLabel: string | undefined
  if (binding.swipe_down !== undefined && binding.swipe_down !== null) {
    const a = normalizeAction(binding.swipe_down, 'swipe_down')
    if (a.display !== 'bubble') swipeDownLabel = a.label || a.value || undefined
  }
  // 长按首项（作为中文 fcitx5 角标候选）
  let longPressFirst: string | undefined
  const lp = normalizeLongPress(binding.long_press)
  if (lp.form === 'values' && lp.values.length > 0) {
    const firstRaw = lp.values[0]
    const singleBubbleOff = lp.values.length === 1 && firstRaw.bubbleSpecified && firstRaw.bubble === false
    if (!singleBubbleOff) {
      for (const v of lp.values) {
        const t = v.label || v.value
        if (t) {
          longPressFirst = t
          break
        }
      }
    }
  } else if (lp.form === 'single' && lp.values.length > 0) {
    const v = lp.values[0]
    if (lp.bubble !== false) {
      const t = v.label || v.value
      if (t) longPressFirst = t
    }
  }
  if (isFn) {
    const swipeUpKeyLabel = upDisplayBubble ? undefined : rawSwipeUpLabel
    return {
      ...(swipeUpKeyLabel ? { swipeUp: swipeUpKeyLabel } : {}),
      ...(swipeDownLabel ? { swipeDown: swipeDownLabel } : {}),
    }
  }
  // 字母/合并键：角标
  const swipeUpKeyLabel = upDisplayBubble ? undefined : rawSwipeUpLabel
  const cornerHint = opts.isAsciiMode
    ? swipeUpKeyLabel || longPressFirst || undefined
    : longPressFirst || swipeUpKeyLabel || undefined
  return {
    ...(cornerHint ? { swipeUp: cornerHint, cornerHint } : {}),
    ...(swipeDownLabel ? { swipeDown: swipeDownLabel } : {}),
  }
}

// ── 背景绘制描述 ─────────────────────────────────────────────────

export interface BackgroundRenderSpec {
  kind: 'solid' | 'gradient' | 'image' | 'none'
  color?: number
  gradientCss?: string
  srcPath?: string
  fit?: string
  offsetX?: number
  offsetY?: number
  overlayAlpha?: number
  blurRadius?: number
}

function angleToCss(angleDeg: number): number {
  const rad = (angleDeg * Math.PI) / 180
  const cosA = Math.cos(rad)
  const sinA = Math.sin(rad)
  const deg = (Math.atan2(cosA, -sinA) * 180) / Math.PI
  return ((deg % 360) + 360) % 360
}

export function resolveBackgroundRender(
  bg: BackgroundConfig | null | undefined,
  isDark: boolean,
  fallbackColor?: number,
): BackgroundRenderSpec {
  if (!bg) {
    if (fallbackColor !== undefined) return { kind: 'solid', color: fallbackColor }
    return { kind: 'none' }
  }
  const type = bg.type ?? 'solid'
  if (type === 'solid') {
    const hex = isDark ? bg.color_dark ?? bg.color : bg.color
    const col = toArgb(hex)
    if (col !== null) return { kind: 'solid', color: col }
    return fallbackColor !== undefined ? { kind: 'solid', color: fallbackColor } : { kind: 'none' }
  }
  if (type === 'gradient') {
    const hexes = (isDark ? bg.colors_dark ?? bg.colors : bg.colors) ?? []
    const cols = hexes.map((h) => toArgb(h)).filter((c): c is number => c !== null)
    if (cols.length >= 2) {
      const angle = angleToCss(typeof bg.angle === 'number' ? bg.angle : 0)
      const stops = cols.map((c) => {
        const { r, g, b, a } = channelArgb(c)
        return `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(3)})`
      })
      return { kind: 'gradient', gradientCss: `linear-gradient(${angle.toFixed(2)}deg, ${stops.join(', ')})` }
    }
    return fallbackColor !== undefined ? { kind: 'solid', color: fallbackColor } : { kind: 'none' }
  }
  if (type === 'image') {
    const src = isDark ? bg.src_dark ?? bg.src : bg.src
    if (typeof src !== 'string' || !src.trim()) {
      return fallbackColor !== undefined ? { kind: 'solid', color: fallbackColor } : { kind: 'none' }
    }
    const overlay = isDark ? bg.overlay_alpha_dark ?? bg.overlay_alpha : bg.overlay_alpha
    return {
      kind: 'image',
      srcPath: src.trim(),
      fit: bg.fit || 'cover',
      offsetX: typeof bg.offset_x === 'number' ? bg.offset_x : 0.5,
      offsetY: typeof bg.offset_y === 'number' ? bg.offset_y : 0.5,
      overlayAlpha: typeof overlay === 'number' ? Math.max(0, Math.min(1, overlay)) : undefined,
      blurRadius: typeof bg.mask_blur_radius === 'number' ? Math.max(0, bg.mask_blur_radius) : 0,
    }
  }
  return fallbackColor !== undefined ? { kind: 'solid', color: fallbackColor } : { kind: 'none' }
}

/** 背景图片 CSS（background-size / background-position） */
export function backgroundImageCss(spec: BackgroundRenderSpec): {
  backgroundSize: string
  backgroundPosition: string
  backgroundRepeat: string
} {
  const px = typeof spec.offsetX === 'number' ? Math.max(0, Math.min(1, spec.offsetX)) : 0.5
  const py = typeof spec.offsetY === 'number' ? Math.max(0, Math.min(1, spec.offsetY)) : 0.5
  switch (spec.fit || 'cover') {
    case 'contain':
      return { backgroundSize: 'contain', backgroundPosition: `${px * 100}% ${py * 100}%`, backgroundRepeat: 'no-repeat' }
    case 'fill':
      return { backgroundSize: '100% 100%', backgroundPosition: '0% 0%', backgroundRepeat: 'no-repeat' }
    case 'fit_width':
      return { backgroundSize: '100% auto', backgroundPosition: `0% ${py * 100}%`, backgroundRepeat: 'no-repeat' }
    case 'fit_height':
      return { backgroundSize: 'auto 100%', backgroundPosition: `${px * 100}% 0%`, backgroundRepeat: 'no-repeat' }
    case 'none':
      return { backgroundSize: 'auto', backgroundPosition: '0% 0%', backgroundRepeat: 'no-repeat' }
    case 'cover':
    default:
      return { backgroundSize: 'cover', backgroundPosition: `${px * 100}% ${py * 100}%`, backgroundRepeat: 'no-repeat' }
  }
}

// ── 按键音效 ──────────────────────────────────────────────────────

export const BUILTIN_SOUNDS = ['standard', 'delete', 'space', 'enter'] as const
export const SOUND_NONE = 'none'
export const SOUND_EXTENSIONS = ['ogg', 'wav', 'mp3'] as const
export const SOUND_MAX_BYTES = 256 * 1024
export const SOUND_MAX_FILES = 48
export const SOUND_MAX_TOTAL_BYTES = 2 * 1024 * 1024
export const SOUND_MAX_DURATION_MS = 2000

export function isCustomSoundRef(ref: string): boolean {
  const trimmed = String(ref ?? '').trim()
  return (
    trimmed !== '' &&
    trimmed !== 'touch' &&
    trimmed !== 'mechanical' &&
    !(BUILTIN_SOUNDS as readonly string[]).includes(trimmed) &&
    trimmed.toLowerCase() !== SOUND_NONE
  )
}

/** 列出当前配置里所有按键引用的 sound（section/key/sound）。 */
export function listSoundOverrides(config: any): Array<{ section: string; key: string; sound: string }> {
  const out: Array<{ section: string; key: string; sound: string }> = []
  const kb = isPlainObject(config?.keyboard) ? config.keyboard : {}
  for (const section of Object.keys(kb)) {
    if (['actions', 'colors', 'key', 'shadow', 'fonts', 'background'].includes(section)) continue
    const keys = kb[section]?.keys
    if (!isPlainObject(keys)) continue
    for (const key of Object.keys(keys)) {
      const s = keys[key]?.sound
      if (typeof s === 'string' && s.trim()) out.push({ section, key, sound: s.trim() })
    }
  }
  return out
}

/** 按键未被显式配置 sound 时的旧兜底分类。 */
export function legacySoundForKey(keyId: string): string {
  if (keyId === 'delete' || keyId === 'clear_composition') return 'delete'
  if (keyId === 'enter' || keyId === 'newline') return 'enter'
  if (keyId === 'space') return 'space'
  return 'standard'
}

/** 主题色片中未用到的 daker helper 以导出保留供测试/未来使用。 */
export const _themeColorHelpers = { lightenColor, darkenColor }
