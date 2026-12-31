import { ACTION_MAP, COMMANDS, SWITCH_ROUTES } from './actions'
import { KEY_ALL_FIELDS, MAX_LONG_PRESS_VALUES, SECTION_TYPES, TARGET_VERSION } from './constants'
import { checkVersionConstraint } from './version'
import { isPlainObject, listSections } from './config'
import { normalizeLongPress, type GestureSlot } from './gestures'
import { analyzeKeySymbols, symbolSwipeSlot } from './symbols'
import { BUBBLE_RANGES, BUBBLE_SHAPES } from './bubble'
import { normalizeAssetPath } from './appearance'

export type Severity = 'error' | 'warning' | 'hint'

export interface Issue {
  path: string
  code: string
  message: string
  severity: Severity
}

export interface ValidationResult {
  valid: boolean
  errors: Issue[]
  warnings: Issue[]
  hints: Issue[]
}

const HEX_RE = /^0[xX][0-9a-fA-F]{1,8}$/
const KEY_COLOR_TOKENS = new Set(['accent', 'primary', 'special', 'key', 'keyboard'])

const SLOTS: GestureSlot[] = ['tap', 'double_tap', 'swipe_up', 'swipe_down', 'swipe_left', 'swipe_right']
const ACTION_FIELDS = new Set(['label', 'action', 'value', 'display', 'bubble', 'icon', 'use'])
const HEX_COLOR_FIELDS = [
  'key_bg_color',
  'key_bg_color_dark',
  'special_key_bg_color',
  'special_key_bg_color_dark',
  'key_text_color',
  'key_text_color_dark',
  'candidate_text_color',
  'candidate_text_color_dark',
  'candidate_bar_bg_color',
  'candidate_bar_bg_color_dark',
  'keyboard_bg_color',
  'keyboard_bg_color_dark',
]

const SCHEME_COLOR_FIELDS = [
  ...HEX_COLOR_FIELDS,
  'primary_color',
  'primary_color_dark',
  'candidate_selected_text_color',
  'candidate_selected_text_color_dark',
  'candidate_selected_bg_color',
  'candidate_selected_bg_color_dark',
]

const BACKGROUND_FIELDS = new Set([
  'type', 'color', 'color_dark', 'colors', 'colors_dark', 'angle', 'src', 'src_dark', 'fit',
  'overlay_alpha', 'overlay_alpha_dark', 'offset_x', 'offset_y', 'mask_blur_radius',
])

const COLOR_SCHEME_FIELDS = new Set([
  'name', 'primary_color', 'primary_color_dark',
  'keyboard_bg_color', 'key_bg_color', 'key_bg_color_dark',
  'special_key_bg_color', 'special_key_bg_color_dark',
  'candidate_bar_bg_color', 'candidate_bar_bg_color_dark',
  'key_text_color', 'key_text_color_dark',
  'candidate_text_color', 'candidate_text_color_dark',
  'candidate_selected_text_color', 'candidate_selected_text_color_dark',
  'candidate_selected_bg_color', 'candidate_selected_bg_color_dark',
  'keyboard_background', 'key_background', 'candidate_bar_background',
  'dynamic_color',
])

const KEY_GLOBAL_FIELDS = new Set([
  'corner_radius', 'spacing_x', 'spacing_y', 'alpha', 'alpha_dark', 'rim',
  'background_image', 'background_image_dark', 'background_image_special', 'background_image_special_dark',
])

function isHexLike(v: any): boolean {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0
  if (typeof v === 'string') return HEX_RE.test(v.trim())
  return false
}

function isKeyColorOrToken(v: any): boolean {
  if (typeof v !== 'string') return false
  const t = v.trim()
  if (!t) return false
  if (HEX_RE.test(t)) return true
  const token = t.toLowerCase().replace(/^theme\./, '')
  return KEY_COLOR_TOKENS.has(token)
}

export function validateConfig(config: any): ValidationResult {
  const errors: Issue[] = []
  const warnings: Issue[] = []
  const hints: Issue[] = []
  const add = (severity: Severity, path: string, code: string, message: string) => {
    const issue: Issue = { path, code, message, severity }
    if (severity === 'error') errors.push(issue)
    else if (severity === 'warning') warnings.push(issue)
    else hints.push(issue)
  }

  if (!isPlainObject(config)) {
    add('error', '', 'root-type', '配置根节点必须是对象（map）')
    return finish()
  }

  const validateColor = (v: any, path: string, label: string) => {
    if (v === undefined) return
    if (!isHexLike(v)) add('error', path, 'color-format', `${label} 需为 0xRRGGBB / 0xAARRGGBB 形式`)
  }

  const validateBackground = (bg: any, path: string, label: string) => {
    if (bg === undefined) return
    if (!isPlainObject(bg)) {
      add('error', path, 'type', `${label} 必须是对象（solid / gradient / image）`)
      return
    }
    for (const k of Object.keys(bg)) {
      if (!BACKGROUND_FIELDS.has(k)) add('warning', `${path}/${k}`, 'unknown-field', `${label} 含未知字段 ${k}`)
    }
    const type = bg.type ?? 'solid'
    if (!['solid', 'gradient', 'image'].includes(type)) {
      add('warning', `${path}/type`, 'enum', `${label}.type 只支持 solid / gradient / image`)
      return
    }
    if (type === 'solid') {
      if (bg.color !== undefined) validateColor(bg.color, `${path}/color`, `${label}.color`)
      if (bg.color_dark !== undefined) validateColor(bg.color_dark, `${path}/color_dark`, `${label}.color_dark`)
      if (bg.color === undefined) add('hint', `${path}/color`, 'required-hint', `${label} 为 solid 但未设置 color`)
    } else if (type === 'gradient') {
      if (!Array.isArray(bg.colors) || bg.colors.length < 2) {
        add('warning', `${path}/colors`, 'required', `${label} 渐变背景需要至少 2 个 colors 断点（否则回退纯色）`)
      } else {
        bg.colors.forEach((c: any, i: number) => validateColor(c, `${path}/colors/${i}`, '渐变断点'))
      }
      if (bg.colors_dark !== undefined) {
        if (!Array.isArray(bg.colors_dark)) add('warning', `${path}/colors_dark`, 'type', 'colors_dark 应为数组')
        else bg.colors_dark.forEach((c: any, i: number) => validateColor(c, `${path}/colors_dark/${i}`, '暗色渐变断点'))
      }
      if (bg.angle !== undefined && typeof bg.angle !== 'number') add('warning', `${path}/angle`, 'type', 'angle 应为数字（角度制）')
    } else {
      if (typeof bg.src !== 'string' || !bg.src.trim()) add('warning', `${path}/src`, 'required', `${label} 图片背景需要 src 路径`)
      if (bg.src_dark !== undefined && typeof bg.src_dark !== 'string') add('warning', `${path}/src_dark`, 'type', 'src_dark 应为字符串')
      if (bg.fit !== undefined && !['cover', 'contain', 'fill', 'fit_width', 'fit_height', 'none'].includes(String(bg.fit))) {
        add('warning', `${path}/fit`, 'enum', 'fit 只支持 cover / contain / fill / fit_width / fit_height / none')
      }
    }
    for (const k of ['overlay_alpha', 'overlay_alpha_dark', 'offset_x', 'offset_y']) {
      if (bg[k] !== undefined && (typeof bg[k] !== 'number' || bg[k] < 0 || bg[k] > 1)) {
        add('warning', `${path}/${k}`, 'range', `${k} 应为 0..1 的数字`)
      }
    }
    if (bg.mask_blur_radius !== undefined && (typeof bg.mask_blur_radius !== 'number' || !Number.isInteger(bg.mask_blur_radius) || bg.mask_blur_radius < 0)) {
      add('warning', `${path}/mask_blur_radius`, 'range', 'mask_blur_radius 应为非负整数（像素）')
    }
  }

  // ── metadata ──
  if (config.metadata !== undefined) {
    if (!isPlainObject(config.metadata)) add('error', '/metadata', 'type', 'metadata 必须是对象')
    else {
      const meta = config.metadata
      if (meta.app_version !== undefined) {
        if (typeof meta.app_version !== 'string' && typeof meta.app_version !== 'number') {
          add('error', '/metadata/app_version', 'type', 'app_version 必须是字符串')
        } else if (!checkVersionConstraint(TARGET_VERSION, String(meta.app_version))) {
          add(
            'warning',
            '/metadata/app_version',
            'app-version',
            `app_version 为「${meta.app_version}」，当前目标 XimeGboard ${TARGET_VERSION} 不满足该约束（建议写 "${'>=' + TARGET_VERSION}"）`,
          )
        }
      } else {
        add('warning', '/metadata/app_version', 'app-version-missing', `未声明 metadata.app_version，建议写 "${'>=' + TARGET_VERSION}"`)
      }
      if (meta.config_version !== undefined && typeof meta.config_version !== 'number') {
        add('warning', '/metadata/config_version', 'type', 'config_version 建议为整数 1')
      }
    }
  }

  // ── style ──
  if (config.style !== undefined) {
    if (!isPlainObject(config.style)) add('error', '/style', 'type', 'style 必须是对象')
    else {
      const st = config.style
      if (st.dark_mode !== undefined) {
        const n = Number(st.dark_mode)
        if (![0, 1, 2].includes(n)) add('warning', '/style/dark_mode', 'enum', 'dark_mode 只能是 0（浅色）/1（深色）/2（跟随系统）')
      }
      if (st.color_scheme !== undefined) {
        const cs = st.color_scheme
        if (typeof cs === 'string') {
          if (!cs) add('warning', '/style/color_scheme', 'empty', 'color_scheme 为空字符串')
        } else if (isPlainObject(cs)) {
          for (const k of Object.keys(cs)) {
            if (!['light', 'dark'].includes(k)) add('warning', `/style/color_scheme/${k}`, 'unknown-field', `未知字段 ${k}`)
            else if (cs[k] !== null && typeof cs[k] !== 'string') add('error', `/style/color_scheme/${k}`, 'type', '应为主题 id 字符串或 null')
          }
        } else {
          add('error', '/style/color_scheme', 'type', 'color_scheme 应为字符串或 { light, dark }')
        }
      }
      if (st.inherit_default_color_schemes !== undefined && typeof st.inherit_default_color_schemes !== 'boolean') {
        add('warning', '/style/inherit_default_color_schemes', 'type', 'inherit_default_color_schemes 应为布尔值')
      }
    }
  }

  // ── 配色方案 ──
  if (config.color_schemes !== undefined) {
    if (!isPlainObject(config.color_schemes)) add('error', '/color_schemes', 'type', 'color_schemes 必须是对象')
    else {
      const declaredIds = Object.keys(config.color_schemes).filter((id) => isPlainObject(config.color_schemes[id]))
      for (const [id, entry] of Object.entries(config.color_schemes)) {
        const p = `/color_schemes/${id}`
        if (!isPlainObject(entry)) {
          add('error', p, 'type', '配色方案条目必须是对象')
          continue
        }
        for (const k of Object.keys(entry)) {
          if (!COLOR_SCHEME_FIELDS.has(k)) add('warning', `${p}/${k}`, 'unknown-field', `未知配色字段 ${k}（XimeGboard 会忽略）`)
        }
        for (const f of SCHEME_COLOR_FIELDS) {
          if (entry[f] !== undefined && entry[f] !== null) validateColor(entry[f], `${p}/${f}`, f)
        }
        if (entry.name !== undefined && typeof entry.name !== 'string') add('warning', `${p}/name`, 'type', 'name 应为字符串')
        if (entry.dynamic_color !== undefined && typeof entry.dynamic_color !== 'boolean') add('warning', `${p}/dynamic_color`, 'type', 'dynamic_color 应为布尔值')
        validateBackground(entry.keyboard_background, `${p}/keyboard_background`, '键盘背景 keyboard_background')
        validateBackground(entry.key_background, `${p}/key_background`, '按键背景 key_background')
        validateBackground(entry.candidate_bar_background, `${p}/candidate_bar_background`, '候选栏背景 candidate_bar_background')
      }
      const inherit = config.style?.inherit_default_color_schemes === true
      if (declaredIds.length > 0 && !inherit) {
        add(
          'warning',
          '/style/inherit_default_color_schemes',
          'color-scheme-scope',
          `xime.custom.yaml 声明了 color_schemes（${declaredIds.join(', ')}）且未开启 style.inherit_default_color_schemes: true，XimeGboard 的主题列表将只显示这些配色（内置主题不可选）`,
        )
      }
    }
  }

  // ── xime_index / correction / fuzzy_pinyin ──
  if (config.xime_index !== undefined) {
    if (!isPlainObject(config.xime_index)) add('error', '/xime_index', 'type', 'xime_index 必须是对象')
    else if (config.xime_index.base_urls !== undefined) {
      if (!Array.isArray(config.xime_index.base_urls) || config.xime_index.base_urls.some((u: any) => typeof u !== 'string')) {
        add('warning', '/xime_index/base_urls', 'type', 'base_urls 应为字符串数组')
      }
    }
  }
  for (const holder of ['correction', 'fuzzy_pinyin']) {
    const h = config[holder]
    if (h !== undefined) {
      if (!isPlainObject(h)) add('error', `/${holder}`, 'type', `${holder} 必须是对象`)
      else if (h.schemas !== undefined && (!Array.isArray(h.schemas) || h.schemas.some((x: any) => typeof x !== 'string'))) {
        add('warning', `/${holder}/schemas`, 'type', 'schemas 应为字符串数组')
      }
    }
  }

  // ── keyboard ──
  const kb = config.keyboard
  if (kb === undefined) {
    add('error', '/keyboard', 'required', '缺少 keyboard 段')
    return finish()
  }
  if (!isPlainObject(kb)) {
    add('error', '/keyboard', 'type', 'keyboard 必须是对象')
    return finish()
  }

  if (kb.symbol_swipe_direction !== undefined && !['layout', 'up', 'down', 'disabled'].includes(kb.symbol_swipe_direction)) {
    add('warning', '/keyboard/symbol_swipe_direction', 'enum', '方向应为 layout / up / down / disabled')
  }
  if (kb.bubble !== undefined) {
    if (!isPlainObject(kb.bubble)) add('error', '/keyboard/bubble', 'type', 'keyboard.bubble 应为对象')
    else {
      const bubble = kb.bubble
      if (bubble.shape !== undefined && !BUBBLE_SHAPES.includes(bubble.shape)) {
        add('warning', '/keyboard/bubble/shape', 'enum', `形状应为 ${BUBBLE_SHAPES.join(' / ')}`)
      }
      for (const [field, [min, max]] of Object.entries(BUBBLE_RANGES)) {
        const value = bubble[field]
        if (value !== undefined && (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max)) {
          add('warning', `/keyboard/bubble/${field}`, 'range', `${field} 应为 ${min}–${max} 的数值`)
        }
      }
      if (bubble.bold !== undefined && typeof bubble.bold !== 'boolean') add('warning', '/keyboard/bubble/bold', 'type', 'bold 应为布尔值')
      for (const field of ['background', 'background_dark', 'text_color', 'text_color_dark']) {
        validateColor(bubble[field], `/keyboard/bubble/${field}`, field)
      }
    }
  }
  const icons = config.candidate_bar_icons
  if (icons !== undefined) {
    const root = '/candidate_bar_icons'
    const checkPath = (value: unknown, path: string) => {
      if (typeof value !== 'string' || !normalizeAssetPath(value)) add('warning', path, 'asset-path', '应为有效的布局资源路径')
    }
    if (!isPlainObject(icons)) add('error', root, 'type', 'candidate_bar_icons 应为对象')
    else {
      for (const key of ['logo', 'logo_dark']) if (icons[key] !== undefined) checkPath(icons[key], `${root}/${key}`)
      for (const key of ['logo_background', 'toolbar_icon_tint']) {
        if (icons[key] !== undefined && typeof icons[key] !== 'boolean') add('warning', `${root}/${key}`, 'type', '应为布尔值')
      }
      for (const key of ['toolbar_icons', 'toolbar_icons_dark']) {
        if (icons[key] === undefined) continue
        if (!isPlainObject(icons[key])) add('error', `${root}/${key}`, 'type', '应为按钮 ID 到资源路径的映射')
        else for (const [id, path] of Object.entries(icons[key])) checkPath(path, `${root}/${key}/${id}`)
      }
    }
  }

  if (kb.colors !== undefined) {
    if (!isPlainObject(kb.colors)) add('error', '/keyboard/colors', 'type', 'keyboard.colors 必须是对象')
    else {
      for (const f of HEX_COLOR_FIELDS) validateColor(kb.colors[f], `/keyboard/colors/${f}`, f)
    }
  }
  if (kb.key !== undefined) {
    if (!isPlainObject(kb.key)) add('error', '/keyboard/key', 'type', 'keyboard.key 必须是对象')
    else {
      for (const [sub, val] of Object.entries(kb.key)) {
        if (sub === 'background_image' || sub === 'background_image_dark' || sub === 'background_image_special' || sub === 'background_image_special_dark') {
          if (typeof val !== 'string') add('warning', `/keyboard/key/${sub}`, 'type', `${sub} 应为图片路径字符串（相对 rime/，九宫格 .9.png 或普通图片）`)
          continue
        }
        if (sub === 'alpha' || sub === 'alpha_dark') {
          if (typeof val !== 'number' || val < 10 || val > 100) add('warning', `/keyboard/key/${sub}`, 'range', `${sub} 应为 10..100 的整数（键帽不透明度 %）`)
          continue
        }
        if (sub === 'rim') {
          if (typeof val !== 'number' || val < 0 || val > 1) add('warning', `/keyboard/key/${sub}`, 'range', 'rim 应为 0..1 的数字（玻璃高光边强度）')
          continue
        }
        if (sub === 'corner_radius' || sub === 'spacing_x' || sub === 'spacing_y') {
          if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) add('warning', `/keyboard/key/${sub}`, 'type', `${sub} 应为非负数字`)
          continue
        }
        if (!isPlainObject(val)) {
          add('warning', `/keyboard/key/${sub}`, 'type', `键盘覆盖项 ${sub} 应为对象（corner_radius / spacing_x / spacing_y）`)
          continue
        }
        for (const ok of Object.keys(val)) {
          if (!['corner_radius', 'spacing_x', 'spacing_y'].includes(ok)) {
            add('warning', `/keyboard/key/${sub}/${ok}`, 'unknown-field', `键盘覆盖项含未知字段 ${ok}`)
          } else if (typeof val[ok] !== 'number' || !Number.isFinite(val[ok]) || val[ok] < 0) {
            add('warning', `/keyboard/key/${sub}/${ok}`, 'type', `${ok} 应为非负数字`)
          }
        }
      }
    }
  }
  if (kb.background !== undefined) {
    if (!isPlainObject(kb.background)) add('error', '/keyboard/background', 'type', 'keyboard.background 必须是对象（玻璃底板参数）')
    else {
      for (const k of Object.keys(kb.background)) {
        if (!['alpha', 'alpha_dark', 'blur_radius', 'corner_radius'].includes(k)) {
          add('warning', `/keyboard/background/${k}`, 'unknown-field', `keyboard.background 含未知字段 ${k}`)
        }
      }
      if (kb.background.alpha !== undefined && (typeof kb.background.alpha !== 'number' || kb.background.alpha < 0 || kb.background.alpha > 100)) {
        add('warning', '/keyboard/background/alpha', 'range', 'alpha 应为 0..100 的整数（底板不透明度 %）')
      }
      if (kb.background.alpha_dark !== undefined && (typeof kb.background.alpha_dark !== 'number' || kb.background.alpha_dark < 0 || kb.background.alpha_dark > 100)) {
        add('warning', '/keyboard/background/alpha_dark', 'range', 'alpha_dark 应为 0..100 的整数')
      }
      if (kb.background.blur_radius !== undefined && (typeof kb.background.blur_radius !== 'number' || kb.background.blur_radius < 0 || kb.background.blur_radius > 150)) {
        add('warning', '/keyboard/background/blur_radius', 'range', 'blur_radius 应为 0..150 的整数')
      }
      if (kb.background.corner_radius !== undefined && (typeof kb.background.corner_radius !== 'number' || kb.background.corner_radius < 0 || kb.background.corner_radius > 96)) {
        add('warning', '/keyboard/background/corner_radius', 'range', 'corner_radius 应为 0..96 的整数')
      }
    }
  }
  if (kb.shadow !== undefined) {
    if (!isPlainObject(kb.shadow)) add('error', '/keyboard/shadow', 'type', 'keyboard.shadow 必须是对象')
    else {
      if (kb.shadow.enabled !== undefined && typeof kb.shadow.enabled !== 'boolean') add('warning', '/keyboard/shadow/enabled', 'type', 'enabled 应为布尔值')
      if (kb.shadow.elevation !== undefined && typeof kb.shadow.elevation !== 'number') add('warning', '/keyboard/shadow/elevation', 'type', 'elevation 应为数字')
      if (kb.shadow.shape_radius !== undefined && typeof kb.shadow.shape_radius !== 'number') add('warning', '/keyboard/shadow/shape_radius', 'type', 'shape_radius 应为数字')
    }
  }
  if (kb.fonts !== undefined) {
    if (!isPlainObject(kb.fonts)) add('error', '/keyboard/fonts', 'type', 'keyboard.fonts 必须是对象')
    else {
      for (const f of ['key_font', 'key_label_font', 'candidate_font', 'comment_font']) {
        if (kb.fonts[f] !== undefined && typeof kb.fonts[f] !== 'string') add('warning', `/keyboard/fonts/${f}`, 'type', `${f} 应为字符串`)
      }
    }
  }

  const presets = isPlainObject(kb.actions) ? kb.actions : {}
  if (kb.actions !== undefined && !isPlainObject(kb.actions)) {
    add('error', '/keyboard/actions', 'type', 'keyboard.actions 必须是对象')
  }

  const presetNames = new Set(Object.keys(presets))

  const validateAction = (raw: any, slot: string, path: string, defaultAction: 'send_rime' | 'commit') => {
    if (raw === undefined) return
    if (typeof raw === 'string') {
      if (raw === '') add('warning', path, 'empty', '动作文本为空')
      return
    }
    if (typeof raw === 'number' || typeof raw === 'boolean') return
    if (!isPlainObject(raw)) {
      add('error', path, 'action-type', '手势动作应为字符串或对象')
      return
    }
    if (raw.use !== undefined) {
      if (typeof raw.use !== 'string' || !raw.use) add('error', `${path}/use`, 'type', 'use 应为预设名')
      else if (!presetNames.has(raw.use)) add('error', `${path}/use`, 'unknown-preset', `引用了不存在的动作预设：${raw.use}`)
      return
    }
    for (const k of Object.keys(raw)) {
      if (!ACTION_FIELDS.has(k)) add('warning', `${path}/${k}`, 'unknown-field', `手势配置含未知字段 ${k}（将被忽略）`)
    }
    if (raw.label !== undefined && typeof raw.label !== 'string' && !(Array.isArray(raw.label) && raw.label.every((x: any) => typeof x === 'string'))) {
      add('warning', `${path}/label`, 'type', 'label 应为字符串或字符串数组')
    }
    if (raw.value !== undefined && typeof raw.value === 'object') add('warning', `${path}/value`, 'type', 'value 应为标量')
    if (raw.display !== undefined && !['key', 'bubble', 'both'].includes(String(raw.display))) {
      add('warning', `${path}/display`, 'display', 'display 只能是 key / bubble / both')
    }
    if (raw.bubble !== undefined && typeof raw.bubble !== 'boolean') add('warning', `${path}/bubble`, 'type', 'bubble 应为布尔值')
    if (raw.icon !== undefined && typeof raw.icon !== 'string') add('warning', `${path}/icon`, 'type', 'icon 应为字符串')
    let action: string | null = defaultAction
    if (Object.prototype.hasOwnProperty.call(raw, 'action')) {
      if (raw.action === null) action = null
      else if (typeof raw.action !== 'string') {
        add('error', `${path}/action`, 'type', 'action 应为字符串或 null')
        return
      } else action = raw.action
    }
    if (action !== null) {
      if (!ACTION_MAP[action]) {
        add('error', `${path}/action`, 'unknown-action', `未知动作：${action}`)
        return
      }
      const info = ACTION_MAP[action]
      const value = raw.value === undefined || raw.value === null ? '' : String(raw.value)
      if (info.valueKind === 'command') {
        if (!value) add('warning', `${path}/value`, 'command-missing', `command 动作需要 value（可用：${COMMANDS.join(', ')}）`)
        else if (!(COMMANDS as readonly string[]).includes(value)) add('warning', `${path}/value`, 'unknown-command', `未知 command 值：${value}`)
      } else if (info.valueKind === 'route') {
        if (!value) add('warning', `${path}/value`, 'route-missing', 'switch_route 需要 value：emoji / symbol / clipboard')
        else if (!(SWITCH_ROUTES as readonly string[]).includes(value)) add('warning', `${path}/value`, 'unknown-route', `未知面板：${value}`)
      }
    }
  }

  const validateLongPress = (raw: any, path: string) => {
    if (raw === undefined) return
    if (Array.isArray(raw)) {
      add('error', path, 'long-press-array', 'long_press 不支持数组简写，请写 { display, values: [...] } 或单项动作对象')
      return
    }
    if (!isPlainObject(raw)) {
      add('error', path, 'type', 'long_press 必须是对象')
      return
    }
    const lp = normalizeLongPress(raw)
    if (lp.form === 'invalid') {
      add('error', path, 'type', 'long_press 必须是对象')
      return
    }
    if (lp.form === 'none') {
      add('warning', path, 'empty-long-press', 'long_press 对象为空（既无 values 也无 action 等字段），不会生效')
      return
    }
    if (lp.form === 'single') {
      validateAction({ ...raw }, 'long_press', path, 'commit')
      return
    }
    if (!['bubble', 'key', 'both'].includes(String(raw.display ?? 'bubble'))) {
      add('warning', `${path}/display`, 'display', 'long_press.display 只能是 bubble / key / both')
    } else if (raw.display !== undefined && raw.display !== 'bubble') {
      add('warning', `${path}/display`, 'long-press-display', 'long_press.display 仅支持 bubble（key/both 会被回退为 bubble）')
    }
    if (raw.values === undefined) {
      add('error', `${path}/values`, 'required', 'long_press 需要 values 数组')
      return
    }
    if (!Array.isArray(raw.values)) {
      add('error', `${path}/values`, 'type', 'long_press.values 必须是数组')
      return
    }
    if (raw.values.length > MAX_LONG_PRESS_VALUES) {
      add('error', `${path}/values`, 'long-press-max', `long_press.values 最多 ${MAX_LONG_PRESS_VALUES} 项（当前 ${raw.values.length} 项）`)
    }
    if (raw.values.length === 0) {
      add('warning', `${path}/values`, 'empty', 'long_press.values 为空')
    }
    const bubbleFalseAmongMany = raw.values.length > 1 && raw.values.some((v: any) => isPlainObject(v) && v.bubble === false)
    if (bubbleFalseAmongMany) {
      add('warning', `${path}/values`, 'bubble-false-multi', '多候选项时不支持 bubble: false（该项无法选中，将被忽略）')
    }
    raw.values.forEach((v: any, i: number) => {
      const p = `${path}/values/${i}`
      validateAction(v, 'long_press', p, 'commit')
      if (typeof v === 'string' && v === '') add('warning', p, 'empty-item', '长按候选项为空，无法展示也不生效')
      if (isPlainObject(v) && !v.use && !v.label && !v.value && !v.icon) {
        add('warning', p, 'empty-item', '长按候选项既无 label 也无 value，无法展示也不生效')
      }
    })
    if (raw.default_index !== undefined) {
      if (typeof raw.default_index !== 'number' || !Number.isInteger(raw.default_index)) {
        add('warning', `${path}/default_index`, 'type', 'default_index 应为整数')
      } else if (raw.values.length > 0 && (raw.default_index < 0 || raw.default_index >= raw.values.length)) {
        add('warning', `${path}/default_index`, 'range', `default_index 超出 range（0..${raw.values.length - 1}），将被夹取`)
      }
    }
  }

  // actions 预设
  for (const [name, preset] of Object.entries(presets)) {
    const p = `/keyboard/actions/${name}`
    if (!isPlainObject(preset)) {
      add('error', p, 'type', '动作预设必须是对象')
      continue
    }
    if (preset.use !== undefined) {
      add('warning', `${p}/use`, 'preset-nested-use', '预设解析时 presets 为空，不能互相引用')
    }
    validateAction({ ...preset, use: undefined }, 'long_press', p, 'commit')
  }

  // 各键盘段
  const sections = listSections(config)
  for (const { id: section } of sections) {
    const sec = kb[section]
    if (!isPlainObject(sec)) continue
    const base = `/keyboard/${section}`
    if (sec.type !== undefined && !(SECTION_TYPES as readonly string[]).includes(String(sec.type))) {
      add('warning', `${base}/type`, 'enum', `未知段类型 ${sec.type}（可用：${SECTION_TYPES.join(' / ')}）`)
    }
    if (sec.schemas !== undefined && (!Array.isArray(sec.schemas) || sec.schemas.some((x: any) => typeof x !== 'string'))) {
      add('error', `${base}/schemas`, 'type', 'schemas 应为字符串数组')
    }
    if (sec.button_layout !== undefined) {
      if (!['standard', 'compact'].includes(String(sec.button_layout))) {
        add('warning', `${base}/button_layout`, 'enum', 'button_layout 只能是 standard / compact')
      }
      if (['t9', 'stroke', 'handwriting'].includes(section) || ['t9', 'stroke', 'handwriting'].includes(String(sec.type))) {
        add('warning', `${base}/button_layout`, 'unsupported', '该键盘不支持 button_layout（固定 standard）')
      }
    }
    if (sec.side_symbols !== undefined && (!Array.isArray(sec.side_symbols) || sec.side_symbols.some((x: any) => typeof x !== 'string'))) {
      add('warning', `${base}/side_symbols`, 'type', 'side_symbols 应为字符串数组')
    }
    if (sec.layout !== undefined) {
      if (!isPlainObject(sec.layout)) add('error', `${base}/layout`, 'type', 'layout 必须是对象')
      else {
        const layout = sec.layout
        if (layout.row_align !== undefined && !['uniform', 'stretch'].includes(String(layout.row_align))) {
          add('warning', `${base}/layout/row_align`, 'enum', 'row_align 只能是 uniform / stretch')
        }
        if (layout.columns !== undefined && (typeof layout.columns !== 'number' || !Number.isInteger(layout.columns) || layout.columns <= 0)) {
          add('warning', `${base}/layout/columns`, 'type', 'columns 应为正整数')
        }
        if (layout.rows !== undefined) {
          if (!Array.isArray(layout.rows)) add('error', `${base}/layout/rows`, 'type', 'layout.rows 应为数组')
          else {
            layout.rows.forEach((row: any, ri: number) => {
              const rp = `${base}/layout/rows/${ri}`
              if (!Array.isArray(row)) {
                add('error', rp, 'type', '行必须是数组')
                return
              }
              if (row.length === 0) add('warning', rp, 'empty-row', '空行不会渲染')
              row.forEach((entry: any, ki: number) => {
                const ep = `${rp}/${ki}`
                if (typeof entry === 'string' || typeof entry === 'number') {
                  const text = String(entry)
                  if (!text.trim()) add('warning', ep, 'empty-key', '键位 id 为空')
                } else if (Array.isArray(entry)) {
                  if (entry.length === 0 || entry.some((x: any) => (typeof x !== 'string' && typeof x !== 'number') || !String(x).trim())) {
                    add('error', ep, 'type', '合并键数组元素必须是非空字符串')
                  }
                } else {
                  add('error', ep, 'type', '行内元素应为键位 id（字符串/数字）或合并键数组')
                }
              })
            })
          }
        }
        for (const col of ['left', 'right']) {
          const v = layout[col]
          if (v === undefined) continue
          if (!Array.isArray(v)) {
            add('error', `${base}/layout/${col}`, 'type', `layout.${col} 应为数组`)
            continue
          }
          v.forEach((entry: any, i: number) => {
            const ep = `${base}/layout/${col}/${i}`
            if (typeof entry === 'string' || typeof entry === 'number') return
            if (Array.isArray(entry)) {
              if (entry.some((x: any) => typeof x !== 'string' && typeof x !== 'number')) add('error', ep, 'type', '键柱元素应为字符串')
            } else add('error', ep, 'type', '列元素应为键位 id 或键柱数组')
          })
        }
      }
    }
    if (sec.keys !== undefined) {
      if (!isPlainObject(sec.keys)) {
        add('error', `${base}/keys`, 'type', 'keys 必须是对象')
        continue
      }
      for (const [keyId, binding] of Object.entries(sec.keys)) {
        const kp = `${base}/keys/${keyId}`
        if (!isPlainObject(binding)) {
          add('error', kp, 'type', '键位配置必须是对象')
          continue
        }
        for (const f of Object.keys(binding)) {
          if (!(KEY_ALL_FIELDS as readonly string[]).includes(f)) {
            add('warning', `${kp}/${f}`, 'unknown-field', `未知键位字段 ${f}（将被忽略）`)
          }
        }
        if (binding.width !== undefined && (typeof binding.width !== 'number' || !Number.isFinite(binding.width) || binding.width <= 0)) {
          add('warning', `${kp}/width`, 'type', 'width 应为正数')
        }
        if (binding.corner_radius !== undefined && (typeof binding.corner_radius !== 'number' || binding.corner_radius < 0)) {
          add('warning', `${kp}/corner_radius`, 'type', 'corner_radius 应为非负整数')
        }
        for (const f of ['background', 'background_dark', 'text_color', 'text_color_dark']) {
          if (binding[f] !== undefined && !isKeyColorOrToken(binding[f])) {
            add('warning', `${kp}/${f}`, 'key-color', `${f} 应为 0xRRGGBB 颜色或主题色记号（${[...KEY_COLOR_TOKENS].join('/')}）`)
          }
        }
        for (const f of ['sound', 'icon', 'press_bubble_text']) {
          if (binding[f] !== undefined && typeof binding[f] !== 'string') add('warning', `${kp}/${f}`, 'type', `${f} 应为字符串`)
        }
        if (typeof binding.sound === 'string' && binding.sound.trim()) {
          const snd = binding.sound.trim()
          const builtin = ['standard', 'delete', 'space', 'enter', 'none', 'touch', 'mechanical']
          if (!builtin.includes(snd.toLowerCase())) {
            if (snd.startsWith('/')) add('warning', `${kp}/sound`, 'sound-path', '自定义音效路径必须是相对 rime/ 的路径（如 sounds/click.ogg），绝对路径会被忽略')
            else if (snd.split(/[\\/]/).some((part) => part === '..')) add('warning', `${kp}/sound`, 'sound-path', '自定义音效路径不允许包含 ..')
            else if (!/\.(ogg|wav|mp3)$/i.test(snd)) add('warning', `${kp}/sound`, 'sound-ext', '自定义音效建议使用 .ogg / .wav / .mp3 文件（单个 ≤256KB、时长 ≤2 秒）')
          }
        }
        for (const slot of SLOTS) {
          if (binding[slot] === undefined) continue
          let def: 'send_rime' | 'commit' = slot === 'tap' ? 'send_rime' : 'commit'
          validateAction(binding[slot], slot, `${kp}/${slot}`, def)
        }
        if (binding.long_press !== undefined) {
          validateLongPress(binding.long_press, `${kp}/long_press`)
        }
        const sym = analyzeKeySymbols(binding, symbolSwipeSlot(binding, kb.symbol_swipe_direction === 'down' ? 'swipe_down' : 'swipe_up'))
        if (sym.mode === 'symbol' && sym.swipeSymbol && sym.longPressSymbol && !sym.consistent) {
          add(
            'warning',
            `${kp}/long_press`,
            'symbol-mismatch',
            `${sym.slot === 'swipe_down' ? '下滑' : '上滑'}符号「${sym.swipeSymbol}」与长按符号「${sym.longPressSymbol}」不一致（本项目要求一致，可用「统一符号」修复）`,
          )
        }
      }
    }
  }

  return finish()

  function finish(): ValidationResult {
    return { valid: errors.length === 0, errors, warnings, hints }
  }
}
