import { useEffect, useState, type ReactNode } from 'react'
import { Input, Label, ListBox, Select } from '@heroui/react'
import { formatColorHex, fromCssColor, parseColorNumber, toCssColor } from '../lib/color'

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

interface CommitInputProps {
  value: string | number | undefined | null
  onCommit: (value: string) => boolean | void
  placeholder?: string
  ariaLabel?: string
  className?: string
  inputClassName?: string
  type?: 'text' | 'number'
  disabled?: boolean
}

/** 失焦 / 回车时提交的输入框；提交返回 false 时回退显示。 */
export function CommitInput({ value, onCommit, placeholder, ariaLabel, className, inputClassName, type = 'text', disabled }: CommitInputProps) {
  const shown = value === undefined || value === null ? '' : String(value)
  const [local, setLocal] = useState(shown)
  useEffect(() => {
    setLocal(shown)
  }, [shown])
  return (
    <div className={className}>
      <Input
        aria-label={ariaLabel ?? placeholder ?? '输入'}
        type={type}
        value={local}
        disabled={disabled}
        placeholder={placeholder}
        className={cx('w-full rounded-lg bg-white/5 text-sm text-slate-100 placeholder:text-slate-500', inputClassName)}
        onChange={(e) => setLocal(e.target.value)}
        onBlur={() => {
          if (local !== shown) {
            const ok = onCommit(local)
            if (ok === false) setLocal(shown)
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          if (e.key === 'Escape') setLocal(shown)
        }}
      />
    </div>
  )
}

interface SelectOption {
  id: string
  label: string
}

interface SelectFieldProps {
  label?: string
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  className?: string
  ariaLabel?: string
  disabled?: boolean
  placeholder?: string
}

export function SelectField({ label, value, options, onChange, className, ariaLabel, disabled, placeholder }: SelectFieldProps) {
  return (
    <Select
      {...({
        selectedKey: options.some((o) => o.id === value) ? value : null,
        onSelectionChange: (key: any) => {
          if (key !== null && key !== undefined) onChange(String(key))
        },
        isDisabled: disabled,
        className: cx('w-full', className),
        'aria-label': ariaLabel ?? label ?? '选择',
      } as any)}
    >
      {label ? <Label className="mb-1 block text-xs text-slate-400">{label}</Label> : null}
      <Select.Trigger className="w-full rounded-lg bg-white/5 text-sm text-slate-100">
        <Select.Value />
        <Select.Indicator />
      </Select.Trigger>
      <Select.Popover>
        <ListBox>
          {options.map((o) => (
            <ListBox.Item key={o.id} id={o.id} textValue={o.label}>
              {o.label}
              <ListBox.ItemIndicator />
            </ListBox.Item>
          ))}
        </ListBox>
      </Select.Popover>
    </Select>
  )
}

interface ColorInputProps {
  value: number | string | undefined | null
  onCommit: (value: number | undefined) => void
  allowEmpty?: boolean
  ariaLabel?: string
}

/** 颜色输入：文本框（0xAARRGGBB / #RRGGBB）+ 原生取色器。 */
export function ColorInput({ value, onCommit, allowEmpty = true, ariaLabel }: ColorInputProps) {
  const num = parseColorNumber(value as any)
  const text = num === null ? '' : formatColorHex(num)
  return (
    <div className="flex items-center gap-2">
      <input
        type="color"
        aria-label={`${ariaLabel ?? '颜色'} 取色器`}
        className="h-8 w-9 shrink-0 cursor-pointer rounded-md border border-white/10 bg-transparent p-0.5"
        value={toCssColor(num)}
        onChange={(e) => onCommit(fromCssColor(e.target.value, num))}
      />
      <CommitInput
        value={text}
        ariaLabel={ariaLabel ?? '颜色值'}
        placeholder="0xRRGGBB"
        className="flex-1"
        inputClassName="font-mono text-xs"
        onCommit={(raw) => {
          const t = raw.trim()
          if (t === '') {
            if (allowEmpty) {
              onCommit(undefined)
              return true
            }
            return false
          }
          const parsed = parseColorNumber(t)
          if (parsed === null) return false
          onCommit(parsed)
          return true
        }}
      />
    </div>
  )
}

export function SectionTitle({ children, extra }: { children: ReactNode; extra?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h3 className="text-sm font-semibold tracking-wide text-slate-100">{children}</h3>
      {extra}
    </div>
  )
}

export function GroupLabel({ children }: { children: ReactNode }) {
  return <div className="mb-2 text-[11px] font-medium uppercase tracking-wider text-slate-500">{children}</div>
}
