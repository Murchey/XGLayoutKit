# XGLayoutKit CLI 操作手册（guidance-cli.md）

> 面向 AI 辅助与脚本自动化：不打开 GUI，也能完成「创建工程 → 查询结构 → 修改布局/手势/符号 → 校验 → 导出」完整闭环。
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

常见 `error.code`：`usage`、`not-found`、`parse-failed`、`validation-failed`、`already-exists`、`apply-failed`、`unsupported`、`internal`。

## 3. 关键约束（务必遵守）

1. **目标宿主是 XimeGboard 1.5.0+**，不是上游 Xime。
   - 默认基座来自 XimeGboard 1.5.0 内置 `xime.yaml`（18 个键盘段：`qwerty`、`qwerty_en`、`qwerty_tablet`、`qwerty_en_tablet`、`qwerty_14/17/18`、`qwerty_14/17/18_abcde`、`t9`、`stroke`、`handwriting`、`number`、`numbers_pad`、`common_symbols`、`number_tablet`、`common_symbols_tablet`）。
   - 导出配置的 `metadata.app_version` 写 `">=1.5.0"`（XimeGboard 当前版本 1.5.0）；`metadata.generator` 写 `XGLayoutKit <版本>`。校验会检查 `app_version` 是否被 1.5.0 满足。
2. **上滑符号与长按符号要求一致**（本项目规则）。
   - 中文键等「长按为单符号」的键位：`swipe_up` 与 `long_press.values[0]` 必须相同。
   - `keys set-symbol` / 编辑器符号输入框会同时写入 `swipe_up` 和 `long_press`（保留 `smart_quote` / `smart_single_quote` 等特殊动作在后）。
   - 英文键 / 合并键的 `long_press` 是字母变体多候选（如 `["q","Q"]`）时不改写长按，只改 `swipe_up`；如确实要统一为符号（Gboard 风格），可加 `--sync-variants` 或使用 `gboard-symbols` 模板。
   - 长按为动作菜单（语音、表情菜单、删除等）时不改写长按。
   - 默认基座中 `qwerty` / `qwerty_tablet` 的 `m` 键上滑 `\`、长按 `、` 不一致，`xglk validate` 会给出 `symbol-mismatch` 警告；用 `xglk keys sync-symbols <project>`（或编辑器「统一符号」）以 `swipe_up` 为准修复。
3. **修改前先 `--dry-run` + `--json` 确认**；变更命令会自动校验并把 `validation` 摘要放入 `data`，`--strict` 时校验失败不写盘。
4. 每次写入为原子写（临时文件 + rename）；`--dry-run` 绝不写盘。

## 4. 工程模型

- 工程是一个目录，工作文件为 `<dir>/xime.custom.yaml`，元数据为 `<dir>/xglk.project.json`（模板、创建/更新时间）。
- 命令的第一个路径参数也接受直接指向 `.yaml` / `.yml` 文件（此时不使用工程元数据）。
- 默认模板是 XimeGboard 1.5.0 默认布局的**完整配置**；直接整份写入 `xime.custom.yaml` 可被 XimeGboard 直接读取（自定义层覆盖内置 `xime.yaml`）。
- `xglk import <yaml> <dir> --merge-base` 可把「局部自定义」与内置基座合并为完整配置（按 XimeGboard 合并规则：section 字段级回退、`layout.rows` 整段替换、`keys` 按键级整体替换（仅外观/音效字段时保留基座手势）、`schemas` 并集追加）。
- `xglk export --diff --out <file>` 生成相对基座的最小增量 `xime.custom.yaml`（`keys` 按整键输出差异，样式-only 覆盖只输出样式字段）。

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
| `xgboard-default` | XimeGboard 1.5.0 默认完整基座（元数据整理为 `app_version: ">=1.5.0"`、`generator: XGLayoutKit ...`） |
| `gboard-symbols` | 默认基座 + 单字母键上滑/长按符号统一为 Gboard 角标风格（保留智能引号） |

### 5.2 工程生命周期

```bash
xglk init <dir> [--template xgboard-default] [--name 我的布局] [--force] [--json]
xglk info <project> [--json]
xglk validate <project|yamlFile> [--strict] [--json]
xglk format <project> [--dry-run] [--json]         # 规范化 YAML（颜色 0x 十六进制、键位 flow 风格）
xglk export <project> [--out <file|->] [--diff] [--apply-version] [--dry-run] [--json]
xglk import <yamlFile> <projectDir> [--merge-base] [--force] [--json]
```

- `export` 不带 `--out` 时原地重写工程文件（规范化）；`--out -` 输出到 stdout（`data.yaml`）。
- `export --apply-version` 会写入 `metadata.app_version=">=1.5.0"`、`generator` 与当天 `modified_time`。
- `export --diff` 必须配合 `--out <file>`。
- `info` 返回：工程路径、模板、metadata、18 个段的 type/keys/rows 数量、校验摘要。

### 5.3 通用文档编辑（任意路径）

路径支持 **JSON Pointer**（以 `/` 开头，`~0`/`~1` 转义）或**点分路径**（`a.b.0.c`）：

```bash
xglk get <project> --key keyboard.qwerty.keys.q.swipe_up --json
xglk get <project> --key /keyboard/t9/layout/rows/0/0 --json
xglk set <project> --key metadata.app_name --value "我的布局" --type string --json
xglk remove <project> --key keyboard.qwerty.keys.delete/swipe_left --json
xglk apply <project> --ops ops.json --dry-run --json
xglk apply <project> --ops - --json   # 从 stdin 读 JSON 数组
```

`set` 的 `--value` 支持：

- 字面值，或 `@文件路径` 读文件、`-` 读 stdin；
- `--type auto`（默认）：`0x...` → 数字、`true/false/null` → 标量、纯数字 → 数字、`{`/`[` 开头 → JSON/YAML、其余 → 字符串；
- `--type string|number|boolean|json|yaml` 强制类型。**注意：符号 `"1"`、`"0"` 等数字样式字符串请用 `--type string`**（或使用 `keys set-symbol`）。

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

#### 设置上滑/长按符号（推荐入口）

```bash
# 中文键：同时写 swipe_up 与 long_press（保留智能引号等特殊动作）
xglk keys set-symbol <project> --section qwerty --key q --symbol '!' --json

# 英文键/合并键：只改 swipe_up，保留字母变体长按
xglk keys set-symbol <project> --section qwerty_en --key q --symbol '#' --json

# 强制把变体长按也统一为符号（Gboard 风格）
xglk keys set-symbol <project> --section qwerty_en --key q --symbol '#' --sync-variants --json

# 空字符串表示移除该键上滑符号（以及符号型长按首项）
xglk keys set-symbol <project> --section qwerty --key q --symbol '' --json
```

返回：`changed`、`longPressSynced`、`note`、更新后的 `binding` 与 `validation` 摘要。

#### 修正所有上滑/长按符号不一致

```bash
xglk keys sync-symbols <project> --dry-run --json
xglk keys sync-symbols <project> --json
xglk keys sync-symbols <project> --section qwerty --json
```

返回 `changes`: `{ section, key, path, action: 'sync-long-press'|'fill-swipe-up', from, to }`。修复方向：以 `swipe_up` 为准写回 `long_press.values[0]`；若只有长按符号而缺 `swipe_up` 则补齐 `swipe_up`。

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

### 5.6 自描述

```bash
xglk actions --json   # 动作、command 值、switch_route 值、display、槽位、符号规则
xglk schema --json    # 配置结构、键位字段、合并规则、版本规则
xglk help --json      # 命令树
xglk commands --json  # 同 help
```

## 6. AI 典型工作流

```bash
# 1. 创建工程（或导入已有 custom）
xglk init ./layouts/demo --template xgboard-default --json
# 2. 先校验基线
xglk validate ./layouts/demo --json
# 3. 统一符号（默认基座 m 键不一致）
xglk keys sync-symbols ./layouts/demo --json
# 4. 修改 q 键符号（同时同步上滑与长按）
xglk keys set-symbol ./layouts/demo --section qwerty --key q --symbol '!' --dry-run --json
xglk keys set-symbol ./layouts/demo --section qwerty --key q --symbol '!' --json
# 5. 调整布局：把 p 移到第一行行首
xglk layout move-key ./layouts/demo --section qwerty --row 0 --index 9 --dir left --json
# 6. 批量改配色 / 元数据
xglk set ./layouts/demo --key keyboard.colors.key_bg_color --value 0xFFF7ED --json
xglk set ./layouts/demo --key metadata.app_version --value '>=1.5.0' --type string --json
# 7. 校验后导出
xglk validate ./layouts/demo --json
xglk export ./layouts/demo --apply-version --json
xglk export ./layouts/demo --diff --out ./layouts/demo/xime.custom.diff.yaml --json
```

把产物交付到 XimeGboard：将导出的 `xime.custom.yaml` 放到设备 `rime/` 目录（或打包为 `.xly` 布局包导入，`.xly` 为含 `xime.custom.yaml` 与可选 `themes/fonts/sounds` 的 zip）。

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

### 7.3 键盘段字段

`type`（`full|t9|stroke|handwriting|columns`）、`schemas`（方案绑定，custom 与基座并集追加）、`button_layout`（`standard|compact`，仅全键盘段生效）、`layout`（`rows` / `row_align` / `columns` / 三列面板 `left`/`right`）、`side_symbols`、`keys`。

### 7.4 版本与校验

- `metadata.app_version` 必须被 XimeGboard 1.5.0 满足（推荐 `">=1.5.0"`）；写成 `">=2.0.0"` 会得到 `app-version` 警告。
- 校验通道：`errors`（必须修）、`warnings`（行为异常/被忽略/符号不一致）、`hints`（提示）。
- 常见错误码：`unknown-action`、`unknown-preset`、`long-press-array`、`unknown-field`、`unknown-command`、`symbol-mismatch`、`app-version`、`color-format`。

## 8. 常见问题

| 现象 | 原因 / 处理 |
| --- | --- |
| `--json` 输出前面有 `> xglayoutkit@...` | 使用了 `npm run cli`，改用 `npx tsx cli/xglk.ts` 或 `npm run -s cli --` |
| `set --value 1` 后 `swipe_up` 变成数字 1 | `--type auto` 会把纯数字转数字；符号请用 `--type string` 或 `keys set-symbol` |
| 中文键设置了符号但长按没变 | 长按为单符号/智能引号类型时会同步；若长按是多候选变体/动作菜单不会改写（加 `--sync-variants` 可强制同步变体） |
| `exit 1` 且 `error.code=validation-failed` | 读取 `data.errors`/`data.warnings`（`validate --json` 的输出含完整数组）按 `path` 修正 |
| 按键删不掉 / 布局不生效 | 确认 `keyboard.<section>.layout.rows` 已更新；键位仍保留在 `keys` 不影响渲染，但建议同步清理 |
| 平板上表现为平板段 | XimeGboard 在平板上优先使用 `qwerty_tablet` / `qwerty_en_tablet` / `number_tablet` / `common_symbols_tablet`，修改时两端都要照顾 |

更多配置语义见 `README.md`。
