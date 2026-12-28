import { useState } from 'react'
import { Button, Chip } from '@heroui/react'
import { ACTIONS, MAX_LONG_PRESS_VALUES } from '../core'
import { normalizeAction, normalizeLongPress, serializeAction, type NormalizedAction } from '../core/gestures'
import { CommitInput, SelectField, cx } from './common'
import { ActionForm } from './ActionForm'

interface Props {
  raw: any
  swipeSymbol: string | null
  onChange: (next: any | null) => void
}

const VALUE_ACTION_OPTIONS = [
  { id: '__none', label: '（无动作）' },
  ...ACTIONS.map((a) => ({ id: a.id, label: `${a.id} · ${a.label}` })),
]

function editValue(cur: NormalizedAction, patch: Partial<NormalizedAction> & { action?: string | null }): any {
  const action = patch.action !== undefined ? patch.action : cur.action
  const label = patch.label !== undefined ? patch.label : cur.label
  const value = patch.value !== undefined ? patch.value : cur.value
  const next: NormalizedAction = {
    ...cur,
    raw: undefined,
    origString: false,
    use: undefined,
    label,
    value,
    action,
    actionSpecified: action !== 'commit',
    shorthand:
      action === 'commit' &&
      label === value &&
      value !== '' &&
      !(value.startsWith('@') && value.length > 1),
  }
  return serializeAction('long_press', next)
}

export function LongPressEditor({ raw, swipeSymbol, onChange }: Props) {
  const [newValue, setNewValue] = useState('')
  const lp = normalizeLongPress(raw)

  if (lp.form === 'none') {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="secondary"
          onPress={() => onChange({ display: 'bubble', values: swipeSymbol ? [swipeSymbol] : [] })}
        >
          ＋ 添加长按{swipeSymbol ? `（符号 ${swipeSymbol}）` : ''}
        </Button>
        <span className="text-[11px] text-slate-500">未配置长按</span>
      </div>
    )
  }

  if (lp.form === 'invalid') {
    return (
      <div className="space-y-2">
        <div className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
          {lp.invalidReason ?? '长按结构非法'}
        </div>
        <Button size="sm" variant="secondary" onPress={() => onChange({ display: 'bubble', values: swipeSymbol ? [swipeSymbol] : [] })}>
          重置为候选列表
        </Button>
      </div>
    )
  }

  if (lp.form === 'single') {
    return (
      <div className="space-y-2">
        <div className="text-[11px] text-slate-500">单项长按动作（不弹气泡、长按直接执行）</div>
        <ActionForm
          slot="long_press"
          raw={raw}
          onChange={(next) => {
            if (next === null) {
              onChange(null)
              return
            }
            if (typeof next === 'string' || typeof next === 'number') {
              onChange({ label: String(next), action: 'commit', value: String(next), ...(raw?.bubble === false ? { bubble: false } : {}) })
            } else {
              onChange(next)
            }
          }}
        />
      </div>
    )
  }

  const rawObj = (lp.raw && typeof lp.raw === 'object' && !Array.isArray(lp.raw) ? lp.raw : {}) as Record<string, any>
  const rawValues: any[] = Array.isArray(rawObj.values) ? rawObj.values : []

  const commitValues = (values: any[]) => {
    const out: Record<string, any> = { ...rawObj, values }
    if (!out.display) delete out.display
    if (out.display === 'bubble') delete out.display
    onChange(out)
  }

  const setDisplayBubble = () => {
    const out: Record<string, any> = { ...rawObj }
    delete out.display
    out.values = rawValues
    onChange(out)
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Chip size="sm" variant="soft" color="default">
            <Chip.Label>气泡候选 {rawValues.length}/{MAX_LONG_PRESS_VALUES}</Chip.Label>
          </Chip>
          {lp.display !== 'bubble' ? (
            <button type="button" onClick={setDisplayBubble} className="text-[11px] text-amber-300 underline-offset-2 hover:underline">
              display={lp.display} 仅支持 bubble（点击改回）
            </button>
          ) : null}
        </div>
        <Button size="sm" variant="ghost" className="text-xs text-rose-300" onPress={() => onChange(null)}>
          清除长按
        </Button>
      </div>

      <div className="space-y-2">
        {rawValues.map((rv, i) => {
          const v = normalizeAction(rv, 'long_press')
          const actionVal = v.action === null ? '__none' : v.action ?? 'commit'
          const showValue = actionVal === 'command' || actionVal === 'switch_route' || actionVal === 'repeat_space' || actionVal === 'commit'
          return (
            <div key={i} className={cx('rounded-lg border border-white/10 bg-white/[0.02] p-2')}>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11px] text-slate-500">第 {i + 1} 项{rv && typeof rv === 'object' && !Array.isArray(rv) && rv.action === 'smart_quote' ? '（智能双引号）' : ''}{rv && typeof rv === 'object' && !Array.isArray(rv) && rv.action === 'smart_single_quote' ? '（智能单引号）' : ''}</span>
                <button
                  type="button"
                  title="移除该项"
                  className="rounded px-1.5 text-xs text-rose-300 hover:bg-rose-500/10"
                  onClick={() => commitValues(rawValues.filter((_, idx) => idx !== i))}
                >
                  ✕
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="mb-0.5 text-[10px] text-slate-500">显示文本 label</div>
                  <CommitInput
                    value={v.label}
                    placeholder="气泡显示的文字"
                    onCommit={(text) => {
                      const nextVal = editValue(v, { label: text, value: v.value === v.label || v.value === '' ? text : v.value })
                      commitValues(rawValues.map((x, idx) => (idx === i ? nextVal : x)))
                      return true
                    }}
                  />
                </div>
                <div>
                  <div className="mb-0.5 text-[10px] text-slate-500">动作 action</div>
                  <SelectField
                    value={actionVal}
                    options={VALUE_ACTION_OPTIONS}
                    onChange={(act) => {
                      const nextVal = editValue(v, { action: act === '__none' ? null : act })
                      commitValues(rawValues.map((x, idx) => (idx === i ? nextVal : x)))
                    }}
                    ariaLabel="长按候选项动作"
                  />
                </div>
                {showValue ? (
                  <div className="col-span-2">
                    <div className="mb-0.5 text-[10px] text-slate-500">上屏值 value（留空时用显示文本）</div>
                    <CommitInput
                      value={v.value}
                      placeholder={actionVal === 'commit' ? '与显示文本一致可留空' : 'command / switch_route 的值'}
                      onCommit={(text) => {
                        const nextVal = editValue(v, { value: text })
                        commitValues(rawValues.map((x, idx) => (idx === i ? nextVal : x)))
                        return true
                      }}
                    />
                  </div>
                ) : null}
              </div>
            </div>
          )
        })}
        {rawValues.length === 0 ? (
          <div className="rounded-lg border border-dashed border-white/10 px-3 py-4 text-center text-xs text-slate-500">
            暂无长按候选，在下方输入符号添加
          </div>
        ) : null}
      </div>

      <div className="flex items-center gap-2">
        <CommitInput
          value={newValue}
          placeholder="新候选文本 / 符号，如 1 或 。"
          className="flex-1"
          onCommit={(text) => {
            const t = text.trim()
            if (!t) return false
            if (rawValues.length >= MAX_LONG_PRESS_VALUES) return false
            commitValues([...rawValues, t])
            setNewValue('')
            return true
          }}
        />
        <Button
          size="sm"
          variant="secondary"
          isDisabled={!newValue.trim() || rawValues.length >= MAX_LONG_PRESS_VALUES}
          onPress={() => {
            const t = newValue.trim()
            if (!t) return
            commitValues([...rawValues, t])
            setNewValue('')
          }}
        >
          添加候选
        </Button>
      </div>

      <div className="flex items-center gap-2">
        <span className="text-[11px] text-slate-500">默认高亮下标 default_index</span>
        <CommitInput
          value={lp.defaultIndex ?? ''}
          placeholder="留空"
          className="w-24"
          onCommit={(text) => {
            const out: Record<string, any> = { ...rawObj, values: rawValues }
            const t = text.trim()
            if (t === '') delete out.default_index
            else {
              const n = Number(t)
              if (!Number.isInteger(n)) return false
              out.default_index = n
            }
            onChange(out)
            return true
          }}
        />
      </div>
    </div>
  )
}
