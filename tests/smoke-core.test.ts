import { describe, expect, it } from 'vitest'
import {
  parseYaml,
  stringifyYaml,
  buildDefaultTemplate,
  buildGboardSymbolsTemplate,
  validateConfig,
  analyzeKeySymbols,
  setKeySymbol,
  syncSymbolsInConfig,
  applyOps,
  mergeConfigs,
  diffFromBase,
  parseBaseConfig,
  getKeyBinding,
  rowEntryId,
  stringifyConfigYaml,
} from '../src/core'

describe('核心配置模型', () => {
  it('内置基座可解析且包含 XimeGboard 各键盘段', () => {
    const cfg = parseBaseConfig()
    expect(cfg.keyboard.qwerty.layout.rows.length).toBe(4)
    expect(cfg.keyboard.t9.layout.rows.length).toBe(4)
    expect(cfg.keyboard.qwerty_14.layout.rows[0][0]).toEqual(['q', 'w'])
  })

  it('默认模板符合 XimeGboard >= 1.5.0 元数据', () => {
    const tpl = buildDefaultTemplate()
    expect(tpl.metadata.app_version).toBe('>=1.5.0')
    expect(tpl.metadata.generator).toContain('XGLayoutKit')
    expect(tpl.metadata.platform).toBe('android')
  })

  it('YAML 往返保留数值与字符串 y/n', () => {
    const yaml = stringifyYaml({ a: 'y', b: 'n', c: 0xffffff, d: { values: ['1', '0'] } })
    const parsed = parseYaml(yaml)
    expect(parsed.ok).toBe(true)
    expect(parsed.value!.a).toBe('y')
    expect(parsed.value!.c).toBe(0xffffff)
    expect(parsed.value!.d.values[0]).toBe('1')
  })

  it('ops set/remove/add 工作正常', () => {
    const doc = { keyboard: { qwerty: { keys: { q: { tap: 'q' } }, layout: { rows: [['q']] } } } }
    const r1 = applyOps(doc, [{ op: 'set', path: '/keyboard/qwerty/keys/q/swipe_up', value: '1' }])
    expect(r1.ok).toBe(true)
    expect((r1.doc as any).keyboard.qwerty.keys.q.swipe_up).toBe('1')
    const r2 = applyOps(r1.doc, [{ op: 'remove', path: '/keyboard/qwerty/keys/q/swipe_up' }])
    expect((r2.doc as any).keyboard.qwerty.keys.q.swipe_up).toBeUndefined()
    const r3 = applyOps(r2.doc, [{ op: 'insert', path: '/keyboard/qwerty/layout/rows/0/0', value: 'w' }])
    expect((r3.doc as any).keyboard.qwerty.layout.rows[0]).toEqual(['w', 'q'])
    // 原始文档不被修改
    expect((doc as any).keyboard.qwerty.keys.q.swipe_up).toBeUndefined()
  })

  it('符号一致性：中文键上滑与长按同步，英文变体不误伤', () => {
    const cfg = buildDefaultTemplate()
    const q = getKeyBinding(cfg, 'qwerty', 'q')
    expect(analyzeKeySymbols(q).consistent).toBe(true)
    const res = setKeySymbol(q, '!')
    expect(res.binding!.swipe_up).toBe('!')
    expect(res.binding!.long_press).toEqual({ values: ['!'] })
    // 英文键长按是字母变体，仅改上滑
    const enQ = getKeyBinding(cfg, 'qwerty_en', 'q')
    const enRes = setKeySymbol(enQ, '#')
    expect(enRes.binding!.swipe_up).toBe('#')
    expect(enRes.binding!.long_press!.values).toEqual(['q', 'Q'])
    // 中文 z 保留智能单引号
    const z = getKeyBinding(cfg, 'qwerty', 'z')
    const zRes = setKeySymbol(z, '「')
    expect(zRes.binding!.swipe_up).toBe('「')
    expect(zRes.binding!.long_press!.values).toEqual(['「', { label: '‘’', action: 'smart_single_quote' }])
  })

  it('默认基座存在 m 键符号不一致告警，syncSymbols 可修复', () => {
    const cfg = buildDefaultTemplate()
    const v = validateConfig(cfg)
    expect(v.valid).toBe(true)
    expect(v.warnings.some((w) => w.code === 'symbol-mismatch' && w.path.includes('/keys/m/'))).toBe(true)
    const synced = syncSymbolsInConfig(cfg)
    expect(synced.changes.length).toBeGreaterThan(0)
    const m = getKeyBinding(synced.config, 'qwerty', 'm')
    expect(m!.swipe_up).toBe('\\')
    expect(m!.long_press!.values).toEqual(['\\'])
    expect(validateConfig(synced.config).warnings.some((w) => w.code === 'symbol-mismatch')).toBe(false)
  })

  it('Gboard 模板统一单字母键符号', () => {
    const cfg = buildGboardSymbolsTemplate()
    expect(getKeyBinding(cfg, 'qwerty', 'q')!.swipe_up).toBe('1')
    expect(getKeyBinding(cfg, 'qwerty_en', 'a')!.swipe_up).toBe('@')
    expect(getKeyBinding(cfg, 'qwerty_en', 'a')!.long_press!.values).toEqual(['@'])
    const z = getKeyBinding(cfg, 'qwerty', 'z')
    expect(z!.long_press!.values[0]).toBe('、')
    expect((z!.long_press!.values[1] as any).action).toBe('smart_single_quote')
  })

  it('merge：按键级整体替换，仅外观覆盖保留基座手势；schemas 并集', () => {
    const base = parseBaseConfig()
    const custom = {
      keyboard: {
        qwerty: {
          schemas: ['custom_schema'],
          keys: {
            q: { tap: 'x' },
            a: { background: '0x112233' },
          },
          layout: { rows: [['q', 'w']] },
        },
      },
      correction: { schemas: ['extra'] },
    }
    const merged = mergeConfigs(base, custom)
    expect(merged.keyboard.qwerty.keys.q.tap).toBe('x')
    expect(merged.keyboard.qwerty.keys.q.swipe_up).toBeUndefined()
    expect(merged.keyboard.qwerty.keys.a.swipe_up).toBe('@')
    expect(merged.keyboard.qwerty.keys.a.background).toBe('0x112233')
    expect(merged.keyboard.qwerty.layout.rows).toEqual([['q', 'w']])
    expect(merged.correction.schemas).toContain('extra')
    // diff 仅输出差异
    const diff = diffFromBase(base, merged)
    expect(diff.keyboard.qwerty.keys.q).toEqual({ tap: 'x' })
    expect(diff.keyboard.qwerty.keys.a).toEqual({ background: '0x112233' })
    expect(diff.correction.schemas).toEqual(['extra'])
  })

  it('合并键 id 拼接', () => {
    expect(rowEntryId(['q', 'w'])).toBe('qw')
    expect(rowEntryId('enter')).toBe('enter')
  })

  it('导出 YAML 对 Kaml 严格解析器安全（:) 等含冒号字符串强制加引号）', () => {
    const tpl = buildDefaultTemplate()
    const yaml = stringifyConfigYaml(tpl)
    // XimeGboard 使用 Kaml，flow 序列中的 :) :( :D :P 必须被引号包裹
    expect(yaml).toContain('":)"')
    expect(yaml).toContain('":("')
    expect(yaml).toContain('":D"')
    expect(yaml).toContain('":P"')
    expect(yaml).not.toMatch(/\[\s*\^_\^,\s*:\)/)
    const reparsed = parseYaml(yaml)
    expect(reparsed.ok).toBe(true)
    const values = (reparsed.value as any).keyboard.qwerty.keys.period.long_press.values
    expect(values).toEqual(tpl.keyboard.qwerty.keys.period.long_press.values)
    // 普通字母 y / n 不再被多余加引号（行布局保持紧凑）
    expect(yaml).toMatch(/rows: \[ \[ q, w, e, r, t, y, u, i, o, p \]/)
  })
})
