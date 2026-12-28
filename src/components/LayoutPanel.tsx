import { useMemo, useState } from 'react'
import { Button, Chip } from '@heroui/react'
import {
  addKeyOp,
  addRowOp,
  getRows,
  getSection,
  isPlainObject,
  keyDisplayLabel,
  moveKeyOp,
  removeKeyOp,
  removeRowOp,
  rowEntryId,
  sectionLabel,
  sectionSupportsButtonLayout,
  sectionTypeOf,
  setRowAlignOp,
  validateConfig,
  resolveThemes,
  resolveThemeForMode,
} from '../core'
import type { ConfigOp } from '../core/pointer'
import { KeyboardPreview, missingPreviewImages } from './KeyboardPreview'
import { SelectField, cx } from './common'

interface Props {
  config: any
  section: string
  selectedKey: string | null
  onSelect: (keyId: string | null) => void
  dispatch: (ops: ConfigOp[]) => void
  toast: (msg: string) => void
  previewDark: boolean
  previewTablet: boolean
  onPreviewDark: (v: boolean) => void
  onPreviewTablet: (v: boolean) => void
  assetUrls: Record<string, string>
}

const ROW_ALIGN_OPTIONS = [
  { id: 'uniform', label: 'uniform（按列对齐，行居中）' },
  { id: 'stretch', label: 'stretch（行内均分铺满）' },
]

const BUTTON_LAYOUT_OPTIONS = [
  { id: 'standard', label: 'standard（标准）' },
  { id: 'compact', label: 'compact（紧凑）' },
]

export function LayoutPanel({ config, section, selectedKey, onSelect, dispatch, toast, previewDark, previewTablet, onPreviewDark, onPreviewTablet, assetUrls }: Props) {
  const [addingRow, setAddingRow] = useState<number | null>(null)
  const [newEntry, setNewEntry] = useState('')
  const sec = getSection(config, section)
  const rows = getRows(config, section)
  const layout = sec?.layout ?? {}
  const type = sectionTypeOf(config, section)
  const schemas: string[] = Array.isArray(sec?.schemas) ? sec.schemas.map(String) : []
  const warnings = validateConfig(config).warnings.filter((w) => w.path.includes(`/keyboard/${section}/keys/${selectedKey ?? '__none__'}/`))
  const themeCatalog = useMemo(() => resolveThemes(config), [config])
  const previewScheme = useMemo(() => resolveThemeForMode(config, themeCatalog, previewDark), [config, themeCatalog, previewDark])
  const missingImages = useMemo(
    () => missingPreviewImages(config, section, previewDark, assetUrls),
    [config, section, previewDark, assetUrls],
  )

  const patchSection = (key: string, value: any) => dispatch([{ op: 'set', path: `/keyboard/${section}/${key}`, value }])

  const handleAddKey = (rowIndex: number) => {
    const raw = newEntry.trim()
    if (!raw) return
    const entry = raw.includes(',') ? raw.split(',').map((s) => s.trim()).filter(Boolean) : raw
    const ops = addKeyOp(config, section, rowIndex, entry)
    dispatch(ops)
    setAddingRow(null)
    setNewEntry('')
    onSelect(rowEntryId(entry))
    toast(`已添加键位 ${rowEntryId(entry)}`)
  }

  const isPanelColumns = Array.isArray(layout.left) || Array.isArray(layout.right)

  return (
    <div className="space-y-4">
      {/* 段头 */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-white">{sectionLabel(section)}</h2>
            <code className="rounded bg-white/5 px-1.5 py-0.5 text-[11px] text-slate-400">{section}</code>
            <Chip size="sm" variant="soft" color="default">
              <Chip.Label>type: {type}</Chip.Label>
            </Chip>
            {schemas.map((s) => (
              <Chip key={s} size="sm" variant="soft" color="accent">
                <Chip.Label>{s}</Chip.Label>
              </Chip>
            ))}
          </div>
          <p className="mt-1 text-xs text-slate-400">
            点击下方键盘键位，在右侧检查器编辑手势与外观。{isPanelColumns ? '当前为三列面板布局（left / rows / right），left/right 列请在 YAML 中编辑。' : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          {sectionSupportsButtonLayout(section) && type === 'full' ? (
            <div className="w-44">
              <SelectField
                label="按键布局 button_layout"
                value={String(sec?.button_layout ?? 'standard')}
                options={BUTTON_LAYOUT_OPTIONS}
                onChange={(v) => patchSection('button_layout', v)}
              />
            </div>
          ) : null}
          {rows.length > 0 ? (
            <div className="w-52">
              <SelectField
                label="行宽对齐 row_align"
                value={String(layout.row_align ?? 'uniform')}
                options={ROW_ALIGN_OPTIONS}
                onChange={(v) => dispatch([setRowAlignOp(section, v as 'uniform' | 'stretch')])}
              />
            </div>
          ) : null}
        </div>
      </div>

      {/* 预览 */}
      <div className="glass-card rounded-2xl p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-medium text-slate-400">键盘预览（同步 XimeGboard 内部主题与外观，点击选键）</div>
            <div className="text-[10px] text-slate-500">
              主题配色：{previewScheme.name}（{previewDark ? '深色' : '浅色'}）· {previewTablet ? '平板档' : '手机档'} · 背景/键帽图/玻璃参数均按当前配置解析
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex overflow-hidden rounded-lg border border-white/10">
              {[
                { v: false, label: '浅色' },
                { v: true, label: '深色' },
              ].map((o) => (
                <button
                  key={String(o.v)}
                  type="button"
                  onClick={() => onPreviewDark(o.v)}
                  className={
                    'px-2.5 py-1 text-[11px] transition-colors ' +
                    (previewDark === o.v ? 'bg-indigo-500/30 text-white' : 'bg-white/[0.03] text-slate-400 hover:text-slate-200')
                  }
                >
                  {o.label}
                </button>
              ))}
            </div>
            <div className="flex overflow-hidden rounded-lg border border-white/10">
              {[
                { v: false, label: '手机' },
                { v: true, label: '平板' },
              ].map((o) => (
                <button
                  key={String(o.v)}
                  type="button"
                  onClick={() => onPreviewTablet(o.v)}
                  className={
                    'px-2.5 py-1 text-[11px] transition-colors ' +
                    (previewTablet === o.v ? 'bg-indigo-500/30 text-white' : 'bg-white/[0.03] text-slate-400 hover:text-slate-200')
                  }
                >
                  {o.label}
                </button>
              ))}
            </div>
            {selectedKey ? (
              <button
                type="button"
                onClick={() => onSelect(null)}
                className="text-xs text-slate-400 hover:text-slate-200"
              >
                取消选中
              </button>
            ) : null}
          </div>
        </div>
        <KeyboardPreview
          config={config}
          section={section}
          selectedKey={selectedKey}
          onSelect={(id) => onSelect(id)}
          isDark={previewDark}
          isTablet={previewTablet}
          assetUrls={assetUrls}
        />
        {missingImages.length ? (
          <div className="mt-3 rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-[11px] leading-relaxed text-amber-200">
            以下图片资源尚未载入，预览已按 XimeGboard 规则回退底色：
            {missingImages.map((m) => (
              <code key={m.src} className="ml-1 rounded bg-black/20 px-1 font-mono text-[10px]">
                {m.path}
              </code>
            ))}
            <div className="mt-1 text-amber-200/80">
              可到「外观与元数据 → 配色方案 / 按键外观」用「选择本地图片…」载入，或导入包含 themes/ 的 .xly 布局包自动带入。
            </div>
          </div>
        ) : null}
        {warnings.length ? (
          <div className="mt-3 rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-[11px] text-amber-200">
            {warnings.map((w, i) => (
              <div key={i}>⚠ {w.message}</div>
            ))}
          </div>
        ) : null}
      </div>

      {/* 行布局编辑 */}
      <div className="glass-card rounded-2xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <div className="text-sm font-medium text-slate-200">行布局编辑</div>
            <div className="text-[11px] text-slate-500">
              选中键位后可 ← → 移动或 ✕ 移除；合并键用逗号输入（如 q,w 生成 qw 键位）。行宽权重可在右侧检查器调整。
            </div>
          </div>
          <Button size="sm" variant="secondary" onPress={() => dispatch([addRowOp(config, section)])}>
            ＋ 添加行
          </Button>
        </div>

        {rows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-xs text-slate-500">
            该段暂无 layout.rows。{section === 'stroke' || section === 'handwriting' ? '（笔画/手写键盘为内置布局，无需 rows）' : '点击右上角「添加行」开始。'}
          </div>
        ) : (
          <div className="space-y-2">
            {rows.map((row: any, ri: number) => {
              const entries: any[] = Array.isArray(row) ? row : []
              return (
                <div key={ri} className="flex items-start gap-2">
                  <span className="w-12 shrink-0 pt-1.5 text-right text-[11px] text-slate-500">第 {ri + 1} 行</span>
                  <div className="flex flex-1 flex-wrap items-center gap-1.5">
                    {entries.map((entry: any, ki: number) => {
                      const id = rowEntryId(entry)
                      const sel = selectedKey === id
                      const label = keyDisplayLabel(config, section, id)
                      return (
                        <div key={`${id}-${ki}`} className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => onSelect(id)}
                            title={Array.isArray(entry) ? `合并键 ${Array.isArray(entry) ? entry.join('+') : ''}（id=${id}）` : `键位 ${id}`}
                            className={cx(
                              'h-8 rounded-lg border px-2 text-xs transition-colors',
                              sel
                                ? 'border-indigo-400 bg-indigo-500/25 text-white'
                                : 'border-white/10 bg-white/[0.04] text-slate-200 hover:border-indigo-400/50',
                            )}
                          >
                            {label}
                            {Array.isArray(entry) ? <span className="ml-1 text-[9px] text-slate-400">合并</span> : null}
                          </button>
                          {sel ? (
                            <span className="flex items-center gap-0.5">
                              <button
                                type="button"
                                title="左移"
                                disabled={ki === 0}
                                className="h-7 w-6 rounded border border-white/10 text-[11px] text-slate-300 hover:bg-white/10 disabled:opacity-30"
                                onClick={() => {
                                  const op = moveKeyOp(config, section, ri, ki, -1)
                                  if (op) dispatch([op])
                                }}
                              >
                                ←
                              </button>
                              <button
                                type="button"
                                title="右移"
                                disabled={ki === entries.length - 1}
                                className="h-7 w-6 rounded border border-white/10 text-[11px] text-slate-300 hover:bg-white/10 disabled:opacity-30"
                                onClick={() => {
                                  const op = moveKeyOp(config, section, ri, ki, 1)
                                  if (op) dispatch([op])
                                }}
                              >
                                →
                              </button>
                              <button
                                type="button"
                                title="从该行移除键位"
                                className="h-7 w-6 rounded border border-rose-400/20 text-[11px] text-rose-300 hover:bg-rose-500/15"
                                onClick={() => {
                                  const op = removeKeyOp(config, section, ri, ki)
                                  if (op) {
                                    dispatch([op])
                                    if (sel) onSelect(null)
                                  }
                                }}
                              >
                                ✕
                              </button>
                            </span>
                          ) : null}
                        </div>
                      )
                    })}
                    {addingRow === ri ? (
                      <span className="flex items-center gap-1">
                        <input
                          autoFocus
                          value={newEntry}
                          onChange={(e) => setNewEntry(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleAddKey(ri)
                            if (e.key === 'Escape') {
                              setAddingRow(null)
                              setNewEntry('')
                            }
                          }}
                          placeholder="键位 id 或 a,b"
                          className="h-8 w-32 rounded-lg border border-indigo-400/50 bg-white/5 px-2 text-xs text-slate-100 outline-none"
                        />
                        <button type="button" onClick={() => handleAddKey(ri)} className="h-8 rounded-lg bg-indigo-500 px-2 text-xs text-white hover:bg-indigo-400">
                          添加
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAddingRow(null)
                            setNewEntry('')
                          }}
                          className="h-8 rounded-lg border border-white/10 px-2 text-xs text-slate-300"
                        >
                          取消
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setAddingRow(ri)
                          setNewEntry('')
                        }}
                        className="h-8 rounded-lg border border-dashed border-white/15 px-2 text-[11px] text-slate-400 hover:border-indigo-400/50 hover:text-slate-200"
                      >
                        ＋ 键
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    title="删除整行"
                    disabled={rows.length <= 1}
                    className="mt-1 h-7 w-7 shrink-0 rounded border border-white/10 text-[11px] text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 disabled:opacity-30"
                    onClick={() => {
                      const op = removeRowOp(config, section, ri)
                      if (op) {
                        dispatch([op])
                        if (selectedKey && entries.some((e: any) => rowEntryId(e) === selectedKey)) onSelect(null)
                      }
                    }}
                  >
                    🗑
                  </button>
                </div>
              )
            })}
          </div>
        )}
        {isPlainObject(sec?.layout) ? (
          <div className="mt-3 text-[11px] text-slate-500">
            {typeof layout.columns === 'number' ? `columns = ${layout.columns}；` : ''}
            rows 修改会整段覆盖基座 rows（XimeGboard 合并语义）。
          </div>
        ) : null}
      </div>
    </div>
  )
}
