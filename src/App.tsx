import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button, Chip, Tabs, TextArea } from '@heroui/react'
import logoUrl from './assets/logo.svg'
import { APP_VERSION, TARGET_APP, TARGET_CONSTRAINT, TARGET_VERSION, buildXly, defaultXlyFileName, normalizeAssetPath, readXly } from './core'
import {
  applyOps,
  buildTemplate,
  diffFromBase,
  getKeyBinding,
  getSection,
  isPlainObject,
  listSections,
  mergeConfigs,
  parseBaseConfig,
  parseYaml,
  stringifyConfigYaml,
  syncSymbolsInConfig,
  validateConfig,
  defaultSectionForConfig,
} from './core'
import type { ConfigOp } from './core/pointer'
import { unescapeToken } from './core/pointer'
import { LayoutPanel } from './components/LayoutPanel'
import { AppearancePanel } from './components/AppearancePanel'
import { KeyInspector } from './components/KeyInspector'
import { ValidationPanel } from './components/ValidationPanel'
import { TemplateModal } from './components/TemplateModal'
import { cx } from './components/common'
import { electronBridge } from './lib/electron'
import {
  buildAssetUrls,
  deleteStoredAsset,
  guessMime,
  loadStoredAssets,
  replaceStoredAssets,
  storeAsset,
  suggestAssetPath,
  type AssetMap,
} from './lib/assets'

const STORAGE_KEY = 'xglk.autosave.v1'
type TabKey = 'layout' | 'appearance' | 'yaml' | 'validation'

interface Snapshot {
  doc: any
  yaml: string
  templateId: string
  openedLayoutName?: string
}

function freshDefault(): Snapshot {
  const doc = buildTemplate('xgboard-default')
  return { doc, yaml: stringifyConfigYaml(doc), templateId: 'xgboard-default' }
}

function loadInitial(): Snapshot {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const saved = JSON.parse(raw)
      if (saved && typeof saved.yaml === 'string') {
        const r = parseYaml(saved.yaml)
        if (r.ok && isPlainObject(r.value)) {
          return { doc: r.value, yaml: saved.yaml, templateId: saved.templateId ?? 'xgboard-default', openedLayoutName: saved.openedLayoutName }
        }
      }
    }
  } catch {
    /* 忽略草稿恢复失败 */
  }
  return freshDefault()
}

function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

function downloadText(filename: string, text: string) {
  downloadBlob(filename, new Blob([text], { type: 'text/yaml;charset=utf-8' }))
}

function downloadBytes(filename: string, bytes: Uint8Array, mime = 'application/zip') {
  const copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
  downloadBlob(filename, new Blob([copy], { type: mime }))
}

export default function App() {
  const [initial] = useState<Snapshot>(() => loadInitial())
  const [doc, setDoc] = useState<any>(initial.doc)
  const [yamlText, setYamlText] = useState<string>(initial.yaml)
  const [yamlError, setYamlError] = useState<string | null>(null)
  const [templateId, setTemplateId] = useState<string | null>(initial.templateId)
  const [tab, setTab] = useState<TabKey>('layout')
  const [section, setSection] = useState<string>(() => defaultSectionForConfig(initial.doc))
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [showTemplates, setShowTemplates] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [projectFile, setProjectFile] = useState<string | null>(null)
  const [openedLayoutName, setOpenedLayoutName] = useState<string | null>(initial.openedLayoutName ?? null)
  const openedLayoutRef = useRef(false)
  const [previewDark, setPreviewDark] = useState<boolean>(() => Number(initial.doc?.style?.dark_mode ?? 2) !== 0)
  const [previewTablet, setPreviewTablet] = useState<boolean>(false)
  const [assets, setAssets] = useState<AssetMap>({})
  const [assetUrls, setAssetUrls] = useState<Record<string, string>>({})
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const bridge = electronBridge()

  const showToast = useCallback((msg: string) => {
    setToast(msg)
  }, [])

  // 载入 IndexedDB 中的布局包资源（themes/fonts/sounds）
  useEffect(() => {
    let alive = true
    void loadStoredAssets().then((map) => {
      if (alive && !openedLayoutRef.current && Object.keys(map).length) setAssets((prev) => ({ ...map, ...prev }))
    })
    return () => {
      alive = false
    }
  }, [])

  // 资源字节 → 对象 URL（预览 / 字体 / 音效试听）
  useEffect(() => {
    const urls = buildAssetUrls(assets)
    setAssetUrls(urls)
    return () => {
      for (const u of Object.values(urls)) URL.revokeObjectURL(u)
    }
  }, [assets])

  const putAsset = useCallback((path: string, mime: string, bytes: Uint8Array) => {
    const entry = { path, mime, bytes }
    setAssets((prev) => ({ ...prev, [path]: entry }))
    void storeAsset(entry)
  }, [])

  const onAddAssetFiles = useCallback(
    async (files: File[]) => {
      let added = 0
      let skipped = 0
      for (const f of files) {
        try {
          const buf = new Uint8Array(await f.arrayBuffer())
          const path = suggestAssetPath(f.name, buf)
          if (!path || !normalizeAssetPath(path)) {
            skipped += 1
            continue
          }
          putAsset(path, guessMime(path), buf)
          added += 1
        } catch {
          skipped += 1
        }
      }
      showToast(`已添加资源 ${added} 个${skipped ? `，跳过不支持的文件 ${skipped} 个` : ''}`)
    },
    [putAsset, showToast],
  )

  const onPickAssetFile = useCallback(
    async (file: File, desiredPath?: string): Promise<string | null> => {
      try {
        const norm = normalizeAssetPath(desiredPath || `themes/${file.name}`)
        if (!norm || !norm.startsWith('themes/')) return null
        const buf = new Uint8Array(await file.arrayBuffer())
        putAsset(norm, file.type || guessMime(norm), buf)
        return norm
      } catch {
        return null
      }
    },
    [putAsset],
  )

  const onRemoveAsset = useCallback(
    (path: string) => {
      setAssets((prev) => {
        const next = { ...prev }
        delete next[path]
        return next
      })
      void deleteStoredAsset(path)
      showToast(`已移除资源：${path}`)
    },
    [showToast],
  )

  const validation = useMemo(() => validateConfig(doc), [doc])
  const sections = useMemo(() => listSections(doc), [doc])
  const symbolWarnings = validation.warnings.filter((w) => w.code === 'symbol-mismatch')

  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(null), 2600)
    return () => window.clearTimeout(t)
  }, [toast])

  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ yaml: yamlText, templateId, openedLayoutName, savedAt: Date.now() }))
      } catch {
        /* quota */
      }
    }, 400)
    return () => window.clearTimeout(t)
  }, [yamlText, templateId, openedLayoutName])


  // 当前段失效时回退
  useEffect(() => {
    if (!getSection(doc, section)) {
      setSection(defaultSectionForConfig(doc))
      setSelectedKey(null)
    }
  }, [doc, section])

  const dispatch = useCallback(
    (ops: ConfigOp[]) => {
      if (!ops.length) return
      const res = applyOps(doc, ops)
      if (!res.ok) {
        showToast(`操作失败：${res.error ?? '未知错误'}`)
        return
      }
      setDoc(res.doc)
      setYamlText(stringifyConfigYaml(res.doc))
      setYamlError(null)
    },
    [doc, showToast],
  )

  const handleYamlChange = useCallback((text: string) => {
    setYamlText(text)
    const r = parseYaml(text)
    if (r.ok && isPlainObject(r.value)) {
      setDoc(r.value)
      setYamlError(null)
    } else {
      setYamlError(r.ok ? 'YAML 根节点必须是对象' : r.error ?? 'YAML 解析失败')
    }
  }, [])

  const handleFormat = useCallback(() => {
    const formatted = stringifyConfigYaml(doc)
    setYamlText(formatted)
    setYamlError(null)
    showToast('已格式化 YAML（颜色转 0x 十六进制，键位使用 flow 风格）')
  }, [doc, showToast])

  const pickTemplate = useCallback(
    (id: string) => {
      try {
        const next = buildTemplate(id)
        setDoc(next)
        setYamlText(stringifyConfigYaml(next))
        setYamlError(null)
        setTemplateId(id)
        setOpenedLayoutName(null)
        setProjectFile(null)
        setSection(defaultSectionForConfig(next))
        setSelectedKey(null)
        setShowTemplates(false)
        showToast(`已载入模板：${id}`)
      } catch (e: any) {
        showToast(String(e?.message ?? e))
      }
    },
    [showToast],
  )

  const importText = useCallback(
    (text: string, label: string) => {
      const r = parseYaml(text)
      if (!r.ok || !isPlainObject(r.value)) {
        showToast(`导入失败：${r.ok ? '根节点不是对象' : r.error}`)
        return
      }
      const cfg = mergeConfigs(parseBaseConfig(), r.value)
      setOpenedLayoutName(null)
      setProjectFile(null)
      setDoc(cfg)
      setYamlText(stringifyConfigYaml(cfg))
      setYamlError(null)
      setTemplateId('import')
      setSection(defaultSectionForConfig(cfg))
      setSelectedKey(null)
      setTab('layout')
      showToast(`已导入 ${label}（在默认 Gboard 外观上预览）`)
    },
    [showToast],
  )

  const importConfigDoc = useCallback(
    (rawConfig: any, label: string) => {
      const cfg = mergeConfigs(parseBaseConfig(), rawConfig)
      setDoc(cfg)
      setYamlText(stringifyConfigYaml(cfg))
      setYamlError(null)
      setTemplateId('import')
      setSection(defaultSectionForConfig(cfg))
      setSelectedKey(null)
      setTab('layout')
      showToast(`已导入 ${label}（在默认 Gboard 外观上预览）`)
      return cfg
    },
    [showToast],
  )

  const handleImportFile = useCallback(
    async (file: File | null | undefined) => {
      if (!file) return
      try {
        const name = file.name.toLowerCase()
        if (name.endsWith('.xly') || name.endsWith('.zip')) {
          const buf = new Uint8Array(await file.arrayBuffer())
          const res = readXly(buf)
          const loadedAssets = Object.fromEntries(Array.from(res.assets, ([path, bytes]) => [path, { path, mime: guessMime(path), bytes }]))
          openedLayoutRef.current = true
          setAssets(loadedAssets)
          void replaceStoredAssets(loadedAssets)
          setProjectFile(null)
          setOpenedLayoutName(file.name.replace(/\.(xly|zip)$/i, ''))
          importConfigDoc(res.config, file.name)
          showToast(`已打开 ${file.name}，可继续编辑（${res.assets.size} 个资源${res.warnings.length ? `，${res.warnings.length} 条资源提示` : ''}）`)
          return
        }
        const text = await file.text()
        importText(text, file.name)
      } catch (e: any) {
        showToast(`导入失败：${e?.message ?? e}`)
      }
    },
    [importConfigDoc, importText, showToast],
  )

  const exportYaml = useCallback(
    async (diff: boolean) => {
      try {
        const payload = diff ? diffFromBase(parseBaseConfig(), doc) : doc
        const text = stringifyConfigYaml(payload)
        const filename = 'xime.custom.yaml'
        if (bridge) {
          const res = await bridge.exportFile(filename, text)
          if (res?.file) showToast(`已导出${diff ? '增量' : ''}：${res.file}`)
        } else {
          downloadText(filename, text)
          showToast(diff ? '已导出增量 xime.custom.yaml（仅相对基座差异）' : '已导出 xime.custom.yaml')
        }
      } catch (e: any) {
        showToast(`导出失败：${e?.message ?? e}`)
      }
    },
    [bridge, doc, showToast],
  )

  const exportXly = useCallback(async () => {
    try {
      // 只打包 XimeGboard 布局包白名单目录下的资源
      const entries: Array<[string, Uint8Array]> = []
      for (const [path, entry] of Object.entries(assets)) {
        if (path.startsWith('themes/') || path.startsWith('fonts/') || path.startsWith('sounds/')) {
          entries.push([path, entry.bytes])
        }
      }
      const yaml = stringifyConfigYaml(diffFromBase(parseBaseConfig(), doc))
      const built = buildXly(yaml, entries)
      let baseName = openedLayoutName ?? 'xime-layout'
      if (projectFile) baseName = projectFile.split(/[\\/]/).filter(Boolean).pop()?.replace(/\.ya?ml$/i, '') || baseName
      const filename = defaultXlyFileName(baseName)
      if (bridge) {
        const res = await bridge.exportFile(filename, built.bytes)
        if (res?.file) showToast(`已导出 XLY：${res.file}（${built.entries.length} 项${built.warnings.length ? `，${built.warnings.length} 条提示` : ''}）`)
      } else {
        downloadBytes(filename, built.bytes, 'application/zip')
        showToast(`已导出 ${filename}（${built.entries.length} 项${built.warnings.length ? `，${built.warnings.length} 条提示` : ''}）`)
      }
      if (built.warnings.length) console.warn('XLY 导出提示：', built.warnings)
    } catch (e: any) {
      showToast(`导出 XLY 失败：${e?.message ?? e}`)
    }
  }, [assets, bridge, doc, openedLayoutName, projectFile, showToast])

  const handleOpenProject = useCallback(async () => {
    if (!bridge) return
    const res = await bridge.openProject()
    if (!res) return
    const r = parseYaml(res.yaml)
    if (!r.ok || !isPlainObject(r.value)) {
      showToast(`打开失败：${r.ok ? '根节点不是对象' : r.error}`)
      return
    }
    const cfg = mergeConfigs(parseBaseConfig(), r.value)
    setDoc(cfg)
    setYamlText(stringifyConfigYaml(cfg))
    setYamlError(null)
    setTemplateId('project')
    setOpenedLayoutName(null)
    setProjectFile(res.file)
    setSection(defaultSectionForConfig(cfg))
    setSelectedKey(null)
    showToast(`已打开工程：${res.file}`)
  }, [bridge, showToast])

  const handleSaveProject = useCallback(async () => {
    if (!bridge) return
    if (yamlError) {
      showToast('YAML 存在解析错误，无法保存')
      return
    }
    const res = await bridge.saveProject(stringifyConfigYaml(doc), projectFile)
    if (res?.file) {
      setProjectFile(res.file)
      showToast(`已保存：${res.file}`)
    }
  }, [bridge, doc, projectFile, showToast, yamlError])

  const handleUnifySymbols = useCallback(() => {
    const res = syncSymbolsInConfig(doc)
    if (!res.changes.length) {
      showToast('没有发现划动/长按符号不一致的符号型键位')
      return
    }
    setDoc(res.config)
    setYamlText(stringifyConfigYaml(res.config))
    setYamlError(null)
    showToast(`已统一 ${res.changes.length} 处划动/长按符号（沿用键位方向）`)
  }, [doc, showToast])

  const jumpToPath = useCallback((path: string) => {
    const m = path.match(/^\/keyboard\/([^/]+)\/keys\/([^/]+)/)
    if (m) {
      setSection(unescapeToken(m[1]))
      setSelectedKey(unescapeToken(m[2]))
      setTab('layout')
      return
    }
    const ms = path.match(/^\/keyboard\/([^/]+)/)
    if (ms) {
      setSection(unescapeToken(ms[1]))
      setTab('layout')
    }
  }, [])

  const errCount = validation.errors.length
  const warnCount = validation.warnings.length
  const hintCount = validation.hints.length
  const selectedBinding = selectedKey ? getKeyBinding(doc, section, selectedKey) : undefined
  const sectionInfo = sections.find((s) => s.id === section)

  const groups: Array<{ name: string; items: typeof sections }> = []
  for (const s of sections) {
    let g = groups.find((x) => x.name === s.group)
    if (!g) {
      g = { name: s.group, items: [] }
      groups.push(g)
    }
    g.items.push(s)
  }

  return (
    <div className="app-bg flex h-screen flex-col text-slate-100">
      {/* 顶栏 */}
      <header className="flex shrink-0 items-center gap-3 border-b border-white/10 bg-[#0b0e18]/80 px-4 py-2.5 backdrop-blur">
        <div className="flex items-center gap-2.5">
          <img src={logoUrl} alt="XGLayoutKit" className="h-9 w-9 rounded-xl shadow-lg shadow-indigo-950/60" />
          <div className="leading-tight">
            <div className="text-[15px] font-semibold tracking-wide text-white">XGLayoutKit</div>
            <div className="text-[10px] text-slate-400">
              {TARGET_APP} {TARGET_CONSTRAINT} 布局工作台 · v{APP_VERSION}
            </div>
          </div>
        </div>

        <div className="ml-2 hidden min-w-0 flex-1 items-center gap-1.5 lg:flex">
          {projectFile ? (
            <span className="max-w-[280px] truncate rounded-md bg-white/5 px-2 py-1 text-[11px] text-slate-400" title={projectFile}>
              {projectFile}
            </span>
          ) : null}
          {templateId ? (
            <span className="rounded-md bg-white/5 px-2 py-1 text-[11px] text-slate-400">模板：{templateId}</span>
          ) : null}
        </div>

        <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
          <div className="mr-1 flex items-center gap-1.5">
            {errCount > 0 ? (
              <Chip size="sm" variant="soft" color="danger">
                <Chip.Label>✗ {errCount} 错误</Chip.Label>
              </Chip>
            ) : (
              <Chip size="sm" variant="soft" color="success">
                <Chip.Label>✓ 无错误</Chip.Label>
              </Chip>
            )}
            {warnCount > 0 ? (
              <button type="button" onClick={() => setTab('validation')} title="查看校验详情">
                <Chip size="sm" variant="soft" color="warning">
                  <Chip.Label>⚠ {warnCount} 警告</Chip.Label>
                </Chip>
              </button>
            ) : null}
            {hintCount > 0 ? (
              <Chip size="sm" variant="soft" color="default">
                <Chip.Label>{hintCount} 提示</Chip.Label>
              </Chip>
            ) : null}
          </div>
          <Button size="sm" variant="secondary" onPress={() => setShowTemplates(true)}>
            模板
          </Button>
          <span title="打开 YAML 或 XLY 后直接编辑；XLY 会载入包内图片、字体和音效">
            <Button size="sm" variant="secondary" onPress={() => fileInputRef.current?.click()}>
              打开 YAML / XLY
            </Button>
          </span>
          {bridge ? (
            <>
              <Button size="sm" variant="secondary" onPress={handleOpenProject}>
                打开工程
              </Button>
              <Button size="sm" variant="secondary" onPress={handleSaveProject}>
                保存
              </Button>
            </>
          ) : null}
          <Button size="sm" variant="primary" onPress={() => exportYaml(false)}>
            导出 YAML
          </Button>
          <span title="打包为 XimeGboard 布局包 .xly（xime.custom.yaml + themes/fonts/sounds 资源）">
            <Button size="sm" variant="secondary" onPress={exportXly}>
              导出 XLY
            </Button>
          </span>
          <span title="仅导出相对 XimeGboard 1.5.0 内置基座的差异">
            <Button size="sm" variant="ghost" onPress={() => exportYaml(true)}>
              导出增量
            </Button>
          </span>
          <input
            ref={fileInputRef}
            type="file"
            accept=".yaml,.yml,.txt,.xly,.zip"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              void handleImportFile(f)
              e.target.value = ''
            }}
          />
        </div>
      </header>

      <main className="flex min-h-0 flex-1 overflow-hidden">
        {/* 左侧：键盘段导航 */}
        <aside className="flex w-56 shrink-0 flex-col border-r border-white/10 bg-[#0c0f1b]/70">
          <div className="flex-1 overflow-y-auto p-2.5">
            <div className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">键盘段</div>
            {groups.map((g) => (
              <div key={g.name} className="mb-2.5">
                <div className="mb-1 px-1.5 text-[10px] text-slate-500">{g.name}</div>
                <div className="space-y-0.5">
                  {g.items.map((s) => {
                    const active = s.id === section
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setSection(s.id)
                          setSelectedKey(null)
                          setTab('layout')
                        }}
                        className={cx(
                          'flex w-full items-center justify-between gap-1 rounded-lg px-2 py-1.5 text-left text-xs transition-colors',
                          active
                            ? 'bg-indigo-500/20 text-white shadow-[inset_0_0_0_1px_rgba(129,140,248,0.35)]'
                            : 'text-slate-300 hover:bg-white/[0.05] hover:text-white',
                        )}
                      >
                        <span className="truncate">{s.label}</span>
                        <code className={cx('shrink-0 text-[9px]', active ? 'text-indigo-300' : 'text-slate-600')}>{s.id}</code>
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
          <div className="border-t border-white/10 p-2.5 text-[10px] leading-relaxed text-slate-500">
            <div>
              目标：XimeGboard ≥ {TARGET_VERSION}（当前版本 {TARGET_VERSION}）
            </div>
            <div className="mt-1">
              默认基座：XimeGboard 内置 xime.yaml；单符号长按按上滑或下滑方向同步。
            </div>
            {symbolWarnings.length ? (
              <Button size="sm" variant="secondary" className="mt-2 w-full text-xs" onPress={handleUnifySymbols}>
                统一符号（{symbolWarnings.length} 处）
              </Button>
            ) : null}
          </div>
        </aside>

        {/* 中间：工作区 */}
        <section className="flex min-w-0 flex-1 flex-col">
          <Tabs
            {...({
              selectedKey: tab,
              onSelectionChange: (k: any) => {
                if (k !== null && k !== undefined) setTab(String(k) as TabKey)
              },
            } as any)}
            variant="secondary"
            className="flex min-h-0 flex-1 flex-col"
          >
            <Tabs.ListContainer className="shrink-0 border-b border-white/10 px-4 pt-1">
              <Tabs.List aria-label="工作区">
                <Tabs.Tab id="layout" className="text-xs">
                  布局与手势
                </Tabs.Tab>
                <Tabs.Tab id="appearance" className="text-xs">
                  外观与元数据
                </Tabs.Tab>
                <Tabs.Tab id="yaml" className="text-xs">
                  YAML 源文
                </Tabs.Tab>
                <Tabs.Tab id="validation" className="text-xs">
                  校验 {errCount + warnCount > 0 ? `(${errCount + warnCount})` : ''}
                </Tabs.Tab>
              </Tabs.List>
            </Tabs.ListContainer>

            <Tabs.Panel id="layout" className="min-h-0 flex-1 overflow-y-auto p-4">
              <LayoutPanel
                config={doc}
                section={section}
                selectedKey={selectedKey}
                onSelect={setSelectedKey}
                dispatch={dispatch}
                toast={showToast}
                previewDark={previewDark}
                previewTablet={previewTablet}
                onPreviewDark={setPreviewDark}
                onPreviewTablet={setPreviewTablet}
                assetUrls={assetUrls}
              />
            </Tabs.Panel>

            <Tabs.Panel id="appearance" className="min-h-0 flex-1 overflow-y-auto p-4">
              <AppearancePanel
                config={doc}
                dispatch={dispatch}
                assets={assets}
                assetUrls={assetUrls}
                onAddAssetFiles={onAddAssetFiles}
                onPickAssetFile={onPickAssetFile}
                onRemoveAsset={onRemoveAsset}
                toast={showToast}
              />
            </Tabs.Panel>

            <Tabs.Panel id="yaml" className="min-h-0 flex-1 overflow-y-auto p-4">
              <div className="flex h-full flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="secondary" onPress={handleFormat}>
                    格式化
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onPress={() => {
                      void navigator.clipboard?.writeText(yamlText)
                      showToast('已复制 YAML 到剪贴板')
                    }}
                  >
                    复制
                  </Button>
                  <span className="text-[11px] text-slate-500">
                    文本修改即时解析；解析失败时保留上一个有效配置并显示错误。导出会重新规范化格式。
                  </span>
                </div>
                {yamlError ? (
                  <div className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                    YAML 解析失败：{yamlError}
                  </div>
                ) : null}
                <div className="min-h-0 flex-1">
                  <TextArea
                    {...({
                      value: yamlText,
                      onChange: (e: any) => handleYamlChange(e.target.value),
                      spellCheck: false,
                      'aria-label': 'YAML 源文',
                      className: 'h-[calc(100vh-230px)] w-full resize-none rounded-xl font-mono text-[12px] leading-relaxed text-slate-200',
                    } as any)}
                  />
                </div>
              </div>
            </Tabs.Panel>

            <Tabs.Panel id="validation" className="min-h-0 flex-1 overflow-y-auto p-4">
              <ValidationPanel validation={validation} onJump={jumpToPath} onUnifySymbols={handleUnifySymbols} />
            </Tabs.Panel>
          </Tabs>
        </section>

        {/* 右侧：键位检查器 */}
        {tab === 'layout' && selectedKey ? (
          <aside className="glass-card flex w-[380px] shrink-0 flex-col border-y-0 border-r-0 border-l border-white/10 !bg-[#0c0f1b]/85">
            <KeyInspector
              config={doc}
              section={section}
              keyId={selectedKey}
              onClose={() => setSelectedKey(null)}
              dispatch={dispatch}
              toast={showToast}
              assetUrls={assetUrls}
            />
          </aside>
        ) : tab === 'layout' ? (
          <aside className="flex w-[300px] shrink-0 flex-col items-center justify-center border-l border-white/10 bg-[#0c0f1b]/50 p-6 text-center">
            <div className="mb-2 text-3xl">⌨️</div>
            <div className="text-sm text-slate-300">点击左侧键盘预览或行布局中的键位</div>
            <div className="mt-1 text-xs leading-relaxed text-slate-500">
              在检查器中编辑点按、上下滑符号、四向滑动与外观覆盖。
            </div>
            <div className="mt-3 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] leading-relaxed text-slate-400">
              当前段：{sectionInfo ? sectionInfo.label : section}
              {selectedBinding ? '' : ' · 尚未选中键位'}
            </div>
          </aside>
        ) : null}
      </main>

      <TemplateModal
        open={showTemplates}
        currentTemplateId={templateId}
        onClose={() => setShowTemplates(false)}
        onPick={pickTemplate}
      />

      {toast ? (
        <div className="pointer-events-none fixed bottom-6 right-6 z-50 max-w-md rounded-xl border border-indigo-400/30 bg-[#11152a]/95 px-4 py-2.5 text-xs text-slate-100 shadow-2xl backdrop-blur">
          {toast}
        </div>
      ) : null}
    </div>
  )
}

