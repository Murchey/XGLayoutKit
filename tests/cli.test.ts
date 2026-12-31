import { describe, expect, it, beforeEach, afterEach } from 'vitest'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseYaml } from '../src/core'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const tsxCli = path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs')
const cli = path.join(root, 'cli', 'xglk.ts')

function runCli(args: string[], opts: { stdin?: string } = {}) {
  return spawnSync(process.execPath, [tsxCli, cli, ...args], {
    cwd: root,
    encoding: 'utf8',
    input: opts.stdin,
    env: { ...process.env, NO_COLOR: '1' },
  })
}

function runJson(args: string[], opts: { stdin?: string } = {}) {
  const res = runCli([...args, '--json'], opts)
  let json: any = null
  try {
    json = JSON.parse(res.stdout)
  } catch {
    throw new Error(`CLI 输出不是 JSON（exit=${res.status}）：\nSTDOUT:\n${res.stdout}\nSTDERR:\n${res.stderr}`)
  }
  return { status: res.status, json, stderr: res.stderr }
}

let tmpDir = ''
let project = ''

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xglk-test-'))
  project = path.join(tmpDir, 'proj')
})

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

describe('xglk CLI', () => {
  it('templates list 返回统一 JSON 信封与目标版本', () => {
    const { status, json } = runJson(['templates', 'list'])
    expect(status).toBe(0)
    expect(json.schemaVersion).toBe('xglayoutkit.cli/1')
    expect(json.ok).toBe(true)
    expect(json.data.target).toMatchObject({ app: 'XimeGboard', version: '1.5.0', constraint: '>=1.5.0' })
    expect(json.data.templates.map((t: any) => t.id)).toContain('xgboard-default')
  })

  it('init → info → validate 端到端', () => {
    const init = runJson(['init', project])
    expect(init.status).toBe(0)
    expect(fs.existsSync(path.join(project, 'xime.custom.yaml'))).toBe(true)
    expect(fs.existsSync(path.join(project, 'xglk.project.json'))).toBe(true)

    const info = runJson(['info', project])
    expect(info.status).toBe(0)
    expect(info.json.data.sections.length).toBeGreaterThanOrEqual(18)
    expect(info.json.data.validation.valid).toBe(true)

    const val = runJson(['validate', project])
    expect(val.status).toBe(0)
    expect(val.json.data.valid).toBe(true)
    // 默认基座 m 键存在符号不一致告警
    expect(val.json.data.warnings.some((w: any) => w.code === 'symbol-mismatch')).toBe(true)
  })

  it('keys set-symbol 同步上滑与长按；英文变体键只改上滑', () => {
    runJson(['init', project])
    const r = runJson(['keys', 'set-symbol', project, '--section', 'qwerty', '--key', 'q', '--symbol', '!'])
    expect(r.status).toBe(0)
    expect(r.json.data.longPressSynced).toBe(true)
    const show = runJson(['keys', 'show', project, '--section', 'qwerty', '--key', 'q'])
    expect(show.json.data.binding.swipe_up).toBe('!')
    expect(show.json.data.binding.long_press.values).toEqual(['!'])

    const en = runJson(['keys', 'set-symbol', project, '--section', 'qwerty_en', '--key', 'q', '--symbol', '#'])
    expect(en.status).toBe(0)
    const enShow = runJson(['keys', 'show', project, '--section', 'qwerty_en', '--key', 'q'])
    expect(enShow.json.data.binding.swipe_up).toBe('#')
    expect(enShow.json.data.binding.long_press.values).toEqual(['q', 'Q'])
  })

  it('keys sync-symbols 修复默认基座不一致并消除告警', () => {
    runJson(['init', project])
    const before = runJson(['keys', 'list', project, '--section', 'qwerty'])
    const mBefore = before.json.data.keys.find((k: any) => k.id === 'm')
    expect(mBefore.symbolConsistent).toBe(false)

    const dry = runJson(['keys', 'sync-symbols', project, '--dry-run'])
    expect(dry.json.data.changed).toBeGreaterThan(0)
    const still = runJson(['validate', project])
    expect(still.json.data.warnings.some((w: any) => w.code === 'symbol-mismatch')).toBe(true)

    const sync = runJson(['keys', 'sync-symbols', project])
    expect(sync.status).toBe(0)
    const after = runJson(['validate', project])
    expect(after.json.data.warnings.some((w: any) => w.code === 'symbol-mismatch')).toBe(false)
  })

  it('layout 行编辑：move/remove/add key 与 set-rows', () => {
    runJson(['init', project])
    const mv = runJson(['layout', 'move-key', project, '--section', 'qwerty', '--row', '0', '--index', '0', '--dir', 'right'])
    expect(mv.status).toBe(0)
    let rows = runJson(['layout', 'rows', project, '--section', 'qwerty']).json.data.ids
    expect(rows[0].slice(0, 2)).toEqual(['w', 'q'])

    const rm = runJson(['layout', 'remove-key', project, '--section', 'qwerty', '--row', '0', '--index', '9'])
    expect(rm.status).toBe(0)
    rows = runJson(['layout', 'rows', project, '--section', 'qwerty']).json.data.ids
    expect(rows[0]).not.toContain('p')

    const add = runJson(['layout', 'add-key', project, '--section', 'qwerty', '--row', '0', '--entry', 'p'])
    expect(add.status).toBe(0)
    rows = runJson(['layout', 'rows', project, '--section', 'qwerty']).json.data.ids
    expect(rows[0][rows[0].length - 1]).toBe('p')

    const set = runJson(['layout', 'set-rows', project, '--section', 'qwerty_14', '--rows', '[["a","b"],["c","d"]]'])
    expect(set.status).toBe(0)
    const r14 = runJson(['layout', 'rows', project, '--section', 'qwerty_14']).json.data
    expect(r14.rows).toEqual([['a', 'b'], ['c', 'd']])
  })

  it('set/get/remove 与 apply ops（含 dry-run 不写盘）', () => {
    runJson(['init', project])
    const file = path.join(project, 'xime.custom.yaml')
    const before = fs.readFileSync(file, 'utf8')

    const dry = runJson(['set', project, '--key', 'metadata.app_name', '--value', 'XimeGboard', '--dry-run'])
    expect(dry.json.data.dryRun).toBe(true)
    expect(fs.readFileSync(file, 'utf8')).toBe(before)

    const set = runJson(['set', project, '--key', 'metadata.app_name', '--value', 'XimeGboard'])
    expect(set.status).toBe(0)
    expect(runJson(['get', project, '--key', '/metadata/app_name']).json.data.value).toBe('XimeGboard')

    const str = runJson(['set', project, '--key', 'keyboard.qwerty.keys.q.swipe_up', '--value', '7', '--type', 'string'])
    expect(str.status).toBe(0)
    expect(runJson(['get', project, '--key', 'keyboard.qwerty.keys.q.swipe_up']).json.data.value).toBe('7')

    // 字符串数字自动类型（auto）会得到数字 7
    const num = runJson(['set', project, '--key', 'metadata.config_version', '--value', '2'])
    expect(num.status).toBe(0)
    expect(runJson(['get', project, '--key', 'metadata.config_version']).json.data.value).toBe(2)

    const ops = JSON.stringify([
      { op: 'set', path: '/keyboard/qwerty/keys/q/swipe_up', value: '!' },
      { op: 'set', path: '/keyboard/qwerty/keys/q/long_press', value: { values: ['!'] } },
      { op: 'remove', path: '/keyboard/qwerty/keys/w/swipe_down' },
    ])
    const applied = runJson(['apply', project, '--ops', '-'], { stdin: ops })
    expect(applied.status).toBe(0)
    const show = runJson(['keys', 'show', project, '--section', 'qwerty', '--key', 'q'])
    expect(show.json.data.binding.swipe_up).toBe('!')
    expect(show.json.data.binding.long_press.values).toEqual(['!'])

    const rm = runJson(['remove', project, '--key', 'metadata.app_name'])
    expect(rm.status).toBe(0)
    const missing = runJson(['get', project, '--key', 'metadata.app_name'])
    expect(missing.status).toBe(3)
    expect(missing.json.ok).toBe(false)
    expect(missing.json.error.code).toBe('not-found')
  })

  it('set --type json 中颜色字段的 0x 字符串转为数值', () => {
    runJson(['init', project])
    const payload = JSON.stringify({
      name: '我的 Gboard',
      primary_color: '0xFF1A73E8',
      keyboard_background: { type: 'image', src: 'themes/bg.png', fit: 'cover' },
    })
    const res = runJson(['set', project, '--key', 'color_schemes.gboard_black', '--value', payload, '--type', 'json'])
    expect(res.status).toBe(0)
    expect(runJson(['get', project, '--key', 'color_schemes.gboard_black.primary_color']).json.data.value).toBe(0xff1a73e8)
    const yaml = runJson(['export', project, '--out', '-']).json.data.yaml
    expect(yaml).toMatch(/primary_color: 0xFF1A73E8/)
  })

  it('export --diff 输出最小增量；export 语法错误返回稳定错误码', () => {
    runJson(['init', project])
    runJson(['keys', 'set-symbol', project, '--section', 'qwerty', '--key', 'q', '--symbol', '!'])
    const out = path.join(tmpDir, 'diff.yaml')
    const exp = runJson(['export', project, '--diff', '--out', out])
    expect(exp.status).toBe(0)
    const diff = parseYaml(fs.readFileSync(out, 'utf8')).value as any
    expect(diff.keyboard.qwerty.keys.q.swipe_up).toBe('!')
    expect(diff.keyboard.qwerty.keys.p).toBeUndefined()
    expect(diff.keyboard.qwerty.keys.q.long_press.values).toEqual(['!'])

    const bad = runJson(['set', project, '--key', 'x', '--value', 'not-a-number', '--type', 'number'])
    expect(bad.status).toBe(2)
    expect(bad.json.error.code).toBe('usage')
  })

  it('非法 action 在 set-swipe 时被拒绝（退出码 2）', () => {
    runJson(['init', project])
    const res = runJson(['keys', 'set-swipe', project, '--section', 'qwerty', '--key', 'q', '--dir', 'up', '--action', 'not_an_action'])
    expect(res.status).toBe(2)
    expect(res.json.ok).toBe(false)
    expect(res.json.error.code).toBe('usage')
  })

  it('import 局部 custom + --merge-base 生成完整配置', () => {
    const customFile = path.join(tmpDir, 'custom.yaml')
    fs.writeFileSync(customFile, 'keyboard:\n  qwerty:\n    keys:\n      q:\n        tap: z\n')
    const res = runJson(['import', customFile, project, '--merge-base'])
    expect(res.status).toBe(0)
    const info = runJson(['info', project])
    expect(info.json.data.sections.length).toBeGreaterThanOrEqual(18)
    const q = runJson(['keys', 'show', project, '--section', 'qwerty', '--key', 'q'])
    expect(q.json.data.binding.tap).toBe('z')
  })

  it('actions / schema 自描述可读', () => {
    const acts = runJson(['actions'])
    expect(acts.json.data.actions.some((a: any) => a.id === 'smart_quote')).toBe(true)
    expect(acts.json.data.commands).toContain('mode_change_number')
    const schema = runJson(['schema'])
    expect(schema.json.data.keyBindingFields).toContain('long_press')
    expect(schema.json.data.symbolRule).toContain('上滑')
    const help = runJson(['help'])
    expect(help.json.data.commands.length).toBeGreaterThan(10)
  })

  it('human 输出可读（非 JSON）', () => {
    runJson(['init', project])
    const out = runCli(['info', project])
    expect(out.status).toBe(0)
    expect(out.stdout).toContain('工程：')
    expect(out.stdout).toContain('qwerty')
  })

  it('theme list 与按键音效 keys set-sound / list-sounds', () => {
    runJson(['init', project])
    const themes = runJson(['theme', 'list', project])
    expect(themes.status).toBe(0)
    expect(themes.json.data.scoped).toBe(false)
    expect(themes.json.data.selected.light).toBe('gboard_black')
    expect(themes.json.data.themes.map((t: any) => t.id)).toContain('gboard_black')

    const set = runJson(['keys', 'set-sound', project, '--section', 'qwerty', '--key', 'space', '--sound', 'sounds/click.ogg'])
    expect(set.status).toBe(0)
    expect(set.json.data.binding.sound).toBe('sounds/click.ogg')
    const list = runJson(['keys', 'list-sounds', project])
    expect(list.json.data.sounds).toEqual([{ section: 'qwerty', key: 'space', sound: 'sounds/click.ogg' }])
    const clear = runJson(['keys', 'set-sound', project, '--section', 'qwerty', '--key', 'space', '--clear'])
    expect(clear.status).toBe(0)
    expect(runJson(['keys', 'list-sounds', project]).json.data.count).toBe(0)
  })

  it('XLY 布局包导出与导入（携带 themes/fonts/sounds 资源）', () => {
    runJson(['init', project])
    const bg = path.join(project, 'themes', 'bg.png')
    const snd = path.join(project, 'sounds', 'click.ogg')
    fs.mkdirSync(path.dirname(bg), { recursive: true })
    fs.mkdirSync(path.dirname(snd), { recursive: true })
    fs.writeFileSync(bg, Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]))
    fs.writeFileSync(snd, Buffer.from([1, 2, 3, 4, 5]))
    runJson(['keys', 'set-sound', project, '--section', 'qwerty', '--key', 'space', '--sound', 'sounds/click.ogg'])
    const out = path.join(tmpDir, 'layout.xly')
    const exp = runJson(['export', project, '--format', 'xly', '--out', out])
    expect(exp.status).toBe(0)
    expect(exp.json.data.entries).toEqual(expect.arrayContaining(['xime.custom.yaml', 'themes/bg.png', 'sounds/click.ogg']))
    expect(exp.json.data.assetCount).toBe(2)
    expect(fs.existsSync(out)).toBe(true)

    const project2 = path.join(tmpDir, 'proj2')
    const imp = runJson(['import', out, project2])
    expect(imp.status).toBe(0)
    expect(imp.json.data.format).toBe('xly')
    expect(imp.json.data.assets.sort()).toEqual(['sounds/click.ogg', 'themes/bg.png'])
    expect(fs.existsSync(path.join(project2, 'xime.custom.yaml'))).toBe(true)
    expect(fs.existsSync(path.join(project2, 'themes', 'bg.png'))).toBe(true)
    expect(fs.existsSync(path.join(project2, 'sounds', 'click.ogg'))).toBe(true)
    const sndShow = runJson(['keys', 'show', project2, '--section', 'qwerty', '--key', 'space'])
    expect(sndShow.json.data.binding.sound).toBe('sounds/click.ogg')
  })
  it('AI 可读 schema 并通过 ops 编辑气泡和图标，XLY 再打开保留所有内容', () => {
    const info = runJson(['schema']).json.data
    expect(info.appearance.pressBubble.shapes).toContain('rounded')
    expect(info.appearance.pressBubble.ranges.width).toEqual([24, 160])
    runJson(['init', project])
    const paths = ['themes/marker.svg', 'fonts/sample.ttf', 'sounds/click.ogg']
    for (const name of paths) {
      const target = path.join(project, name)
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.writeFileSync(target, Buffer.from([1, 2, 3, 4]))
    }
    const ops = [
      { op: 'set', path: '/keyboard/bubble', value: { shape: 'rounded', width: 70, text_size: 25, bold: false } },
      { op: 'set', path: '/keyboard/qwerty/keys/q/press_bubble_text', value: '气泡' },
      { op: 'set', path: '/keyboard/qwerty/keys/q/swipe_down', value: '!' },
      { op: 'set', path: '/candidate_bar_icons/toolbar_icons/emoji', value: 'themes/marker.svg' },
    ]
    const before = fs.readFileSync(path.join(project, 'xime.custom.yaml'), 'utf8')
    expect(runJson(['apply', project, '--ops', '-', '--dry-run'], { stdin: JSON.stringify(ops) }).status).toBe(0)
    expect(fs.readFileSync(path.join(project, 'xime.custom.yaml'), 'utf8')).toBe(before)
    expect(runJson(['apply', project, '--ops', '-'], { stdin: JSON.stringify(ops) }).status).toBe(0)
    const symbol = runJson(['keys', 'set-symbol', project, '--section', 'qwerty', '--key', 'q', '--symbol', '#', '--dir', 'down'])
    expect(symbol.status).toBe(0)
    expect(symbol.json.data.slot).toBe('swipe_down')
    expect(symbol.json.data.binding.swipe_up).toBe('1')
    const out = path.join(tmpDir, 'edited.xly')
    expect(runJson(['export', project, '--format', 'xly', '--diff', '--out', out]).status).toBe(0)
    const reopened = path.join(tmpDir, 'reopened')
    expect(runJson(['import', out, reopened, '--merge-base']).status).toBe(0)
    const key = runJson(['keys', 'show', reopened, '--section', 'qwerty', '--key', 'q']).json.data.binding
    expect(key.press_bubble_text).toBe('气泡')
    expect(key.swipe_down).toBe('#')
    expect(runJson(['get', reopened, '--key', '/keyboard/bubble/width']).json.data.value).toBe(70)
    expect(runJson(['get', reopened, '--key', '/candidate_bar_icons/toolbar_icons/emoji']).json.data.value).toBe('themes/marker.svg')
    for (const name of paths) expect(fs.readFileSync(path.join(reopened, name))).toEqual(Buffer.from([1, 2, 3, 4]))
    expect(runJson(['validate', reopened]).status).toBe(0)
  }, 20000)

})
