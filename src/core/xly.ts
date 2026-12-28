/**
 * .xly 布局包读写（XimeGboard SchemaManager.validateLayoutPackage / extractLayoutZip 同规则）：
 * zip 容器，只允许根级 xime.custom.yaml 与 themes/、fonts/、sounds/ 下的资源文件。
 */
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { parseYaml } from './yaml'
import { isPlainObject } from './config'
import {
  SOUND_EXTENSIONS,
  SOUND_MAX_BYTES,
  SOUND_MAX_FILES,
  SOUND_MAX_TOTAL_BYTES,
} from './appearance'

export const XLY_CONFIG_NAME = 'xime.custom.yaml'
export const XLY_ASSET_PREFIXES = ['themes/', 'fonts/', 'sounds/'] as const

export interface XlyAssetLimits {
  maxSoundBytes: number
  maxSoundFiles: number
  maxSoundTotalBytes: number
}

export const DEFAULT_XLY_LIMITS: XlyAssetLimits = {
  maxSoundBytes: SOUND_MAX_BYTES,
  maxSoundFiles: SOUND_MAX_FILES,
  maxSoundTotalBytes: SOUND_MAX_TOTAL_BYTES,
}

function basename(p: string): string {
  const i = p.lastIndexOf('/')
  return i >= 0 ? p.slice(i + 1) : p
}

function isAppleDouble(name: string): boolean {
  return basename(name).startsWith('._')
}

function isZipBytes(data: Uint8Array): boolean {
  return data.length >= 4 && data[0] === 0x50 && data[1] === 0x4b && (data[2] === 0x03 || data[2] === 0x05 || data[2] === 0x07)
}

/** 校验 .xly 条目路径：只允许根级 xime.custom.yaml 与 themes/ fonts/ sounds/。 */
export function normalizeXlyEntryPath(name: string): { ok: boolean; path?: string; reason?: string } {
  const raw = name.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '')
  const parts = raw.split('/')
  if (parts.some((p) => p === '' || p === '.' || p === '..')) {
    return { ok: false, reason: `非法路径：${name}` }
  }
  if (raw === XLY_CONFIG_NAME) return { ok: true, path: raw }
  if (XLY_ASSET_PREFIXES.some((p) => raw.startsWith(p)) && raw.length > 7) {
    return { ok: true, path: raw }
  }
  return { ok: false, reason: `XimeGboard 不接受的布局包条目：${name}（只允许根级 ${XLY_CONFIG_NAME} 与 themes/ fonts/ sounds/）` }
}

export function assetKind(path: string): 'theme' | 'font' | 'sound' | 'other' {
  if (path.startsWith('themes/')) return 'theme'
  if (path.startsWith('fonts/')) return 'font'
  if (path.startsWith('sounds/')) return 'sound'
  return 'other'
}

/** 检查资源是否满足布局包/导入限制（返回警告列表，不阻断导出）。 */
export function checkXlyAssetLimits(
  assets: Iterable<[string, Uint8Array]>,
  limits: XlyAssetLimits = DEFAULT_XLY_LIMITS,
): string[] {
  const warnings: string[] = []
  let soundFiles = 0
  let soundTotal = 0
  for (const [path, bytes] of assets) {
    if (path.startsWith('sounds/')) {
      const ext = path.toLowerCase().split('.').pop() ?? ''
      if (!(SOUND_EXTENSIONS as readonly string[]).includes(ext)) {
        warnings.push(`${path}：按键音效建议/仅支持 ogg / wav / mp3（当前 .${ext}）`)
      }
      soundFiles += 1
      soundTotal += bytes.byteLength
      if (bytes.byteLength > limits.maxSoundBytes) {
        warnings.push(`${path}：超过单文件上限 ${Math.round(limits.maxSoundBytes / 1024)}KB（${bytes.byteLength} 字节），XimeGboard 会忽略该音效`)
      }
    }
  }
  if (soundFiles > limits.maxSoundFiles) {
    warnings.push(`sounds/ 文件数 ${soundFiles} 超过上限 ${limits.maxSoundFiles}，超出部分 XimeGboard 会忽略`)
  }
  if (soundTotal > limits.maxSoundTotalBytes) {
    warnings.push(`sounds/ 总大小 ${soundTotal} 字节超过上限 ${limits.maxSoundTotalBytes} 字节（2MB），XimeGboard 会忽略部分音效`)
  }
  return warnings
}

export interface XlyBuildResult {
  bytes: Uint8Array
  entries: string[]
  warnings: string[]
}

/** 构造 .xly（zip）字节：`xime.custom.yaml` + themes/ fonts/ sounds/ 资源。 */
export function buildXly(
  yamlText: string,
  assets: Iterable<[string, Uint8Array]> = [],
  limits: XlyAssetLimits = DEFAULT_XLY_LIMITS,
): XlyBuildResult {
  const files: Record<string, Uint8Array> = {}
  files[XLY_CONFIG_NAME] = strToU8(yamlText)
  const normalizedAssets: Array<[string, Uint8Array]> = []
  for (const [rawPath, bytes] of assets) {
    const norm = normalizeXlyEntryPath(rawPath)
    if (!norm.ok || !norm.path) throw new Error(norm.reason ?? `非法资源路径：${rawPath}`)
    if (norm.path === XLY_CONFIG_NAME) throw new Error('资源路径不能是 xime.custom.yaml')
    files[norm.path] = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes as any)
    normalizedAssets.push([norm.path, files[norm.path]])
  }
  const warnings = checkXlyAssetLimits(normalizedAssets, limits)
  const zipped = zipSync(files, { level: 6 })
  return { bytes: zipped, entries: Object.keys(files), warnings }
}

export interface XlyReadResult {
  yaml: string
  config: any
  assets: Map<string, Uint8Array>
  entries: string[]
  warnings: string[]
  isZip: boolean
}

/** 解析 .xly（也兼容裸 xime.custom.yaml 文本/字节）。 */
export function readXly(data: Uint8Array): XlyReadResult {
  const warnings: string[] = []
  if (!isZipBytes(data)) {
    const yaml = strFromU8(data)
    const r = parseYaml(yaml)
    if (!r.ok || !isPlainObject(r.value)) throw new Error(`布局文件解析失败：${r.ok ? '根节点不是对象' : r.error}`)
    return { yaml, config: r.value, assets: new Map(), entries: [XLY_CONFIG_NAME], warnings, isZip: false }
  }
  let unzipped: Record<string, Uint8Array>
  try {
    unzipped = unzipSync(data)
  } catch (e: any) {
    throw new Error(`zip 解包失败：${e?.message ?? e}`)
  }
  const assets = new Map<string, Uint8Array>()
  let yaml: string | null = null
  const entries: string[] = []
  for (const [rawName, bytes] of Object.entries(unzipped)) {
    const name = rawName.replace(/\\/g, '/')
    if (name.endsWith('/')) continue
    if (name.startsWith('__MACOSX/') || isAppleDouble(name)) continue
    const norm = normalizeXlyEntryPath(name)
    if (!norm.ok || !norm.path) throw new Error(norm.reason ?? `非法条目：${name}`)
    if (norm.path === XLY_CONFIG_NAME) {
      let text = strFromU8(bytes)
      text = text.replace(/^\uFEFF/, '')
      yaml = text
    } else {
      assets.set(norm.path, bytes)
      entries.push(norm.path)
    }
  }
  if (yaml === null) {
    // XimeGboard 允许纯资源包，但编辑器导入至少需要配置
    throw new Error(`布局包缺少根级 ${XLY_CONFIG_NAME}`)
  }
  const parsed = parseYaml(yaml)
  if (!parsed.ok || !isPlainObject(parsed.value)) {
    throw new Error(`布局包内 ${XLY_CONFIG_NAME} 解析失败：${parsed.ok ? '根节点不是对象' : parsed.error}`)
  }
  warnings.push(...checkXlyAssetLimits(assets))
  return { yaml, config: parsed.value, assets, entries: [XLY_CONFIG_NAME, ...entries], warnings, isZip: true }
}

/** 供浏览器/CLI 生成默认 .xly 文件名。 */
export function defaultXlyFileName(base = 'xglayoutkit-layout'): string {
  const safe = String(base || 'xglayoutkit-layout').replace(/[^\w\u4e00-\u9fa5.-]+/g, '_')
  return safe.toLowerCase().endsWith('.xly') ? safe : `${safe}.xly`
}
