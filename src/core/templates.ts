import { BASE_XIME_APP_VERSION, BASE_XIME_SHA256, BASE_XIME_YAML } from './baseConfig'
import { APP_VERSION, GENERATOR, TARGET_CONSTRAINT, TARGET_VERSION } from './constants'
import { isPlainObject, listSections } from './config'
import { GBOARD_SYMBOL_MAP, setKeySymbol } from './symbols'
import { parseYaml, stringifyConfigYaml } from './yaml'

export interface TemplateInfo {
  id: string
  name: string
  description: string
  badges?: string[]
}

export const TEMPLATE_LIST: TemplateInfo[] = [
  {
    id: 'xgboard-default',
    name: 'XimeGboard 1.5.0 默认',
    description: '与 XimeGboard 1.5.0 内置 xime.yaml 一致的全量基座（元数据按编辑器规范整理）。',
    badges: ['推荐', '完整基座'],
  },
  {
    id: 'gboard-symbols',
    name: 'Gboard 风格符号',
    description: '在默认基座基础上，把单字母键的上滑与长按符号统一为 Gboard 角标风格（保留智能引号）。',
    badges: ['符号统一'],
  },
]

function today(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function parseBaseConfig(): any {
  const r = parseYaml(BASE_XIME_YAML)
  if (!r.ok) throw new Error(`内置基座解析失败：${r.error}`)
  return r.value
}

/** 默认模板：XimeGboard 1.5.0 基座 + 编辑器元数据（要求 XimeGboard >= 1.5.0）。 */
export function buildDefaultTemplate(): any {
  const cfg = parseBaseConfig()
  cfg.metadata = {
    ...(isPlainObject(cfg.metadata) ? cfg.metadata : {}),
    app_name: cfg.metadata?.app_name ?? 'Xime',
    app_version: TARGET_CONSTRAINT,
    platform: 'android',
    config_version: 1,
    generator: `${GENERATOR} ${APP_VERSION}`,
    modified_time: today(),
  }
  // 完整配置作为 xime.custom.yaml 使用时，声明继承内置配色，避免 XimeGboard 因
  // xime.custom.yaml 出现 color_schemes 而把主题列表限定为声明条目（这里只有 dynamic）。
  cfg.style = {
    ...(isPlainObject(cfg.style) ? cfg.style : {}),
    inherit_default_color_schemes: true,
  }
  return cfg
}

const GBOARD_SECTIONS = [
  'qwerty',
  'qwerty_en',
  'qwerty_tablet',
  'qwerty_en_tablet',
  'qwerty_14',
  'qwerty_17',
  'qwerty_18',
  'qwerty_14_abcde',
  'qwerty_17_abcde',
  'qwerty_18_abcde',
]

/** Gboard 风格符号模板：单字母键上滑/长按符号统一为 Gboard 角标（保留智能引号等特殊动作）。 */
export function buildGboardSymbolsTemplate(): any {
  const cfg = buildDefaultTemplate()
  const kb = cfg.keyboard
  if (!isPlainObject(kb)) return cfg
  for (const section of GBOARD_SECTIONS) {
    const keys = kb[section]?.keys
    if (!isPlainObject(keys)) continue
    for (const keyId of Object.keys(keys)) {
      if (keyId.length !== 1) continue
      const hint = GBOARD_SYMBOL_MAP[keyId]
      if (!hint) continue
      if (!isPlainObject(keys[keyId])) continue
      const res = setKeySymbol(keys[keyId], hint, { syncVariants: true })
      if (res.binding) keys[keyId] = res.binding
    }
  }
  cfg.metadata = {
    ...cfg.metadata,
    generator: `${GENERATOR} ${APP_VERSION}`,
    modified_time: today(),
  }
  return cfg
}

export function buildTemplate(id: string): any {
  switch (id) {
    case 'xgboard-default':
      return buildDefaultTemplate()
    case 'gboard-symbols':
      return buildGboardSymbolsTemplate()
    default:
      throw new Error(`未知模板：${id}（可用：${TEMPLATE_LIST.map((t) => t.id).join(', ')}）`)
  }
}

export function buildTemplateYaml(id: string): string {
  return stringifyConfigYaml(buildTemplate(id))
}

export interface BaseInfo {
  source: 'XimeGboard'
  appVersion: string
  constraint: string
  sha256: string
  sections: string[]
  templateCount: number
}

export function baseInfo(): BaseInfo {
  const cfg = parseBaseConfig()
  return {
    source: 'XimeGboard',
    appVersion: BASE_XIME_APP_VERSION,
    constraint: TARGET_CONSTRAINT,
    sha256: BASE_XIME_SHA256,
    sections: listSections(cfg).map((s) => s.id),
    templateCount: TEMPLATE_LIST.length,
  }
}

export { TARGET_VERSION }
