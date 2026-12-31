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
  resolveThemes,
  resolveThemeForMode,
  resolvePalette,
  resolveBackgroundRender,
  resolveKeyImageSources,
  resolveKeyStyle,
  resolveGlass,
  resolveSectionMetrics,
  rowWidthFraction,
  keyFaceGestureHints,
  buildXly,
  readXly,
  normalizeXlyEntryPath,
  resolvePressBubble,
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

  it('主题目录与调色板解析对齐 XimeGboard（内置主题 + color_schemes 覆盖 + scoping）', () => {
    const cfg = buildDefaultTemplate()
    const catalog = resolveThemes(cfg)
    expect(catalog.scoped).toBe(false)
    expect(catalog.ids).toContain('gboard_black')
    expect(catalog.ids).toContain('glass_gradient')
    expect(catalog.ids).not.toContain('qq')
    const scheme = resolveThemeForMode(cfg, catalog, false)
    expect(scheme.id).toBe('gboard_black')
    const light = resolvePalette(cfg, scheme, false)
    expect(light.keyboardBgColor).toBe(0xffe0e2e6)
    expect(light.keyBg).toBe(0xffffffff)
    expect(light.specialKeyBg).toBe(0xffcfd4df)
    expect(light.accentKeyBg).toBe(0xff1a73e8)
    expect(light.accentKeyText).toBe(0xffffffff)
    const dark = resolvePalette(cfg, scheme, true)
    expect(dark.keyboardBgColor).toBe(0xff161616)
    expect(dark.keyBg).toBe(0xff4e4e50)
    expect(dark.specialKeyBg).toBe(0xff282828)
    expect(dark.accentKeyBg).toBe(0xff282828)
    expect(dark.accentKeyText).toBe(0xfff2f2f2)
    const gradientScheme = catalog.map.glass_gradient
    expect(gradientScheme.keyboardBackground?.type).toBe('gradient')
    const spec = resolveBackgroundRender(gradientScheme.keyboardBackground, false, gradientScheme.keyboardBgLight)
    expect(spec.kind).toBe('gradient')
    expect(spec.gradientCss).toContain('linear-gradient')
  })

  it('color_schemes 覆盖内置主题与自定义主题解析；未继承时 scoping 告警', () => {
    const cfg = buildDefaultTemplate()
    cfg.color_schemes = {
      ...cfg.color_schemes,
      gboard_black: {
        name: '我的黑',
        keyboard_background: { type: 'gradient', angle: 90, colors: [0x112233, 0x445566] },
        primary_color: 0xffaa2200,
      },
      my_own: {
        name: '我的主题',
        primary_color: 0xff336699,
        key_bg_color: 0xfffff0e0,
        keyboard_background: { type: 'image', src: 'themes/bg.png', fit: 'cover', overlay_alpha: 0.3 },
      },
    }
    const catalog = resolveThemes(cfg)
    const g = catalog.map.gboard_black
    expect(g.name).toBe('我的黑')
    expect(g.accentLight).toBe(0xffaa2200)
    expect(g.keyboardBackground?.type).toBe('gradient')
    expect(g.keyBgLight).toBe(0xffffffff)
    expect(g.keyBgDark).toBe(0x60ffffff)
    const own = catalog.map.my_own
    expect(own.name).toBe('我的主题')
    expect(own.keyBgLight).toBe(0xfffff0e0)
    expect(own.accentLight).toBe(0xff336699)
    expect(own.keyboardBackground?.src).toBe('themes/bg.png')
    cfg.style.inherit_default_color_schemes = false
    const scoped = resolveThemes(cfg)
    expect(scoped.scoped).toBe(true)
    expect(scoped.ids.sort()).toEqual(['dynamic', 'gboard_black', 'my_own'].sort())
    const v = validateConfig(cfg)
    expect(v.warnings.some((w) => w.code === 'color-scheme-scope')).toBe(true)
    cfg.style.inherit_default_color_schemes = true
    expect(validateConfig(cfg).warnings.some((w) => w.code === 'color-scheme-scope')).toBe(false)
  })

  it('背景渲染参数：纯色/渐变/图片 fit、遮罩、平移、模糊', () => {
    expect(resolveBackgroundRender({ type: 'solid', color: 0x112233, color_dark: 0x445566 }, false)).toEqual({ kind: 'solid', color: 0xff112233 })
    expect(resolveBackgroundRender({ type: 'solid', color: 0x112233, color_dark: 0x445566 }, true)).toEqual({ kind: 'solid', color: 0xff445566 })
    const grad = resolveBackgroundRender({ type: 'gradient', angle: 90, colors: [0xff0000, 0x00ff00], colors_dark: [0x000000, 0x111111] }, false)
    expect(grad.kind).toBe('gradient')
    expect(grad.gradientCss).toContain('linear-gradient(180.00deg')
    const img = resolveBackgroundRender(
      { type: 'image', src: 'themes/a.png', src_dark: 'themes/a_dark.png', fit: 'contain', overlay_alpha: 0.35, overlay_alpha_dark: 0.5, offset_x: 0.2, offset_y: 0.8, mask_blur_radius: 12 },
      true,
    )
    expect(img).toMatchObject({ kind: 'image', srcPath: 'themes/a_dark.png', fit: 'contain', overlayAlpha: 0.5, offsetX: 0.2, offsetY: 0.8, blurRadius: 12 })
    expect(resolveBackgroundRender({ type: 'image', src: '' }, false, 0xffabcdef)).toEqual({ kind: 'solid', color: 0xffabcdef })
  })

  it('玻璃参数、键帽背景图优先级与键位外观覆盖', () => {
    const cfg = buildDefaultTemplate()
    const catalog = resolveThemes(cfg)
    const scheme = resolveThemeForMode(cfg, catalog, false)
    expect(resolveGlass(cfg, false).active).toBe(false)
    cfg.keyboard.background = { alpha: 60, alpha_dark: 80, blur_radius: 24, corner_radius: 16 }
    cfg.keyboard.key.alpha = 70
    cfg.keyboard.key.rim = 0.5
    const glassLight = resolveGlass(cfg, false)
    expect(glassLight.configured).toBe(true)
    expect(glassLight.active).toBe(true)
    expect(glassLight.backgroundOpacity).toBeCloseTo(0.6)
    expect(glassLight.keyOpacity).toBeCloseTo(0.7)
    expect(glassLight.blurRadiusDp).toBe(24)
    expect(glassLight.topCornerRadiusDp).toBe(16)
    expect(resolveGlass(cfg, true).backgroundOpacity).toBeCloseTo(0.8)
    cfg.keyboard.key.background_image = 'themes/global.9.png'
    cfg.keyboard.key.background_image_dark = 'themes/global_dark.9.png'
    cfg.keyboard.key.background_image_special = 'themes/special.9.png'
    expect(resolveKeyImageSources(cfg, scheme, false)).toEqual({ regular: 'themes/global.9.png', special: 'themes/special.9.png' })
    expect(resolveKeyImageSources(cfg, scheme, true).regular).toBe('themes/global_dark.9.png')
    const schemeWithImage = { ...scheme, keyBackground: { type: 'image', src: 'themes/theme_keys.9.png', src_dark: 'themes/theme_keys_dark.9.png' } }
    expect(resolveKeyImageSources(cfg, schemeWithImage, false).regular).toBe('themes/theme_keys.9.png')
    expect(resolveKeyImageSources(cfg, schemeWithImage, true).regular).toBe('themes/theme_keys_dark.9.png')
    const palette = resolvePalette(cfg, scheme, false)
    const style = resolveKeyStyle({ background: '0x112233' }, false, palette)
    expect(style.bg).toBe(0xff112233)
    expect(style.fg).toBe(0xffe8eaed)
    expect(resolveKeyStyle({ background: 'accent' }, false, palette).bg).toBe(palette.accent)
    expect(resolveKeyStyle({ background: '0xffffff', text_color: '0x123456' }, false, palette)).toMatchObject({ bg: 0xffffffff, fg: 0xff123456 })
    const v = validateConfig(cfg)
    expect(v.errors.length).toBe(0)
    expect(v.warnings.some((w) => w.path.startsWith('/keyboard/key/background_image'))).toBe(false)
    expect(v.warnings.some((w) => w.path.startsWith('/keyboard/background'))).toBe(false)
  })

  it('尺寸/圆角/间距与手机/平板档；行宽对齐策略', () => {
    const cfg = buildDefaultTemplate()
    const phone = resolveSectionMetrics(cfg, 'qwerty', false)
    expect(phone.cornerRadius).toBe(8)
    expect(phone.spacingX).toBe(2)
    expect(phone.spacingY).toBe(4.25)
    const tablet = resolveSectionMetrics(cfg, 'qwerty_tablet', true)
    expect(tablet.cornerRadius).toBeGreaterThanOrEqual(14)
    expect(tablet.spacingX).toBe(4)
    expect(tablet.spacingY).toBe(6)
    cfg.keyboard.key.qwerty = { corner_radius: 4, spacing_x: 1, spacing_y: 2 }
    expect(resolveSectionMetrics(cfg, 'qwerty', false)).toMatchObject({ cornerRadius: 4, spacingX: 1, spacingY: 2 })
    cfg.keyboard.key.t9_tablet = { spacing_x: 5, spacing_y: 7, corner_radius: 18 }
    const t9t = resolveSectionMetrics(cfg, 't9', true)
    expect(t9t).toMatchObject({ spacingX: 5, spacingY: 7, cornerRadius: 18 })
    const qwertyRows = cfg.keyboard.qwerty.layout.rows
    expect(rowWidthFraction({ keys: qwertyRows[0] }, 10, 'uniform')).toBe(1)
    expect(rowWidthFraction({ keys: qwertyRows[1] }, 10, 'uniform')).toBeCloseTo(0.9)
    expect(rowWidthFraction({ keys: qwertyRows[1] }, 10, 'stretch')).toBe(1)
    expect(rowWidthFraction({ keys: qwertyRows[3] }, 10, 'uniform')).toBe(1)
    expect(rowWidthFraction({ keys: qwertyRows[1], width: 0.7 }, 10, 'stretch')).toBe(0.7)
  })

  it('键面提示口径：中文角标取长按首项 / 英文取上滑；下滑只显示 label；图标键不显示左右滑', () => {
    const cfg = buildDefaultTemplate()
    const q = cfg.keyboard.qwerty.keys.q
    const zh = keyFaceGestureHints(q, { isAsciiMode: false })
    expect(zh.swipeUp).toBe('1')
    const z = cfg.keyboard.qwerty.keys.z
    expect(keyFaceGestureHints(z, { isAsciiMode: false }).swipeUp).toBe('‘’')
    expect(keyFaceGestureHints(cfg.keyboard.qwerty_en.keys.q, { isAsciiMode: true }).swipeUp).toBe('1')
    expect(keyFaceGestureHints(q, { isAsciiMode: false }).swipeDown).toBeUndefined()
    const del = keyFaceGestureHints(cfg.keyboard.qwerty.keys.delete, { isAsciiMode: false, isFunctionKey: true })
    expect(del.swipeUp).toBe('上滑清空')
    expect(del.swipeDown).toBe('下滑撤回')
    expect((del as any).swipeLeft).toBeUndefined()
  })

  it('XLY 布局包构建/解析与路径白名单校验', () => {
    const yaml = stringifyConfigYaml(buildDefaultTemplate())
    const bg = new Uint8Array([1, 2, 3, 4])
    const snd = new Uint8Array([5, 6, 7])
    const built = buildXly(yaml, [['themes/bg.png', bg], ['sounds/click.ogg', snd], ['fonts/a.ttf', new Uint8Array([9])]])
    expect(built.entries).toContain('xime.custom.yaml')
    expect(built.warnings.length).toBe(0)
    const read = readXly(built.bytes)
    expect(read.isZip).toBe(true)
    expect(read.entries.sort()).toEqual(['fonts/a.ttf', 'sounds/click.ogg', 'themes/bg.png', 'xime.custom.yaml'].sort())
    expect(read.config.keyboard.qwerty.layout.rows.length).toBe(4)
    expect(Array.from(read.assets.get('themes/bg.png')!)).toEqual([1, 2, 3, 4])
    expect(normalizeXlyEntryPath('other/file.txt').ok).toBe(false)
    expect(normalizeXlyEntryPath('../themes/x.png').ok).toBe(false)
    expect(normalizeXlyEntryPath('themes/../x.png').ok).toBe(false)
    expect(normalizeXlyEntryPath('/themes/x.png')).toMatchObject({ ok: true, path: 'themes/x.png' })
    expect(() => buildXly(yaml, [['evil/hack.sh', new Uint8Array([1])]])).toThrow()
    const raw = readXly(new TextEncoder().encode('metadata:\n  app_name: Xime\n'))
    expect(raw.isZip).toBe(false)
    expect(raw.config.metadata.app_name).toBe('Xime')
    const bigSound = new Uint8Array(300 * 1024)
    const warned = buildXly(yaml, [['sounds/big.ogg', bigSound]])
    expect(warned.warnings.some((w) => w.includes('超过单文件上限'))).toBe(true)
    expect(() => readXly(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0, 0]))).toThrow()
  })

  it('新增外观/音效结构校验（背景、键帽图、玻璃、sound）', () => {
    const cfg = buildDefaultTemplate()
    cfg.color_schemes.test_bg = {
      name: '测试',
      primary_color: 0xff112233,
      keyboard_background: { type: 'image', src: '', fit: 'bad', overlay_alpha: 2 },
      key_background: { type: 'gradient', colors: [0xff0000] },
      candidate_bar_background: { type: 'weird' },
    }
    cfg.keyboard.key.background_image = 123
    cfg.keyboard.background = { alpha: 200, blur_radius: -1, foo: 1 }
    cfg.keyboard.qwerty.keys.q.sound = '../evil.ogg'
    cfg.keyboard.qwerty.keys.w.sound = 'click.txt'
    const v = validateConfig(cfg)
    const codes = [...v.errors, ...v.warnings].map((i) => `${i.code}:${i.path}`)
    expect(codes).toContain('required:/color_schemes/test_bg/keyboard_background/src')
    expect(codes).toContain('enum:/color_schemes/test_bg/keyboard_background/fit')
    expect(codes).toContain('range:/color_schemes/test_bg/keyboard_background/overlay_alpha')
    expect(codes).toContain('required:/color_schemes/test_bg/key_background/colors')
    expect(codes).toContain('enum:/color_schemes/test_bg/candidate_bar_background/type')
    expect(codes).toContain('type:/keyboard/key/background_image')
    expect(codes.some((x) => x.startsWith('range:/keyboard/background/alpha'))).toBe(true)
    expect(codes.some((x) => x.startsWith('unknown-field:/keyboard/background/foo'))).toBe(true)
    expect(codes).toContain('sound-path:/keyboard/qwerty/keys/q/sound')
    expect(codes).toContain('sound-ext:/keyboard/qwerty/keys/w/sound')
  })
})


describe('布局外观与手势继承', () => {
  it('局部布局继承 Gboard 气泡并保留配色和工具栏覆盖', () => {
    const base = parseBaseConfig()
    base.candidate_bar_icons = { toolbar_icons: { emoji: 'themes/base.png', clipboard: 'themes/clip.png' } }
    const config = mergeConfigs(base, {
      keyboard: { bubble: { shape: 'rounded', width: 72, text_size: 24, bold: false }, qwerty: { keys: { q: { press_bubble_text: '提示' } } } },
      candidate_bar_icons: { toolbar_icons: { emoji: 'themes/custom.png' } },
    })
    const q = getKeyBinding(config, 'qwerty', 'q')!
    expect(q.tap).toBe('q')
    expect(config.keyboard.bubble.gap).toBe(4)
    expect(config.candidate_bar_icons.toolbar_icons).toEqual({ emoji: 'themes/custom.png', clipboard: 'themes/clip.png' })
    const bubble = resolvePressBubble(config, q, 'Q')
    expect(bubble).toMatchObject({ shape: 'rounded', width: 72, text: '提示', textSize: 24, bold: false, tailRatio: 0 })
    const patch = diffFromBase(base, config)
    expect(patch.keyboard.qwerty.keys.q).toEqual({ press_bubble_text: '提示' })
    const result = readXly(buildXly(stringifyConfigYaml(patch)).bytes)
    expect(mergeConfigs(base, result.config)).toEqual(config)
  })

  it('下滑符号编辑与一致性同步使用已有方向并保护其他手势', () => {
    const binding = { tap: 'q', swipe_up: { action: 'copy' }, swipe_down: '!', long_press: { values: ['?'] } }
    expect(analyzeKeySymbols(binding).slot).toBe('swipe_down')
    const edited = setKeySymbol(binding, '#')
    expect(edited.binding?.swipe_up).toEqual({ action: 'copy' })
    expect(edited.binding?.swipe_down).toBe('#')
    expect(edited.binding?.long_press.values).toEqual(['#'])
    const cfg = { keyboard: { qwerty: { keys: { q: binding } } } }
    const synced = syncSymbolsInConfig(cfg)
    expect(synced.config.keyboard.qwerty.keys.q.swipe_down).toBe('!')
    expect(synced.config.keyboard.qwerty.keys.q.long_press.values).toEqual(['!'])
    expect(setKeySymbol(binding, '#', { slot: 'swipe_up' }).changed).toBe(false)
    const disabled = { keyboard: { symbol_swipe_direction: 'disabled', qwerty: { keys: { q: { long_press: { values: ['!'] } } } } } }
    expect(syncSymbolsInConfig(disabled).changes).toEqual([])
  })

  it('气泡非法尺寸回退并校验，暗色颜色和按键气泡开关生效', () => {
    const config = { keyboard: { bubble: { shape: 'circle', width: 999, background: 0xff123456, background_dark: 0xffabcdef } } }
    expect(resolvePressBubble(config, {}, 'q', true)).toMatchObject({ width: 48, background: 0xffabcdef, circular: true })
    expect(resolvePressBubble(config, { tap: { bubble: false } }, 'q').visible).toBe(false)
    expect(resolvePressBubble({ keyboard: { bubble: { shape: 'none' } } }, {}, 'q').visible).toBe(false)
    expect(validateConfig(config).warnings.some(w => w.path === '/keyboard/bubble/width')).toBe(true)
  })
})
