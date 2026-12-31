import { useEffect, useState } from 'react'
import { Button, Chip, Disclosure, Label } from '@heroui/react'
import {
  COMMON_SYMBOLS,
  BUILTIN_SOUNDS,
  normalizeAssetPath,
  analyzeKeySymbols,
  getKeyBinding,
  keyDisplayLabel,
  keyBindingPointer,
  setKeySymbol,
  symbolSwipeSlot,
  type SymbolSwipeSlot,
} from '../core'
import type { ConfigOp } from '../core/pointer'
import { formatColorHex, parseColorNumber } from '../lib/color'
import { ActionForm } from './ActionForm'
import { LongPressEditor } from './LongPressEditor'
import { CommitInput, SectionTitle, SelectField, cx } from './common'
import { isAudioAsset } from '../lib/assets'

interface Props {
  config: any
  section: string
  keyId: string
  onClose: () => void
  dispatch: (ops: ConfigOp[]) => void
  toast: (msg: string) => void
  assetUrls: Record<string, string>
}

const SLOT_LABELS: Record<string, string> = {
  tap: '点按 tap',
  double_tap: '双击 double_tap',
  swipe_up: '上滑 swipe_up',
  swipe_down: '下滑 swipe_down',
  swipe_left: '左滑 swipe_left',
  swipe_right: '右滑 swipe_right',
}

const COLOR_BINDING_FIELDS = ['background', 'background_dark', 'text_color', 'text_color_dark'] as const

export function KeyInspector({ config, section, keyId, onClose, dispatch, toast, assetUrls }: Props) {
  const soundAssets = Object.keys(assetUrls).filter((p) => p.startsWith('sounds/'))
  const binding = getKeyBinding(config, section, keyId)
  const [direction, setDirection] = useState<{ key: string; slot: SymbolSwipeSlot } | null>(null)
  const keyPath = keyBindingPointer(section, keyId)
  const slot = direction?.key === keyPath ? direction.slot : symbolSwipeSlot(binding)
  const slotLabel = slot === 'swipe_up' ? '上滑' : '下滑'
  const symbol = analyzeKeySymbols(binding, slot)
  const initialSymbol = symbol.swipeSymbol ?? symbol.longPressSymbol ?? ''
  const [symbolInput, setSymbolInput] = useState(initialSymbol)
  const [showAllSymbols, setShowAllSymbols] = useState(false)

  useEffect(() => {
    setSymbolInput(initialSymbol)
  }, [section, keyId, slot, initialSymbol])

  if (!binding) {
    return (
      <div className="p-4">
        <div className="mb-2 text-sm font-medium text-slate-200">键位 {keyId}</div>
        <p className="mb-3 text-xs text-slate-500">该键位在当前段没有 keys 配置（XimeGboard 会用内置默认或键名兜底）。</p>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="primary"
            onPress={() => {
              dispatch([{ op: 'set', path: keyBindingPointer(section, keyId), value: { tap: keyId } }])
              toast(`已创建键位 ${keyId}`)
            }}
          >
            创建默认键位 tap: {keyId}
          </Button>
          <Button size="sm" variant="ghost" onPress={onClose}>
            关闭
          </Button>
        </div>
      </div>
    )
  }

  const setBinding = (next: Record<string, any>) => {
    dispatch([{ op: 'set', path: keyBindingPointer(section, keyId), value: next }])
  }

  const setKeySymbolFromUi = (value: string) => {
    const result = setKeySymbol(binding, value, { slot })
    if (result.binding && result.changed) setBinding(result.binding)
    if (result.note) toast(result.note)
    setSymbolInput(value)
  }

  const commitColorField = (field: string, raw: string) => {
    const next = { ...binding }
    const t = raw.trim()
    if (t === '') {
      delete next[field]
      setBinding(next)
      return true
    }
    const parsed = parseColorNumber(t)
    if (parsed !== null) next[field] = parsed
    else next[field] = t
    setBinding(next)
    return true
  }

  const colorFieldValue = (field: string): string => {
    const v = binding[field]
    if (typeof v === 'number') return formatColorHex(v)
    return v === undefined || v === null ? '' : String(v)
  }

  const otherSlots = ['swipe_up', 'swipe_down', 'swipe_left', 'swipe_right', 'double_tap'] as const

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-white">
            键位检查器 · <span className="text-indigo-300">{keyDisplayLabel(config, section, keyId)}</span>
          </div>
          <div className="text-[11px] text-slate-500">
            {section} / keys / {keyId}
          </div>
        </div>
        <button type="button" onClick={onClose} className="ml-2 rounded-md px-2 py-1 text-xs text-slate-400 hover:bg-white/10 hover:text-white">
          收起
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {/* 划动 / 长按符号 */}
        <div className="rounded-xl border border-indigo-400/25 bg-indigo-500/[0.08] p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-indigo-200">划动 / 长按符号</span>
            {symbol.mode === 'symbol' ? (
              symbol.consistent ? (
                <Chip size="sm" variant="soft" color="success">
                  <Chip.Label>{slotLabel} = 长按</Chip.Label>
                </Chip>
              ) : (
                <Chip size="sm" variant="soft" color="warning">
                  <Chip.Label>不一致</Chip.Label>
                </Chip>
              )
            ) : (
              <Chip size="sm" variant="soft" color="default">
                <Chip.Label>
                  {symbol.mode === 'variants' ? '长按：多候选' : symbol.mode === 'action' ? '长按：动作' : symbol.mode === 'invalid' ? '长按：非法' : '无长按'}
                </Chip.Label>
              </Chip>
            )}
          </div>
          <div className="mb-2">
            <SelectField
              ariaLabel="符号划动方向"
              value={slot}
              options={[{ id: 'swipe_up', label: '上滑' }, { id: 'swipe_down', label: '下滑' }]}
              onChange={(v) => setDirection({ key: keyPath, slot: v as SymbolSwipeSlot })}
            />
          </div>
          <div className="flex items-center gap-2">
            <CommitInput
              value={symbolInput}
              placeholder="输入符号（如 1 @ ？）"
              className="flex-1"
              ariaLabel={`${slotLabel}与长按符号`}
              onCommit={(v) => {
                setKeySymbolFromUi(v.trim())
                return true
              }}
            />
            <Button size="sm" variant="primary" onPress={() => setKeySymbolFromUi(symbolInput.trim())}>
              应用
            </Button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            {(showAllSymbols ? COMMON_SYMBOLS : COMMON_SYMBOLS.slice(0, 16)).map((s, i) => (
              <button
                key={`${s}-${i}`}
                type="button"
                onClick={() => setKeySymbolFromUi(s)}
                className={cx(
                  'h-7 min-w-7 rounded-md border px-1.5 text-xs',
                  symbolInput === s
                    ? 'border-indigo-400 bg-indigo-500/30 text-white'
                    : 'border-white/10 bg-white/[0.04] text-slate-200 hover:border-indigo-400/50',
                )}
              >
                {s}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setShowAllSymbols((v) => !v)}
              className="h-7 rounded-md px-1.5 text-[11px] text-slate-400 hover:text-slate-200"
            >
              {showAllSymbols ? '收起' : '更多…'}
            </button>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
            {symbol.mode === 'symbol'
              ? symbol.consistent
                ? `${slotLabel}符号与长按符号保持一致；编辑时同步写入 ${slot} 与 long_press。`
                : `当前不一致：${slotLabel}「${symbol.swipeSymbol ?? '无'}」/ 长按「${symbol.longPressSymbol ?? '无'}」。应用即同步两者。`
              : symbol.mode === 'variants'
                ? `长按为多候选项，编辑符号只修改 ${slot}。`
                : symbol.mode === 'action'
                  ? `长按为动作菜单或单动作，编辑符号只修改 ${slot}。`
                  : `编辑符号将写入 ${slot}。`}
          </p>
        </div>

        {/* 点按 */}
        <div>
          <SectionTitle>点按 tap</SectionTitle>
          <ActionForm
            slot="tap"
            raw={binding.tap}
            onChange={(raw) => {
              const next = { ...binding }
              if (raw === null) delete next.tap
              else next.tap = raw
              setBinding(next)
            }}
          />
        </div>

        {/* 长按 */}
        <div>
          <SectionTitle>长按 long_press</SectionTitle>
          <LongPressEditor
            raw={binding.long_press}
            swipeSymbol={symbolInput || symbol.swipeSymbol}
            onChange={(next) => {
              const nb = { ...binding }
              if (next === null) delete nb.long_press
              else nb.long_press = next
              setBinding(nb)
            }}
          />
        </div>

        {/* 其他手势 */}
        <div>
          <SectionTitle>其他手势</SectionTitle>
          <div className="space-y-1.5">
            {otherSlots.map((slot) => (
              <Disclosure key={slot}>
                <Disclosure.Heading>
                  <Disclosure.Trigger className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-left text-xs text-slate-200">
                    <span>{SLOT_LABELS[slot]}</span>
                    <Disclosure.Indicator className="text-slate-400" />
                  </Disclosure.Trigger>
                </Disclosure.Heading>
                <Disclosure.Content>
                  <Disclosure.Body className="pt-2">
                    <ActionForm
                      slot={slot}
                      raw={(binding as any)[slot]}
                      onChange={(raw) => {
                        const next = { ...binding }
                        if (raw === null) delete next[slot]
                        else next[slot] = raw
                        setBinding(next)
                      }}
                    />
                  </Disclosure.Body>
                </Disclosure.Content>
              </Disclosure>
            ))}
          </div>
        </div>

        {/* 键位属性与外观覆盖 */}
        <Disclosure>
          <Disclosure.Heading>
            <Disclosure.Trigger className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-left text-xs text-slate-200">
              <span>键位属性 / 外观覆盖</span>
              <Disclosure.Indicator className="text-slate-400" />
            </Disclosure.Trigger>
          </Disclosure.Heading>
          <Disclosure.Content>
            <Disclosure.Body className="pt-2">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <div className="mb-1 text-[11px] text-slate-400">宽度权重 width</div>
                  <CommitInput
                    value={binding.width ?? ''}
                    placeholder="默认"
                    onCommit={(v) => {
                      const next = { ...binding }
                      const t = v.trim()
                      if (t === '') delete next.width
                      else {
                        const n = Number(t)
                        if (!Number.isFinite(n) || n <= 0) return false
                        next.width = n
                      }
                      setBinding(next)
                      return true
                    }}
                  />
                </div>
                <div>
                  <div className="mb-1 text-[11px] text-slate-400">圆角 corner_radius</div>
                  <CommitInput
                    value={binding.corner_radius ?? ''}
                    placeholder="沿用键盘级"
                    onCommit={(v) => {
                      const next = { ...binding }
                      const t = v.trim()
                      if (t === '') delete next.corner_radius
                      else {
                        const n = Number(t)
                        if (!Number.isInteger(n) || n < 0) return false
                        next.corner_radius = n
                      }
                      setBinding(next)
                      return true
                    }}
                  />
                </div>
                {COLOR_BINDING_FIELDS.map((f) => (
                  <div key={f}>
                    <div className="mb-1 text-[11px] text-slate-400">{f}</div>
                    <CommitInput
                      value={colorFieldValue(f)}
                      placeholder="0xRRGGBB / 主题色记号"
                      inputClassName="font-mono text-xs"
                      onCommit={(v) => commitColorField(f, v)}
                    />
                  </div>
                ))}
                <div className="col-span-2 rounded-lg border border-white/10 bg-white/[0.03] p-2.5">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400">按键音效 sound</span>
                    {typeof binding.sound === 'string' && isAudioAsset(binding.sound) && assetUrls[normalizeAssetPath(binding.sound) ?? ''] ? (
                      <audio controls src={assetUrls[normalizeAssetPath(binding.sound) ?? '']} className="h-6 w-40" preload="none" />
                    ) : null}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <SelectField
                      value={binding.sound ?? '__default'}
                      options={[
                        { id: '__default', label: '内置默认（按按键 id）' },
                        ...BUILTIN_SOUNDS.map((n) => ({ id: n, label: `${n}` })),
                        { id: 'none', label: 'none · 静音' },
                        ...soundAssets.map((p) => ({ id: p, label: p })),
                        ...(typeof binding.sound === 'string' &&
                        binding.sound &&
                        !(BUILTIN_SOUNDS as readonly string[]).includes(binding.sound) &&
                        binding.sound !== 'none' &&
                        !soundAssets.includes(binding.sound)
                          ? [{ id: binding.sound, label: binding.sound }]
                          : []),
                      ]}
                      onChange={(v) => {
                        const next = { ...binding }
                        if (v === '__default') delete next.sound
                        else next.sound = v
                        setBinding(next)
                      }}
                      ariaLabel="按键音效"
                    />
                    <CommitInput
                      value={binding.sound ?? ''}
                      placeholder="sounds/click.ogg 或 none"
                      inputClassName="font-mono text-xs"
                      onCommit={(v) => {
                        const next = { ...binding }
                        if (v.trim() === '') delete next.sound
                        else next.sound = v.trim()
                        setBinding(next)
                        return true
                      }}
                    />
                  </div>
                  <div className="mt-1 text-[10px] text-slate-500">
                    内置名 standard / delete / space / enter、none 静音，或相对 rime/ 的音频路径（sounds/…，单文件 ≤256KB、≤2 秒）；自定义音频可在「外观与元数据 → 资源文件」添加。
                  </div>
                </div>
                <div>
                  <div className="mb-1 text-[11px] text-slate-400">按压气泡文字</div>
                  <CommitInput
                    value={binding.press_bubble_text ?? ''}
                    placeholder="默认沿用键面文字"
                    onCommit={(v) => {
                      if (v.trim() === '') dispatch([{ op: 'remove', path: `${keyPath}/press_bubble_text` }])
                      else dispatch([{ op: 'set', path: `${keyPath}/press_bubble_text`, value: v }])
                      return true
                    }}
                  />
                </div>
                <div>
                  <div className="mb-1 text-[11px] text-slate-400">图标 icon</div>
                  <CommitInput
                    value={binding.icon ?? ''}
                    placeholder="相对 rime/ 的图标路径"
                    onCommit={(v) => {
                      const next = { ...binding }
                      if (v.trim() === '') delete next.icon
                      else next.icon = v.trim()
                      setBinding(next)
                      return true
                    }}
                  />
                </div>
              </div>
            </Disclosure.Body>
          </Disclosure.Content>
        </Disclosure>

        <div className="flex justify-end">
          <Button
            size="sm"
            variant="ghost"
            className="text-xs text-rose-300"
            onPress={() => {
              dispatch([{ op: 'remove', path: keyBindingPointer(section, keyId) }])
              onClose()
              toast(`已移除键位绑定 ${keyId}（layout.rows 中的位置保留）`)
            }}
          >
            移除键位绑定
          </Button>
        </div>
      </div>
    </div>
  )
}
