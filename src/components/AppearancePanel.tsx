import { Button, Card, Label, Switch } from '@heroui/react'
import { getAt, isPlainObject, parsePointer, pointerToTokens } from '../core'
import { buildPointer, type ConfigOp } from '../core/pointer'
import {
  COLOR_FIELDS,
  FONT_FIELDS,
  KEY_GLOBAL_FIELDS,
  METADATA_FIELDS,
  SHADOW_FIELDS,
  STYLE_FIELDS,
  type FieldDef,
} from '../lib/fields'
import { ColorInput, CommitInput, SelectField } from './common'

interface Props {
  config: any
  dispatch: (ops: ConfigOp[]) => void
}

function toTokens(path: string): string[] {
  if (path.startsWith('/')) return parsePointer(path)
  if (path.includes('/')) return path.split('/').filter(Boolean)
  return pointerToTokens(path)
}

function PanelCard({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return (
    <Card className="glass-card rounded-2xl">
      <Card.Header className="px-4 pt-4">
        <Card.Title className="text-sm font-semibold text-slate-100">{title}</Card.Title>
        {desc ? <Card.Description className="text-[11px] text-slate-500">{desc}</Card.Description> : null}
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

export function AppearancePanel({ config, dispatch }: Props) {
  const getVal = (path: string) => getAt(config, toTokens(path))
  const commitRaw = (path: string, text: string, type: FieldDef['type']): boolean => {
    const tokens = toTokens(path)
    const pointer = buildPointer(tokens)
    const t = text.trim()
    if (t === '') {
      if (type === 'color') {
        dispatch([{ op: 'remove', path: pointer }])
        return true
      }
      if (type === 'number' || type === 'select') {
        dispatch([{ op: 'remove', path: pointer }])
        return true
      }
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
        <CommitInput
          value={shown}
          placeholder={f.placeholder}
          onCommit={(v) => commitRaw(fullPath, v, f.type)}
        />
        {f.help ? <div className="mt-1 text-[10px] text-slate-500">{f.help}</div> : null}
      </div>
    )
  }

  const cs = config?.style?.color_scheme
  const scalarCs = typeof cs === 'string' ? cs : ''
  const lightVal = scalarCs || (isPlainObject(cs) ? String(cs.light ?? '') : '')
  const darkVal = scalarCs || (isPlainObject(cs) ? String(cs.dark ?? '') : '')

  const setScheme = (which: 'light' | 'dark', value: string) => {
    if (scalarCs) {
      const next = which === 'light' ? { light: value, dark: scalarCs } : { light: scalarCs, dark: value }
      dispatch([{ op: 'set', path: '/style/color_scheme', value: next }])
    } else {
      dispatch([{ op: 'set', path: `/style/color_scheme/${which}`, value }])
    }
  }

  const shadowEnabled = getVal('keyboard/shadow/enabled') !== false

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <PanelCard title="元数据 metadata" desc="target: XimeGboard ≥ 1.5.0；app_version 建议保持 >=1.5.0">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {METADATA_FIELDS.map((f) => renderField(f, '/metadata'))}
        </div>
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

      <PanelCard title="主题外观 style" desc="color_scheme 支持标量字符串或 { light, dark } 对象">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <div className="mb-1 text-[11px] text-slate-400">浅色主题 color_scheme.light</div>
            <CommitInput
              value={lightVal}
              placeholder="gboard_black"
              onCommit={(v) => {
                setScheme('light', v.trim())
                return true
              }}
            />
          </div>
          <div>
            <div className="mb-1 text-[11px] text-slate-400">深色主题 color_scheme.dark</div>
            <CommitInput
              value={darkVal}
              placeholder="gboard_black"
              onCommit={(v) => {
                setScheme('dark', v.trim())
                return true
              }}
            />
          </div>
          {STYLE_FIELDS.filter((f) => f.type === 'select').map((f) => renderField(f, '/style'))}
        </div>
        <p className="mt-2 text-[11px] text-slate-500">主题 id 可为内置主题（如 gboard_black / dynamic）或 color_schemes 中定义的 id。</p>
      </PanelCard>

      <PanelCard title="键盘颜色 keyboard.colors" desc="全局后备色；主题 color_schemes 中同名字段优先">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{COLOR_FIELDS.map((f) => renderField(f, '/keyboard/colors'))}</div>
      </PanelCard>

      <PanelCard title="按键与阴影" desc="keyboard.key（全局圆角 / 间距）与 keyboard.shadow">
        <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-3">{KEY_GLOBAL_FIELDS.map((f) => renderField(f, '/keyboard/key'))}</div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="col-span-2 flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 sm:col-span-1">
            <span className="text-xs text-slate-300">启用阴影 enabled</span>
            <Switch
              {...({
                isSelected: shadowEnabled,
                onChange: (checked: boolean) => {
                  dispatch([{ op: 'set', path: '/keyboard/shadow/enabled', value: checked }])
                },
              } as any)}
            >
              <Switch.Control>
                <Switch.Thumb />
              </Switch.Control>
            </Switch>
          </div>
          {SHADOW_FIELDS.filter((f) => f.key !== 'enabled').map((f) => renderField(f, '/keyboard/shadow'))}
        </div>
        <p className="mt-2 text-[11px] text-slate-500">各键盘单独覆盖（keyboard.key.t9 等）与平板档请用 YAML / CLI 编辑。</p>
      </PanelCard>

      <PanelCard title="字体 keyboard.fonts" desc="留空使用系统默认 / 内置 ChaiPUA；路径相对 rime/ 目录">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{FONT_FIELDS.map((f) => renderField(f, '/keyboard/fonts'))}</div>
      </PanelCard>
    </div>
  )
}
