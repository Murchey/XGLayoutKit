import {
  getKeyBinding,
  getPanelLayout,
  getRows,
  getSection,
  keyDisplayLabel,
  keySwipeDownHint,
  keySwipeUpHint,
  rowEntryId,
  rowEntryParts,
  sectionTypeOf,
} from '../core'
import { cx } from './common'

interface Props {
  config: any
  section: string
  selectedKey: string | null
  onSelect: (keyId: string) => void
}

function PreviewKey({
  config,
  section,
  id,
  flex,
  selectedKey,
  onSelect,
}: {
  config: any
  section: string
  id: string
  flex?: number
  selectedKey: string | null
  onSelect: (id: string) => void
}) {
  const binding = getKeyBinding(config, section, id)
  const label = keyDisplayLabel(config, section, id)
  const up = keySwipeUpHint(config, section, id)
  const down = keySwipeDownHint(config, section, id)
  const isSelected = selectedKey === id
  return (
    <button
      type="button"
      data-selected={isSelected}
      className="kbd-key min-w-[34px] px-1"
      style={{ flex: flex ?? binding?.width ?? 1 }}
      title={`${id}${up ? ` · 上滑 ${up}` : ''}${down ? ` · 下滑 ${down}` : ''}`}
      onClick={() => onSelect(id)}
    >
      {up ? <span className="absolute right-1.5 top-0.5 text-[10px] font-semibold leading-none text-indigo-300">{up}</span> : null}
      <span className={cx('max-w-full truncate text-center font-medium', label.length > 2 ? 'text-[11px]' : 'text-sm')}>{label}</span>
      {down ? (
        <span className="absolute bottom-0.5 left-0 right-0 truncate px-1 text-center text-[9px] leading-none text-slate-400">{down}</span>
      ) : null}
    </button>
  )
}

function RowsGrid({ config, section, rows, selectedKey, onSelect }: Props & { rows: any[] }) {
  if (!rows.length) return null
  return (
    <div className="space-y-1.5">
      {rows.map((row: any, ri: number) => {
        if (!Array.isArray(row)) return null
        return (
          <div key={ri} className="flex items-stretch gap-1.5">
            {row.map((entry: any, ki: number) => {
              const parts = rowEntryParts(entry)
              const id = rowEntryId(entry)
              return (
                <PreviewKey
                  key={id + ki}
                  config={config}
                  section={section}
                  id={id}
                  flex={parts.length > 1 ? 1 : getKeyBinding(config, section, id)?.width ?? 1}
                  selectedKey={selectedKey}
                  onSelect={onSelect}
                />
              )
            })}
          </div>
        )
      })}
    </div>
  )
}

function PanelGrid({ config, section, selectedKey, onSelect }: Props) {
  const { left, rows, right } = getPanelLayout(config, section)
  const renderColumn = (items: any[], side: 'left' | 'right') => (
    <div className="flex w-16 shrink-0 flex-col gap-1.5">
      {items.map((item: any, i: number) => {
        if (Array.isArray(item)) {
          return (
            <div key={i} className="flex flex-1 flex-col gap-1 overflow-hidden rounded-xl border border-white/10">
              {item.map((sub: any, j: number) => {
                const id = String(sub)
                return (
                  <button
                    key={id + j}
                    type="button"
                    data-selected={selectedKey === id}
                    className="kbd-key min-h-[26px] flex-1 rounded-lg text-xs"
                    onClick={() => onSelect(id)}
                  >
                    {id}
                  </button>
                )
              })}
            </div>
          )
        }
        const id = String(item)
        return (
          <PreviewKey
            key={`${side}-${id}-${i}`}
            config={config}
            section={section}
            id={id}
            flex={1}
            selectedKey={selectedKey}
            onSelect={onSelect}
          />
        )
      })}
    </div>
  )
  return (
    <div className="flex gap-1.5">
      {left.length ? renderColumn(left, 'left') : null}
      <div className="min-w-0 flex-1">
        <RowsGrid config={config} section={section} rows={rows} selectedKey={selectedKey} onSelect={onSelect} />
      </div>
      {right.length ? renderColumn(right, 'right') : null}
    </div>
  )
}

const STROKE_ROWS: string[][] = [
  ['一', '丨', '丿'],
  ['丶', '乛', '*'],
  ['分词', '，', '英'],
  ['符号', '123', 'space', '.'],
]

function StrokePreview({ config, section, selectedKey, onSelect }: Props) {
  const side: string[] = Array.isArray(getSection(config, section)?.side_symbols)
    ? getSection(config, section)!.side_symbols.map(String)
    : ['。', '？', '！', '~']
  const allKeys = [...new Set([...STROKE_ROWS.flat(), 'space'])]
  return (
    <div className="space-y-2">
      <div className="flex gap-1.5">
        <div className="flex w-14 shrink-0 flex-col gap-1.5">
          {side.slice(0, 5).map((s) => (
            <div key={s} className="kbd-key kbd-key--ghost min-h-[38px] text-sm text-slate-300">
              {s}
            </div>
          ))}
        </div>
        <div className="flex-1 space-y-1.5">
          {STROKE_ROWS.map((row, ri) => (
            <div key={ri} className="flex gap-1.5">
              {row.map((id) => (
                <PreviewKey key={id} config={config} section={section} id={id} flex={1} selectedKey={selectedKey} onSelect={onSelect} />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="text-[11px] text-slate-500">
        笔画键盘为代码内置布局（上方为实际排布），可点击键位编辑手势；可编辑 keys 与 side_symbols。
        {allKeys.length ? '' : ''}
      </div>
    </div>
  )
}

/** 键盘可视化预览（纯前端渲染，用于点击选键与确认布局）。 */
export function KeyboardPreview({ config, section, selectedKey, onSelect }: Props) {
  const type = sectionTypeOf(config, section)
  const layout = getSection(config, section)?.layout
  if (type === 'handwriting' || section === 'handwriting') {
    return (
      <div className="flex h-36 items-center justify-center rounded-xl border border-dashed border-white/10 text-sm text-slate-500">
        手写键盘无按键布局（由手写识别引擎承载），仅支持 schemas 声明
      </div>
    )
  }
  if (section === 'stroke' || type === 'stroke') {
    return <StrokePreview config={config} section={section} selectedKey={selectedKey} onSelect={onSelect} />
  }
  const rows = getRows(config, section)
  if (rows.length > 0) {
    const left = Array.isArray(layout?.left) ? layout.left : []
    const right = Array.isArray(layout?.right) ? layout.right : []
    if (left.length || right.length) {
      return <PanelGrid config={config} section={section} selectedKey={selectedKey} onSelect={onSelect} />
    }
    return <RowsGrid config={config} section={section} rows={rows} selectedKey={selectedKey} onSelect={onSelect} />
  }
  return (
    <div className="flex h-32 items-center justify-center rounded-xl border border-dashed border-white/10 text-sm text-slate-500">
      该段没有 layout.rows，可在 YAML 或 CLI 中配置布局
    </div>
  )
}
