import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, Card, Chip, Label, Switch } from '@heroui/react'
import {
  type BackgroundConfig,
  type ConfigOp,
  BUILTIN_THEME_MAP,
  BUILTIN_SOUNDS,
  BUBBLE_RANGES,
  BUBBLE_SHAPES,
  resolvePressBubble,
  buildXly,
  getAt,
  isPlainObject,
  listSoundOverrides,
  normalizeAssetPath,
  parsePointer,
  pointerToTokens,
  resolveThemes,
  SOUND_MAX_BYTES,
  type ThemeScheme,
} from '../core'
import { buildPointer } from '../core/pointer'
import { guessMime, isAudioAsset, isImageAsset, type AssetEntry, type AssetMap } from '../lib/assets'
import { ColorInput, CommitInput, SelectField } from './common'
import {
  COLOR_FIELDS,
  FONT_FIELDS,
  KEY_GLOBAL_FIELDS,
  METADATA_FIELDS,
  SHADOW_FIELDS,
  type FieldDef,
} from '../lib/fields'

interface Props {
  config: any
  dispatch: (ops: ConfigOp[]) => void
  assets: AssetMap
  assetUrls: Record<string, string>
  onAddAssetFiles: (files: File[]) => Promise<void>
  onPickAssetFile: (file: File, desiredPath?: string) => Promise<string | null>
  onRemoveAsset: (path: string) => void
  toast: (msg: string) => void
}

function toTokens(path: string): string[] {
  if (path.startsWith('/')) return parsePointer(path)
  if (path.includes('/')) return path.split('/').filter(Boolean)
  return pointerToTokens(path)
}

function PanelCard({
  title,
  desc,
  children,
  extra,
}: {
  title: string
  desc?: React.ReactNode
  children: React.ReactNode
  extra?: React.ReactNode
}) {
  return (
    <Card className="glass-card rounded-2xl">
      <Card.Header className="px-4 pt-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <Card.Title className="text-sm font-semibold text-slate-100">{title}</Card.Title>
            {desc ? <Card.Description className="mt-0.5 text-[11px] text-slate-500">{desc}</Card.Description> : null}
          </div>
          {extra}
        </div>
      </Card.Header>
      <Card.Content className="px-4 pb-4">{children}</Card.Content>
    </Card>
  )
}

function today(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function cssArgb(color: number): string {
  return `rgba(${color >>> 16 & 255}, ${color >>> 8 & 255}, ${color & 255}, ${(color >>> 24) / 255})`
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 / 1024).toFixed(2)} MB`
}

/** 单张背景配置编辑器（solid / gradient / image）。 */
function BackgroundEditor({
  config,
  dispatch,
  basePath,
  title,
  desc,
  assetUrls,
  onPickAssetFile,
  toast,
}: {
  config: any
  dispatch: (ops: ConfigOp[]) => void
  basePath: string
  title: string
  desc?: string
  assetUrls: Record<string, string>
  onPickAssetFile: (file: File, desiredPath?: string) => Promise<string | null>
  toast: (msg: string) => void
}) {
  const tokens = toTokens(basePath)
  const raw = getAt(config, tokens)
  const bg: BackgroundConfig | undefined = isPlainObject(raw) ? raw : undefined
  const setBg = (next: Record<string, any>) => dispatch([{ op: 'set', path: buildPointer(tokens), value: next }])
  const patch = (fields: Record<string, any>) => {
    const next: Record<string, any> = { ...(bg ?? {}), ...fields }
    for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k]
    setBg(next)
  }
  const type = bg?.type ?? 'none'
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [pickingFor, setPickingFor] = useState<string | null>(null)

  const changeType = (t: string) => {
    if (t === 'none') {
      dispatch([{ op: 'remove', path: buildPointer(tokens) }])
      return
    }
    if (!bg) {
      if (t === 'solid') setBg({ type: 'solid', color: 0xfff3edf7 })
      else if (t === 'gradient') setBg({ type: 'gradient', colors: [0x8f73e2, 0xe8def8], angle: 90 })
      else setBg({ type: 'image', src: 'themes/background.png', fit: 'cover', overlay_alpha: 0.2, offset_x: 0.5, offset_y: 0.5 })
    } else {
      const next = { ...bg, type: t }
      if (t === 'solid' && next.color === undefined) next.color = 0xfff3edf7
      if (t === 'gradient' && !Array.isArray(next.colors)) {
        next.colors = [0x8f73e2, 0xe8def8]
        if (next.angle === undefined) next.angle = 90
      }
      if (t === 'image' && !next.src) {
        next.src = 'themes/background.png'
        if (!next.fit) next.fit = 'cover'
        if (next.offset_x === undefined) next.offset_x = 0.5
        if (next.offset_y === undefined) next.offset_y = 0.5
      }
      setBg(next)
    }
  }

  const pickFile = (targetField: 'src' | 'src_dark') => {
    setPickingFor(targetField)
    fileRef.current?.click()
  }

  const renderColorList = (field: 'colors' | 'colors_dark') => {
    const list: number[] = Array.isArray(bg?.[field]) ? (bg![field] as number[]) : []
    return (
      <div>
        <div className="mb-1 flex items-center justify-between">
          <span className="text-[11px] text-slate-400">{field === 'colors' ? '亮色渐变断点 colors' : '暗色渐变断点 colors_dark（可选）'}</span>
          <button
            type="button"
            className="rounded border border-white/10 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-white/10"
            onClick={() => patch({ [field]: [...list, list[list.length - 1] ?? 0x8f73e2] })}
          >
            ＋ 断点
          </button>
        </div>
        <div className="space-y-1">
          {list.map((c, i) => (
            <div key={i} className="flex items-center gap-1">
              <ColorInput
                value={c}
                ariaLabel={`${field} ${i}`}
                allowEmpty={false}
                onCommit={(v) => {
                  if (v === undefined) return
                  const next = [...list]
                  next[i] = v
                  patch({ [field]: next })
                }}
              />
              <button
                type="button"
                title="移除断点"
                className="h-7 w-6 shrink-0 rounded border border-rose-400/20 text-xs text-rose-300 hover:bg-rose-500/15"
                onClick={() => {
                  const next = list.filter((_, idx) => idx !== i)
                  patch({ [field]: next.length ? next : undefined })
                }}
              >
                ✕
              </button>
            </div>
          ))}
          {list.length === 0 ? <div className="text-[11px] text-slate-500">暂无断点</div> : null}
        </div>
      </div>
    )
  }

  const pathStatus = (field: 'src' | 'src_dark') => {
    const val = bg?.[field]
    if (typeof val !== 'string' || !val.trim()) return null
    const norm = normalizeAssetPath(val)
    const has = norm ? !!assetUrls[norm] : false
    if (has) {
      const url = assetUrls[norm!]
      return (
        <div className="mt-1 flex items-center gap-2">
          <img src={url} alt={val} className="h-10 w-16 rounded border border-white/10 object-cover" />
          <span className="text-[10px] text-emerald-300">已载入资源（预览与 .xly 导出可用）</span>
        </div>
      )
    }
    return <div className="mt-1 text-[10px] text-amber-300">尚未载入该图片：预览将回退纯色；可点「选择本地图片」加载或导入 .xly 自动带入</div>
  }

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div>
          <div className="text-xs font-medium text-slate-200">{title}</div>
          {desc ? <div className="text-[10px] text-slate-500">{desc}</div> : null}
        </div>
        {bg ? (
          <button
            type="button"
            className="rounded-md px-2 py-1 text-[11px] text-rose-300 hover:bg-rose-500/10"
            onClick={() => dispatch([{ op: 'remove', path: buildPointer(tokens) }])}
          >
            移除
          </button>
        ) : null}
      </div>
      <div className="mb-2 w-48">
        <SelectField
          label="背景类型"
          value={type}
          options={[
            { id: 'none', label: '未配置（继承主题底色）' },
            { id: 'solid', label: 'solid · 纯色' },
            { id: 'gradient', label: 'gradient · 渐变' },
            { id: 'image', label: 'image · 图片' },
          ]}
          onChange={changeType}
          ariaLabel={`${title} 类型`}
        />
      </div>
      {bg && type === 'solid' ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div>
            <div className="mb-1 text-[11px] text-slate-400">亮色 color</div>
            <ColorInput value={bg.color} allowEmpty={false} ariaLabel="solid color" onCommit={(v) => v !== undefined && patch({ color: v })} />
          </div>
          <div>
            <div className="mb-1 text-[11px] text-slate-400">暗色 color_dark（可选）</div>
            <ColorInput value={bg.color_dark} ariaLabel="solid color_dark" onCommit={(v) => patch({ color_dark: v ?? undefined })} />
          </div>
        </div>
      ) : null}
      {bg && type === 'gradient' ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {renderColorList('colors')}
          {renderColorList('colors_dark')}
          <div>
            <div className="mb-1 text-[11px] text-slate-400">角度 angle（角度制）</div>
            <CommitInput
              value={bg.angle ?? ''}
              placeholder="90"
              onCommit={(v) => {
                const t = v.trim()
                if (t === '') patch({ angle: undefined })
                else {
                  const n = Number(t)
                  if (!Number.isFinite(n)) return false
                  patch({ angle: n })
                }
                return true
              }}
            />
          </div>
        </div>
      ) : null}
      {bg && type === 'image' ? (
        <div className="space-y-2.5">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f || !pickingFor) return
              const desired = typeof bg[pickingFor] === 'string' && String(bg[pickingFor]).trim() ? String(bg[pickingFor]) : `themes/${f.name}`
              const stored = await onPickAssetFile(f, desired)
              if (stored) {
                patch({ [pickingFor]: stored })
                toast(`已载入图片资源：${stored}`)
              } else {
                toast('该图片路径不合法（需位于 themes/ 下）')
              }
            }}
          />
          {(['src', 'src_dark'] as const).map((field) => (
            <div key={field}>
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[11px] text-slate-400">{field === 'src' ? '图片路径 src（相对 rime/ 或 themes/…）' : '暗色图片 src_dark（可选，缺省沿用 src）'}</span>
                <div className="flex gap-1">
                  {bg[field] ? (
                    <button
                      type="button"
                      className="rounded border border-white/10 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-white/10"
                      onClick={() => patch({ [field]: undefined })}
                    >
                      清空
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="rounded border border-indigo-400/40 bg-indigo-500/15 px-1.5 py-0.5 text-[10px] text-indigo-200 hover:bg-indigo-500/25"
                    onClick={() => pickFile(field)}
                  >
                    选择本地图片…
                  </button>
                </div>
              </div>
              <CommitInput
                value={bg[field] ?? ''}
                placeholder="themes/background.png"
                inputClassName="font-mono text-xs"
                onCommit={(v) => {
                  patch({ [field]: v.trim() || undefined })
                  return true
                }}
              />
              {pathStatus(field)}
            </div>
          ))}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <div>
              <div className="mb-1 text-[11px] text-slate-400">填充方式 fit</div>
              <SelectField
                value={String(bg.fit ?? 'cover')}
                options={[
                  { id: 'cover', label: 'cover' },
                  { id: 'contain', label: 'contain' },
                  { id: 'fill', label: 'fill' },
                  { id: 'fit_width', label: 'fit_width' },
                  { id: 'fit_height', label: 'fit_height' },
                  { id: 'none', label: 'none' },
                ]}
                onChange={(v) => patch({ fit: v })}
                ariaLabel="背景 fit"
              />
            </div>
            {(['overlay_alpha', 'overlay_alpha_dark', 'offset_x', 'offset_y', 'mask_blur_radius'] as const).map((f) => (
              <div key={f}>
                <div className="mb-1 text-[11px] text-slate-400">{f}</div>
                <CommitInput
                  value={bg[f] ?? ''}
                  placeholder={f.startsWith('offset') ? '0..1，默认 0.5' : f === 'mask_blur_radius' ? '默认 0（像素）' : '0..1'}
                  onCommit={(v) => {
                    const t = v.trim()
                    if (t === '') {
                      patch({ [f]: undefined })
                      return true
                    }
                    const n = Number(t)
                    if (!Number.isFinite(n)) return false
                    if (f === 'mask_blur_radius' ? !Number.isInteger(n) || n < 0 : n < 0 || n > 1) return false
                    patch({ [f]: n })
                    return true
                  }}
                />
              </div>
            ))}
          </div>
          <div className="text-[10px] leading-relaxed text-slate-500">
            overlay_alpha 为黑色遮罩压暗强度（0..1，暗色可用 overlay_alpha_dark 覆盖）；offset_x/offset_y 为 0..1 平移（0.5 居中）；
            mask_blur_radius 为底图高斯模糊半径（像素，0 不模糊）。
          </div>
        </div>
      ) : null}
    </div>
  )
}

/** 路径型图片字段（键帽背景图）：文本路径 + 本地图片加载 + 资源状态。 */
function ImagePathField({
  label,
  value,
  onCommit,
  assetUrls,
  onPickAssetFile,
  toast,
}: {
  label: string
  value: any
  onCommit: (v: string | undefined) => void
  assetUrls: Record<string, string>
  onPickAssetFile: (file: File, desiredPath?: string) => Promise<string | null>
  toast: (msg: string) => void
}) {
  const fileRef = useRef<HTMLInputElement | null>(null)
  const str = typeof value === 'string' ? value : ''
  const norm = str ? normalizeAssetPath(str) : null
  const loaded = norm ? !!assetUrls[norm] : false
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-[11px] text-slate-400">{label}</span>
        <div className="flex items-center gap-1">
          {str ? (
            <button
              type="button"
              className="rounded border border-white/10 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-white/10"
              onClick={() => onCommit(undefined)}
            >
              清空
            </button>
          ) : null}
          <button
            type="button"
            className="rounded border border-indigo-400/40 bg-indigo-500/15 px-1.5 py-0.5 text-[10px] text-indigo-200 hover:bg-indigo-500/25"
            onClick={() => fileRef.current?.click()}
          >
            选择本地图片…
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              const desired = str.trim() || `themes/${f.name}`
              const stored = await onPickAssetFile(f, desired)
              if (stored) {
                onCommit(stored)
                toast(`已载入图片资源：${stored}`)
              } else {
                toast('图片路径不合法（需位于 themes/ 下）')
              }
            }}
          />
        </div>
      </div>
      <CommitInput
        value={str}
        placeholder="themes/keycap.9.png"
        inputClassName="font-mono text-xs"
        onCommit={(v) => {
          onCommit(v.trim() || undefined)
          return true
        }}
      />
      {str ? (
        loaded ? (
          <div className="mt-1 flex items-center gap-2">
            <img src={assetUrls[norm!]} alt={str} className="h-8 w-8 rounded border border-white/10 bg-black/20 object-contain" />
            <span className="text-[10px] text-emerald-300">已载入（.9.png 支持九宫格拉伸）</span>
          </div>
        ) : (
          <div className="mt-1 text-[10px] text-amber-300">尚未载入图片资源：预览回退纯色键帽</div>
        )
      ) : null}
    </div>
  )
}

export function AppearancePanel({ config, dispatch, assets, assetUrls, onAddAssetFiles, onPickAssetFile, onRemoveAsset, toast }: Props) {
  const getVal = (path: string) => getAt(config, toTokens(path))
  const [toolbarId, setToolbarId] = useState('emoji')
  const [bubbleKey, setBubbleKey] = useState('q')
  const [bubbleDark, setBubbleDark] = useState(false)
  const bubble = resolvePressBubble(config, config?.keyboard?.qwerty?.keys?.[bubbleKey], config?.keyboard?.qwerty?.keys?.[bubbleKey]?.press_bubble_text ?? config?.keyboard?.qwerty?.keys?.[bubbleKey]?.tap?.label ?? bubbleKey, bubbleDark)
  const setField = (path: string, value: unknown) => dispatch([
    value === undefined ? { op: 'remove', path } : { op: 'set', path, value },
  ])
  const commitRaw = (path: string, text: string, type: FieldDef['type']): boolean => {
    const tokens = toTokens(path)
    const pointer = buildPointer(tokens)
    const t = text.trim()
    if (t === '') {
      dispatch([{ op: 'remove', path: pointer }])
      return true
    }
    if (type === 'number') {
      const n = Number(t)
      if (!/^-?\d+(\.\d+)?$/.test(t) || !Number.isFinite(n)) return false
      dispatch([{ op: 'set', path: pointer, value: n }])
      return true
    }
    if (type === 'select') {
      dispatch([{ op: 'set', path: pointer, value: /^\d+$/.test(t) ? Number(t) : t }])
      return true
    }
    dispatch([{ op: 'set', path: pointer, value: text }])
    return true
  }

  const renderField = (f: FieldDef, basePath: string) => {
    const fullPath = `${basePath}/${f.key}`
    const raw = getVal(fullPath)
    const shown = raw === undefined || raw === null ? '' : String(raw)
    if (f.type === 'color') {
      return (
        <div key={fullPath}>
          <div className="mb-1 text-[11px] text-slate-400">{f.label}</div>
          <ColorInput
            value={raw}
            ariaLabel={f.label}
            onCommit={(v) => {
              const pointer = buildPointer(toTokens(fullPath))
              if (v === undefined) dispatch([{ op: 'remove', path: pointer }])
              else dispatch([{ op: 'set', path: pointer, value: v }])
            }}
          />
        </div>
      )
    }
    if (f.type === 'boolean') {
      return (
        <div key={fullPath} className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
          <span className="text-xs text-slate-300">{f.label}</span>
          <Switch
            {...({
              isSelected: raw !== false,
              onChange: (checked: boolean) => {
                dispatch([{ op: 'set', path: buildPointer(toTokens(fullPath)), value: checked }])
              },
            } as any)}
          >
            <Switch.Control>
              <Switch.Thumb />
            </Switch.Control>
          </Switch>
        </div>
      )
    }
    if (f.type === 'select') {
      return (
        <div key={fullPath}>
          <SelectField
            label={f.label}
            value={shown}
            options={(f.options ?? []).map((o) => ({ id: o, label: o }))}
            onChange={(v) => commitRaw(fullPath, v, 'select')}
          />
          {f.help ? <div className="mt-1 text-[10px] text-slate-500">{f.help}</div> : null}
        </div>
      )
    }
    return (
      <div key={fullPath}>
        <div className="mb-1 text-[11px] text-slate-400">{f.label}</div>
        <CommitInput value={shown} placeholder={f.placeholder} onCommit={(v) => commitRaw(fullPath, v, f.type)} />
        {f.help ? <div className="mt-1 text-[10px] text-slate-500">{f.help}</div> : null}
      </div>
    )
  }

  // ── 主题列表 / 配色方案编辑 ──
  const catalog = useMemo(() => resolveThemes(config), [config])
  const declaredSchemes = isPlainObject(config?.color_schemes) ? (config.color_schemes as Record<string, any>) : {}
  const overrideIds = Object.keys(declaredSchemes)
  const themeChoices = catalog.themes.map((t) => ({
    id: t.id,
    label: `${t.name}（${t.id}）${overrideIds.includes(t.id) ? ' · 已覆盖/自定义' : ''}${t.isDynamic ? ' · 动态' : ''}`,
  }))
  const cs = config?.style?.color_scheme
  const scalarCs = typeof cs === 'string' ? cs : ''
  const lightVal = scalarCs || (isPlainObject(cs) ? String(cs.light ?? '') : '')
  const darkVal = scalarCs || (isPlainObject(cs) ? String(cs.dark ?? '') : '')
  const setScheme = (which: 'light' | 'dark', value: string) => {
    if (!value) return
    if (scalarCs) {
      const next = which === 'light' ? { light: value, dark: scalarCs } : { light: scalarCs, dark: value }
      dispatch([{ op: 'set', path: '/style/color_scheme', value: next }])
    } else {
      dispatch([{ op: 'set', path: `/style/color_scheme/${which}`, value }])
    }
  }

  const [schemeEditId, setSchemeEditId] = useState<string>(() => {
    return lightVal || darkVal || overrideIds[0] || 'gboard_black'
  })
  const [newSchemeId, setNewSchemeId] = useState('')
  const [showNewScheme, setShowNewScheme] = useState(false)
  useEffect(() => {
    if (overrideIds.length && !catalog.map[schemeEditId]) setSchemeEditId(overrideIds[0])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overrideIds.length])

  const editScheme: ThemeScheme | undefined = catalog.map[schemeEditId]
  const editEntry = declaredSchemes[schemeEditId]
  const hasEntry = isPlainObject(editEntry)
  const isBuiltin = !!BUILTIN_THEME_MAP[schemeEditId]
  const schemeBase = `/color_schemes/${schemeEditId}`

  const createOverrideEntry = () => {
    if (!editScheme) return
    // 预填内置主题的当前色值：XimeGboard 对覆盖条目未写的颜色字段会回退全局 keyboard.colors
    // （而非内置主题原值），预填可避免仅想改背景/主色时把键帽配色意外还原为全局默认。
    const sc = editScheme
    const entry: Record<string, any> = {
      name: sc.name,
      primary_color: sc.accentLight,
      primary_color_dark: sc.accentDark,
      key_bg_color: sc.keyBgLight,
      key_bg_color_dark: sc.keyBgDark,
      special_key_bg_color: sc.specialKeyLight,
      special_key_bg_color_dark: sc.specialKeyDark,
      key_text_color: sc.keyTextColorLight,
      key_text_color_dark: sc.keyTextColorDark,
      candidate_text_color: sc.candidateTextColorLight,
      candidate_text_color_dark: sc.candidateTextColorDark,
      candidate_selected_text_color: sc.candidateSelectedTextColorLight,
      candidate_selected_text_color_dark: sc.candidateSelectedTextColorDark,
      keyboard_bg_color: sc.keyboardBgLight,
    }
    if (sc.candidateBarBgLight) entry.candidate_bar_bg_color = sc.candidateBarBgLight
    if (sc.candidateBarBgDark) entry.candidate_bar_bg_color_dark = sc.candidateBarBgDark
    if (sc.candidateSelectedBgColorLight !== undefined) entry.candidate_selected_bg_color = sc.candidateSelectedBgColorLight
    if (sc.candidateSelectedBgColorDark !== undefined) entry.candidate_selected_bg_color_dark = sc.candidateSelectedBgColorDark
    if (sc.keyboardBackground) entry.keyboard_background = sc.keyboardBackground
    if (sc.keyBackground) entry.key_background = sc.keyBackground
    if (sc.candidateBarBackground) entry.candidate_bar_background = sc.candidateBarBackground
    dispatch([
      {
        op: 'set',
        path: `${schemeBase}`,
        value: entry,
      },
    ])
    toast(`已创建 color_schemes.${schemeEditId} 覆盖条目（预填当前配色），修改下方字段即可覆盖内置配色`)
  }

  const createNewScheme = () => {
    const id = newSchemeId.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_')
    if (!id) {
      toast('请输入配色 id（字母/数字/下划线）')
      return
    }
    if (BUILTIN_THEME_MAP[id]) {
      toast(`「${id}」是内置主题 id，请直接覆盖它或换一个自定义 id`)
      return
    }
    if (declaredSchemes[id]) {
      toast(`配色 ${id} 已存在`)
      return
    }
    dispatch([
      {
        op: 'set',
        path: `/color_schemes/${id}`,
        value: {
          name: id,
          primary_color: 0xff6750a4,
          keyboard_bg_color: 0xfff3edf7,
          key_bg_color: 0xffffffff,
          key_bg_color_dark: 0x33313a,
          key_text_color: 0x1c1b1f,
          key_text_color_dark: 0xe6e1e5,
          candidate_bar_bg_color: 0x00ffffff,
        },
      },
    ])
    setSchemeEditId(id)
    setNewSchemeId('')
    setShowNewScheme(false)
    toast(`已创建自定义配色：${id}`)
  }

  const schemeColorField = (field: string, label: string, allowEmpty = true) => {
    const path = `${schemeBase}/${field}`
    return (
      <div key={field}>
        <div className="mb-1 text-[11px] text-slate-400">{label}</div>
        <ColorInput
          value={getVal(path)}
          ariaLabel={label}
          allowEmpty={allowEmpty}
          onCommit={(v) => {
            if (v === undefined) dispatch([{ op: 'remove', path: buildPointer(toTokens(path)) }])
            else dispatch([{ op: 'set', path: buildPointer(toTokens(path)), value: v }])
          }}
        />
      </div>
    )
  }

  const scopedWarning = catalog.scoped

  // ── 按键音效 ──
  const soundOverrides = useMemo(() => listSoundOverrides(config), [config])
  const soundAssetPaths = Object.keys(assets).filter((p) => p.startsWith('sounds/'))
  const soundOptions = [
    { id: '__default', label: '使用内置默认（按按键 id）' },
    { id: 'standard', label: 'standard · 标准按键音' },
    { id: 'delete', label: 'delete · 退格音' },
    { id: 'space', label: 'space · 空格音' },
    { id: 'enter', label: 'enter · 回车音' },
    { id: 'none', label: 'none · 静音' },
    ...soundAssetPaths.map((p) => ({ id: p, label: `${p} · 自定义` })),
    ...soundOverrides
      .map((s) => s.sound)
      .filter((s, i, arr) => !(BUILTIN_SOUNDS as readonly string[]).includes(s) && s.toLowerCase() !== 'none' && !soundAssetPaths.includes(s) && arr.indexOf(s) === i)
      .map((s) => ({ id: s, label: `${s} · 自定义（未载入资源）` })),
  ]

  const [soundSection, setSoundSection] = useState('qwerty')
  const [soundKey, setSoundKey] = useState('q')
  const [soundValue, setSoundValue] = useState('')
  const setKeySound = (section: string, key: string, ref: string | undefined) => {
    if (ref === '__default' || ref === undefined || ref === '') {
      dispatch([{ op: 'remove', path: `/keyboard/${section}/keys/${key}/sound` }])
    } else {
      dispatch([{ op: 'set', path: `/keyboard/${section}/keys/${key}/sound`, value: ref }])
    }
  }

  // ── 资源文件 ──
  const assetList = Object.values(assets).sort((a, b) => a.path.localeCompare(b.path))
  const assetInputRef = useRef<HTMLInputElement | null>(null)

  // ── 按键外观（keyboard.key 全局与键帽图片） ──
  const assetSoundTotal = assetList.filter((a) => a.path.startsWith('sounds/')).reduce((s, a) => s + a.bytes.byteLength, 0)

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <PanelCard title="按压气泡 keyboard.bubble" desc="颜色和尺寸留空时，继承 APP 的默认 Gboard 外观。">
        <div className="mb-3">
          <SelectField label="预览键位" value={bubbleKey} options={['q','a','z','space','comma','period'].map(id => ({ id, label: id }))} onChange={setBubbleKey} />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SelectField label="内置数字／标点划动方向" value={config?.keyboard?.symbol_swipe_direction ?? 'layout'}
            options={[{ id: 'layout', label: '沿用键位默认' }, { id: 'up', label: '上滑' }, { id: 'down', label: '下滑' }, { id: 'disabled', label: '关闭' }]}
            onChange={(v) => setField('/keyboard/symbol_swipe_direction', v)} />
          <SelectField label="形状" value={config?.keyboard?.bubble?.shape ?? 'auto'}
            options={BUBBLE_SHAPES.map((id, i) => ({ id, label: ['自动（默认）', '圆形', '独立圆角矩形', '连体圆角矩形', '关闭'][i] }))}
            onChange={(v) => setField('/keyboard/bubble/shape', v)} />
          <SelectField label="字重" value={String(config?.keyboard?.bubble?.bold ?? true)}
            options={[{ id: 'true', label: '加粗' }, { id: 'false', label: '常规' }]}
            onChange={(v) => setField('/keyboard/bubble/bold', v === 'true')} />
          {Object.entries(BUBBLE_RANGES).map(([key, [min, max]], i) => (
            <div key={key}>
              <div className="mb-1 text-[11px] text-slate-400">{['宽度 / 圆形直径', '高度', '圆角', '键面间距', '尾部 / 键高', '阴影', '文字字号'][i]} · {min}–{max}</div>
              <CommitInput value={config?.keyboard?.bubble?.[key] ?? ''} placeholder="继承默认"
                onCommit={(v) => {
                  const n = Number(v)
                  if (v.trim() && (!Number.isFinite(n) || n < min || n > max)) return false
                  setField(`/keyboard/bubble/${key}`, v.trim() ? n : undefined)
                  return true
                }} />
            </div>
          ))}
          {['background', 'background_dark', 'text_color', 'text_color_dark'].map((key, i) =>
            renderField({ key, label: ['背景（浅色）', '背景（深色）', '文字（浅色）', '文字（深色）'][i], type: 'color' }, '/keyboard/bubble'))}
        </div>
        <div className="mt-3 flex items-center gap-3">
          <Button size="sm" variant="secondary" onPress={() => setBubbleDark(!bubbleDark)}>
            {bubbleDark ? '深色示例' : '浅色示例'}
          </Button>
          {bubble.visible && <div aria-label="按压气泡示例" style={{
            width: bubble.width, height: bubble.height + 40 * bubble.tailRatio,
            paddingBottom: 40 * bubble.tailRatio, display: 'grid', placeItems: 'center',
            borderRadius: bubble.circular ? '50%' : bubble.cornerRadius,
            fontSize: bubble.textSize, fontWeight: bubble.bold ? 700 : 400,
            backgroundColor: bubble.background === null ? (bubbleDark ? '#292a2d' : '#f1f3f4') : cssArgb(bubble.background),
            color: bubble.textColor === null ? (bubbleDark ? '#e8eaed' : '#202124') : cssArgb(bubble.textColor),
            boxShadow: bubble.shadow ? `0 ${bubble.shadow / 2}px ${bubble.shadow}px #0005` : undefined,
            marginBottom: bubble.gap,
          }}>{bubble.text}</div>}
        </div>
      </PanelCard>

      <PanelCard title="候选栏与工具栏图标" desc="设置布局包中的浅色、深色资源。资源缺失时使用内置图标。">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(['logo', 'logo_dark'] as const).map((field, i) => <ImagePathField key={field}
            label={i ? '候选栏标志（深色）' : '候选栏标志（浅色）'}
            value={config?.candidate_bar_icons?.[field]}
            onCommit={(v) => setField(`/candidate_bar_icons/${field}`, v)}
            {...{ assetUrls, onPickAssetFile, toast }} />)}
          {(['logo_background', 'toolbar_icon_tint'] as const).map((field, i) => <SelectField key={field}
            label={i ? '工具栏图标随主题着色' : '标志使用圆形底色'}
            value={String(config?.candidate_bar_icons?.[field] ?? false)}
            options={[{ id: 'false', label: '关闭' }, { id: 'true', label: '开启' }]}
            onChange={(v) => setField(`/candidate_bar_icons/${field}`, v === 'true')} />)}
          <div className="sm:col-span-2">
            <div className="mb-1 text-[11px] text-slate-400">工具栏按钮 ID（例如 emoji、clipboard、schema、hide_keyboard）</div>
            <CommitInput value={toolbarId} onCommit={(v) => {
              if (!/^[a-z][a-z0-9_]*$/.test(v.trim())) return false
              setToolbarId(v.trim())
              return true
            }} />
          </div>
          {(['toolbar_icons', 'toolbar_icons_dark'] as const).map((field, i) => <ImagePathField key={`${field}-${toolbarId}`}
            label={`${toolbarId}（${i ? '深色' : '浅色'}）`}
            value={config?.candidate_bar_icons?.[field]?.[toolbarId]}
            onCommit={(v) => setField(`/candidate_bar_icons/${field}/${toolbarId}`, v)}
            {...{ assetUrls, onPickAssetFile, toast }} />)}
        </div>
      </PanelCard>

      <PanelCard title="元数据 metadata" desc="target: XimeGboard ≥ 1.5.0；app_version 建议保持 ≥1.5.0">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{METADATA_FIELDS.map((f) => renderField(f, '/metadata'))}</div>
        <div className="mt-3">
          <Button
            size="sm"
            variant="secondary"
            onPress={() => {
              dispatch([
                { op: 'set', path: '/metadata/modified_time', value: today() },
                { op: 'set', path: '/metadata/generator', value: 'XGLayoutKit 0.1.0' },
                { op: 'set', path: '/metadata/app_version', value: '>=1.5.0' },
              ])
            }}
          >
            按编辑器规范更新元数据（≥ 1.5.0 / 今天）
          </Button>
        </div>
      </PanelCard>

      <PanelCard
        title="主题与配色 style"
        desc="color_scheme 支持标量字符串或 { light, dark } 对象；主题选择会即时同步到左侧预览与外观解析"
      >
        {scopedWarning ? (
          <div className="mb-2 rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-[11px] leading-relaxed text-amber-200">
            xime.custom.yaml 声明了 color_schemes 且未开启 inherit_default_color_schemes，XimeGboard 的主题列表将只显示这些配色（内置主题不可选）。
            点击下方开关继承内置默认配色。
          </div>
        ) : null}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <SelectField
              label="浅色主题 color_scheme.light"
              value={lightVal}
              options={[...themeChoices, ...(lightVal && !themeChoices.some((t) => t.id === lightVal) ? [{ id: lightVal, label: `${lightVal}（当前）` }] : [])]}
              onChange={(v) => setScheme('light', v)}
            />
          </div>
          <div>
            <SelectField
              label="深色主题 color_scheme.dark"
              value={darkVal}
              options={[...themeChoices, ...(darkVal && !themeChoices.some((t) => t.id === darkVal) ? [{ id: darkVal, label: `${darkVal}（当前）` }] : [])]}
              onChange={(v) => setScheme('dark', v)}
            />
          </div>
          {renderField(
            { key: 'dark_mode', label: '显示模式 dark_mode', type: 'select', options: ['0', '1', '2'], help: '0 浅色 / 1 深色 / 2 跟随系统' },
            '/style',
          )}
        </div>
        <div className="mt-3 flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
          <div>
            <div className="text-xs text-slate-300">继承内置默认配色 inherit_default_color_schemes</div>
            <div className="text-[10px] text-slate-500">开启后 XimeGboard 同时保留内置主题列表；关闭则只显示 color_schemes 中声明的配色</div>
          </div>
          <Switch
            {...({
              isSelected: config?.style?.inherit_default_color_schemes === true,
              onChange: (checked: boolean) => {
                dispatch([{ op: 'set', path: '/style/inherit_default_color_schemes', value: checked }])
              },
            } as any)}
          >
            <Switch.Control>
              <Switch.Thumb />
            </Switch.Control>
          </Switch>
        </div>
      </PanelCard>

      <PanelCard
        title="配色方案与背景 color_schemes"
        desc="覆盖内置主题或新增自定义配色：可单独设置键盘背景（纯色/渐变/图片）、按键背景、候选栏背景与全部配色字段"
        extra={
          <Button size="sm" variant="secondary" onPress={() => setShowNewScheme((v) => !v)}>
            ＋ 新建配色
          </Button>
        }
      >
        {showNewScheme ? (
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-indigo-400/30 bg-indigo-500/10 p-2">
            <CommitInput
              value={newSchemeId}
              placeholder="自定义配色 id（字母/数字/下划线）"
              className="flex-1"
              inputClassName="font-mono text-xs"
              onCommit={(v) => {
                setNewSchemeId(v.trim())
                return true
              }}
            />
            <Button size="sm" variant="primary" onPress={createNewScheme}>
              创建
            </Button>
            <Button size="sm" variant="ghost" onPress={() => setShowNewScheme(false)}>
              取消
            </Button>
          </div>
        ) : null}

        <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <SelectField
            label="选择要编辑/覆盖的配色"
            value={schemeEditId}
            options={themeChoices}
            onChange={(v) => setSchemeEditId(v)}
          />
          <div className="flex items-end gap-2 pb-1">
            {isBuiltin && !hasEntry ? (
              <Button size="sm" variant="primary" onPress={createOverrideEntry}>
                创建覆盖条目
              </Button>
            ) : null}
            {hasEntry ? (
              <Button
                size="sm"
                variant="ghost"
                className="text-xs text-rose-300"
                onPress={() => {
                  dispatch([{ op: 'remove', path: schemeBase }])
                  toast(isBuiltin ? `已移除 ${schemeEditId} 的配置覆盖（恢复内置配色）` : `已删除自定义配色 ${schemeEditId}`)
                }}
              >
                {isBuiltin ? '移除覆盖（恢复内置）' : '删除该自定义配色'}
              </Button>
            ) : null}
          </div>
        </div>

        {editScheme ? (
          <>
            <div className="mb-3 rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2 text-[11px] text-slate-400">
              当前编辑：<span className="text-slate-200">{editScheme.name}</span>（<code>{editScheme.id}</code>）
              {editScheme.isDynamic ? ' · 动态配色（真机从系统壁纸取色，预览以 Material You 基线显示）' : ''}
              {!hasEntry ? ' · 当前未被 color_schemes 覆盖' : ''}
            </div>

            {hasEntry ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <div className="mb-1 text-[11px] text-slate-400">名称 name</div>
                    <CommitInput
                      value={editEntry.name ?? ''}
                      placeholder={editScheme.name}
                      onCommit={(v) => {
                        if (v.trim() === '') dispatch([{ op: 'remove', path: `${schemeBase}/name` }])
                        else dispatch([{ op: 'set', path: `${schemeBase}/name`, value: v.trim() }])
                        return true
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
                    <div>
                      <div className="text-xs text-slate-300">动态配色 dynamic_color</div>
                      <div className="text-[10px] text-slate-500">Android 12+ 从壁纸取色（忽略静态颜色字段）</div>
                    </div>
                    <Switch
                      {...({
                        isSelected: editEntry.dynamic_color === true,
                        onChange: (checked: boolean) => dispatch([{ op: 'set', path: `${schemeBase}/dynamic_color`, value: checked }]),
                      } as any)}
                    >
                      <Switch.Control>
                        <Switch.Thumb />
                      </Switch.Control>
                    </Switch>
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-xs font-medium text-slate-300">主色与配色字段</div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {schemeColorField('primary_color', '主色 primary_color')}
                    {schemeColorField('primary_color_dark', '暗色主色 primary_color_dark')}
                    {schemeColorField('keyboard_bg_color', '键盘后备底色 keyboard_bg_color')}
                    {schemeColorField('key_bg_color', '按键底色（浅） key_bg_color')}
                    {schemeColorField('key_bg_color_dark', '按键底色（深） key_bg_color_dark')}
                    {schemeColorField('special_key_bg_color', '功能键底色（浅） special_key_bg_color')}
                    {schemeColorField('special_key_bg_color_dark', '功能键底色（深） special_key_bg_color_dark')}
                    {schemeColorField('key_text_color', '按键文字（浅） key_text_color')}
                    {schemeColorField('key_text_color_dark', '按键文字（深） key_text_color_dark')}
                    {schemeColorField('candidate_bar_bg_color', '候选栏底色（浅） candidate_bar_bg_color')}
                    {schemeColorField('candidate_bar_bg_color_dark', '候选栏底色（深） candidate_bar_bg_color_dark')}
                    {schemeColorField('candidate_text_color', '候选文字（浅） candidate_text_color')}
                    {schemeColorField('candidate_text_color_dark', '候选文字（深） candidate_text_color_dark')}
                    {schemeColorField('candidate_selected_text_color', '候选选中文字（浅） candidate_selected_text_color')}
                    {schemeColorField('candidate_selected_text_color_dark', '候选选中文字（深） candidate_selected_text_color_dark')}
                    {schemeColorField('candidate_selected_bg_color', '候选选中底色（浅） candidate_selected_bg_color')}
                    {schemeColorField('candidate_selected_bg_color_dark', '候选选中底色（深） candidate_selected_bg_color_dark')}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <BackgroundEditor
                    config={config}
                    dispatch={dispatch}
                    basePath={`${schemeBase}/keyboard_background`}
                    title="键盘背景 keyboard_background"
                    desc="整个键盘底板：可用纯色 / 渐变 / 图片（image 支持 cover 等 fit、遮罩、平移、模糊）；替代主题默认底色"
                    assetUrls={assetUrls}
                    onPickAssetFile={onPickAssetFile}
                    toast={toast}
                  />
                  <BackgroundEditor
                    config={config}
                    dispatch={dispatch}
                    basePath={`${schemeBase}/key_background`}
                    title="按键背景 key_background"
                    desc="按键底色（solid/gradient 作为按键底色回退）；image 类型作为键帽背景图（.9.png 支持九宫格，优先于全局 keyboard.key.background_image）"
                    assetUrls={assetUrls}
                    onPickAssetFile={onPickAssetFile}
                    toast={toast}
                  />
                  <BackgroundEditor
                    config={config}
                    dispatch={dispatch}
                    basePath={`${schemeBase}/candidate_bar_background`}
                    title="候选栏背景 candidate_bar_background"
                    desc="候选栏底板：纯色 / 渐变 / 图片"
                    assetUrls={assetUrls}
                    onPickAssetFile={onPickAssetFile}
                    toast={toast}
                  />
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-white/15 px-4 py-5 text-center text-xs text-slate-500">
                该主题为 XimeGboard 内置配色，尚未在配置中覆盖。点击上方「创建覆盖条目」后即可修改颜色与背景。
              </div>
            )}
          </>
        ) : (
          <div className="text-xs text-slate-500">请选择或新建一个配色方案。</div>
        )}
      </PanelCard>

      <PanelCard title="键盘颜色 keyboard.colors" desc="全局后备色；主题配色 color_schemes 中同名字段优先">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{COLOR_FIELDS.map((f) => renderField(f, '/keyboard/colors'))}</div>
      </PanelCard>

      <PanelCard title="键盘背景与玻璃 keyboard.background" desc="布局/主题驱动的玻璃参数：底板不透明度、模糊半径、顶部圆角与键帽不透明度/高光边">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {(['alpha', 'alpha_dark', 'blur_radius', 'corner_radius'] as const).map((k) => (
            <div key={k}>
              <div className="mb-1 text-[11px] text-slate-400">
                {k === 'alpha' ? '底板不透明度 alpha（0-100）' : k === 'alpha_dark' ? '暗色底板不透明度 alpha_dark' : k === 'blur_radius' ? '模糊半径 blur_radius（px）' : '顶部圆角 corner_radius（dp）'}
              </div>
              <CommitInput
                value={getVal(`/keyboard/background/${k}`) ?? ''}
                placeholder={k === 'alpha' ? '100' : k === 'alpha_dark' ? '沿用 alpha' : '0'}
                onCommit={(v) => {
                  const t = v.trim()
                  if (t === '') {
                    dispatch([{ op: 'remove', path: `/keyboard/background/${k}` }])
                    return true
                  }
                  const n = Number(t)
                  if (!Number.isInteger(n)) return false
                  if (k === 'blur_radius' ? n < 0 || n > 150 : k === 'corner_radius' ? n < 0 || n > 96 : n < 0 || n > 100) return false
                  dispatch([{ op: 'set', path: `/keyboard/background/${k}`, value: n }])
                  return true
                }}
              />
            </div>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {(['alpha', 'alpha_dark', 'rim'] as const).map((k) => (
            <div key={k}>
              <div className="mb-1 text-[11px] text-slate-400">
                {k === 'alpha' ? '键帽不透明度 key.alpha（10-100）' : k === 'alpha_dark' ? '暗色键帽不透明度 key.alpha_dark' : '高光边强度 key.rim（0-1）'}
              </div>
              <CommitInput
                value={getVal(`/keyboard/key/${k}`) ?? ''}
                placeholder={k === 'rim' ? '0' : '100'}
                onCommit={(v) => {
                  const t = v.trim()
                  if (t === '') {
                    dispatch([{ op: 'remove', path: `/keyboard/key/${k}` }])
                    return true
                  }
                  const n = Number(t)
                  if (!Number.isFinite(n)) return false
                  if (k === 'rim' ? n < 0 || n > 1 : n < 10 || n > 100) return false
                  dispatch([{ op: 'set', path: `/keyboard/key/${k}`, value: n }])
                  return true
                }}
              />
            </div>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-slate-500">
          任意一项配置后 XimeGboard 进入布局驱动玻璃态：底板按不透明度透出壁纸并模糊，键帽半透明 + rim 高光边；全部清空即恢复普通纯色。
        </p>
      </PanelCard>

      <PanelCard title="按键外观与键帽背景图 keyboard.key" desc="全局圆角 / 间距与键帽背景图（九宫格 .9.png 或普通图片，路径相对 rime/ 或 themes/…）">
        <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-3">{KEY_GLOBAL_FIELDS.map((f) => renderField(f, '/keyboard/key'))}</div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <ImagePathField
            label="键帽背景图 background_image"
            value={getVal('/keyboard/key/background_image')}
            assetUrls={assetUrls}
            onPickAssetFile={onPickAssetFile}
            toast={toast}
            onCommit={(v) => dispatch([v === undefined ? { op: 'remove', path: '/keyboard/key/background_image' } : { op: 'set', path: '/keyboard/key/background_image', value: v }])}
          />
          <ImagePathField
            label="暗色键帽背景图 background_image_dark"
            value={getVal('/keyboard/key/background_image_dark')}
            assetUrls={assetUrls}
            onPickAssetFile={onPickAssetFile}
            toast={toast}
            onCommit={(v) => dispatch([v === undefined ? { op: 'remove', path: '/keyboard/key/background_image_dark' } : { op: 'set', path: '/keyboard/key/background_image_dark', value: v }])}
          />
          <ImagePathField
            label="功能键专用键帽图 background_image_special"
            value={getVal('/keyboard/key/background_image_special')}
            assetUrls={assetUrls}
            onPickAssetFile={onPickAssetFile}
            toast={toast}
            onCommit={(v) => dispatch([v === undefined ? { op: 'remove', path: '/keyboard/key/background_image_special' } : { op: 'set', path: '/keyboard/key/background_image_special', value: v }])}
          />
          <ImagePathField
            label="暗色功能键专用键帽图 background_image_special_dark"
            value={getVal('/keyboard/key/background_image_special_dark')}
            assetUrls={assetUrls}
            onPickAssetFile={onPickAssetFile}
            toast={toast}
            onCommit={(v) => dispatch([v === undefined ? { op: 'remove', path: '/keyboard/key/background_image_special_dark' } : { op: 'set', path: '/keyboard/key/background_image_special_dark', value: v }])}
          />
        </div>
        <p className="mt-2 text-[11px] text-slate-500">
          键帽图优先规则：主题 color_schemes.&lt;id&gt;.key_background（image）&gt; 全局 background_image；功能键使用 special 图（未配置沿用普通图）。
          各键盘单独覆盖（keyboard.key.qwerty/t9/number/symbol 等）与逐键外观覆盖请在 YAML 或键位检查器中编辑。
        </p>
      </PanelCard>

      <PanelCard title="按键音效（sound）" desc="按键级按键音：内置名 / none 静音 / 相对 rime/ 的音频路径（sounds/click.ogg，≤256KB、≤2s、最多 48 个总计 ≤2MB）">
        <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-[130px_110px_1fr]">
          <div>
            <div className="mb-1 text-[11px] text-slate-400">键盘段</div>
            <CommitInput value={soundSection} onCommit={(v) => { if (v.trim()) setSoundSection(v.trim()); return true }} />
          </div>
          <div>
            <div className="mb-1 text-[11px] text-slate-400">键位 id</div>
            <CommitInput value={soundKey} onCommit={(v) => { if (v.trim()) setSoundKey(v.trim()); return true }} />
          </div>
          <div>
            <div className="mb-1 text-[11px] text-slate-400">音效（选择或输入路径）</div>
            <div className="flex gap-1.5">
              <SelectField
                value={'__default'}
                options={soundOptions}
                onChange={(v) => setKeySound(soundSection, soundKey, v === '__default' ? undefined : v)}
              />
              <CommitInput
                value={soundValue}
                placeholder="sounds/click.ogg"
                className="w-36 shrink-0"
                inputClassName="font-mono text-xs"
                onCommit={(v) => {
                  setSoundValue(v.trim())
                  if (v.trim()) setKeySound(soundSection, soundKey, v.trim())
                  return true
                }}
              />
            </div>
          </div>
        </div>
        <div className="space-y-1.5">
          {soundOverrides.length === 0 ? (
            <div className="rounded-lg border border-dashed border-white/10 px-3 py-3 text-center text-[11px] text-slate-500">
              当前没有按键显式配置 sound；未配置时 XimeGboard 按按键 id 使用内置兜底音效（delete / enter / space / standard）。
            </div>
          ) : (
            soundOverrides.map((s) => {
              const url = assetUrls[normalizeAssetPath(s.sound) ?? '']
              const isAudio = isAudioAsset(s.sound)
              return (
                <div key={`${s.section}.${s.key}`} className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.02] px-2.5 py-1.5">
                  <span className="w-36 shrink-0 truncate font-mono text-[11px] text-slate-300" title={`${s.section}.${s.key}`}>
                    {s.section}.{s.key}
                  </span>
                  <div className="min-w-0 flex-1">
                    <SelectField
                      value={s.sound}
                      options={[...soundOptions.filter((o) => o.id !== '__default'), ...(soundOptions.some((o) => o.id === s.sound) ? [] : [{ id: s.sound, label: s.sound }])]}
                      onChange={(v) => setKeySound(s.section, s.key, v)}
                      ariaLabel={`${s.section}.${s.key} sound`}
                    />
                  </div>
                  {isAudio && url ? (
                    <audio controls src={url} className="h-7 w-40 shrink-0" preload="none" />
                  ) : null}
                  <button
                    type="button"
                    title="恢复默认音效"
                    className="h-7 shrink-0 rounded border border-white/10 px-2 text-[11px] text-slate-300 hover:bg-white/10"
                    onClick={() => setKeySound(s.section, s.key, undefined)}
                  >
                    默认
                  </button>
                </div>
              )
            })
          )}
        </div>
        <p className="mt-2 text-[11px] text-slate-500">
          也可在键位检查器（布局与手势 → 选中键位 → 键位属性）中为单个按键设置音效。音效资源请在下方「资源文件」中添加（sounds/…），
          或导入已含 sounds/ 的 .xly 布局包；导出 .xly 时会一并打包。当前 sounds 资源 {assetList.filter((a) => a.path.startsWith('sounds/')).length} 个，共 {formatBytes(assetSoundTotal)}。
        </p>
      </PanelCard>

      <PanelCard
        title="阴影与字体"
        desc="keyboard.shadow / keyboard.fonts；字体路径相对 rime/（支持 fonts/…），已载入字体资源会在预览中生效"
      >
        <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="col-span-2 flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 sm:col-span-1">
            <span className="text-xs text-slate-300">启用阴影 enabled</span>
            <Switch
              {...({
                isSelected: getVal('/keyboard/shadow/enabled') !== false,
                onChange: (checked: boolean) => dispatch([{ op: 'set', path: '/keyboard/shadow/enabled', value: checked }]),
              } as any)}
            >
              <Switch.Control>
                <Switch.Thumb />
              </Switch.Control>
            </Switch>
          </div>
          {SHADOW_FIELDS.filter((f) => f.key !== 'enabled').map((f) => renderField(f, '/keyboard/shadow'))}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{FONT_FIELDS.map((f) => renderField(f, '/keyboard/fonts'))}</div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {Object.keys(assets)
            .filter((p) => p.startsWith('fonts/'))
            .map((p) => (
              <button
                key={p}
                type="button"
                className="rounded border border-white/10 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 hover:bg-white/10"
                title="填入 key_font"
                onClick={() => dispatch([{ op: 'set', path: '/keyboard/fonts/key_font', value: p }])}
              >
                {p}
              </button>
            ))}
        </div>
      </PanelCard>

      <PanelCard
        title="资源文件（themes / fonts / sounds）"
        desc="用于预览与 .xly 导出：图片放 themes/、字体放 fonts/、音效放 sounds/；导入 .xly 时会自动载入其中资源"
        extra={
          <Button size="sm" variant="secondary" onPress={() => assetInputRef.current?.click()}>
            ＋ 添加资源文件
          </Button>
        }
      >
        <input
          ref={assetInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={async (e) => {
            const files = Array.from(e.target.files ?? [])
            e.target.value = ''
            if (files.length) await onAddAssetFiles(files)
          }}
        />
        {assetList.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 px-4 py-5 text-center text-xs text-slate-500">
            暂无资源。添加图片/字体/音频文件，或在顶栏「导入」中导入 .xly 布局包自动载入。
            <div className="mt-1 text-[10px] text-slate-600">文件按扩展名自动归入 themes/（图片）、fonts/（字体）、sounds/（音频），其他类型会被跳过。</div>
          </div>
        ) : (
          <div className="space-y-1.5">
            {assetList.map((a: AssetEntry) => (
              <div key={a.path} className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.02] px-2.5 py-1.5">
                {isImageAsset(a.path) && assetUrls[a.path] ? (
                  <img src={assetUrls[a.path]} alt={a.path} className="h-8 w-10 shrink-0 rounded border border-white/10 bg-black/30 object-contain" />
                ) : (
                  <span className="flex h-8 w-10 shrink-0 items-center justify-center rounded border border-white/10 bg-white/[0.03] text-[10px] text-slate-400">
                    {a.path.startsWith('sounds/') ? '音频' : a.path.startsWith('fonts/') ? '字体' : '文件'}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate font-mono text-[11px] text-slate-200">{a.path}</div>
                  <div className="text-[10px] text-slate-500">
                    {formatBytes(a.bytes.byteLength)} · {a.mime}
                    {a.path.startsWith('sounds/') && a.bytes.byteLength > SOUND_MAX_BYTES ? ' · ⚠ 超过 256KB 上限' : ''}
                  </div>
                </div>
                {isAudioAsset(a.path) && assetUrls[a.path] ? (
                  <audio controls src={assetUrls[a.path]} className="h-7 w-40 shrink-0" preload="none" />
                ) : null}
                {isImageAsset(a.path) && assetUrls[a.path] ? (
                  <button
                    type="button"
                    className="h-7 shrink-0 rounded border border-white/10 px-2 text-[10px] text-slate-300 hover:bg-white/10"
                    title="填入键盘背景 src（需先在配色方案中把 keyboard_background 设为 image）"
                    onClick={() => {
                      if (!editScheme || !hasEntry) {
                        toast('请先在配色方案中选中并创建覆盖条目，或直接在 YAML 中引用该路径')
                        return
                      }
                      const path = `${schemeBase}/keyboard_background`
                      const cur = getVal(path)
                      const next = isPlainObject(cur) ? { ...cur, type: 'image', src: a.path } : { type: 'image', src: a.path, fit: 'cover' }
                      dispatch([{ op: 'set', path, value: next }])
                      toast(`已把 ${a.path} 设为 ${schemeEditId} 的键盘背景`)
                    }}
                  >
                    设为键盘背景
                  </button>
                ) : null}
                <button
                  type="button"
                  title="移除资源"
                  className="h-7 shrink-0 rounded border border-rose-400/20 px-2 text-[11px] text-rose-300 hover:bg-rose-500/15"
                  onClick={() => onRemoveAsset(a.path)}
                >
                  移除
                </button>
              </div>
            ))}
          </div>
        )}
        <p className="mt-2 text-[11px] text-slate-500">
          导出 .xly 时会把上述资源与 xime.custom.yaml 一起打包（只允许 themes/ fonts/ sounds/ 前缀），与 XimeGboard 布局包格式一致。
        </p>
      </PanelCard>
    </div>
  )
}

void buildXly
void guessMime
void Label
void Chip
