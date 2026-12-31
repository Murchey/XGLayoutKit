import { useEffect, useMemo, useRef, useState } from 'react'
import {
  type BackgroundConfig,
  type KeyboardPalette,
  type ThemeScheme,
  type PreviewRow,
  type ResolvedGlass,
  type SectionMetrics,
  FUNCTION_KEY_ID_SET,
  backgroundImageCss,
  isNumberField,
  keyCategory,
  keyDisplayLabel,
  normalizeAssetPath,
  normalizePreviewRows,
  resolveBackgroundRender,
  resolveGlass,
  resolveKeyImageSources,
  resolveKeyStyle,
  resolvePalette,
  resolveSectionMetrics,
  resolveThemeForMode,
  resolveThemes,
  rowWidthFraction,
  keyFaceGestureHints,
  resolvePressBubble,
  getSection,
  getPanelLayout,
  isPlainObject,
} from '../core'

interface PreviewProps {
  config: any
  section: string
  selectedKey: string | null
  onSelect: (keyId: string) => void
  isDark: boolean
  isTablet: boolean
  assetUrls: Record<string, string>
}

interface NinePatchInfo {
  border: number
  contentWidth: number
  contentHeight: number
  left: number
  stretchWidth: number
  right: number
  top: number
  stretchHeight: number
  bottom: number
}

interface ImageInfo {
  ok: boolean
  naturalWidth: number
  naturalHeight: number
  ninePatch?: NinePatchInfo
  cropUrl?: string
}

const imageInfoCache = new Map<string, Promise<ImageInfo>>()

function parseNinePatch(width: number, height: number, is9: boolean, isGuide: (x: number, y: number) => boolean): NinePatchInfo {
  if (!is9 || width <= 2 || height <= 2) {
    return { border: 0, contentWidth: width, contentHeight: height, left: 0, stretchWidth: width, right: 0, top: 0, stretchHeight: height, bottom: 0 }
  }
  const contentW = width - 2
  const contentH = height - 2
  let xFirst = -1
  let xLast = -1
  for (let x = 1; x < width - 1; x += 1) {
    if (isGuide(x, 0)) {
      if (xFirst < 0) xFirst = x
      xLast = x
    }
  }
  let yFirst = -1
  let yLast = -1
  for (let y = 1; y < height - 1; y += 1) {
    if (isGuide(0, y)) {
      if (yFirst < 0) yFirst = y
      yLast = y
    }
  }
  const stretchX = xFirst >= 0 ? xFirst - 1 : 0
  const stretchW = xFirst >= 0 ? Math.min(xLast - xFirst + 1, contentW - stretchX) : contentW
  const stretchY = yFirst >= 0 ? yFirst - 1 : 0
  const stretchH = yFirst >= 0 ? Math.min(yLast - yFirst + 1, contentH - stretchY) : contentH
  return {
    border: 1,
    contentWidth: contentW,
    contentHeight: contentH,
    left: stretchX,
    stretchWidth: Math.max(1, stretchW),
    right: Math.max(0, contentW - stretchX - stretchW),
    top: stretchY,
    stretchHeight: Math.max(1, stretchH),
    bottom: Math.max(0, contentH - stretchY - stretchH),
  }
}

function loadImageInfo(url: string, isNine: boolean): Promise<ImageInfo> {
  const key = `${url}|${isNine ? '9' : '1'}`
  const cached = imageInfoCache.get(key)
  if (cached) return cached
  const p = new Promise<ImageInfo>((resolve) => {
    const img = new Image()
    img.onload = () => {
      try {
        const w = img.naturalWidth
        const h = img.naturalHeight
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve({ ok: true, naturalWidth: w, naturalHeight: h })
          return
        }
        ctx.drawImage(img, 0, 0)
        const data = ctx.getImageData(0, 0, w, h).data
        const isGuide = (x: number, y: number) => {
          const i = (y * w + x) * 4
          return data[i + 3] === 255 && data[i] === 0 && data[i + 1] === 0 && data[i + 2] === 0
        }
        const info = parseNinePatch(w, h, isNine, isGuide)
        if (info.border === 1) {
          const crop = document.createElement('canvas')
          crop.width = info.contentWidth
          crop.height = info.contentHeight
          const cctx = crop.getContext('2d')
          if (cctx) cctx.drawImage(canvas, 1, 1, info.contentWidth, info.contentHeight, 0, 0, info.contentWidth, info.contentHeight)
          resolve({ ok: true, naturalWidth: w, naturalHeight: h, ninePatch: info, cropUrl: crop.toDataURL('image/png') })
          return
        }
        resolve({ ok: true, naturalWidth: w, naturalHeight: h, ninePatch: info })
      } catch {
        resolve({ ok: true, naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight })
      }
    }
    img.onerror = () => resolve({ ok: false, naturalWidth: 0, naturalHeight: 0 })
    img.src = url
  })
  imageInfoCache.set(key, p)
  return p
}

function lookupAsset(assetUrls: Record<string, string>, src: string | undefined): { url?: string; path?: string } {
  if (!src) return {}
  const norm = normalizeAssetPath(src)
  if (!norm) return {}
  return { url: assetUrls[norm], path: norm }
}

function rgba(c: number | null | undefined): string {
  if (c === null || c === undefined) return 'transparent'
  const u = c >>> 0
  return `rgba(${(u >>> 16) & 255}, ${(u >>> 8) & 255}, ${u & 255}, ${Number((((u >>> 24) & 255) / 255).toFixed(4))})`
}

// ── 内置图标（近似 Material Icons 轮廓，避免 emoji 字体差异）────────
function KeyIcon({ name, size, color }: { name: string; size: number; color: string }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: color,
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  }
  switch (name) {
    case 'shift':
      return (
        <svg {...common}>
          <path d="M12 3l8 8h-5v8h-6v-8H4z" />
        </svg>
      )
    case 'caps':
      return (
        <svg {...common}>
          <path d="M12 3l8 8h-5v6h-6v-6H4z" />
          <path d="M7 20h10" />
        </svg>
      )
    case 'delete':
      return (
        <svg {...common}>
          <path d="M9 6h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-6-6z" />
          <path d="M12 10l4 4M16 10l-4 4" />
        </svg>
      )
    case 'enter':
      return (
        <svg {...common}>
          <path d="M20 6v7a2 2 0 0 1-2 2H5" />
          <path d="M9 11l-4 4 4 4" />
        </svg>
      )
    case 'globe':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <ellipse cx="12" cy="12" rx="4" ry="9" />
          <path d="M3 12h18M4.5 7.5h15M4.5 16.5h15" />
        </svg>
      )
    case 'emoji':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M8 14s1.5 2 4 2 4-2 4-2" />
          <circle cx="9" cy="10" r="0.6" fill={color} />
          <circle cx="15" cy="10" r="0.6" fill={color} />
        </svg>
      )
    case 'voice':
      return (
        <svg {...common}>
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
      )
    case 'symbol':
    case 'keyboard':
      return (
        <svg {...common}>
          <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
          <path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 12.5h.01M10 12.5h.01M14 12.5h.01M18 12.5h.01M8 16h8" />
        </svg>
      )
    case 'tab':
      return (
        <svg {...common}>
          <path d="M19 6v12M5 12h11" />
          <path d="M11 7l5 5-5 5" />
        </svg>
      )
    case 'cursor_left':
      return (
        <svg {...common}>
          <path d="M15 5l-7 7 7 7" />
        </svg>
      )
    case 'cursor_right':
      return (
        <svg {...common}>
          <path d="M9 5l7 7-7 7" />
        </svg>
      )
    case 'back':
    case 'back_right':
      return (
        <svg {...common}>
          <path d="M9 6h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-6-6z" />
          <path d="M12 10l4 4M16 10l-4 4" />
        </svg>
      )
    default:
      return null
  }
}

interface KeyFaceProps {
  config: any
  section: string
  keyId: string
  binding: any
  palette: KeyboardPalette
  scheme: ThemeScheme
  isDark: boolean
  metrics: SectionMetrics
  glass: ResolvedGlass
  assetUrls: Record<string, string>
  selected: boolean
  onSelect: (id: string) => void
  fontFamily?: string
  labelFontFamily?: string
  unit: number
  faceHeightDp: number
}

function KeyFace({
  config,
  section,
  keyId,
  binding,
  palette,
  scheme,
  isDark,
  metrics,
  glass,
  assetUrls,
  selected,
  onSelect,
  fontFamily,
  labelFontFamily,
  unit,
  faceHeightDp,
}: KeyFaceProps) {
  const category = keyCategory(section, keyId)
  const baseBg = category === 'accent' ? palette.accentKeyBg : category === 'special' ? palette.specialKeyBg : palette.keyBg
  const baseFg = category === 'accent' ? palette.accentKeyText : category === 'special' ? palette.specialKeyText : palette.keyText
  const style = resolveKeyStyle(binding, isDark, palette)
  const bg = style.bg ?? baseBg
  let fg = style.fg ?? baseFg
  const sectionData = getSection(config, section) ?? {}
  const isBottomAction = keyId === 'mode_change' || keyId === 'enter'
  const radiusDp = style.cornerRadius ?? (isBottomAction ? 24 : metrics.cornerRadius)
  const radiusPx = radiusDp * unit

  // 玻璃态键帽透明度上限
  let faceBg = bg
  if (glass.active) {
    const alpha = (bg >>> 24) & 255
    const limit = Math.round(glass.keyOpacity * 255)
    if (alpha > limit) faceBg = ((limit << 24) | (bg & 0xffffff)) >>> 0
  }

  const label = keyDisplayLabel(config, section, keyId)
  const isAsciiSection = /(^|_)en(_|$)/.test(section)
  const isFunctionKeyForHints = FUNCTION_KEY_ID_SET.has(keyId)
  const hints = keyFaceGestureHints(binding, { isAsciiMode: isAsciiSection, isFunctionKey: isFunctionKeyForHints })
  const isIconKey = ['shift', 'shift_left', 'shift_right', 'caps', 'delete', 'enter', 'earth', 'emoji', 'voice', 'symbol', 'tab', 'cursor_left', 'cursor_right', 'back', 'back_right'].includes(keyId)
  // 中英键：显式配置了非默认 label（如自定义文字）时显示文字，否则显示地球图标
  const earthLabel = keyId === 'earth' ? binding?.tap?.label : undefined
  const showEarthText = keyId === 'earth' && typeof earthLabel === 'string' && earthLabel.trim() && !earthLabel.trim().startsWith('@') && earthLabel.trim() !== '@language'
  const showIcon = isIconKey && keyId !== 'earth' ? true : keyId === 'earth' && !showEarthText
  const iconName = keyId === 'earth' ? 'globe' : keyId === 'symbol' ? 'keyboard' : keyId
  const iconSizeDp = keyId === 'enter' ? 25 : keyId === 'emoji' || keyId === 'voice' ? 20 : 22

  // 键帽背景图：功能键优先 special 图，其余 regular 图
  const keyImgs = resolveKeyImageSources(config, scheme, isDark)
  const isFunctionKey = FUNCTION_KEY_ID_SET.has(keyId)
  const customIcon = lookupAsset(assetUrls, binding?.icon)
  const rawImgSrc = isFunctionKey && keyImgs.special ? keyImgs.special : keyImgs.regular
  const imgLookup = lookupAsset(assetUrls, rawImgSrc)
  const [imgInfo, setImgInfo] = useState<ImageInfo | null>(null)
  useEffect(() => {
    let alive = true
    if (!imgLookup.url) {
      setImgInfo(null)
      return
    }
    const isNine = /\.9\.png$/i.test(imgLookup.path ?? rawImgSrc ?? '')
    void loadImageInfo(imgLookup.url, isNine).then((info) => {
      if (alive) setImgInfo(info)
    })
    return () => {
      alive = false
    }
  }, [imgLookup.url, imgLookup.path, rawImgSrc])

  const contentScale = Math.max(1, Math.min(1.5, faceHeightDp / 56))
  const hintScale = Math.max(1, Math.min(1.7, 1 + (contentScale - 1) * 1.5))
  const hintExtra = metrics.isTablet ? 1.35 : 1
  const swipeFontSp = 9 * hintScale * hintExtra
  const hintOffsetDp = Math.max(14, Math.min(24, 14 + (contentScale - 1) * 25))
  const compact = sectionData.button_layout === 'compact' && !['t9', 'stroke', 'handwriting', 'number', 'number_tablet'].includes(section)

  // 主题显示的主文字
  let displayText = label
  if (keyId === 'space' && !binding?.tap?.label) displayText = '空格'
  const mainFontSp = compact
    ? (displayText.length > 2 ? 13 : 16) * contentScale
    : (displayText.length > 2 ? 14 : 18) * contentScale
  const upHintRaw = showIcon ? undefined : hints.swipeUp
  const downHintRaw = showIcon ? undefined : hints.swipeDown
  const clipHint = (s: string | undefined, max = 4) => {
    if (!s) return undefined
    if (s.includes('\\n')) return s
    return s.length <= max ? s : s.slice(0, max)
  }
  const upHint = clipHint(upHintRaw, 4)
  const downHint = clipHint(downHintRaw, 4)
  const cornerHint = metrics.isTablet
  // 图标键（删除）键面提示：DeleteCell 的 swipeText = 右滑 label 或「清空」，位于中心上方 14dp
  const iconHintText =
    showIcon && keyId === 'delete'
      ? (typeof binding?.swipe_right === 'object' && binding?.swipe_right?.label ? String(binding.swipe_right.label) : '清空')
      : undefined
  const iconHintFontSp = 9 * hintExtra

  const faceStyle: React.CSSProperties = {
    position: 'relative',
    width: '100%',
    height: '100%',
    borderRadius: radiusPx,
    background: rgba(faceBg),
    color: rgba(fg),
    overflow: 'hidden',
    display: 'flex',
    alignItems: compact ? 'flex-start' : 'center',
    justifyContent: compact ? 'flex-start' : 'center',
    boxSizing: 'border-box',
    fontFamily,
    cursor: 'pointer',
    outline: selected ? `${Math.max(2, 2 * unit)}px solid rgba(99, 102, 241, 0.95)` : 'none',
    outlineOffset: selected ? `${Math.max(1, 1.5 * unit)}px` : undefined,
    transition: 'background 120ms ease',
  }
  if (glass.active && glass.rimStrength > 0) {
    const rim = glass.rimStrength
    faceStyle.border = `${0.85 * unit}px solid rgba(255,255,255,${Math.min(1, 0.18 * rim).toFixed(3)})`
    faceStyle.boxShadow = `inset 0 ${unit}px 0 rgba(255,255,255,${(0.4 * rim).toFixed(3)}), inset 0 -${unit}px 0 rgba(255,255,255,${(0.17 * rim).toFixed(3)})`
  }

  // 键帽背景图渲染
  let imageLayer: React.ReactNode = null
  if (imgLookup.url && imgInfo?.ok) {
    if (imgInfo.ninePatch && imgInfo.ninePatch.border === 1 && imgInfo.cropUrl) {
      const np = imgInfo.ninePatch
      // 源像素按 1:1 设备像素绘制；预览按 2.75 密度折算成 dp 再随预览缩放
      const density = 2.75
      const s = unit / density
      imageLayer = (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderStyle: 'solid',
            borderWidth: '0px',
            borderImageSource: `url(${imgInfo.cropUrl})`,
            borderImageSlice: `${np.top} ${np.right} ${np.bottom} ${np.left} fill`,
            borderImageWidth: `${np.top * s}px ${np.right * s}px ${np.bottom * s}px ${np.left * s}px`,
            borderImageRepeat: 'stretch',
            pointerEvents: 'none',
          }}
        />
      )
    } else {
      imageLayer = (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage: `url(${imgLookup.url})`,
            backgroundSize: '100% 100%',
            backgroundRepeat: 'no-repeat',
            pointerEvents: 'none',
          }}
        />
      )
    }
  }

  const upText = upHint ?? undefined
  const downText = downHint ?? undefined

  return (
    <div style={{ width: '100%', height: '100%', padding: `${metrics.spacingY * unit}px ${metrics.spacingX * unit}px`, boxSizing: 'border-box' }}>
      <div style={faceStyle} data-key={keyId} onClick={() => onSelect(keyId)} title={`${keyId}${upText ? ` · 上滑 ${upText}` : ''}${downText ? ` · 下滑 ${downText}` : ''}`}>
        {imageLayer}
        {customIcon.url ? (
          <img src={customIcon.url} alt="" style={{ position: 'relative', width: keyId === 'space' ? '100%' : iconSizeDp * unit, height: keyId === 'space' ? '100%' : iconSizeDp * unit, objectFit: keyId === 'space' ? 'fill' : 'contain' }} />
        ) : showIcon ? (
          <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', lineHeight: 0 }}>
            <KeyIcon name={iconName} size={iconSizeDp * unit} color={rgba(fg)} />
          </span>
        ) : compact ? (
          <span
            style={{
              position: 'relative',
              paddingLeft: 4 * unit,
              paddingTop: 2 * unit,
              fontSize: mainFontSp * unit,
              fontWeight: displayText.length > 2 ? 500 : 400,
              lineHeight: 1,
              whiteSpace: 'nowrap',
            }}
          >
            {displayText}
          </span>
        ) : (
          <span
            style={{
              position: 'relative',
              fontSize: mainFontSp * unit,
              fontWeight: displayText.length > 2 || hintExtra > 1 ? 500 : 400,
              lineHeight: 1,
              whiteSpace: 'nowrap',
              textAlign: 'center',
            }}
          >
            {displayText}
          </span>
        )}
        {/* 上滑提示 */}
        {upText && compact ? (
          <span
            style={{
              position: 'absolute',
              right: 4 * unit,
              top: 4 * unit,
              fontSize: swipeFontSp * unit,
              fontWeight: 500,
              color: rgba(fg),
              opacity: 0.6,
              lineHeight: 1,
              fontFamily: labelFontFamily,
              whiteSpace: 'nowrap',
              maxWidth: '52%',
              overflow: 'hidden',
            }}
          >
            {upText}
          </span>
        ) : upText && cornerHint ? (
          <span
            style={{
              position: 'absolute',
              right: 10 * unit,
              top: 5 * unit,
              fontSize: swipeFontSp * unit,
              fontWeight: 500,
              color: rgba(fg),
              opacity: 0.72,
              lineHeight: 1,
              fontFamily: labelFontFamily,
              whiteSpace: 'nowrap',
            }}
          >
            {upText}
          </span>
        ) : upText ? (
          <span
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: '50%',
              transform: `translateY(-50%)`,
              marginTop: -hintOffsetDp * unit,
              textAlign: 'center',
              fontSize: swipeFontSp * unit,
              fontWeight: 500,
              color: rgba(fg),
              opacity: 0.6,
              lineHeight: 1,
              fontFamily: labelFontFamily,
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
            }}
          >
            {upText}
          </span>
        ) : null}
        {/* 下滑提示 */}
        {downText && compact ? (
          <span
            style={{
              position: 'absolute',
              right: 4 * unit,
              bottom: 2 * unit,
              fontSize: swipeFontSp * unit,
              fontWeight: 500,
              color: rgba(fg),
              opacity: 0.7,
              lineHeight: 1,
              fontFamily: labelFontFamily,
              whiteSpace: 'nowrap',
              maxWidth: '56%',
              overflow: 'hidden',
            }}
          >
            {downText}
          </span>
        ) : downText && cornerHint ? (
          <span
            style={{
              position: 'absolute',
              right: 4 * unit,
              bottom: 2 * unit,
              fontSize: swipeFontSp * unit,
              fontWeight: 500,
              color: rgba(fg),
              opacity: 0.7,
              lineHeight: 1,
              fontFamily: labelFontFamily,
              whiteSpace: 'nowrap',
            }}
          >
            {downText}
          </span>
        ) : downText ? (
          <span
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: '50%',
              transform: `translateY(-50%)`,
              marginTop: hintOffsetDp * unit,
              textAlign: 'center',
              fontSize: swipeFontSp * unit,
              fontWeight: 400,
              color: rgba(fg),
              opacity: 0.5,
              lineHeight: 1,
              fontFamily: labelFontFamily,
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
            }}
          >
            {downText}
          </span>
        ) : null}
        {iconHintText ? (
          <span
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: '50%',
              transform: 'translateY(-50%)',
              marginTop: -14 * unit,
              textAlign: 'center',
              fontSize: iconHintFontSp * unit,
              fontWeight: 400,
              color: rgba(fg),
              opacity: 0.5,
              lineHeight: 1,
              fontFamily: labelFontFamily,
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
            }}
          >
            {iconHintText}
          </span>
        ) : null}
      </div>
    </div>
  )
}

function defaultKeyWidth(keyId: string, binding: any): number {
  if (isNumberField(binding?.width) && binding.width > 0) return binding.width
  switch (keyId) {
    case 'shift':
    case 'delete':
    case 'shift_left':
    case 'shift_right':
    case 'caps':
      return 1.4
    case 'mode_change':
    case 'enter':
      return 1.0
    case 'earth':
    case 'comma':
    case 'period':
      return 0.7
    case 'space':
      return 2.9
    default:
      return 1
  }
}

function fontForPath(assetUrls: Record<string, string>, path: any): { url?: string; path?: string } {
  if (typeof path !== 'string' || !path.trim()) return {}
  const norm = normalizeAssetPath(path)
  if (!norm) return {}
  return { url: assetUrls[norm], path: norm }
}

/** 收集当前主题/配置引用的图片路径，用于提示缺失资源。 */
export function collectPreviewImageRefs(
  config: any,
  scheme: ThemeScheme,
  isDark: boolean,
  section: string,
): string[] {
  const out = new Set<string>()
  const push = (src: any) => {
    if (typeof src === 'string' && src.trim()) out.add(src.trim())
  }
  const bg = scheme.keyboardBackground
  if (bg && bg.type === 'image') push(isDark ? bg.src_dark ?? bg.src : bg.src)
  const cb = scheme.candidateBarBackground
  if (cb && cb.type === 'image') push(isDark ? cb.src_dark ?? cb.src : cb.src)
  const keyImgs = resolveKeyImageSources(config, scheme, isDark)
  push(keyImgs.regular)
  // 功能键专用图只有存在功能键的段才相关
  const sec = getSection(config, section)
  const rows = section === 't9' ? sec?.layout?.rows : sec?.layout?.rows
  if (Array.isArray(rows)) {
    const flat = rows.flat().map((e: any) => (Array.isArray(e) ? e.join('') : String(e)))
    if (flat.some((k: string) => FUNCTION_KEY_ID_SET.has(k))) push(keyImgs.special)
  } else if (keyImgs.special) push(keyImgs.special)
  return [...out]
}

export function missingPreviewImages(
  config: any,
  section: string,
  isDark: boolean,
  assetUrls: Record<string, string>,
): Array<{ src: string; path: string }> {
  const catalog = resolveThemes(config)
  const scheme = resolveThemeForMode(config, catalog, isDark)
  const refs = collectPreviewImageRefs(config, scheme, isDark, section)
  const missing: Array<{ src: string; path: string }> = []
  for (const src of refs) {
    const norm = normalizeAssetPath(src)
    if (!norm) {
      missing.push({ src, path: src })
      continue
    }
    if (!assetUrls[norm]) missing.push({ src, path: norm })
  }
  return missing
}

/** 键盘可视化预览：完全按 XimeGboard 内部主题/外观解析渲染（非示意键位）。 */
export function KeyboardPreview({ config, section, selectedKey, onSelect, isDark, isTablet, assetUrls }: PreviewProps) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const [boxWidth, setBoxWidth] = useState(0)
  const [bubbleAnchor, setBubbleAnchor] = useState<{ key: string; x: number; y: number; width: number; height: number } | null>(null)

  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? el.clientWidth
      if (w > 0) setBoxWidth(Math.round(w))
    })
    ro.observe(el)
    setBoxWidth(Math.round(el.getBoundingClientRect().width))
    return () => ro.disconnect()
  }, [])

  // 自定义字体：监听 fonts 配置与字体资源
  const kbFonts = isPlainObject(config?.keyboard?.fonts) ? config.keyboard.fonts : {}
  const [fontFams, setFontFams] = useState<{ key?: string; label?: string }>({})
  useEffect(() => {
    let cancelled = false
    const load = async () => {
      const result: { key?: string; label?: string } = {}
      for (const [field, cssName] of [
        ['key_font', 'xglk-key-font'],
        ['key_label_font', 'xglk-key-label-font'],
      ] as const) {
        const info = fontForPath(assetUrls, kbFonts[field])
        if (!info.url) continue
        try {
          const face = new FontFace(cssName, `url(${info.url})`)
          await face.load()
          if (cancelled) return
          document.fonts.add(face)
          if (field === 'key_font') result.key = `"${cssName}", system-ui, sans-serif`
          else result.label = `"${cssName}", system-ui, sans-serif`
        } catch {
          /* 字体文件无法加载时保持默认字体 */
        }
      }
      if (!cancelled) setFontFams(result)
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [assetUrls, kbFonts.key_font, kbFonts.key_label_font])

  const catalog = useMemo(() => resolveThemes(config), [config])
  const scheme = useMemo(() => resolveThemeForMode(config, catalog, isDark), [config, catalog, isDark])
  const palette = useMemo(() => resolvePalette(config, scheme, isDark), [config, scheme, isDark])
  const glass = useMemo(() => resolveGlass(config, isDark), [config, isDark])
  const metrics = useMemo(() => resolveSectionMetrics(config, section, isTablet), [config, section, isTablet])
  const type = getSection(config, section)?.type as string | undefined

  const logicalWidthDp = isTablet ? 600 : 393
  const usedWidth = boxWidth > 0 ? Math.min(boxWidth, isTablet ? 10000 : 720) : 680
  const unit = usedWidth / logicalWidthDp

  // 背景：主题 keyboardBackground 优先，否则纯色键盘背景
  const bgSpec = useMemo(() => {
    const fromCfg = resolveBackgroundRender(palette.keyboardBackground, isDark, palette.keyboardBgColor)
    if (fromCfg.kind === 'image' && fromCfg.srcPath) {
      const look = lookupAsset(assetUrls, fromCfg.srcPath)
      if (look.url) return { ...fromCfg, imageUrl: look.url }
      // 图片缺失：XimeGboard 回退 fallbackColor
      return { kind: 'solid' as const, color: palette.keyboardBgColor }
    }
    return fromCfg
  }, [palette, isDark, assetUrls])

  // 候选栏背景：candidateBarBackground 优先，否则 candidateBarBgColor（可为透明）
  const candBg = useMemo(() => {
    const fromCfg = resolveBackgroundRender(palette.candidateBarBackground, isDark, palette.candidateBarBgColor)
    if (fromCfg.kind === 'image' && fromCfg.srcPath) {
      const look = lookupAsset(assetUrls, fromCfg.srcPath)
      if (look.url) return { ...fromCfg, imageUrl: look.url }
      return { kind: 'solid' as const, color: palette.candidateBarBgColor }
    }
    return fromCfg
  }, [palette, isDark, assetUrls])

  const rootStyle: React.CSSProperties = {
    position: 'relative',
    width: '100%',
    maxWidth: isTablet ? '100%' : 720,
    margin: '0 auto',
    borderRadius: glass.active && glass.topCornerRadiusDp > 0 ? `${glass.topCornerRadiusDp * unit}px` : 12 * unit,
    overflow: 'hidden',
    background: rgba(palette.keyboardBgColor),
    color: rgba(palette.keyText),
  }
  if (glass.active && glass.blurRadiusDp > 0) {
    ;(rootStyle as any).backdropFilter = `blur(${Math.min(40, glass.blurRadiusDp)}px)`
  }

  const bgLayerOpacity = glass.active ? glass.backgroundOpacity : 1

  const compact = section === 'handwriting'
  const strokeMode = section === 'stroke' || type === 'stroke'

  // 布局数据解析
  const rows: PreviewRow[] = useMemo(() => normalizePreviewRows(config, section), [config, section])
  const layoutCfg = getSection(config, section)?.layout ?? {}
  const rowAlign: 'uniform' | 'stretch' = layoutCfg.row_align === 'stretch' ? 'stretch' : 'uniform'
  const columns: number = isNumberField(layoutCfg.columns) ? layoutCfg.columns : rows[0]?.keys.length ?? 10
  const isPanelColumns =
    section === 't9' ||
    ['number', 'number_tablet'].includes(section) ||
    Array.isArray(layoutCfg.left) ||
    Array.isArray(layoutCfg.right)
  const panel = useMemo(() => getPanelLayout(config, section), [config, section])

  const candidateTopDp = 46
  const keyAreaHeightDp = isTablet ? 270 : 260
  const bottomPadDp = 8
  const topBottomExtra = bottomPadDp * unit

  const fontFamily = fontFams.key
  const labelFontFamily = fontFams.label

  // 候选栏示例文字（只用于展示候选栏配色/背景）
  const isEnglish = /(^|_)en(_|$)/.test(section)
  const sampleCandidates = isEnglish
    ? ['the', 'this', 'that', 'there', 'they']
    : ['你好', '你', '呢', '尼', '泥']

  const candStyle: React.CSSProperties = {
    height: candidateTopDp * unit,
    display: 'flex',
    alignItems: 'center',
    gap: 14 * unit,
    paddingLeft: 16 * unit,
    paddingRight: 16 * unit,
    boxSizing: 'border-box',
    position: 'relative',
    borderBottom: `${Math.max(1, unit)}px solid ${rgba(palette.divider)}`,
    overflow: 'hidden',
  }
  if (candBg.kind === 'solid' && (candBg as any).color !== undefined) {
    candStyle.background = rgba((candBg as any).color)
  } else if (candBg.kind === 'gradient') {
    candStyle.background = (candBg as any).gradientCss
  } else if (candBg.kind === 'image' && (candBg as any).imageUrl) {
    const css = backgroundImageCss(candBg)
    candStyle.backgroundImage = `url(${(candBg as any).imageUrl})`
    candStyle.backgroundSize = css.backgroundSize
    candStyle.backgroundPosition = css.backgroundPosition
    candStyle.backgroundRepeat = css.backgroundRepeat
  }

  const icons = config?.candidate_bar_icons ?? {}
  const logo = lookupAsset(assetUrls, isDark ? icons.logo_dark ?? icons.logo : icons.logo)
  const toolbarIcons: Record<string, string> = { ...icons.toolbar_icons, ...(isDark ? icons.toolbar_icons_dark : {}) }
  const iconSize = 22 * unit
  const toolbarImage = (id: string, path: string) => {
    const asset = lookupAsset(assetUrls, path)
    if (!asset.url) return null
    return icons.toolbar_icon_tint ? <span key={id} aria-label={id} role="img" style={{
      width: iconSize, height: iconSize, flexShrink: 0, background: rgba(palette.candidateText),
      mask: `url(${asset.url}) center / contain no-repeat`,
    }} /> : <img key={id} src={asset.url} alt={id} style={{ width: iconSize, height: iconSize, objectFit: 'contain', flexShrink: 0 }} />
  }

  const dimText = rgba(palette.keyText)

  if (compact || type === 'handwriting') {
    return (
      <div ref={rootRef} style={{ width: '100%', position: 'relative' }} onPointerDown={(event) => {
        const target = (event.target as HTMLElement).closest<HTMLElement>('[data-key]')
        if (!target || !rootRef.current) return
        const root = rootRef.current.getBoundingClientRect()
        const rect = target.getBoundingClientRect()
        setBubbleAnchor({ key: target.dataset.key!, x: rect.left - root.left + rect.width / 2, y: rect.top - root.top, width: rect.width, height: rect.height })
      }} onPointerUp={() => setBubbleAnchor(null)} onPointerLeave={() => setBubbleAnchor(null)} onPointerCancel={() => setBubbleAnchor(null)}>
        <div style={{ ...rootStyle, minHeight: 92 * unit, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 4 * unit }}>
          <div style={{ fontSize: 13 * unit, color: rgba(palette.keyText), opacity: 0.85 }}>手写键盘无按键布局</div>
          <div style={{ fontSize: 11 * unit, color: rgba(palette.keyText), opacity: 0.55 }}>由手写识别引擎承载，仅支持 schemas 声明</div>
        </div>
      </div>
    )
  }

  // 行渲染
  const renderRows = (rowList: PreviewRow[], containerHeightDp: number, overrideColumns?: number) => {
    const cols = overrideColumns ?? columns
    const rowCount = Math.max(1, rowList.length)
    const rowHeightDp = containerHeightDp / rowCount
    const faceHeightDp = rowHeightDp - metrics.spacingY * 2
    return (
      <div style={{ height: containerHeightDp * unit, display: 'flex', flexDirection: 'column', width: '100%' }}>
        {rowList.map((row, ri) => {
          const fraction = rowWidthFraction(row, cols, rowAlign)
          return (
            <div key={ri} style={{ width: `${fraction * 100}%`, margin: fraction < 1 ? '0 auto' : undefined, height: rowHeightDp * unit, display: 'flex', boxSizing: 'border-box' }}>
              {row.keys.map((keyId, ki) => {
                const binding = getSection(config, section)?.keys?.[keyId]
                const w = defaultKeyWidth(keyId, binding)
                return (
                  <div key={`${keyId}-${ki}`} style={{ flex: `${w} 1 0`, minWidth: 0, height: '100%' }}>
                    <KeyFace
                      config={config}
                      section={section}
                      keyId={keyId}
                      binding={binding}
                      palette={palette}
                      scheme={scheme}
                      isDark={isDark}
                      metrics={metrics}
                      glass={glass}
                      assetUrls={assetUrls}
                      selected={selectedKey === keyId}
                      onSelect={onSelect}
                      fontFamily={fontFamily}
                      labelFontFamily={labelFontFamily}
                      unit={unit}
                      faceHeightDp={faceHeightDp}
                    />
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
    )
  }

  // 面板三列布局（t9 / number）
  const renderPanelColumns = () => {
    const left = panel.left.length ? panel.left : []
    const centerRowsRaw = panel.rows.length ? panel.rows : rows.map((r) => r.keys)
    const centerRows: PreviewRow[] = centerRowsRaw.map((r: any) => ({
      keys: Array.isArray(r) ? r.map((e: any) => (Array.isArray(e) ? e.join('') : String(e))) : [],
    }))
    const right = panel.right.length ? panel.right : []
    const rowCount = Math.max(1, centerRows.length)
    const rowHeightDp = keyAreaHeightDp / rowCount
    const faceHeightDp = rowHeightDp - metrics.spacingY * 2
    const leftWeight = section === 't9' ? 1 : 0.8
    const rightWeight = section === 't9' ? 1 : 0.8
    const centerWeight = 3.4

    const renderCell = (keyId: string, heightDp: number, extraKey?: string) => {
      const binding = getSection(config, section)?.keys?.[keyId]
      return (
        <div key={extraKey ?? keyId} style={{ height: heightDp * unit, width: '100%' }}>
          <KeyFace
            config={config}
            section={section}
            keyId={keyId}
            binding={binding}
            palette={palette}
            scheme={scheme}
            isDark={isDark}
            metrics={metrics}
            glass={glass}
            assetUrls={assetUrls}
            selected={selectedKey === keyId}
            onSelect={onSelect}
            fontFamily={fontFamily}
            labelFontFamily={labelFontFamily}
            unit={unit}
            faceHeightDp={faceHeightDp}
          />
        </div>
      )
    }

    const sideSymbols: string[] = Array.isArray(getSection(config, section)?.side_symbols)
      ? getSection(config, section)!.side_symbols.map(String)
      : ['，', '。', '？', '！', '%']
    const renderColumn = (items: any[], weight: number, side: 'left' | 'right') => {
      const count = Math.max(1, items.length)
      const cellH = keyAreaHeightDp / count
      return (
        <div style={{ flex: `${weight} 1 0`, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          {items.map((item, i) => {
            if (String(item) === 'candidates') {
              return (
                <div key={`${side}-candidates-${i}`} style={{ height: cellH * unit, padding: `${metrics.spacingY * unit}px ${metrics.spacingX * unit}px`, boxSizing: 'border-box' }}>
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      borderRadius: metrics.cornerRadius * unit,
                      background: rgba(palette.keyBg),
                      color: rgba(palette.keyText),
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'space-around',
                      fontSize: 12 * unit,
                      opacity: 0.92,
                    }}
                  >
                    {sideSymbols.slice(0, 4).map((sym) => (
                      <span key={sym}>{sym}</span>
                    ))}
                  </div>
                </div>
              )
            }
            if (Array.isArray(item)) {
              const subCount = Math.max(1, item.length)
              return (
                <div key={`${side}-col-${i}`} style={{ height: cellH * unit, display: 'flex', flexDirection: 'column' }}>
                  {item.map((sub: any, j: number) => (
                    <div key={`${side}-col-${i}-${j}`} style={{ flex: 1, minHeight: 0 }}>
                      {renderCell(String(sub), cellH / subCount, `${side}-${i}-${j}`)}
                    </div>
                  ))}
                </div>
              )
            }
            return <div key={`${side}-${i}`}>{renderCell(String(item), cellH, `${side}-${i}`)}</div>
          })}
        </div>
      )
    }

    return (
      <div style={{ display: 'flex', height: keyAreaHeightDp * unit, paddingLeft: metrics.isTablet ? 16 * unit : 0, paddingRight: metrics.isTablet ? 16 * unit : 0, boxSizing: 'border-box' }}>
        {left.length ? renderColumn(left, leftWeight, 'left') : null}
        <div style={{ flex: `${centerWeight} 1 0`, minWidth: 0 }}>
          {renderRows(centerRows, keyAreaHeightDp, Math.max(...centerRows.map((r) => r.keys.length), 3))}
        </div>
        {right.length ? renderColumn(right, rightWeight, 'right') : null}
      </div>
    )
  }

  // 笔画布局（代码内置布局，按 XimeGboard StrokeKeyboardLayout 近似还原）
  const renderStroke = () => {
    const sec = getSection(config, section) ?? {}
    const side: string[] = Array.isArray(sec.side_symbols) ? sec.side_symbols.map(String) : ['。', '？', '！', '~']
    const strokeRows: PreviewRow[] = [
      { keys: ['一', '丨', '丿'] },
      { keys: ['丶', '乛', '*'] },
      { keys: ['分词', '，', '英'] },
      { keys: ['符号', '123', 'space', '.'] },
    ]
    const rowCount = 4
    const rowHeightDp = keyAreaHeightDp / rowCount
    const faceHeightDp = rowHeightDp - metrics.spacingY * 2
    const sideCount = Math.max(4, Math.min(6, side.length))
    const sideCell = keyAreaHeightDp / sideCount
    return (
      <div style={{ display: 'flex', height: keyAreaHeightDp * unit }}>
        <div style={{ flex: '0.9 1 0', display: 'flex', flexDirection: 'column' }}>
          {side.slice(0, sideCount).map((s, i) => (
            <div key={`${s}-${i}`} style={{ height: sideCell * unit, padding: `${metrics.spacingY * unit}px ${metrics.spacingX * unit}px`, boxSizing: 'border-box' }}>
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  borderRadius: metrics.cornerRadius * unit,
                  background: rgba(palette.specialKeyBg),
                  color: rgba(palette.specialKeyText),
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 15 * unit,
                  opacity: 0.85,
                }}
              >
                {s}
              </div>
            </div>
          ))}
        </div>
        <div style={{ flex: '3.4 1 0', minWidth: 0 }}>
          {renderRows(strokeRows, keyAreaHeightDp, 4)}
        </div>
        <div style={{ flex: '0.8 1 0', display: 'flex', flexDirection: 'column' }}>
          {['delete', 'clear', 'enter'].map((id) => (
            <div key={id} style={{ flex: 1, minHeight: 0 }}>
              <KeyFace
                config={config}
                section={section}
                keyId={id}
                binding={getSection(config, section)?.keys?.[id]}
                palette={palette}
                scheme={scheme}
                isDark={isDark}
                metrics={metrics}
                glass={glass}
                assetUrls={assetUrls}
                selected={selectedKey === id}
                onSelect={onSelect}
                fontFamily={fontFamily}
                labelFontFamily={labelFontFamily}
                unit={unit}
                faceHeightDp={faceHeightDp}
              />
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div ref={rootRef} style={{ width: '100%', position: 'relative' }} onPointerDown={(event) => {
        const target = (event.target as HTMLElement).closest<HTMLElement>('[data-key]')
        if (!target || !rootRef.current) return
        const root = rootRef.current.getBoundingClientRect()
        const rect = target.getBoundingClientRect()
        setBubbleAnchor({ key: target.dataset.key!, x: rect.left - root.left + rect.width / 2, y: rect.top - root.top, width: rect.width, height: rect.height })
      }} onPointerUp={() => setBubbleAnchor(null)} onPointerLeave={() => setBubbleAnchor(null)} onPointerCancel={() => setBubbleAnchor(null)}>
      <div style={{ ...rootStyle, borderRadius: glass.active && glass.topCornerRadiusDp > 0 ? `${glass.topCornerRadiusDp * unit}px` : 12 * unit }}>
        {/* 背景层（可独立控制玻璃不透明度） */}
        <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
          <div
            style={{
              position: 'absolute',
              inset: 0,
              opacity: bgLayerOpacity,
              background: bgSpec.kind === 'solid' ? rgba((bgSpec as any).color) : bgSpec.kind === 'gradient' ? (bgSpec as any).gradientCss : bgSpec.kind === 'image' && (bgSpec as any).imageUrl ? undefined : rgba(palette.keyboardBgColor),
              ...(bgSpec.kind === 'image' && (bgSpec as any).imageUrl
                ? {
                    backgroundImage: `url(${(bgSpec as any).imageUrl})`,
                    backgroundSize: backgroundImageCss(bgSpec).backgroundSize,
                    backgroundPosition: backgroundImageCss(bgSpec).backgroundPosition,
                    backgroundRepeat: backgroundImageCss(bgSpec).backgroundRepeat,
                    filter: (bgSpec as any).blurRadius > 0 ? `blur(${Math.min(40, (bgSpec as any).blurRadius / 2.75)}px)` : undefined,
                  }
                : {}),
            }}
          />
          {bgSpec.kind === 'image' && typeof (bgSpec as any).overlayAlpha === 'number' && (bgSpec as any).overlayAlpha > 0 ? (
            <div style={{ position: 'absolute', inset: 0, background: `rgba(0,0,0,${(bgSpec as any).overlayAlpha})`, opacity: bgLayerOpacity }} />
          ) : null}
        </div>

        {/* 候选栏（展示候选栏配色与候选栏背景配置） */}
        <div style={candStyle}>
          {logo.url && <img src={logo.url} alt="候选栏标志" style={{
            height: iconSize, maxWidth: iconSize * 2.5, objectFit: 'contain', flexShrink: 0,
            borderRadius: icons.logo_background ? '50%' : undefined,
            background: icons.logo_background ? rgba(palette.specialKeyBg) : undefined,
          }} />}
          {Object.entries(toolbarIcons).filter(([id]) => id !== 'hide_keyboard').map(([id, path]) => toolbarImage(id, path))}
          {sampleCandidates.map((t, i) => (
            <span
              key={t}
              style={{
                fontSize: (i === 0 ? 17 : 16) * unit,
                color: i === 0 ? rgba(palette.candidateSelectedText) : rgba(palette.candidateText),
                fontWeight: i === 0 ? 500 : 400,
                lineHeight: 1,
                whiteSpace: 'nowrap',
                ...(i === 0
                  ? {
                      background: rgba(palette.candidateSelectedBg),
                      borderRadius: 12 * unit,
                      padding: `${3 * unit}px ${8 * unit}px`,
                    }
                  : {}),
              }}
            >
              {t}
            </span>
          ))}
          {toolbarIcons.hide_keyboard && toolbarImage('hide_keyboard', toolbarIcons.hide_keyboard)}
        </div>

        {/* 键区 */}
        <div style={{ position: 'relative', paddingBottom: topBottomExtra, paddingLeft: metrics.isTablet && !isPanelColumns && !strokeMode ? 16 * unit : 0, paddingRight: metrics.isTablet && !isPanelColumns && !strokeMode ? 16 * unit : 0 }}>
          {strokeMode ? (
            renderStroke()
          ) : isPanelColumns ? (
            renderPanelColumns()
          ) : (
            renderRows(rows, keyAreaHeightDp, columns)
          )}
        </div>
      </div>
      <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 8, fontSize: 11, color: '#94a3b8' }}>
        <span>主题：{scheme.name}（{isDark ? '深色' : '浅色'}）</span>
        <span>按键圆角 {metrics.cornerRadius}dp</span>
        <span>间距 {metrics.spacingX}/{metrics.spacingY}dp</span>
        <span>{metrics.isTablet ? '平板档' : '手机档'}</span>
        {palette.keyboardBackground ? <span>键盘背景：{palette.keyboardBackground.type ?? 'solid'}</span> : null}
        {glass.active ? <span>玻璃：底板 {Math.round(glass.backgroundOpacity * 100)}% / 键帽 {Math.round(glass.keyOpacity * 100)}%</span> : null}
      </div>
      {bubbleAnchor && (() => {
        const binding = getSection(config, section)?.keys?.[bubbleAnchor.key]
        const label = keyDisplayLabel(config, section, bubbleAnchor.key)
        const press = resolvePressBubble(config, binding, label, isDark)
        if (!press.visible) return null
        const width = Math.min(press.width * unit, usedWidth - 8 * unit)
        const height = press.height * unit
        const tail = bubbleAnchor.height * press.tailRatio
        const left = Math.max(4 * unit, Math.min(bubbleAnchor.x - width / 2, usedWidth - width - 4 * unit))
        return <div aria-label="按压气泡预览" style={{
          position: 'absolute', zIndex: 40, top: bubbleAnchor.y - height - press.gap * unit, left,
          width, height: height + tail, boxSizing: 'border-box', paddingBottom: tail,
          borderRadius: press.circular ? '50%' : `${press.cornerRadius * unit}px`,
          background: press.background === null ? rgba(palette.keyBg) : rgba(press.background),
          color: press.textColor === null ? rgba(palette.keyText) : rgba(press.textColor),
          fontFamily: labelFontFamily, fontSize: press.textSize * unit, fontWeight: press.bold ? 700 : 400,
          display: 'grid', placeItems: 'center', boxShadow: press.shadow ? `0 ${press.shadow * unit / 2}px ${press.shadow * unit}px #0006` : undefined,
          pointerEvents: 'none', overflow: 'hidden',
        }}>{press.text}</div>
      })()}
      <span style={{ display: 'none' }}>{dimText}</span>
    </div>
  )
}
