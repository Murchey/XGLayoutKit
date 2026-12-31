# XGLayoutKit CLI 操作手册（guidance-cli.md）

> 面向 AI 辅助与脚本自动化：不打开 GUI，也能完成「创建工程 → 查询结构/主题 → 修改布局/手势/符号 → 编辑外观/背景/玻璃/音效 → 校验 → 导出 YAML 或 `.xly` 布局包」完整闭环。
> CLI 名称：`xglk`（入口 `cli/xglk.ts`，由 `tsx` 直接运行，无需编译，不含任何 Rust 依赖）。

## 1. 运行方式

在仓库根目录执行：

```bash
# 推荐 AI / 脚本使用（stdout 只有纯 JSON，可直接解析）
npx tsx cli/xglk.ts <command> ... --json

# 等价写法：npm run -s 会隐藏 npm 的脚本文本横幅
npm run -s cli -- <command> ... --json

# 人类可读输出（不带 --json）
npm run cli -- info ./my-layout
# 或
npx tsx cli/xglk.ts info ./my-layout
```

注意：`npm run cli -- ...`（不带 `-s`）会在 stdout 打印两行 `> xglayoutkit@...` 横幅，`--json` 场景请务必用 `npx tsx cli/xglk.ts` 或 `npm run -s cli --`。

全局参数：

| 参数 | 说明 |
| --- | --- |
| `--json` | 输出统一 JSON 信封（见 §2）到 stdout；人类提示不混入 |
| `--dry-run` | 变更类命令不写盘，返回将发生的结果与校验摘要 |
| `--strict` | 变更后校验有 error（或 validate 时含 warning）则失败退出 |
| `-h` / `--help` | 帮助 |
| `-v` / `--version` | 版本 |

## 2. 输出信封与退出码

所有命令 `--json` 输出统一信封：

```json
{
  "schemaVersion": "xglayoutkit.cli/1",
  "ok": true,
  "data": { }
}
```

失败时（`ok: false`）：

```json
{
  "schemaVersion": "xglayoutkit.cli/1",
  "ok": false,
  "error": {
    "code": "validation-failed",
    "message": "…",
    "path": "/keyboard/qwerty/keys/q/swipe_up",
    "hint": "…"
  }
}
```

稳定退出码：

| 退出码 | 含义 |
| --- | --- |
| `0` | 成功 |
| `1` | 校验失败 / 操作失败（`validation-failed`、`apply-failed`、`already-exists`、`parse-failed` 等） |
| `2` | 用法错误（`usage`：缺参数、非法枚举、非法 action / type 等） |
| `3` | 未找到（`not-found`：工程、文件、路径、键位、键盘段不存在） |
| `4` | 版本不兼容（保留；当前目标 XimeGboard ≥ 1.5.0） |

常见 `error.code`：`usage`、`not-found`、`parse-failed`、`validation-failed`、`already-exists`、`apply-failed`、`invalid-asset`、`unsupported`、`internal`。

## 3. 关键约束（务必遵守）

1. **目标宿主是 XimeGboard 1.5.0+**，不是上游 Xime。
   - 默认基座来自 XimeGboard 1.5.0 内置 `xime.yaml`（18 个键盘段：`qwerty`、`qwerty_en`、`qwerty_tablet`、`qwerty_en_tablet`、`qwerty_14/17/18`、`qwerty_14/17/18_abcde`、`t9`、`stroke`、`handwriting`、`number`、`numbers_pad`、`common_symbols`、`number_tablet`、`common_symbols_tablet`）。
   - 导出配置的 `metadata.app_version` 写 `">=1.5.0"`（XimeGboard 当前版本 1.5.0）；`metadata.generator` 写 `XGLayoutKit <版本>`。校验会检查 `app_version` 是否被 1.5.0 满足。
2. **划动符号与长按符号保持一致**（本项目规则）。
   - 中文键等「长按为单符号」的键位：`swipe_up` 与 `long_press.values[0]` 必须相同。
   - `keys set-symbol` / 编辑器符号输入框会同时写入 `swipe_up` 和 `long_press`（保留 `smart_quote` / `smart_single_quote` 等特殊动作在后）。
   - 英文键 / 合并键的 `long_press` 是字母变体多候选（如 `["q","Q"]`）时不改写长按，只改 `swipe_up`；如确实要统一为符号（Gboard 风格），可加 `--sync-variants` 或使用 `gboard-symbols` 模板。
   - 长按为动作菜单（语音、表情菜单、删除等）时不改写长按。
   - 默认基座中 `qwerty` / `qwerty_tablet` 的 `m` 键上滑 `\`、长按 `、` 不一致，`xglk validate` 会给出 `symbol-mismatch` 警告；用 `xglk keys sync-symbols <project>`（或编辑器「统一符号」）以 `swipe_up` 为准修复。
3. **外观与主题能力与 XimeGboard 1.5.0 对齐**：
   - 主题覆盖/新建写在 `color_schemes.<id>`，可选背景 `keyboard_background` / `key_background` / `candidate_bar_background`（`BackgroundConfig`，类型 `solid|gradient|image`）；
   - 全局键帽图/玻璃参数在 `keyboard.key` / `keyboard.background`；
   - 颜色字段必须是数值：YAML 中写 `0xFFRRGGBB`（不加引号）；CLI `--type auto` 会把 `0x...` 转数字，`--type json|yaml` 中颜色字段上的 `"0x..."` 字符串也会自动转数字；
   - 背景/键帽图路径相对 `rime/`（如 `themes/bg.png`），引用文件必须在工程 `themes/`（或对应资源目录）里，`.xly` 才会把它打包进去；
   - 自定义布局声明 `color_schemes` 时注意 `style.inherit_default_color_schemes`：未设为 `true` 时 XimeGboard 只保留声明配色，`validate` 会给 `color-scheme-scope` 警告；默认模板已设为 `true`。
4. **音效约束**：`sound` 取值 `standard|delete|space|enter|none|sounds/<file>`；文件 ≤256KB、时长 ≤2s、最多 48 个、总计 ≤2MB，推荐 OGG/WAV/MP3；超限/非预期扩展名在校验中提示。
5. **修改前先 `--dry-run` + `--json` 确认**；变更命令会自动校验并把 `validation` 摘要放入 `data`，`--strict` 时校验失败不写盘。
6. 每次写入为原子写（临时文件 + rename）；`--dry-run` 绝不写盘。

## 4. 工程模型

- 工程是一个目录，工作文件为 `<dir>/xime.custom.yaml`，元数据为 `<dir>/xglk.project.json`（模板、创建/更新时间）。
- 资源目录（可选）：`<dir>/themes/`（背景图、键帽图、logo 等图片）、`<dir>/fonts/`（字体）、`<dir>/sounds/`（按键音效）。`export --format xly` 会收集这三类资源；`import <file.xly>` 会把包内资源解包到对应路径。
- 命令的第一个路径参数也接受直接指向 `.yaml` / `.yml` 文件（此时不使用工程元数据）。
- 默认模板是 XimeGboard 1.5.0 默认布局的**完整配置**（含 `style.inherit_default_color_schemes: true`）；直接整份写入 `xime.custom.yaml` 可被 XimeGboard 直接读取（自定义层覆盖内置 `xime.yaml`）。
- `xglk import <yaml|xly> <dir> --merge-base` 可把「局部自定义」与内置基座合并为完整配置（按 XimeGboard 合并规则：section 字段级回退、`layout.rows` 整段替换、`keys` 按键级整体替换（仅外观/音效字段时保留基座手势）、`schemas` 并集追加、`color_schemes` 按 id 深合并）。
- `xglk export --diff --out <file>` 生成相对基座的最小增量 `xime.custom.yaml`（`keys` 按整键输出差异，样式-only 覆盖只输出样式字段）。
- XLY 布局包（`.xly`）是 zip 容器：根级 `xime.custom.yaml` + 可选 `themes/`、`fonts/`、`sounds/`；只允许这些路径，含 `..`/绝对路径/其它目录的包会被拒绝（`readXly` 同时忽略 `__MACOSX/`、`._*`）。

## 5. 命令参考

所有命令的完整列表也可通过 `xglk help --json` / `xglk commands --json` 获取。

### 5.1 模板

```bash
xglk templates list --json                 # 列出内置模板
xglk templates show xgboard-default --json # 查看模板信息与 YAML
xglk templates show gboard-symbols --json
```

内置模板：

| id | 说明 |
| --- | --- |
| `xgboard-default` | XimeGboard 1.5.0 默认完整基座（元数据整理为 `app_version: ">=1.5.0"`、`generator: XGLayoutKit ...`；`style.inherit_default_color_schemes: true`） |
| `gboard-symbols` | 默认基座 + 单字母键上滑/长按符号统一为 Gboard 角标风格（保留智能引号） |

### 5.2 工程生命周期与导出

```bash
xglk init <dir> [--template xgboard-default] [--name 我的布局] [--force] [--json]
xglk info <project> [--json]
xglk theme list <project> [--json]
xglk validate <project|yamlFile> [--strict] [--json]
xglk format <project> [--dry-run] [--json]         # 规范化 YAML（颜色 0x 十六进制、键位 flow 风格）

# YAML
xglk export <project> [--out <file|->] [--diff] [--apply-version] [--dry-run] [--json]

# XLY 布局包（zip：xime.custom.yaml + themes/ fonts/ sounds/）
xglk export <project> --format xly [--out <file>] [--assets <dir>] [--dry-run] [--json]

# 导入 YAML 或 .xly
xglk import <yamlFile|xlyFile> <projectDir> [--merge-base] [--force] [--json]
```

- `export` 不带 `--out` 时原地重写工程文件（规范化）；`--out -` 输出到 stdout（`data.yaml`）。
- `export --apply-version` 会写入 `metadata.app_version=">=1.5.0"`、`generator` 与当天 `modified_time`。
- `export --diff` 必须配合 `--out <file>`，且仅适用于 `--format yaml`。
- `export --format xly`：
  - 默认输出 `<projectDir>/<目录名>.xly`；`--out <file>` 指定路径；不能输出到 stdout（二进制）；与 `--diff` 互斥；
  - 默认从工程目录收集 `themes/`、`fonts/`、`sounds/`（递归、跳过隐藏文件），`--assets <dir>` 可改为从指定目录收集同名子目录；
  - `data` 返回：`out`、`format: "xly"`、`bytes`、`entries`（zip 条目列表）、`assetCount`、`warnings`（音效大小/数量/扩展名等提示）、`validation`。
- `import <file.xly> <projectDir>`：
  - 通过 zip magic 或 `.xly` 后缀识别为布局包，调用 `readXly` 解包，写入 `xime.custom.yaml` 与 `themes/`、`fonts/`、`sounds/` 资源（防路径穿越）；
  - 裸 `.yaml` 仍按配置导入；`--merge-base` 对两者都生效（XLY 的配置与内置基座合并）；
  - `data` 返回 `project`、`source`、`format`（`xly|yaml`）、`mergeBase`、`assets`（资源路径数组）、`warnings`、`validation`；工程 meta 的 template 记为 `import-xly` / `import+base` / `import`。
- `theme list`：
  - `data` 返回 `project`、`selected: { light, dark }`、`scoped`、`inheritedDefaults`、`declaredColorSchemes`、`themes[]`（`id`、`name`、`custom`、`dynamic`、`hasBackground`、`hasKeyBackground`）、`hiddenBuiltin`；
  - `custom: true` 表示该 id 在 `color_schemes` 中有覆盖/自定义条目；`scoped: true` 表示因 `inherit_default_color_schemes` 未开启而只保留声明配色；
  - 人类输出含主题列表、当前浅色/深色选择与标记（`*` 自定义、`(动态)`、`[背景]`）。
- `info` 返回：工程路径、模板、metadata、18 个段的 type/keys/rows 数量、校验摘要。

### 5.3 通用文档编辑（任意路径）

路径支持 **JSON Pointer**（以 `/` 开头，`~0`/`~1` 转义）或**点分路径**（`a.b.0.c`）：

```bash
xglk get <project> --key keyboard.qwerty.keys.q.swipe_up --json
xglk get <project> --key /keyboard/t9/layout/rows/0/0 --json
xglk set <project> --key metadata.app_name --value "我的布局" --type string --json
xglk set <project> --key keyboard.background.blur_radius --value 24 --json
xglk remove <project> --key keyboard.qwerty.keys.delete/swipe_left --json
xglk apply <project> --ops ops.json --dry-run --json
xglk apply <project> --ops - --json   # 从 stdin 读 JSON 数组
```

`set` 的 `--value` 支持：

- 字面值，或 `@文件路径` 读文件、`-` 读 stdin；
- `--type auto`（默认）：`0x...` → 数字、`true/false/null` → 标量、纯数字 → 数字、`{`/`[` 开头 → JSON/YAML、其余 → 字符串；
- `--type string|number|boolean|json|yaml` 强制类型。**注意：符号 `"1"`、`"0"` 等数字样式字符串请用 `--type string`**（或使用 `keys set-symbol`）。
- **颜色字段自动转数值**：`--type json|yaml`（以及 auto 解析出的对象/数组）里，位于颜色字段名（`*_color`、`*_color_dark`、`color`、`colors`、`background`、`background_dark`、`text_color`、`text_color_dark` 等）上的 `"0xFFRRGGBB"` 字符串会自动转为数字，避免 XimeGboard 的 Kaml 解析器按 `Long?` 读取失败；`apply --ops` 的 `set/add/replace` 值同样处理。颜色请始终写数值。

ops 语法（`--ops` 文件/stdin，JSON 数组）：

```json
[
  { "op": "set", "path": "/keyboard/qwerty/keys/q/swipe_up", "value": "!" },
  { "op": "remove", "path": "/keyboard/qwerty/keys/w/swipe_down" },
  { "op": "insert", "path": "/keyboard/qwerty/layout/rows/0/0", "value": "p" },
  { "op": "replace", "path": "/metadata/app_name", "value": "Xime" },
  { "op": "rename", "path": "/keyboard/qwerty/keys/q/swipe_up", "value": "/keyboard/qwerty/keys/q/swipe_down" }
]
```

- 任一 op 失败整体不生效；`set` 自动创建中间容器（`keys` / `actions` / `color_schemes` 下按对象，其数字下标按数组）。
- 批量改手势推荐用下面的 `keys` 命令，能保证符号一致性和序列化风格。

### 5.4 键盘段与键位

```bash
xglk sections <project> --json
xglk keys list <project> --section qwerty [--full] --json
xglk keys show <project> --section qwerty --key q --json
```

`keys list` 每项包含：`id`、`inLayout`、`swipeUp`、`longPress`、`symbolMode`（`symbol|variants|action|none|invalid`）、`swipeSymbol`、`longPressSymbol`、`symbolConsistent`、`width`；`--full` 附带完整 `binding`。

#### 设置划动/长按符号（推荐入口）

```bash
# 中文键：同时写 swipe_up 与 long_press（保留智能引号等特殊动作）
xglk keys set-symbol <project> --section qwerty --key q --symbol '!' --json

# 英文键/合并键：只改 swipe_up，保留字母变体长按
xglk keys set-symbol <project> --section qwerty_en --key q --symbol '#' --json

# 强制把变体长按也统一为符号（Gboard 风格）
xglk keys set-symbol <project> --section qwerty_en --key q --symbol '#' --sync-variants --json

# 空字符串表示移除该方向的符号（以及符号型长按首项）
xglk keys set-symbol <project> --section qwerty --key q --symbol '' --json
```

返回：`changed`、`longPressSynced`、`note`、更新后的 `binding` 与 `validation` 摘要。

未提供 `--dir` 时自动识别现有方向。`--dir down` 只编辑 `swipe_down`，保留上滑；同方向已有复制、面板切换等动作时返回 `changed: false` 和 `note`。

```bash
xglk keys set-symbol <project> --section qwerty --key q --dir down --symbol '!' --json
```

#### 修正所有划动/长按符号不一致

```bash
xglk keys sync-symbols <project> --dry-run --json
xglk keys sync-symbols <project> --json
xglk keys sync-symbols <project> --section qwerty --json
```

返回 `changes`: `{ section, key, path, action: 'sync-long-press'|'fill-swipe-up'|'fill-swipe-down', from, to }`。按已配置的方向同步单符号长按；缺少划动配置时按布局方向补齐。布局已禁用时跳过补齐。

#### 点按 / 四向滑 / 长按

```bash
# 点按：默认 action=send_rime；label 省略时取 value；label==value 且为默认 action 时序列化为字符串简写
xglk keys set-tap <project> --section qwerty --key q --value q --json
xglk keys set-tap <project> --section qwerty --key comma --label '，' --value ',' --json

# 四向滑动：--dir up|down|left|right；默认 action=commit
xglk keys set-swipe <project> --section qwerty --key q --dir up --value '1' --json
xglk keys set-swipe <project> --section qwerty --key delete --dir up --label '上滑清空' --action clear_all --json
xglk keys set-swipe <project> --section qwerty --key comma --dir up --label '。' --value '.' --json
xglk keys set-swipe <project> --section qwerty --key q --dir down --label '金 钅' --action none --display bubble --json

# 长按：符号候选列表（字符串逗号分隔，或 JSON 数组）
xglk keys set-long-press <project> --section qwerty --key period --values '。' --json
xglk keys set-long-press <project> --section qwerty --key period --values '["。","，","？"]' --json
# 长按：单项动作（不弹气泡）
xglk keys set-long-press <project> --section qwerty --key space --action voice --label '语音' --bubble false --json
# 清除长按
xglk keys set-long-press <project> --section qwerty --key q --clear --json
```

`keys set-swipe` / `set-tap` / `set-long-press` 返回 `binding`（更新后的整键对象）与 `validation` 摘要。
`--display` 可选 `key` / `bubble` / `both`；`--bubble true|false`；`--action` 取值见 `xglk actions --json`。
若键位不存在，`set-tap` / `set-swipe` / `set-long-press` / `set-symbol` 会自动创建该键位对象。

#### 按键音效 `sound`

```bash
# 内置名 / 静音 / 自定义音频路径（相对 rime/）
xglk keys set-sound <project> --section qwerty --key space --sound standard --json
xglk keys set-sound <project> --section qwerty --key space --sound none --json
xglk keys set-sound <project> --section qwerty --key space --sound sounds/click.ogg --json

# 清除覆盖（恢复默认兜底）
xglk keys set-sound <project> --section qwerty --key space --clear --json

# 列出所有配置了 sound 的按键（可按段过滤）
xglk keys list-sounds <project> [--section qwerty] --json
```

- `set-sound` 返回 `section`、`key`、`sound`（`null` 表示默认）、`binding`、`validation`。
- 只写 `sound` 的键位对象符合 XimeGboard 的「仅外观/音效字段」合并规则，不会覆盖基座手势；但 `keys set-sound` 为不存在的键会自动创建 `{ sound: ... }` 绑定。
- `list-sounds` 返回：`project`、`builtinSounds`（`["standard","delete","space","enter"]`）、`count`、`sounds[]: { section, key, sound }`。
- 自定义音频文件放到工程 `sounds/` 下；`export --format xly` 会打包。单文件 ≤256KB、时长 ≤2s、最多 48 个、总计 ≤2MB，非 OGG/WAV/MP3 扩展名会在 `validate` 中警告。

### 5.5 行布局编辑

```bash
xglk layout rows <project> --section qwerty --json
xglk layout set-rows <project> --section qwerty --rows '[["q","w","e"],["a","s","d"]]' --json
xglk layout set-rows <project> --section qwerty_14 --rows '@rows.yaml' --json
xglk layout move-key <project> --section qwerty --row 0 --index 0 --dir right --json
xglk layout remove-key <project> --section qwerty --row 2 --index 8 --json
xglk layout add-key <project> --section qwerty --row 0 --entry p [--index 9] --json
xglk layout add-key <project> --section qwerty_14 --row 0 --entry q,w --json   # 合并键（生成 id=qw）
xglk layout add-row <project> --section qwerty --row '["q","w"]' --json
xglk layout remove-row <project> --section qwerty --row 3 --json
xglk layout set-row-align <project> --section qwerty_14 --align stretch --json
```

- `--rows` 接受 JSON 数组或 YAML flow 数组（`@file` / `-` 读入）；嵌套数组表示合并键（`[["q","w"],...]`，键位 id 拼接 `qw`）。
- `add-key` 在目标键位不存在时自动创建最小绑定 `{ tap: { label: id, value: ... } }`（之后可用 `keys set-tap` 精确调整）。
- `rows` 整段替换（XimeGboard 合并语义）；三列面板（`t9` / `number`）的 `layout.left` / `layout.right` 用 `set` / `apply` 编辑。

### 5.6 外观与主题编辑示例

```bash
# 1) 查看主题列表与当前选择
xglk theme list ./layouts/demo --json

# 2) 切换浅/深色主题 id（须在主题列表中）
xglk set ./layouts/demo --key style.color_scheme.light --value gboard_black --type string --json
xglk set ./layouts/demo --key style.color_scheme.dark --value gboard_black --type string --json

# 3) 覆盖内置主题：整段写入（颜色自动转数值，背景用 BackgroundConfig）
xglk set ./layouts/demo --key color_schemes.gboard_black --type json --value '{
  "name": "我的 Gboard",
  "primary_color": "0xFF1A73E8",
  "primary_color_dark": "0xFF8AB4F8",
  "key_bg_color": "0xFFFFFFFF",
  "key_bg_color_dark": "0xFF4E4E50",
  "special_key_bg_color": "0xFFCFD4DF",
  "special_key_bg_color_dark": "0xFF282828",
  "key_text_color": "0xFF202124",
  "key_text_color_dark": "0xFFF2F2F2",
  "keyboard_background": { "type": "image", "src": "themes/bg.png", "fit": "cover", "overlay_alpha": 0.15 },
  "key_background": { "type": "image", "src": "themes/key.png" }
}' --json

# 4) 新建自定义主题
xglk set ./layouts/demo --key color_schemes.night_glass --type json --value '{
  "name": "Night Glass",
  "primary_color": "0xFF8AB4F8",
  "keyboard_background": { "type": "gradient", "colors": ["0xFF0F172A", "0xFF1E293B"], "angle": 135 }
}' --json

# 5) 键盘全局颜色/玻璃/键帽图
xglk set ./layouts/demo --key keyboard.colors.key_bg_color --value 0xFFFFFFFF --json
xglk set ./layouts/demo --key keyboard.background.alpha --value 70 --json
xglk set ./layouts/demo --key keyboard.background.blur_radius --value 24 --json
xglk set ./layouts/demo --key keyboard.background.corner_radius --value 18 --json
xglk set ./layouts/demo --key keyboard.key.background_image --value themes/key.9.png --type string --json
xglk set ./layouts/demo --key keyboard.key.background_image_special --value themes/key_special.png --type string --json
xglk set ./layouts/demo --key keyboard.key.alpha --value 85 --json
xglk set ./layouts/demo --key keyboard.key.rim --value 0.35 --json

# 6) 单键外观覆盖（保留基座手势）与音效
xglk set ./layouts/demo --key keyboard.qwerty.keys.enter --type json --value '{
  "corner_radius": 24,
  "background": "0xFF2B7FFF",
  "text_color": "0xFFFFFFFF",
  "sound": "enter"
}' --json

# 7) 打包 XLY（自动收集 themes/ fonts/ sounds/）
mkdir -p ./layouts/demo/themes
cp ./bg.png ./layouts/demo/themes/bg.png
xglk export ./layouts/demo --format xly --out ./demo.xly --json

# 8) 从 XLY 导入到新工程
xglk import ./demo.xly ./layouts/from-xly --json
```

- 省略主题未写的颜色字段会回退全局 `keyboard.colors`（不是内置主题原值）；覆盖内置主题时建议像界面「创建覆盖条目」那样写全该主题的解析色，避免只改背景导致键帽配色回退。
- `style.inherit_default_color_schemes`：新建模板为 `true`；若设为 `false`/删除且 `color_schemes` 非空，`theme list` 的 `scoped` 为 `true`，`validate` 有 `color-scheme-scope` 警告（XimeGboard 主题列表将只保留声明配色）。
- 背景类型字段：`solid` 用 `color`/`color_dark`；`gradient` 用 `colors`/`colors_dark` + `angle`；`image` 用 `src`/`src_dark` + `fit`/`overlay_alpha(_dark)`/`offset_x`/`offset_y`/`mask_blur_radius`。
- 图片/音效路径相对 `rime/`（如 `themes/bg.png`、`sounds/click.ogg`）；XLY 打包要求对应文件位于工程 `themes/`、`sounds/` 等目录下。`validate` 对缺失/超限/非预期扩展名给警告。

### 5.7 自描述

```bash
xglk actions --json   # 动作、command 值、switch_route 值、display、槽位、符号规则
xglk schema --json    # 配置结构、键位字段、合并规则、版本规则、appearance（主题/背景/玻璃/音效/XLY/预览）
xglk help --json      # 命令树
xglk commands --json  # 同 help
```

`xglk schema --json` 的 `data.appearance` 包含：`themes`、`backgrounds`、`keyboardBackgrounds`、`sounds`、`xly`、`preview` 说明文本，可直接供 AI 读取字段约束。

## 6. AI 典型工作流

```bash
# 1. 创建工程（或导入已有 custom / xly）
xglk init ./layouts/demo --template xgboard-default --json
xglk import ./existing.xly ./layouts/from-xly --json

# 2. 先校验基线，查看主题
xglk validate ./layouts/demo --json
xglk theme list ./layouts/demo --json

# 3. 统一符号（默认基座 m 键不一致）
xglk keys sync-symbols ./layouts/demo --json

# 4. 修改 q 键符号（同时同步上滑与长按）
xglk keys set-symbol ./layouts/demo --section qwerty --key q --symbol '!' --dry-run --json
xglk keys set-symbol ./layouts/demo --section qwerty --key q --symbol '!' --json

# 5. 调整布局：把 p 移到第一行行首
xglk layout move-key ./layouts/demo --section qwerty --row 0 --index 9 --dir left --json

# 6. 批量改配色 / 背景 / 玻璃 / 音效 / 元数据
xglk set ./layouts/demo --key keyboard.colors.key_bg_color --value 0xFFF7ED --json
xglk set ./layouts/demo --key keyboard.background.blur_radius --value 24 --json
xglk keys set-sound ./layouts/demo --section qwerty --key space --sound sounds/click.ogg --json
xglk set ./layouts/demo --key metadata.app_version --value '>=1.5.0' --type string --json

# 7. 校验后导出（YAML 增量或 XLY 布局包）
xglk validate ./layouts/demo --json
xglk export ./layouts/demo --apply-version --json
xglk export ./layouts/demo --diff --out ./layouts/demo/xime.custom.diff.yaml --json
xglk export ./layouts/demo --format xly --out ./layouts/demo/demo.xly --json
```

把产物交付到 XimeGboard：

- 将导出的 `xime.custom.yaml` 放到设备 `rime/` 目录（资源图片放 `rime/themes/`、字体 `rime/fonts/`、音效 `rime/sounds/`）；或
- 直接导出 `.xly` 并在 XimeGboard 的布局导入/文件导入中选择该文件（应用会解包配置与资源）；
- 应用内已选主题优先于 `style.color_scheme`：若要让自定义主题/覆盖外观生效，请在 XimeGboard 主题设置里选中对应主题 id（或覆盖应用当前选中的主题 id）。

## 7. 字段速查

### 7.1 手势动作 `action`（XimeGboard 1.5.0 GestureAction）

`commit`、`send_rime`、`command`、`smart_quote`、`smart_single_quote`、`select_all`、`copy`、`cut`、`paste`、`line_start`、`line_end`、`tab`、`cursor_left`、`cursor_right`、`undo`、`redo`、`none`、`repeat`、`switch_route`、`toggle_ascii`、`cycle_schema`、`delete`、`toggle_symbols`、`enter`、`newline`、`space`、`repeat_space`、`clear_all`、`undo_clear`、`toggle_shift`、`voice`、`toggle_floating`、`open_settings`。

- `command` 的 `value`：`clear_composition`、`show_ime_picker`、`mode_change`、`mode_change_number`、`mode_change_common_symbol`、`shift_single`、`shift_caps`、`emoji`、`symbol`。
- `switch_route` 的 `value`：`emoji`、`symbol`、`clipboard`。
- 槽位默认动作：`tap` 默认 `send_rime`；`double_tap` / `swipe_*` / `long_press` 默认 `commit`。
- 字符串简写：`tap: "q"` ≡ `{ action: send_rime, value: "q", label: "q" }`；`swipe_up: "1"` ≡ `{ action: commit, value: "1", label: "1" }`。
- 对象字段：`label`（字符串或字符串数组）、`action`、`value`、`icon`、`display`（`key|bubble|both`，对象缺省 `key`）、`bubble`（布尔，缺省 `true`）、`use`（引用 `keyboard.actions` 预设）。

### 7.2 键位绑定 `keyboard.<section>.keys.<id>`

字段：`tap`、`double_tap`、`long_press`、`swipe_up`、`swipe_down`、`swipe_left`、`swipe_right`、`width`、`corner_radius`、`background`、`background_dark`、`text_color`、`text_color_dark`、`sound`、`icon`。

- `long_press` 两种写法：
  - `{ display: bubble, values: [...] }`（`display` 仅 `bubble` 生效，`values` 最多 16 项，支持 `default_index`）；
  - 单项直写 `{ action, value, label?, bubble: false }`（不弹气泡、长按直接执行）。
- 数组简写（`long_press: [...]`）不被 XimeGboard 支持，校验会报错。
- 外观/音效字段单独覆盖（`corner_radius` / `background*` / `text_color*` / `sound` / `icon`）会与基座键合并，不会丢失手势；写入任一行为字段时按键级整体替换。
- `sound`：`standard` / `delete` / `space` / `enter` / `none` / `sounds/xxx.ogg|wav|mp3`。

### 7.3 键盘段字段

`type`（`full|t9|stroke|handwriting|columns`）、`schemas`（方案绑定，custom 与基座并集追加）、`button_layout`（`standard|compact`，仅全键盘段生效）、`layout`（`rows` / `row_align` / `columns` / 三列面板 `left`/`right`）、`side_symbols`、`keys`。

### 7.4 版本与校验

- `metadata.app_version` 必须被 XimeGboard 1.5.0 满足（推荐 `">=1.5.0"`）；写成 `">=2.0.0"` 会得到 `app-version` 警告。
- 校验通道：`errors`（必须修）、`warnings`（行为异常/被忽略/符号不一致）、`hints`（提示）。
- 常见错误码：`unknown-action`、`unknown-preset`、`long-press-array`、`unknown-field`、`unknown-command`、`symbol-mismatch`、`app-version`、`color-format`。
- 外观相关警告：`color-scheme-scope`、按键 `sound` 路径/扩展名/大小、`keyboard.background` 范围/未知字段、`BackgroundConfig` 字段与枚举等。

### 7.5 外观与主题字段

| 路径 | 说明 |
| --- | --- |
| `style.color_scheme` | 单值字符串或 `{ light, dark }` 主题 id；可选内置主题、`color_schemes` 中声明的 id、或 `dynamic` |
| `style.dark_mode` | `0` 浅色 / `1` 深色 / `2` 跟随系统 |
| `style.inherit_default_color_schemes` | `true` 时保留内置主题可选；否则若声明了 `color_schemes` 则只保留声明配色（scoping） |
| `style.key_font` / `key_label_font` / `candidate_font` / `comment_font` | 字体路径（相对 `rime/`，如 `fonts/xxx.ttf`） |
| `color_schemes.<id>.name` | 显示名称 |
| `...primary_color` / `primary_color_dark` | 强调色；新主题未设 `primary_color` 时会尝试从背景图取色 |
| `...key_bg_color` / `_dark` | 键帽底色 |
| `...special_key_bg_color` / `_dark` | 功能键底色 |
| `...keyboard_bg_color` / `_dark` | 键盘底色（纯色渲染/回退） |
| `...candidate_bar_bg_color` / `_dark` | 候选栏底色 |
| `...key_text_color` / `_dark`、`candidate_text_color` / `_dark` | 文字色 |
| `...candidate_selected_bg_color` / `_dark`、`candidate_selected_text_color` / `_dark` | 候选选中态配色 |
| `...dynamic_color` | `true` 时由系统壁纸动态取色（Android 12+） |
| `...keyboard_background` / `key_background` / `candidate_bar_background` | `BackgroundConfig` 见下 |
| `keyboard.colors.*` | 全局后备色：`key_bg_color(_dark)`、`keyboard_bg_color(_dark)`、`special_key_bg_color(_dark)`、`candidate_bar_bg_color(_dark)`、`key_text_color(_dark)`、`candidate_text_color(_dark)` |
| `keyboard.background.alpha` / `alpha_dark` | 键盘背景层不透明度 0..100 |
| `keyboard.background.blur_radius` | 背景模糊 0..150 |
| `keyboard.background.corner_radius` | 键盘顶部圆角 0..96 |
| `keyboard.key.alpha` / `alpha_dark` / `rim` | 键帽不透明度 / 高光边 0..1 |
| `keyboard.key.background_image` / `_dark` / `_special` / `_special_dark` | 键帽背景图（路径相对 `rime/`；支持 `.9.png` 九宫格） |
| `keyboard.key.corner_radius` / `spacing_x` / `spacing_y` 及各段间距 | 键帽圆角与间距 |
| `keyboard.shadow.{enabled,elevation,shape_radius}` | 按键阴影 |
| `keyboard.<section>.keys.<id>.sound` | 按键音效 |

`BackgroundConfig`：

| 字段 | 说明 |
| --- | --- |
| `type` | `solid` / `gradient` / `image` |
| `color` / `color_dark` | 纯色 |
| `colors` / `colors_dark` | 渐变色标数组（`angle` 为角度） |
| `angle` | 渐变角度 |
| `src` / `src_dark` | 图片路径（相对 `rime/`，或 `/themes/...`、`rime/themes/...`） |
| `fit` | `cover` / `contain` / `stretch` / `center` |
| `overlay_alpha` / `overlay_alpha_dark` | 覆盖遮罩透明度 0..1 |
| `offset_x` / `offset_y` | 图片平移 0..1 |
| `mask_blur_radius` | 背景遮罩模糊半径 |

### 7.6 资源与 `.xly`

- 工程资源目录：`themes/`（图片）、`fonts/`（字体）、`sounds/`（音频）；CLI `export --format xly` 递归收集这三类目录（跳过隐藏文件）打包为 `themes/...`、`fonts/...`、`sounds/...` 条目。
- XLY 条目白名单：根级 `xime.custom.yaml` 与 `themes/`、`fonts/`、`sounds/` 前缀；`import` 会校验路径不越界。
- 打包/导入时的音效提示：单文件 >256KB、数量 >48、总大小 >2MB、扩展名非 `.ogg/.wav/.mp3` 会出现在 `built.warnings` / `readXly().warnings` / `validate` 警告中。

## 8. 常见问题

| 现象 | 原因 / 处理 |
| --- | --- |
| `--json` 输出前面有 `> xglayoutkit@...` | 使用了 `npm run cli`，改用 `npx tsx cli/xglk.ts` 或 `npm run -s cli --` |
| `set --value 1` 后 `swipe_up` 变成数字 1 | `--type auto` 会把纯数字转数字；符号请用 `--type string` 或 `keys set-symbol` |
| 中文键设置了符号但长按没变 | 长按为单符号/智能引号类型时会同步；若长按是多候选变体/动作菜单不会改写（加 `--sync-variants` 可强制同步变体） |
| `exit 1` 且 `error.code=validation-failed` | 读取 `data.errors`/`data.warnings`（`validate --json` 的输出含完整数组）按 `path` 修正 |
| 按键删不掉 / 布局不生效 | 确认 `keyboard.<section>.layout.rows` 已更新；键位仍保留在 `keys` 不影响渲染，但建议同步清理 |
| 平板上表现为平板段 | XimeGboard 在平板上优先使用 `qwerty_tablet` / `qwerty_en_tablet` / `number_tablet` / `common_symbols_tablet`，修改时两端都要照顾 |
| `theme list` 里主题很少 / `scoped: true` | `xime.custom.yaml` 声明了 `color_schemes` 且 `style.inherit_default_color_schemes` 不是 `true`；按 XimeGboard 规则主题列表只保留声明配色，设为 `true` 或保留所需主题 |
| 真机上自定义主题颜色/背景没生效 | ① XimeGboard 记住的应用内已选主题优先于 `style.color_scheme`，请在应用里选择对应主题 id（如覆盖 `gboard_black` 需选择「Gboard 黑」）；② 背景/键帽图文件需位于设备 `rime/themes/...`（或用 XLY 导入）；③ 颜色必须写数值（`0x...` 不加引号） |
| 背景图片不显示 | 检查 `src` 是否相对 `rime/`、文件是否在工程 `themes/` 并被打包/导入；`validate` 与界面预览会提示缺失图片；设备端资源需放到 `rime/themes/` |
| 键帽图不按预期显示 | 优先级：主题 `color_schemes.<id>.key_background`（image）> `keyboard.key.background_image(_dark)`；功能键优先 `_special`；`.9.png` 需带九宫格引导线才按九宫格拉伸 |
| 按键音效没声音 | ① 「极简功耗模式」开启会暂停声音与震动；② 文件放在 `rime/sounds/` 且路径为 `sounds/xxx`；③ 单文件 ≤256KB、≤2s、最多 48 个、总计 ≤2MB；④ 扩展名建议 OGG/WAV/MP3，超限/缺失会回退内置音效 |
| `export --format xly` 报 `--diff 仅适用于 yaml 导出` / 不能写 stdout | XLY 是 zip 二进制，需要 `--out <file>`（或使用默认输出路径），不能与 `--diff` 合用 |
| 导入 `.xly` 报错 | 确认包内含根级 `xime.custom.yaml`，且没有 `themes/fonts/sounds` 之外的路径或 `..`；配置需通过校验 |
| 预览与真机主题看起来不同 | 预览按配置的 `style.color_scheme` 解析；真机若在应用内另行选择了主题（应用内偏好优先生效），请同步选择；候选栏示例词只用于展示配色 |

更多配置语义见 `README.md`。


### 打开 XLY 后继续编辑（含外观 API）

```bash
xglk import arknights-texas-godfather.xly work/texas --merge-base --json
xglk schema --json
xglk set work/texas --key /keyboard/bubble/shape --value rounded --json
xglk set work/texas --key /keyboard/bubble/width --value 72 --type number --json
xglk set work/texas --key /keyboard/qwerty/keys/q/press_bubble_text --value 按压提示 --json
xglk set work/texas --key /candidate_bar_icons/toolbar_icons/emoji --value themes/texas/emoji.svg --json
xglk set work/texas --key /keyboard/symbol_swipe_direction --value down --json
xglk validate work/texas --json
xglk export work/texas --format xly --diff --out texas-edited.xly --json
```

图片、字体、音效分别放在工程目录的 `themes/`、`fonts/`、`sounds/`，导入和导出会随包处理。`--merge-base` 用 APP 的 Gboard 基座补齐编辑视图，`--diff` 仅把相对基座的配置改动写入包。`schema --json` 提供气泡形状、参数范围和工具栏字段。可用 `apply --ops <file|-> --dry-run --json` 预览批量改动。
