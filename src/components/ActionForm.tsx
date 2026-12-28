import { Button, Label, Switch } from '@heroui/react'
import { ACTIONS, ACTION_MAP, COMMANDS, DISPLAY_MODES, SWITCH_ROUTES, defaultActionForSlot } from '../core'
import { normalizeAction, serializeAction, type ActionInput, type NormalizedAction } from '../core/gestures'
import { CommitInput, SelectField } from './common'

interface Props {
  slot: string
  raw: any
  onChange: (raw: any | null) => void
  compact?: boolean
  hideIfEmpty?: boolean
}

const ACTION_OPTIONS = [
  { id: '__none', label: '（无动作 null）' },
  ...ACTIONS.map((a) => ({ id: a.id, label: `${a.id} · ${a.label}` })),
]

const DISPLAY_OPTIONS = DISPLAY_MODES.map((d) => ({
  id: d,
  label: d === 'key' ? 'key（印在键面）' : d === 'bubble' ? 'bubble（仅气泡）' : 'both（键面+气泡）',
}))

/** 单个手势槽位编辑器：显示文本 / 动作 / 上屏值 / 显示方式 / 气泡。 */
export function ActionForm({ slot, raw, onChange, hideIfEmpty }: Props) {
  const def = defaultActionForSlot(slot)
  if (hideIfEmpty && raw === undefined) return null
  const cur = normalizeAction(raw, slot)
  const actionValue = cur.use ? '__none' : cur.action === null ? '__none' : cur.action ?? def
  const info = ACTION_MAP[actionValue]
  const valueKind = info?.valueKind ?? 'text'

  const emit = (patch: Partial<NormalizedAction> & { action?: string | null }) => {
    const action = patch.action !== undefined ? patch.action : cur.action
    const label = patch.label !== undefined ? patch.label : cur.label
    const value = patch.value !== undefined ? patch.value : cur.value
    const display = patch.display !== undefined ? patch.display : cur.display
    const displaySpecified = patch.display !== undefined ? true : cur.displaySpecified
    const bubble = patch.bubble !== undefined ? patch.bubble : cur.bubble
    const bubbleSpecified = patch.bubble !== undefined ? true : cur.bubbleSpecified
    const next: NormalizedAction = {
      raw: undefined,
      origString: false,
      use: undefined,
      label,
      icon: cur.icon,
      action,
      actionSpecified: action !== def || action === null || cur.actionSpecified,
      value,
      display,
      displaySpecified,
      bubble,
      bubbleSpecified,
      shorthand:
        action === def &&
        label === value &&
        value !== '' &&
        !(value.startsWith('@') && value.length > 1) &&
        !displaySpecified &&
        !bubbleSpecified,
    }
    const out = serializeAction(slot, next)
    onChange(out)
  }

  const clearField = () => onChange(null)

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div>
          <div className="mb-1 text-[11px] text-slate-400">显示文本 label</div>
          <CommitInput value={cur.label} placeholder="键面/气泡文字" onCommit={(v) => { emit({ label: v }); return true }} />
        </div>
        <div>
          <div className="mb-1 text-[11px] text-slate-400">动作 action</div>
          <SelectField
            value={actionValue}
            options={ACTION_OPTIONS}
            onChange={(v) => emit({ action: v === '__none' ? null : v })}
            ariaLabel={`${slot} action`}
          />
        </div>
        {valueKind === 'none' ? null : valueKind === 'command' ? (
          <div>
            <div className="mb-1 text-[11px] text-slate-400">命令 command</div>
            <SelectField
              value={cur.value}
              options={[...new Set([...(cur.value ? [cur.value] : []), ...COMMANDS])].map((c) => ({ id: c, label: c }))}
              onChange={(v) => emit({ value: v })}
              ariaLabel={`${slot} command`}
            />
          </div>
        ) : valueKind === 'route' ? (
          <div>
            <div className="mb-1 text-[11px] text-slate-400">面板 switch_route</div>
            <SelectField
              value={cur.value}
              options={SWITCH_ROUTES.map((r) => ({ id: r, label: r }))}
              onChange={(v) => emit({ value: v })}
              ariaLabel={`${slot} route`}
            />
          </div>
        ) : (
          <div>
            <div className="mb-1 text-[11px] text-slate-400">
              上屏值 value{valueKind === 'repeat_space' ? '（次数，默认 5）' : ''}
            </div>
            <CommitInput
              value={cur.value}
              placeholder={valueKind === 'optional_text' ? '留空用显示文本' : '上屏/输入内容'}
              onCommit={(v) => { emit({ value: v }); return true }}
            />
          </div>
        )}
      </div>
      <div className="mt-2.5 grid grid-cols-1 items-end gap-2.5 sm:grid-cols-2">
        <div>
          <div className="mb-1 text-[11px] text-slate-400">提示显示位置 display</div>
          <SelectField
            value={cur.display}
            options={DISPLAY_OPTIONS}
            onChange={(v) => emit({ display: v })}
            ariaLabel={`${slot} display`}
          />
        </div>
        <div className="flex items-center justify-between gap-2 pb-1">
          <Switch
            {...({
              isSelected: cur.bubble,
              onChange: (checked: boolean) => emit({ bubble: checked }),
            } as any)}
          >
            <Switch.Control>
              <Switch.Thumb />
            </Switch.Control>
            <Switch.Content>
              <Label className="text-xs text-slate-300">弹气泡 bubble</Label>
            </Switch.Content>
          </Switch>
          <Button size="sm" variant="ghost" onPress={clearField} className="text-xs text-rose-300">
            清除
          </Button>
        </div>
      </div>
    </div>
  )
}
