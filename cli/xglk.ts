#!/usr/bin/env -S npx tsx
/**
 * XGLayoutKit CLI（xglk）：面向 AI / 脚本的 XimeGboard 布局配置编辑入口。
 * 用法：npm run cli -- <command> ...  或  npx tsx cli/xglk.ts <command> ...
 * 完整手册见 guidance-cli.md。
 */
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import {
  ACTIONS,
  APP_VERSION,
  CLI_SCHEMA_VERSION,
  COMMANDS,
  DISPLAY_MODES,
  GESTURE_SLOTS,
  SWITCH_ROUTES,
  TARGET_APP,
  TARGET_CONSTRAINT,
  TARGET_VERSION,
  TEMPLATE_LIST,
  analyzeKeySymbols,
  BUBBLE_RANGES,
  BUBBLE_SHAPES,
  symbolSwipeSlot,
  applyOps,
  buildTemplate,
  buildTemplateYaml,
  diffFromBase,
  getAt,
  getKeyBinding,
  getRows,
  isPlainObject,
  listKeyIds,
  listSections,
  mergeConfigs,
  parseBaseConfig,
  parsePointer,
  parseRowsInput,
  parseYaml,
  pointerToTokens,
  removeAt,
  rowEntryId,
  sectionTypeOf,
  serializeAction,
  serializeLongPress,
  setAt,
  setKeySymbol,
  stringifyConfigYaml,
  syncSymbolsInConfig,
  validateConfig,
  ACTION_MAP,
  addKeyOp,
  addRowOp,
  moveKeyOp,
  removeKeyOp,
  removeRowOp,
  replaceRowsOp,
  setRowAlignOp,
  type ConfigOp,
  resolveThemes,
  BUILTIN_THEMES,
  buildXly,
  readXly,
  defaultXlyFileName,
  listSoundOverrides,
  BUILTIN_SOUNDS,
} from '../src/core/index'
import { keyBindingPointer, rowsPointer } from '../src/core/layout'

const BOOLEAN_FLAGS = new Set([
  'json',
  'help',
  'h',
  'version',
  'v',
  'dry-run',
  'force',
  'diff',
  'apply-version',
  'sync-variants',
  'strict',
  'merge-base',
  'clear',
  'full',
  'default-version',
])

interface Args {
  pos: string[]
  flags: Record<string, string | boolean>
}

function parseArgv(argv: string[]): Args {
  const pos: string[] = []
  const flags: Record<string, string | boolean> = {}
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i]
    if (a === '--') {
      pos.push(...argv.slice(i + 1))
      break
    }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=')
      if (eq > 0) {
        flags[a.slice(2, eq)] = a.slice(eq + 1)
      } else {
        const name = a.slice(2)
        if (BOOLEAN_FLAGS.has(name)) {
          flags[name] = true
        } else if (i + 1 < argv.length && (!argv[i + 1].startsWith('-') || argv[i + 1] === '-')) {
          flags[name] = argv[++i]
        } else {
          flags[name] = true
        }
      }
    } else if (a === '-h') {
      flags.help = true
    } else if (a === '-v') {
      flags.version = true
    } else {
      pos.push(a)
    }
  }
  return { pos, flags }
}

class CliError extends Error {
  code: string
  exitCode: number
  path?: string
  hint?: string
  constructor(code: string, message: string, exitCode = 1, extra: { path?: string; hint?: string } = {}) {
    super(message)
    this.code = code
    this.exitCode = exitCode
    this.path = extra.path
    this.hint = extra.hint
  }
}

const usageError = (message: string, hint?: string) => new CliError('usage', message, 2, { hint })
const notFound = (message: string, hint?: string) => new CliError('not-found', message, 3, { hint })
const validationError = (message: string, path?: string) => new CliError('validation-failed', message, 1, { path })

function flagStr(args: Args, name: string): string | undefined {
  const v = args.flags[name]
  if (v === undefined || v === true) return undefined
  return String(v)
}

function requireFlag(args: Args, name: string): string {
  const v = flagStr(args, name)
  if (v === undefined) throw usageError(`缺少参数 --${name}`)
  return v
}

function readInputText(value: string): string {
  if (value === '-') return fs.readFileSync(0, 'utf8')
  if (value.startsWith('@')) return fs.readFileSync(value.slice(1), 'utf8')
  return value
}

function expandArg(value: string | undefined): string | undefined {
  if (value === undefined) return undefined
  if (value === '-') return fs.readFileSync(0, 'utf8')
  if (value.startsWith('@')) return fs.readFileSync(value.slice(1), 'utf8')
  return value
}

function atomicWrite(file: string, content: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`
  fs.writeFileSync(tmp, content, 'utf8')
  fs.renameSync(tmp, file)
}

function atomicWriteBytes(file: string, content: Uint8Array): void {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`
  fs.writeFileSync(tmp, content)
  fs.renameSync(tmp, file)
}

/** 扫描布局包资源目录（themes/ fonts/ sounds/），返回 posix 相对路径 → 字节。 */
function collectXlyAssets(baseDir: string): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>()
  const walk = (dir: string, relParts: string[]) => {
    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entries) {
      if (e.name.startsWith('.')) continue
      const abs = path.join(dir, e.name)
      const rel = [...relParts, e.name]
      if (e.isDirectory()) walk(abs, rel)
      else if (e.isFile()) out.set(rel.join('/'), new Uint8Array(fs.readFileSync(abs)))
    }
  }
  for (const top of ['themes', 'fonts', 'sounds']) {
    walk(path.join(baseDir, top), [top])
  }
  return out
}

function today(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function readTextFile(file: string): string {
  try {
    return fs.readFileSync(file, 'utf8')
  } catch {
    throw notFound(`文件不存在：${file}`)
  }
}

function parseConfigText(text: string, where: string): any {
  const r = parseYaml(text)
  if (!r.ok) throw new CliError('parse-failed', `YAML 解析失败（${where}）：${r.error}`, 1)
  if (!isPlainObject(r.value)) throw new CliError('parse-failed', `YAML 根节点不是对象（${where}）`, 1)
  return r.value
}

// ── 工程（目录）解析 ─────────────────────────────────────────────

interface ProjectCtx {
  dir: string
  file: string
  metaFile: string | null
  config: any
  meta: Record<string, any>
}

function isDir(p: string): boolean {
  try {
    return fs.statSync(p).isDirectory()
  } catch {
    return false
  }
}

function projectPaths(target: string): { dir: string; file: string; metaFile: string | null } {
  if (target.endsWith('.yaml') || target.endsWith('.yml')) {
    const abs = path.resolve(target)
    return { dir: path.dirname(abs), file: abs, metaFile: null }
  }
  const dir = path.resolve(target)
  return { dir, file: path.join(dir, 'xime.custom.yaml'), metaFile: path.join(dir, 'xglk.project.json') }
}

function loadProject(target: string): ProjectCtx {
  if (!target) throw usageError('缺少工程目录或 YAML 文件路径')
  const { dir, file, metaFile } = projectPaths(target)
  if (!fs.existsSync(file)) {
    throw notFound(`工程文件不存在：${file}`, `先运行 xglk init ${target} 或 xglk import <yaml> ${target}`)
  }
  const config = parseConfigText(readTextFile(file), file)
  let meta: Record<string, any> = {}
  if (metaFile && fs.existsSync(metaFile)) {
    try {
      meta = JSON.parse(fs.readFileSync(metaFile, 'utf8'))
    } catch {
      meta = {}
    }
  }
  return { dir, file, metaFile, config, meta }
}

function saveProject(ctx: ProjectCtx, config: any, opts: { writeMeta?: boolean } = {}): void {
  atomicWrite(ctx.file, stringifyConfigYaml(config))
  if (ctx.metaFile && (opts.writeMeta || fs.existsSync(ctx.metaFile))) {
    ctx.meta = { ...ctx.meta, updatedAt: new Date().toISOString(), tool: `XGLayoutKit ${APP_VERSION}` }
    atomicWrite(ctx.metaFile, JSON.stringify(ctx.meta, null, 2) + '\n')
  }
}

function summaryValidation(v: ReturnType<typeof validateConfig>) {
  return {
    valid: v.valid,
    errors: v.errors.length,
    warnings: v.warnings.length,
    hints: v.hints.length,
  }
}

/** 变更类命令的统一收尾：校验、写盘（或 dry-run）、返回数据。 */
function finishMutation(
  ctx: ProjectCtx,
  before: any,
  next: any,
  dryRun: boolean,
  extra: Record<string, any> = {},
  opts: { strict?: boolean } = {},
): Record<string, any> {
  const v = validateConfig(next)
  if (opts.strict && !v.valid) {
    throw validationError(`校验未通过（${v.errors.length} 个错误）：${v.errors[0]?.message ?? ''}`, v.errors[0]?.path)
  }
  if (!dryRun) saveProject(ctx, next)
  return {
    project: ctx.file,
    dryRun,
    validation: summaryValidation(v),
    ...extra,
  }
}

function coerceValue(raw: string, type: string): any {
  const t = type || 'auto'
  switch (t) {
    case 'string':
      return raw
    case 'number': {
      const n = Number(raw)
      if (!Number.isFinite(n)) throw usageError(`不是合法数字：${raw}`)
      return n
    }
    case 'boolean':
      if (raw === 'true') return true
      if (raw === 'false') return false
      throw usageError(`不是合法布尔值：${raw}`)
    case 'json':
      try {
        return JSON.parse(raw)
      } catch (e: any) {
        throw usageError(`JSON 解析失败：${e?.message ?? e}`)
      }
    case 'yaml': {
      const r = parseYaml(raw)
      if (!r.ok) throw usageError(`YAML 解析失败：${r.error}`)
      return r.value
    }
    case 'auto': {
      if (/^0[xX][0-9a-fA-F]{1,8}$/.test(raw)) return Number.parseInt(raw.replace(/^0[xX]/, ''), 16)
      if (raw === 'true') return true
      if (raw === 'false') return false
      if (raw === 'null') return null
      if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw)
      if (/^[[{]/.test(raw.trim())) {
        try {
          return JSON.parse(raw)
        } catch {
          const r = parseYaml(raw)
          if (r.ok) return r.value
        }
      }
      return raw
    }
    default:
      throw usageError(`未知 --type：${type}（可用 auto/string/number/boolean/json/yaml）`)
  }
}

function isHexColorString(v: unknown): v is string {
  return typeof v === 'string' && /^0[xX][0-9a-fA-F]{1,8}$/.test(v)
}

function isColorFieldName(name: string): boolean {
  return (
    name === 'color' ||
    name === 'color_dark' ||
    name === 'colors' ||
    name === 'colors_dark' ||
    /(^|_)color(_dark)?$/.test(name) ||
    name === 'background' ||
    name === 'background_dark' ||
    name === 'text_color' ||
    name === 'text_color_dark'
  )
}

/** json/yaml 输入中的 "0xFFRRGGBB" 字符串在颜色字段上转为数字，避免 Kaml 按 Long 解析失败。 */
function normalizeHexColors(value: any, field?: string): any {
  if (Array.isArray(value)) return value.map((v) => normalizeHexColors(v, field))
  if (value && typeof value === 'object') {
    const out: Record<string, any> = {}
    for (const [k, v] of Object.entries(value)) out[k] = normalizeHexColors(v, k)
    return out
  }
  if (field && isColorFieldName(field) && isHexColorString(value)) return Number.parseInt(value.slice(2), 16)
  return value
}

function buildActionFromFlags(args: Args, slot: string): any {
  const hasLabel = args.flags.label !== undefined
  const hasValue = args.flags.value !== undefined
  const hasAction = args.flags.action !== undefined
  let label = hasLabel ? String(args.flags.label) : ''
  let value = hasValue ? String(args.flags.value) : ''
  let action: string | null = hasAction ? String(args.flags.action) : null
  const def = slot === 'tap' ? 'send_rime' : 'commit'
  if (action === null) action = def
  if (!hasLabel && value !== '') label = value
  if (hasLabel && !hasValue && action === 'commit' && label !== '') value = label
  if (!hasLabel && !hasValue && !hasAction) throw usageError('至少需要 --value / --label / --action 之一')
  if (action && !ACTION_MAP[action]) throw usageError(`未知 action：${action}（可用 actions 命令查看）`)
  const input: any = {
    label,
    value,
    action,
    shorthand: action === def && label === value && value !== '' && !hasLabel,
  }
  if (flagStr(args, 'display') !== undefined) input.display = flagStr(args, 'display')
  if (flagStr(args, 'bubble') !== undefined) input.bubble = flagStr(args, 'bubble') === 'true'
  if (args.flags.icon !== undefined) input.icon = String(args.flags.icon)
  return serializeAction(slot, input)
}

function buildLongPressFromFlags(args: Args): any {
  if (args.flags.clear) return undefined
  const valuesRaw = flagStr(args, 'values')
  if (valuesRaw !== undefined) {
    const text = expandArg(valuesRaw) ?? ''
    let values: any[]
    const trimmed = text.trim()
    if (trimmed.startsWith('[')) {
      try {
        values = JSON.parse(trimmed)
      } catch {
        const r = parseYaml(trimmed)
        if (!r.ok || !Array.isArray(r.value)) throw usageError(`--values 解析失败：${r.error ?? '不是数组'}`)
        values = r.value
      }
    } else {
      values = trimmed
        .split(/[，,]/)
        .map((s) => s.trim())
        .filter((s) => s !== '')
    }
    if (!Array.isArray(values)) throw usageError('--values 必须是数组或逗号分隔文本')
    const lp: Record<string, any> = { values }
    if (flagStr(args, 'display') !== undefined) lp.display = flagStr(args, 'display')
    if (flagStr(args, 'default-index') !== undefined) lp.default_index = Number(flagStr(args, 'default-index'))
    return lp
  }
  const hasAction = args.flags.action !== undefined
  const hasLabel = args.flags.label !== undefined
  const hasValue = args.flags.value !== undefined
  if (!hasAction && !hasLabel && !hasValue) throw usageError('需要 --values，或 --action/--label/--value（单项长按），或 --clear')
  const obj: Record<string, any> = {}
  if (hasLabel) obj.label = String(args.flags.label)
  if (hasAction) obj.action = String(args.flags.action)
  if (hasValue) obj.value = String(args.flags.value)
  if (flagStr(args, 'bubble') !== undefined) obj.bubble = flagStr(args, 'bubble') === 'true'
  return obj
}

// ── 命令实现 ─────────────────────────────────────────────────────

function cmdTemplates(args: Args) {
  const data = {
    target: { app: TARGET_APP, version: TARGET_VERSION, constraint: TARGET_CONSTRAINT },
    templates: TEMPLATE_LIST.map((t) => ({ ...t })),
  }
  return {
    data,
    human: [
      `目标宿主：${TARGET_APP} ${TARGET_CONSTRAINT}（当前 ${TARGET_VERSION}）`,
      '内置模板：',
      ...TEMPLATE_LIST.map((t) => `  - ${t.id}  ${t.name}\n      ${t.description}`),
    ].join('\n'),
  }
}

function cmdTheme(args: Args) {
  const sub = args.pos[0] ?? 'list'
  if (sub !== 'list') throw usageError('用法：xglk theme list <project> [--json]')
  const ctx = loadProject(args.pos[1] ?? '')
  const catalog = resolveThemes(ctx.config)
  const cs = ctx.config?.style?.color_scheme
  const selectedLight = typeof cs === 'string' ? cs : cs?.light ?? null
  const selectedDark = typeof cs === 'string' ? cs : cs?.dark ?? null
  const overrideIds = new Set(Object.keys(ctx.config?.color_schemes ?? {}))
  const listed = new Set(catalog.themes.map((t) => t.id))
  const builtinHidden = BUILTIN_THEMES.filter((t) => t.hidden && !listed.has(t.id)).map((t) => t.id)
  const data = {
    project: ctx.file,
    selected: { light: selectedLight, dark: selectedDark },
    scoped: catalog.scoped,
    inheritedDefaults: ctx.config?.style?.inherit_default_color_schemes === true,
    declaredColorSchemes: [...overrideIds],
    themes: catalog.themes.map((t) => ({
      id: t.id,
      name: t.name,
      custom: overrideIds.has(t.id),
      dynamic: !!t.isDynamic,
      hasBackground: !!t.keyboardBackground,
      hasKeyBackground: !!t.keyBackground,
    })),
    hiddenBuiltin: builtinHidden,
  }
  return {
    data,
    human: [
      `主题列表（${data.themes.length} 个；scoped=${data.scoped}）`,
      `当前浅色：${selectedLight ?? '（未设置）'}；深色：${selectedDark ?? '（未设置）'}`,
      ...data.themes.map((t) => `  - ${t.id}\t${t.name}${t.custom ? ' *' : ''}${t.dynamic ? ' (动态)' : ''}${t.hasBackground ? ' [背景]' : ''}`),
    ].join('\n'),
  }
}

function cmdInit(args: Args) {
  const target = args.pos[0]
  if (!target) throw usageError('用法：xglk init <dir> [--template <id>] [--name <name>] [--force]')
  const templateId = flagStr(args, 'template') ?? 'xgboard-default'
  const { dir, file, metaFile } = projectPaths(target)
  if (fs.existsSync(file) && !args.flags.force) {
    throw new CliError('already-exists', `目标已存在：${file}（使用 --force 覆盖）`, 1)
  }
  const cfg = buildTemplate(templateId)
  fs.mkdirSync(dir, { recursive: true })
  atomicWrite(file, stringifyConfigYaml(cfg))
  if (metaFile) {
    const now = new Date().toISOString()
    const meta = {
      name: flagStr(args, 'name') ?? path.basename(dir),
      template: templateId,
      target: `${TARGET_APP} ${TARGET_CONSTRAINT}`,
      createdAt: now,
      updatedAt: now,
      tool: `XGLayoutKit ${APP_VERSION}`,
    }
    atomicWrite(metaFile, JSON.stringify(meta, null, 2) + '\n')
  }
  const v = validateConfig(cfg)
  return {
    data: { project: file, template: templateId, validation: summaryValidation(v) },
    human: `已创建工程：${file}\n模板：${templateId}\n校验：${v.errors.length} 错误 / ${v.warnings.length} 警告`,
  }
}

function cmdTemplatesShow(args: Args) {
  const id = args.pos[0]
  if (!id) throw usageError('用法：xglk templates show <id>')
  if (!TEMPLATE_LIST.some((t) => t.id === id)) throw notFound(`未知模板：${id}`)
  const info = TEMPLATE_LIST.find((t) => t.id === id)!
  const yaml = buildTemplateYaml(id)
  return {
    data: { template: info, yaml },
    human: `# ${info.name}\n# ${info.description}\n\n${yaml}`,
  }
}

function cmdInfo(args: Args) {
  const ctx = loadProject(args.pos[0] ?? '')
  const v = validateConfig(ctx.config)
  const sections = listSections(ctx.config).map((s) => ({
    id: s.id,
    label: s.label,
    type: sectionTypeOf(ctx.config, s.id),
    keys: listKeyIds(ctx.config, s.id).length,
    rows: getRows(ctx.config, s.id).length,
  }))
  const data = {
    project: ctx.file,
    template: ctx.meta.template ?? null,
    metadata: ctx.config.metadata ?? null,
    sections,
    validation: summaryValidation(v),
  }
  return {
    data,
    human: [
      `工程：${ctx.file}`,
      `模板：${ctx.meta.template ?? '（无元数据）'}`,
      `目标：${TARGET_APP} ${TARGET_CONSTRAINT}`,
      `键盘段（${sections.length}）：`,
      ...sections.map((s) => `  - ${s.id}（${s.label}） keys=${s.keys} rows=${s.rows}`),
      `校验：${v.valid ? '通过' : '未通过'}，${v.errors.length} 错误 / ${v.warnings.length} 警告`,
    ].join('\n'),
  }
}

function cmdValidate(args: Args) {
  const target = args.pos[0]
  if (!target) throw usageError('用法：xglk validate <project|yamlFile> [--strict]')
  let config: any
  let file: string
  if (isDir(target)) {
    const p = projectPaths(target)
    file = p.file
    if (!fs.existsSync(p.file)) throw notFound(`工程文件不存在：${p.file}`)
    config = parseConfigText(readTextFile(p.file), p.file)
  } else {
    file = path.resolve(target)
    config = parseConfigText(readTextFile(file), file)
  }
  const v = validateConfig(config)
  const strict = !!args.flags.strict
  const ok = strict ? v.valid && v.warnings.length === 0 : v.valid
  const data = { file, valid: v.valid, errors: v.errors, warnings: v.warnings, hints: v.hints }
  if (!ok) {
    const first = v.errors[0] ?? v.warnings[0]
    throw new CliError('validation-failed', `校验未通过：${first?.message ?? '存在错误'}`, 1, {
      path: first?.path,
      hint: '检查 data/errors、data/warnings 定位问题',
    })
  }
  const lines = [
    `校验 ${file}：${v.valid ? '通过' : '未通过'}（${v.errors.length} 错误 / ${v.warnings.length} 警告 / ${v.hints.length} 提示）`,
    ...v.errors.map((e) => `  ✗ [${e.code}] ${e.path} ${e.message}`),
    ...v.warnings.map((w) => `  ⚠ [${w.code}] ${w.path} ${w.message}`),
    ...v.hints.map((h) => `  · [${h.code}] ${h.path} ${h.message}`),
  ]
  return { data, human: lines.join('\n') }
}

function cmdFormat(args: Args) {
  const ctx = loadProject(args.pos[0] ?? '')
  const next = parseConfigText(stringifyConfigYaml(ctx.config), 'format')
  const dryRun = !!args.flags['dry-run']
  if (!dryRun) saveProject(ctx, next)
  return {
    data: { project: ctx.file, dryRun },
    human: dryRun ? '（dry-run）格式化预览完成，未写盘' : `已格式化：${ctx.file}`,
  }
}

function cmdExport(args: Args) {
  const ctx = loadProject(args.pos[0] ?? '')
  const out = flagStr(args, 'out')
  const format = (flagStr(args, 'format') ?? 'yaml').toLowerCase()
  if (!['yaml', 'xly'].includes(format)) throw usageError('--format 只能是 yaml / xly')
  const wantDiff = !!args.flags.diff
  const dryRun = !!args.flags['dry-run']
  const cfg = structuredClone(ctx.config)
  if (args.flags['apply-version']) {
    cfg.metadata = {
      ...(isPlainObject(cfg.metadata) ? cfg.metadata : {}),
      app_version: TARGET_CONSTRAINT,
      generator: `XGLayoutKit ${APP_VERSION}`,
      modified_time: today(),
    }
  }
  const v = validateConfig(ctx.config)
  if (format === 'xly') {
    if (out === '-') throw usageError('xly 为二进制格式，不能输出到 stdout')
    const baseName = ctx.dir ? path.basename(ctx.dir) : path.basename(ctx.file).replace(/\.ya?ml$/i, '')
    const outPath = out ? path.resolve(out) : path.join(ctx.dir, defaultXlyFileName(baseName || 'xglayoutkit-layout'))
    const assetDir = flagStr(args, 'assets') ? path.resolve(flagStr(args, 'assets')!) : ctx.dir
    const assets = collectXlyAssets(assetDir)
    const yamlText = stringifyConfigYaml(wantDiff ? diffFromBase(parseBaseConfig(), cfg) : cfg)
    const built = buildXly(yamlText, assets)
    if (!dryRun) atomicWriteBytes(outPath, built.bytes)
    return {
      data: {
        out: dryRun ? null : outPath,
        format: 'xly',
        dryRun,
        bytes: built.bytes.byteLength,
        entries: built.entries,
        assetCount: assets.size,
        warnings: built.warnings,
        validation: summaryValidation(v),
      },
      human: [
        dryRun ? `（dry-run）将导出 XLY：${outPath}` : `已导出 XLY 布局包：${outPath}`,
        `条目 ${built.entries.length} 个（含资源 ${assets.size} 个），${built.bytes.byteLength} 字节`,
        ...built.warnings.map((w) => `  ⚠ ${w}`),
      ].join('\n'),
    }
  }
  if (wantDiff && (out === undefined || out === '-')) {
    throw usageError('--diff 需要配合 --out <file> 使用')
  }
  const payload = wantDiff ? diffFromBase(parseBaseConfig(), cfg) : cfg
  const text = stringifyConfigYaml(payload)
  if (dryRun) {
    return {
      data: { out: out ?? null, format: 'yaml', dryRun: true, diff: wantDiff, bytes: Buffer.byteLength(text), validation: summaryValidation(v), yaml: out === '-' ? text : undefined },
      human: out === '-' ? text : `（dry-run）将输出 ${Buffer.byteLength(text)} 字节到 ${out ?? ctx.file}`,
    }
  }
  let writtenTo: string | null = null
  if (out === '-') {
    writtenTo = null
  } else if (out) {
    writtenTo = path.resolve(out)
    atomicWrite(writtenTo, text)
  } else {
    writtenTo = ctx.file
    atomicWrite(ctx.file, text)
  }
  return {
    data: { out: writtenTo, format: 'yaml', diff: wantDiff, bytes: Buffer.byteLength(text), validation: summaryValidation(v), yaml: out === '-' ? text : undefined },
    human: writtenTo ? `已导出：${writtenTo}（${Buffer.byteLength(text)} 字节）` : text,
  }
}

function cmdImport(args: Args) {
  const [src, target] = args.pos
  if (!src || !target) throw usageError('用法：xglk import <yamlFile|xlyFile> <projectDir> [--merge-base] [--force]')
  const ctx0 = projectPaths(target)
  if (fs.existsSync(ctx0.file) && !args.flags.force) {
    throw new CliError('already-exists', `目标已存在：${ctx0.file}（使用 --force 覆盖）`, 1)
  }
  const srcPath = path.resolve(src)
  const raw = fs.readFileSync(srcPath)
  const isZip = raw.length >= 4 && raw[0] === 0x50 && raw[1] === 0x4b
  const isXly = src.toLowerCase().endsWith('.xly') || isZip
  let imported: any
  let assets = new Map<string, Uint8Array>()
  let warnings: string[] = []
  if (isXly) {
    const r = readXly(new Uint8Array(raw))
    imported = r.config
    assets = r.assets
    warnings = r.warnings
  } else {
    imported = parseConfigText(raw.toString('utf8'), src)
  }
  const cfg = args.flags['merge-base'] ? mergeConfigs(parseBaseConfig(), imported) : imported
  const v = validateConfig(cfg)
  if (!v.valid) {
    throw validationError(`导入的配置校验失败：${v.errors[0]?.message ?? ''}（${v.errors[0]?.path ?? ''}）`, v.errors[0]?.path)
  }
  fs.mkdirSync(ctx0.dir, { recursive: true })
  atomicWrite(ctx0.file, stringifyConfigYaml(cfg))
  for (const [rel, bytes] of assets) {
    const dest = path.resolve(ctx0.dir, ...rel.split('/'))
    if (!dest.startsWith(path.resolve(ctx0.dir) + path.sep)) {
      throw new CliError('invalid-asset', `非法资源路径：${rel}`, 1)
    }
    atomicWriteBytes(dest, bytes)
  }
  if (ctx0.metaFile) {
    const now = new Date().toISOString()
    atomicWrite(
      ctx0.metaFile,
      JSON.stringify(
        {
          name: path.basename(ctx0.dir),
          template: isXly ? 'import-xly' : args.flags['merge-base'] ? 'import+base' : 'import',
          target: `${TARGET_APP} ${TARGET_CONSTRAINT}`,
          createdAt: now,
          updatedAt: now,
          tool: `XGLayoutKit ${APP_VERSION}`,
        },
        null,
        2,
      ) + '\n',
    )
  }
  return {
    data: {
      project: ctx0.file,
      source: srcPath,
      format: isXly ? 'xly' : 'yaml',
      mergeBase: !!args.flags['merge-base'],
      assets: [...assets.keys()],
      warnings,
      validation: summaryValidation(v),
    },
    human: [
      `已导入到：${ctx0.file}${isXly ? `（XLY 布局包，资源 ${assets.size} 个）` : ''}`,
      ...warnings.map((w) => `  ⚠ ${w}`),
    ].join('\n'),
  }
}

function cmdGet(args: Args) {
  const ctx = loadProject(args.pos[0] ?? '')
  const key = requireFlag(args, 'key')
  let tokens: string[]
  try {
    tokens = pointerToTokens(key)
  } catch (e: any) {
    throw usageError(String(e?.message ?? e))
  }
  const value = getAt(ctx.config, tokens)
  if (value === undefined) throw notFound(`路径不存在：${key}`, '检查 JSON Pointer 或点分路径拼写')
  return {
    data: { path: key, pointer: tokens.length ? '/' + tokens.map((t) => t.replace(/~/g, '~0').replace(/\//g, '~1')).join('/') : '/', value },
    human: typeof value === 'string' ? value : JSON.stringify(value, null, 2),
  }
}

function cmdSet(args: Args) {
  const ctx = loadProject(args.pos[0] ?? '')
  const key = requireFlag(args, 'key')
  const rawValue = requireFlag(args, 'value')
  const type = flagStr(args, 'type') ?? 'auto'
  const tokens = pointerToTokens(key)
  const coerced = coerceValue(expandArg(rawValue) ?? '', type)
  const value = type === 'string' ? coerced : normalizeHexColors(coerced, tokens[tokens.length - 1])
  const before = getAt(ctx.config, tokens)
  const next = setAt(ctx.config, tokens, value)
  const dryRun = !!args.flags['dry-run']
  const strict = !!args.flags.strict
  const res = finishMutation(ctx, ctx.config, next, dryRun, { path: key, pointer: tokens.length ? '/' + tokens.map((t) => t.replace(/~/g, '~0').replace(/\//g, '~1')).join('/') : '/', before: before === undefined ? null : before, value }, { strict })
  return { data: res, human: `${dryRun ? '（dry-run）将设置' : '已设置'} ${key} = ${typeof value === 'string' ? JSON.stringify(value) : JSON.stringify(value)}` }
}

function cmdRemove(args: Args) {
  const ctx = loadProject(args.pos[0] ?? '')
  const key = requireFlag(args, 'key')
  const tokens = pointerToTokens(key)
  const before = getAt(ctx.config, tokens)
  if (before === undefined) throw notFound(`路径不存在：${key}`)
  const next = removeAt(ctx.config, tokens)
  const dryRun = !!args.flags['dry-run']
  const res = finishMutation(ctx, ctx.config, next, dryRun, { path: key, removed: before }, { strict: !!args.flags.strict })
  return { data: res, human: `${dryRun ? '（dry-run）将移除' : '已移除'} ${key}` }
}

function cmdApply(args: Args) {
  const ctx = loadProject(args.pos[0] ?? '')
  const opsFile = requireFlag(args, 'ops')
  const text = readInputText(opsFile)
  let ops: any
  try {
    ops = JSON.parse(text)
  } catch (e: any) {
    throw usageError(`--ops 需要 JSON 数组：${e?.message ?? e}`)
  }
  if (!Array.isArray(ops)) throw usageError('--ops 必须是 JSON 数组')
  const normalizedOps = ops.map((op: any) => {
    if (!op || typeof op !== 'object' || op.value === undefined) return op
    let last: string | undefined
    try {
      const t = pointerToTokens(String(op.path ?? ''))
      last = t[t.length - 1]
    } catch {
      last = undefined
    }
    return { ...op, value: normalizeHexColors(op.value, last) }
  })
  const r = applyOps(ctx.config, normalizedOps)
  if (!r.ok) throw new CliError('apply-failed', r.error ?? 'ops 应用失败', 1)
  const dryRun = !!args.flags['dry-run']
  const res = finishMutation(ctx, ctx.config, r.doc, dryRun, { count: ops.length }, { strict: !!args.flags.strict })
  return { data: res, human: `${dryRun ? '（dry-run）' : ''}已应用 ${ops.length} 个 ops` }
}

function cmdSections(args: Args) {
  const ctx = loadProject(args.pos[0] ?? '')
  const sections = listSections(ctx.config).map((s) => ({
    id: s.id,
    label: s.label,
    group: s.group,
    type: sectionTypeOf(ctx.config, s.id),
    keys: listKeyIds(ctx.config, s.id).length,
    rows: getRows(ctx.config, s.id).length,
    hasPanelColumns: Array.isArray((ctx.config.keyboard?.[s.id]?.layout)?.left) || Array.isArray((ctx.config.keyboard?.[s.id]?.layout)?.right),
  }))
  return {
    data: { sections },
    human: sections.map((s) => `${s.id}\t${s.label}\ttype=${s.type}\tkeys=${s.keys}\trows=${s.rows}`).join('\n'),
  }
}

function cmdKeys(args: Args) {
  const sub = args.pos[0]
  const target = args.pos[1]
  switch (sub) {
    case 'list': {
      const ctx = loadProject(target ?? '')
      const section = requireFlag(args, 'section')
      const sec = ctx.config.keyboard?.[section]
      if (!isPlainObject(sec)) throw notFound(`键盘段不存在：${section}`)
      const rows = getRows(ctx.config, section).flat().map((e: any) => rowEntryId(e))
      const ids = listKeyIds(ctx.config, section)
      const keys = ids.map((id) => {
        const b = getKeyBinding(ctx.config, section, id) ?? {}
        const a = analyzeKeySymbols(b)
        const item: any = {
          id,
          inLayout: rows.includes(id),
          swipeUp: b.swipe_up ?? null,
          swipeDown: b.swipe_down ?? null,
          symbolSlot: a.slot,
          longPress: b.long_press ?? null,
          symbolMode: a.mode,
          swipeSymbol: a.swipeSymbol,
          longPressSymbol: a.longPressSymbol,
          symbolConsistent: a.consistent,
          width: b.width ?? null,
        }
        if (args.flags.full) item.binding = b
        return item
      })
      return {
        data: { section, count: keys.length, keys },
        human: keys
          .map((k) => `${k.id}\t${k.inLayout ? '●' : '○'}\tup=${JSON.stringify(k.swipeUp)}\tsymbol=${k.swipeSymbol ?? '-'}\tlongPress=${k.longPressSymbol ?? '-'}\t${k.symbolConsistent ? '' : '⚠ 不一致'}`)
          .join('\n'),
      }
    }
    case 'show': {
      const ctx = loadProject(target ?? '')
      const section = requireFlag(args, 'section')
      const key = requireFlag(args, 'key')
      const binding = getKeyBinding(ctx.config, section, key)
      if (!binding) throw notFound(`键位不存在：${section}.${key}`)
      const a = analyzeKeySymbols(binding)
      return {
        data: {
          section,
          key,
          binding,
          symbol: {
            mode: a.mode,
            slot: a.slot,
            swipeSymbol: a.swipeSymbol,
            longPressSymbol: a.longPressSymbol,
            consistent: a.consistent,
          },
        },
        human: JSON.stringify(binding, null, 2),
      }
    }
    case 'set-symbol':
    case 'symbol': {
      const ctx = loadProject(target ?? '')
      const section = requireFlag(args, 'section')
      const key = requireFlag(args, 'key')
      const symbol = flagStr(args, 'symbol')
      if (symbol === undefined) throw usageError('缺少参数 --symbol（可为空字符串表示移除符号）')
      if (!isPlainObject(ctx.config.keyboard?.[section])) throw notFound(`键盘段不存在：${section}`)
      const existing = getKeyBinding(ctx.config, section, key) ?? {}
      const dir = flagStr(args, 'dir')
      if (dir !== undefined && dir !== 'up' && dir !== 'down') throw usageError('--dir 只能是 up / down')
      const fallback = ctx.config.keyboard?.symbol_swipe_direction === 'down' ? 'swipe_down' : 'swipe_up'
      const slot = dir === 'down' ? 'swipe_down' : dir === 'up' ? 'swipe_up' : symbolSwipeSlot(existing, fallback)
      const res = setKeySymbol(existing, symbol, { slot, syncVariants: !!args.flags['sync-variants'] })
      const nextBinding = res.binding ?? { ...existing }
      const next = res.changed ? setAt(ctx.config, pointerToTokens(keyBindingPointer(section, key)), nextBinding) : ctx.config
      const dryRun = !!args.flags['dry-run']
      const result = finishMutation(ctx, ctx.config, next, dryRun, {
        section,
        key,
        symbol,
        slot,
        changed: res.changed,
        longPressSynced: res.longPressSynced,
        note: res.note,
        binding: nextBinding,
      }, { strict: !!args.flags.strict })
      return {
        data: result,
        human: `${dryRun ? '（dry-run）' : ''}已设置 ${section}.${key} 符号为「${symbol}」${res.longPressSynced ? '（划动+长按同步）' : res.note ? `（${res.note}）` : ''}`,
      }
    }
    case 'set-tap': {
      const ctx = loadProject(target ?? '')
      const section = requireFlag(args, 'section')
      const key = requireFlag(args, 'key')
      if (!isPlainObject(ctx.config.keyboard?.[section])) throw notFound(`键盘段不存在：${section}`)
      const tap = buildActionFromFlags(args, 'tap')
      const existing = getKeyBinding(ctx.config, section, key) ?? {}
      const nextBinding = { ...existing, tap }
      const next = setAt(ctx.config, pointerToTokens(keyBindingPointer(section, key)), nextBinding)
      const dryRun = !!args.flags['dry-run']
      const result = finishMutation(ctx, ctx.config, next, dryRun, { section, key, tap, binding: nextBinding }, { strict: !!args.flags.strict })
      return { data: result, human: `${dryRun ? '（dry-run）' : ''}已设置 ${section}.${key} tap = ${JSON.stringify(tap)}` }
    }
    case 'set-swipe': {
      const ctx = loadProject(target ?? '')
      const section = requireFlag(args, 'section')
      const key = requireFlag(args, 'key')
      const dir = requireFlag(args, 'dir')
      const slotMap: Record<string, string> = { up: 'swipe_up', down: 'swipe_down', left: 'swipe_left', right: 'swipe_right' }
      const slot = slotMap[dir]
      if (!slot) throw usageError('--dir 只能是 up / down / left / right')
      if (!isPlainObject(ctx.config.keyboard?.[section])) throw notFound(`键盘段不存在：${section}`)
      const act = buildActionFromFlags(args, slot)
      const existing = getKeyBinding(ctx.config, section, key) ?? {}
      const nextBinding = { ...existing }
      if (act === null) delete nextBinding[slot]
      else nextBinding[slot] = act
      const next = setAt(ctx.config, pointerToTokens(keyBindingPointer(section, key)), nextBinding)
      const dryRun = !!args.flags['dry-run']
      const result = finishMutation(ctx, ctx.config, next, dryRun, { section, key, slot, action: act, binding: nextBinding }, { strict: !!args.flags.strict })
      return { data: result, human: `${dryRun ? '（dry-run）' : ''}已设置 ${section}.${key}.${slot} = ${JSON.stringify(act)}` }
    }
    case 'set-long-press': {
      const ctx = loadProject(target ?? '')
      const section = requireFlag(args, 'section')
      const key = requireFlag(args, 'key')
      if (!isPlainObject(ctx.config.keyboard?.[section])) throw notFound(`键盘段不存在：${section}`)
      const lp = buildLongPressFromFlags(args)
      const existing = getKeyBinding(ctx.config, section, key) ?? {}
      const nextBinding = { ...existing }
      if (lp === undefined) delete nextBinding.long_press
      else nextBinding.long_press = lp
      const next = setAt(ctx.config, pointerToTokens(keyBindingPointer(section, key)), nextBinding)
      const dryRun = !!args.flags['dry-run']
      const result = finishMutation(ctx, ctx.config, next, dryRun, { section, key, longPress: lp ?? null, binding: nextBinding }, { strict: !!args.flags.strict })
      return { data: result, human: `${dryRun ? '（dry-run）' : ''}已设置 ${section}.${key}.long_press` }
    }
    case 'set-sound': {
      const ctx = loadProject(target ?? '')
      const section = requireFlag(args, 'section')
      const key = requireFlag(args, 'key')
      if (!isPlainObject(ctx.config.keyboard?.[section])) throw notFound(`键盘段不存在：${section}`)
      const existing = getKeyBinding(ctx.config, section, key) ?? {}
      const nextBinding = { ...existing }
      if (args.flags.clear) {
        delete nextBinding.sound
      } else {
        const snd = flagStr(args, 'sound')
        if (snd === undefined) throw usageError('需要 --sound <standard|delete|space|enter|none|sounds/xxx.ogg> 或 --clear')
        if (snd.trim() === '') delete nextBinding.sound
        else nextBinding.sound = snd.trim()
      }
      const next = setAt(ctx.config, pointerToTokens(keyBindingPointer(section, key)), nextBinding)
      const dryRun = !!args.flags['dry-run']
      const result = finishMutation(ctx, ctx.config, next, dryRun, { section, key, sound: nextBinding.sound ?? null, binding: nextBinding }, { strict: !!args.flags.strict })
      return { data: result, human: `${dryRun ? '（dry-run）' : ''}已设置 ${section}.${key}.sound = ${nextBinding.sound ?? '（默认）'}` }
    }
    case 'list-sounds': {
      const ctx = loadProject(target ?? '')
      const section = flagStr(args, 'section')
      const all = listSoundOverrides(ctx.config)
      const sounds = section ? all.filter((s) => s.section === section) : all
      return {
        data: { project: ctx.file, builtinSounds: BUILTIN_SOUNDS, count: sounds.length, sounds },
        human: sounds.length ? sounds.map((s) => `${s.section}.${s.key}: ${s.sound}`).join('\n') : '没有按键配置了自定义 sound（未配置时按按键 id 使用内置音效）',
      }
    }
    case 'sync-symbols': {
      const ctx = loadProject(target ?? '')
      const sectionFlag = flagStr(args, 'section')
      const sections = sectionFlag ? sectionFlag.split(',').map((s) => s.trim()).filter(Boolean) : undefined
      const res = syncSymbolsInConfig(ctx.config, sections)
      const dryRun = !!args.flags['dry-run']
      let validation = validateConfig(ctx.config)
      if (res.changes.length && !dryRun) {
        saveProject(ctx, res.config)
        validation = validateConfig(res.config)
      }
      return {
        data: { project: ctx.file, changed: res.changes.length, changes: res.changes, dryRun, validation: summaryValidation(validation) },
        human: res.changes.length
          ? [
              `${dryRun ? '（dry-run）将修复' : '已修复'} ${res.changes.length} 处符号不一致：`,
              ...res.changes.map((c) => `  - ${c.section}.${c.key}: ${c.action === 'sync-long-press' ? `长按符号 ${c.from} → ${c.to}` : `补齐${c.action === 'fill-swipe-down' ? '下滑' : '上滑'}符号 ${c.to}`}`),
            ].join('\n')
          : '未发现上滑/长按符号不一致',
      }
    }
    default:
      throw usageError('用法：xglk keys <list|show|set-symbol|set-tap|set-swipe|set-long-press|sync-symbols> <project> ...')
  }
}

function cmdLayout(args: Args) {
  const sub = args.pos[0]
  const target = args.pos[1]
  switch (sub) {
    case 'rows': {
      const ctx = loadProject(target ?? '')
      const section = requireFlag(args, 'section')
      const rows = getRows(ctx.config, section)
      const layout = ctx.config.keyboard?.[section]?.layout ?? {}
      return {
        data: { section, rows, ids: rows.map((r: any) => r.map((e: any) => rowEntryId(e))), rowAlign: layout.row_align ?? 'uniform', columns: layout.columns ?? null },
        human: rows.map((r: any, i: number) => `${i}: ${r.map((e: any) => rowEntryId(e)).join(' ')}`).join('\n'),
      }
    }
    case 'set-rows': {
      const ctx = loadProject(target ?? '')
      const section = requireFlag(args, 'section')
      if (!isPlainObject(ctx.config.keyboard?.[section])) throw notFound(`键盘段不存在：${section}`)
      const raw = expandArg(requireFlag(args, 'rows')) ?? ''
      const rows = parseRowsInput(raw, parseYaml)
      const next = applyOps(ctx.config, [replaceRowsOp(section, rows)])
      if (!next.ok) throw new CliError('apply-failed', next.error ?? '设置 rows 失败', 1)
      const dryRun = !!args.flags['dry-run']
      const result = finishMutation(ctx, ctx.config, next.doc, dryRun, { section, rows }, { strict: !!args.flags.strict })
      return { data: result, human: `${dryRun ? '（dry-run）' : ''}已设置 ${section} 行布局（${rows.length} 行）` }
    }
    case 'move-key': {
      const ctx = loadProject(target ?? '')
      const section = requireFlag(args, 'section')
      const row = Number(requireFlag(args, 'row'))
      const index = Number(requireFlag(args, 'index'))
      const dir = requireFlag(args, 'dir') === 'left' ? -1 : requireFlag(args, 'dir') === 'right' ? 1 : NaN
      if (!Number.isInteger(row) || !Number.isInteger(index) || Number.isNaN(dir)) throw usageError('需要 --row <n> --index <n> --dir left|right')
      const op = moveKeyOp(ctx.config, section, row, index, dir as -1 | 1)
      if (!op) throw usageError('无法移动：下标越界')
      const next = applyOps(ctx.config, [op])
      if (!next.ok) throw new CliError('apply-failed', next.error ?? '移动失败', 1)
      const dryRun = !!args.flags['dry-run']
      const result = finishMutation(ctx, ctx.config, next.doc, dryRun, { section, row, index, dir }, { strict: !!args.flags.strict })
      return { data: result, human: `${dryRun ? '（dry-run）' : ''}已移动 ${section} 第 ${row} 行第 ${index} 键` }
    }
    case 'remove-key': {
      const ctx = loadProject(target ?? '')
      const section = requireFlag(args, 'section')
      const row = Number(requireFlag(args, 'row'))
      const index = Number(requireFlag(args, 'index'))
      const op = removeKeyOp(ctx.config, section, row, index)
      if (!op) throw usageError('无法移除：下标越界')
      const next = applyOps(ctx.config, [op])
      if (!next.ok) throw new CliError('apply-failed', next.error ?? '移除失败', 1)
      const dryRun = !!args.flags['dry-run']
      const result = finishMutation(ctx, ctx.config, next.doc, dryRun, { section, row, index }, { strict: !!args.flags.strict })
      return { data: result, human: `${dryRun ? '（dry-run）' : ''}已移除 ${section} 第 ${row} 行第 ${index} 键` }
    }
    case 'add-key': {
      const ctx = loadProject(target ?? '')
      const section = requireFlag(args, 'section')
      const row = Number(requireFlag(args, 'row'))
      const entryRaw = requireFlag(args, 'entry')
      const entry = entryRaw.includes(',') ? entryRaw.split(',').map((s) => s.trim()).filter(Boolean) : entryRaw
      const index = flagStr(args, 'index')
      const ops = addKeyOp(ctx.config, section, row, entry, index === undefined ? undefined : Number(index))
      const next = applyOps(ctx.config, ops)
      if (!next.ok) throw new CliError('apply-failed', next.error ?? '添加失败', 1)
      const dryRun = !!args.flags['dry-run']
      const result = finishMutation(ctx, ctx.config, next.doc, dryRun, { section, row, entry, index: index === undefined ? null : Number(index) }, { strict: !!args.flags.strict })
      return { data: result, human: `${dryRun ? '（dry-run）' : ''}已添加键位 ${rowEntryId(entry)} 到 ${section} 第 ${row} 行` }
    }
    case 'add-row': {
      const ctx = loadProject(target ?? '')
      const section = requireFlag(args, 'section')
      const rowRaw = flagStr(args, 'row')
      let row: any[] | undefined
      if (rowRaw !== undefined) {
        const r = parseYaml(expandArg(rowRaw) ?? '')
        if (!r.ok || !Array.isArray(r.value)) throw usageError('--row 应为数组（JSON/YAML flow）')
        row = r.value
      }
      const op = addRowOp(ctx.config, section, row)
      const next = applyOps(ctx.config, [{ op: 'set', path: rowsPointer(section), value: op.value }])
      if (!next.ok) throw new CliError('apply-failed', next.error ?? '添加行失败', 1)
      const dryRun = !!args.flags['dry-run']
      const result = finishMutation(ctx, ctx.config, next.doc, dryRun, { section, row: row ?? [] }, { strict: !!args.flags.strict })
      return { data: result, human: `${dryRun ? '（dry-run）' : ''}已为 ${section} 添加一行` }
    }
    case 'remove-row': {
      const ctx = loadProject(target ?? '')
      const section = requireFlag(args, 'section')
      const row = Number(requireFlag(args, 'row'))
      const op = removeRowOp(ctx.config, section, row)
      if (!op) throw usageError('无法移除：行下标越界')
      const next = applyOps(ctx.config, [op])
      if (!next.ok) throw new CliError('apply-failed', next.error ?? '移除行失败', 1)
      const dryRun = !!args.flags['dry-run']
      const result = finishMutation(ctx, ctx.config, next.doc, dryRun, { section, row }, { strict: !!args.flags.strict })
      return { data: result, human: `${dryRun ? '（dry-run）' : ''}已移除 ${section} 第 ${row} 行` }
    }
    case 'set-row-align': {
      const ctx = loadProject(target ?? '')
      const section = requireFlag(args, 'section')
      const align = requireFlag(args, 'align')
      if (align !== 'uniform' && align !== 'stretch') throw usageError('--align 只能是 uniform / stretch')
      const next = applyOps(ctx.config, [setRowAlignOp(section, align)])
      if (!next.ok) throw new CliError('apply-failed', next.error ?? '设置失败', 1)
      const dryRun = !!args.flags['dry-run']
      const result = finishMutation(ctx, ctx.config, next.doc, dryRun, { section, align }, { strict: !!args.flags.strict })
      return { data: result, human: `${dryRun ? '（dry-run）' : ''}已设置 ${section} row_align=${align}` }
    }
    default:
      throw usageError('用法：xglk layout <rows|set-rows|move-key|remove-key|add-key|add-row|remove-row|set-row-align> <project> --section <sec> ...')
  }
}

function cmdActions() {
  const data = {
    actions: ACTIONS,
    commands: COMMANDS,
    switchRoutes: SWITCH_ROUTES,
    displayModes: DISPLAY_MODES,
    gestureSlots: GESTURE_SLOTS,
    longPress: { maxValues: 16, displaySupported: ['bubble'] },
    symbolRule: {
      summary: '单符号键位按已配置的方向同步划动与长按符号。可用 --dir up|down 指定方向；多候选或动作菜单的长按保持原样。',
      syncCommand: 'xglk keys sync-symbols <project>',
    },
  }
  return {
    data,
    human: [
      `可用动作（${ACTIONS.length}）：`,
      ...ACTIONS.map((a) => `  ${a.id.padEnd(20)} ${a.label}${a.hint ? `（${a.hint}）` : ''}`),
      `command 可用值：${COMMANDS.join(', ')}`,
      `switch_route 可用值：${SWITCH_ROUTES.join(', ')}`,
      `显示位置 display：${DISPLAY_MODES.join(' / ')}`,
    ].join('\n'),
  }
}

function cmdSchema() {
  const data = {
    target: { app: TARGET_APP, version: TARGET_VERSION, constraint: TARGET_CONSTRAINT },
    rootSections: {
      metadata: ['app_name', 'app_version', 'platform', 'config_version', 'generator', 'modified_time'],
      style: ['color_scheme (string | {light,dark})', 'dark_mode (0|1|2)', 'inherit_default_color_schemes'],
      keyboard: {
        globals: ['actions', 'colors', 'key', 'shadow', 'fonts', 'background', 'bubble', 'symbol_swipe_direction'],
        sectionsHint: 'keyboard.<section>: 含 layout / keys / schemas / type / button_layout / side_symbols',
      },
      color_schemes: 'color_schemes.<id>（字段级覆盖内置主题）',
      xime_index: '{ base_urls: string[] }',
      correction: '{ schemas: string[] }',
      fuzzy_pinyin: '{ schemas: string[] }',
      candidate_bar_icons: '候选栏自定义图标（logo/toolbar_icons 等）',
    },
    keyBindingFields: ['tap', 'double_tap', 'long_press', 'swipe_up', 'swipe_down', 'swipe_left', 'swipe_right', 'width', 'corner_radius', 'background', 'background_dark', 'text_color', 'text_color_dark', 'sound', 'icon', 'press_bubble_text'],
    sectionSending: '键盘段默认布局来自 XimeGboard 1.5.0 内置 xime.yaml（可用 xglk sections / xglk layout rows 查看）',
    versionRule: `导出配置的 metadata.app_version 建议为 "${TARGET_CONSTRAINT}"（XimeGboard 当前版本 ${TARGET_VERSION}）`,
    symbolRule: '按上滑或下滑槽位同步单符号长按（keys set-symbol / keys sync-symbols）',
    appearance: {
      pressBubble: {
        path: '/keyboard/bubble', shapes: BUBBLE_SHAPES, ranges: BUBBLE_RANGES,
        colors: ['background', 'background_dark', 'text_color', 'text_color_dark'],
        bold: 'boolean', textPath: '/keyboard/<section>/keys/<key>/press_bubble_text',
      },
      symbolSwipeDirection: { path: '/keyboard/symbol_swipe_direction', values: ['layout', 'up', 'down', 'disabled'] },
      candidateBarIcons: {
        path: '/candidate_bar_icons', imageFields: ['logo', 'logo_dark'],
        maps: ['toolbar_icons', 'toolbar_icons_dark'], booleans: ['logo_background', 'toolbar_icon_tint'],
      },
      themes: 'color_schemes.<id> 可覆盖内置主题或新增自定义主题；字段含 primary_color(_dark)、key_bg_color(_dark)、special_key_bg_color(_dark)、keyboard_bg_color、candidate_bar_bg_color(_dark)、key_text_color(_dark)、candidate_text_color(_dark)、candidate_selected_*、keyboard_background、key_background、candidate_bar_background、dynamic_color、name',
      backgrounds: 'BackgroundConfig = { type: solid|gradient|image, color, color_dark, colors, colors_dark, angle, src, src_dark, fit, overlay_alpha(_dark), offset_x, offset_y, mask_blur_radius }',
      keyboardBackgrounds: {
        themeKeyboardBackground: 'color_schemes.<id>.keyboard_background —— 键盘整体背景（pure/gradient/image）',
        themeKeyBackground: 'color_schemes.<id>.key_background —— 键帽背景（image 时优先于全局键帽图；solid/gradient 可作为按键底色回退）',
        themeCandidateBarBackground: 'color_schemes.<id>.candidate_bar_background',
        globalKeyImages: 'keyboard.key.background_image / _dark / _special / _special_dark（键帽九宫格 .9.png 或普通图片，路径相对 rime/ 或 themes/...）',
        glass: 'keyboard.background.{alpha, alpha_dark, blur_radius, corner_radius} 与 keyboard.key.{alpha, alpha_dark, rim}',
      },
      sounds: '按键级按键音：keyboard.<section>.keys.<id>.sound = standard|delete|space|enter|none|sounds/<file>.ogg|.wav|.mp3（单文件 ≤256KB、≤2s，最多 48 个、总计 ≤2MB）；keys set-sound / keys list-sounds',
      xly: '.xly = zip 容器，只允许根级 xime.custom.yaml 与 themes/ fonts/ sounds/；export --format xly 打包工程目录下 themes/fonts/sounds 资源，import <file.xly> <dir> 解包导入',
      preview: '导出/预览均按 XimeGboard 内部主题解析（内置主题 + color_schemes 覆盖 + keyboard.colors 回退 + 玻璃/图片/九宫格/键位覆盖）',
    },
    longPress: { forms: ['{ display: bubble, values: [...] }', '{ action, value, label?, bubble: false }（单动作）'], valuesMax: 16 },
    mergeRules: [
      'custom 覆盖 xime.yaml：section 内字段级回退，layout.rows 整段替换',
      'keys 按键级整体替换；仅外观/音效字段（corner_radius/background*/text_color*/sound/icon）时与基座键合并',
      'schemas 并集追加；color_schemes 按 id 深合并',
    ],
    docs: 'guidance-cli.md',
  }
  return { data, human: JSON.stringify(data, null, 2) }
}

const COMMAND_LIST = [
  { name: 'templates list', usage: 'xglk templates list [--json]', desc: '列出内置模板' },
  { name: 'templates show', usage: 'xglk templates show <id>', desc: '输出模板 YAML' },
  { name: 'init', usage: 'xglk init <dir> [--template <id>] [--name <name>] [--force]', desc: '创建工程（写入 xime.custom.yaml）' },
  { name: 'info', usage: 'xglk info <project>', desc: '工程摘要：段列表、键位数量、校验统计' },
  { name: 'theme list', usage: 'xglk theme list <project>', desc: '列出当前配置可用主题（含覆盖/自定义配色与背景能力）' },
  { name: 'validate', usage: 'xglk validate <project|yamlFile> [--strict]', desc: '按 XimeGboard 1.5.0 语义校验配置' },
  { name: 'format', usage: 'xglk format <project> [--dry-run]', desc: '规范化 YAML（重排格式、颜色转 0x 十六进制）' },
  { name: 'export', usage: 'xglk export <project> [--format yaml|xly] [--out <file|->] [--assets <dir>] [--diff] [--apply-version] [--dry-run]', desc: '导出 xime.custom.yaml，或 --format xly 打包 XLY 布局包（含 themes/fonts/sounds）' },
  { name: 'import', usage: 'xglk import <yamlFile|xlyFile> <projectDir> [--merge-base] [--force]', desc: '导入 YAML 或 .xly 布局包为工程（XLY 资源解包到工程目录）' },
  { name: 'get', usage: 'xglk get <project> --key <path>', desc: '读取任意路径值（JSON Pointer 或点分路径）' },
  { name: 'set', usage: 'xglk set <project> --key <path> --value <v> [--type auto|string|number|boolean|json|yaml] [--dry-run]', desc: '写入任意路径（自动创建中间对象）' },
  { name: 'remove', usage: 'xglk remove <project> --key <path> [--dry-run]', desc: '删除任意路径' },
  { name: 'apply', usage: 'xglk apply <project> --ops <file|-> [--dry-run]', desc: '批量应用 ops JSON：[{op,path,value}]' },
  { name: 'sections', usage: 'xglk sections <project>', desc: '列出键盘段' },
  { name: 'keys list', usage: 'xglk keys list <project> --section <sec> [--full]', desc: '列出段内键位与符号一致性摘要' },
  { name: 'keys show', usage: 'xglk keys show <project> --section <sec> --key <id>', desc: '查看单个键位配置' },
  { name: 'keys set-symbol', usage: 'xglk keys set-symbol <project> --section <sec> --key <id> --symbol <s> [--dir up|down] [--sync-variants] [--dry-run]', desc: '设置划动/长按符号（自动识别方向或用 --dir 指定）' },
  { name: 'keys set-tap', usage: 'xglk keys set-tap <project> --section <sec> --key <id> --value <v> [--label <l>] [--action <a>] [--dry-run]', desc: '设置点按动作' },
  { name: 'keys set-swipe', usage: 'xglk keys set-swipe <project> --section <sec> --key <id> --dir up|down|left|right --value/--label/--action ... [--display d] [--bubble true|false]', desc: '设置四向滑动动作' },
  { name: 'keys set-long-press', usage: 'xglk keys set-long-press <project> --section <sec> --key <id> --values "a,b" | --action ... | --clear', desc: '设置长按候选或单动作' },
  { name: 'keys sync-symbols', usage: 'xglk keys sync-symbols <project> [--section <sec>] [--dry-run]', desc: '按键位的实际划动方向同步长按符号' },
  { name: 'keys set-sound', usage: 'xglk keys set-sound <project> --section <sec> --key <id> --sound <standard|delete|space|enter|none|sounds/x.ogg> | --clear', desc: '设置按键音效（内置名 / 静音 / rime 相对路径）' },
  { name: 'keys list-sounds', usage: 'xglk keys list-sounds <project> [--section <sec>]', desc: '列出所有配置了 sound 的按键' },
  { name: 'layout rows', usage: 'xglk layout rows <project> --section <sec>', desc: '查看行布局' },
  { name: 'layout set-rows', usage: 'xglk layout set-rows <project> --section <sec> --rows "<yaml/json>"', desc: '整段替换行布局' },
  { name: 'layout move-key', usage: 'xglk layout move-key <project> --section <sec> --row <r> --index <i> --dir left|right', desc: '行内移动键位' },
  { name: 'layout remove-key', usage: 'xglk layout remove-key <project> --section <sec> --row <r> --index <i>', desc: '移除键位' },
  { name: 'layout add-key', usage: 'xglk layout add-key <project> --section <sec> --row <r> --entry <id|a,b> [--index <i>]', desc: '追加键位（缺失时自动创建最小键位绑定）' },
  { name: 'layout add-row', usage: 'xglk layout add-row <project> --section <sec> [--row "[...]"]', desc: '追加空行或指定行' },
  { name: 'layout remove-row', usage: 'xglk layout remove-row <project> --section <sec> --row <r>', desc: '移除行' },
  { name: 'layout set-row-align', usage: 'xglk layout set-row-align <project> --section <sec> --align uniform|stretch', desc: '设置行宽对齐策略' },
  { name: 'actions', usage: 'xglk actions', desc: '动作/命令/面板注册表' },
  { name: 'schema', usage: 'xglk schema', desc: '配置结构自描述' },
  { name: 'help / commands', usage: 'xglk help [--json] / xglk commands [--json]', desc: '帮助与命令树' },
]

function cmdHelp(args: Args) {
  if (args.pos[0] === 'commands' || args.flags.commands) {
    return { data: { commands: COMMAND_LIST, schemaVersion: CLI_SCHEMA_VERSION }, human: helpText() }
  }
  return { data: { name: 'xglk', version: APP_VERSION, schemaVersion: CLI_SCHEMA_VERSION, target: `${TARGET_APP} ${TARGET_CONSTRAINT}`, usage: 'npm run cli -- <command> ...', commands: COMMAND_LIST }, human: helpText() }
}

function helpText(): string {
  return [
    'xglk — XGLayoutKit CLI（XimeGboard 布局配置编辑 / AI 辅助）',
    '',
    `目标宿主：${TARGET_APP} ${TARGET_CONSTRAINT}（当前 ${TARGET_VERSION}）`,
    '',
    '常用命令：',
    ...COMMAND_LIST.map((c) => `  ${c.usage.padEnd(86)} ${c.desc}`),
    '',
    '全局参数：--json 输出统一 JSON 信封；--dry-run 不写盘；--help 查看帮助。',
    '退出码：0 成功；1 校验/操作失败；2 用法错误；3 未找到；4 版本不兼容。',
    '完整手册：guidance-cli.md',
  ].join('\n')
}

// ── 入口 ─────────────────────────────────────────────────────────

function main(): void {
  const argv = process.argv.slice(2)
  const args = parseArgv(argv)
  const json = !!args.flags.json
  const top = args.pos[0]
  try {
    if (!top || top === 'help' || args.flags.help || args.flags.h) {
      const res = cmdHelp(args)
      output(res, json)
      return
    }
    if (args.flags.version || args.flags.v) {
      output({ data: { name: 'xglk', version: APP_VERSION, target: `${TARGET_APP} ${TARGET_CONSTRAINT}` }, human: `xglk ${APP_VERSION}（目标 ${TARGET_APP} ${TARGET_CONSTRAINT}）` }, json)
      return
    }
    let res: { data: any; human?: string }
    switch (top) {
      case 'templates':
      case 'template':
        res = args.pos[1] === 'show' || args.pos[1] === 'use' ? cmdTemplatesShow({ ...args, pos: args.pos.slice(2) }) : cmdTemplates(args)
        break
      case 'init':
        res = cmdInit({ ...args, pos: args.pos.slice(1) })
        break
      case 'theme':
        res = cmdTheme({ ...args, pos: args.pos.slice(1) })
        break
      case 'info':
        res = cmdInfo({ ...args, pos: args.pos.slice(1) })
        break
      case 'validate':
        res = cmdValidate({ ...args, pos: args.pos.slice(1) })
        break
      case 'format':
        res = cmdFormat({ ...args, pos: args.pos.slice(1) })
        break
      case 'export':
        res = cmdExport({ ...args, pos: args.pos.slice(1) })
        break
      case 'import':
        res = cmdImport({ ...args, pos: args.pos.slice(1) })
        break
      case 'get':
        res = cmdGet({ ...args, pos: args.pos.slice(1) })
        break
      case 'set':
        res = cmdSet({ ...args, pos: args.pos.slice(1) })
        break
      case 'remove':
        res = cmdRemove({ ...args, pos: args.pos.slice(1) })
        break
      case 'apply':
        res = cmdApply({ ...args, pos: args.pos.slice(1) })
        break
      case 'sections':
        res = cmdSections({ ...args, pos: args.pos.slice(1) })
        break
      case 'keys':
        res = cmdKeys({ ...args, pos: args.pos.slice(1) })
        break
      case 'layout':
        res = cmdLayout({ ...args, pos: args.pos.slice(1) })
        break
      case 'actions':
        res = cmdActions()
        break
      case 'schema':
        res = cmdSchema()
        break
      case 'commands':
        res = cmdHelp({ ...args, pos: ['commands'] })
        break
      default:
        throw usageError(`未知命令：${top}`, '运行 xglk help 查看命令列表')
    }
    output(res, json)
  } catch (e: any) {
    if (e instanceof CliError) {
      emitError(e.code, e.message, e.exitCode, { path: e.path, hint: e.hint }, json)
      process.exit(e.exitCode)
    }
    emitError('internal', String(e?.stack ?? e?.message ?? e), 1, {}, json)
    process.exit(1)
  }
}

function output(res: { data: any; human?: string }, json: boolean): void {
  if (json) {
    process.stdout.write(JSON.stringify({ schemaVersion: CLI_SCHEMA_VERSION, ok: true, data: res.data }, null, 2) + '\n')
  } else {
    process.stdout.write((res.human ?? JSON.stringify(res.data, null, 2)) + '\n')
  }
}

function emitError(
  code: string,
  message: string,
  exitCode: number,
  extra: { path?: string; hint?: string },
  json: boolean,
  data?: any,
): void {
  if (json) {
    const envelope: any = { schemaVersion: CLI_SCHEMA_VERSION, ok: false, error: { code, message, ...(extra.path ? { path: extra.path } : {}), ...(extra.hint ? { hint: extra.hint } : {}) } }
    if (data !== undefined) envelope.data = data
    process.stdout.write(JSON.stringify(envelope, null, 2) + '\n')
  } else {
    process.stderr.write(`错误[${code}]：${message}\n`)
    if (extra.path) process.stderr.write(`  路径：${extra.path}\n`)
    if (extra.hint) process.stderr.write(`  提示：${extra.hint}\n`)
  }
  void exitCode
}

main()
