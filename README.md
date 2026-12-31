<p align="center">
  <img src="src/assets/logo.svg" width="132" alt="XGLayoutKit logo" />
</p>

<h1 align="center">XGLayoutKit</h1>

<p align="center">
  面向 <a href="https://github.com/Murchey/Xime-Gboardlike">XimeGboard</a>（Xime-Gboardlike）的可视化键盘布局与外观编辑器 —— 编辑 <code>xime.yaml</code> / <code>xime.custom.yaml</code> / <code>.xly</code> 布局包，并支持 AI 友好的命令行入口。
</p>

<p align="center">
  <img src="https://img.shields.io/badge/host-XimeGboard%20%3E%3D1.5.0-6d28d9" alt="XimeGboard >= 1.5.0" />
  <img src="https://img.shields.io/badge/UI-HeroUI%20%2B%20Tailwind%20v4-0ea5e9" alt="HeroUI" />
  <img src="https://img.shields.io/badge/desktop-Electron-334155" alt="Electron" />
  <img src="https://img.shields.io/badge/license-GPL--3.0--or--later-16a34a" alt="License" />
</p>

## 简介

XGLayoutKit 是参考 [ximecgen](https://github.com/ximeiorg/Xime) 的配置生成器思路、专为 **XimeGboard 1.5.0+** 重新实现的轻量编辑器：

- **纯 Web 前端**：React + Vite + HeroUI，`npm run dev` 即可启动，不包含 Rust / WASM 构建链路；
- **Electron 桌面壳**：支持打开/保存工程目录与导出文件，`package_electron.bat` 一键产出 Windows 安装包与便携版；
- **默认布局严格对齐 XimeGboard 1.5.0**：以 XimeGboard 内置 `app/src/main/assets/xime.yaml` 为基座，包含全部 18 个键盘段（中文/英文 26 键、平板变体、14/17/18 键合并布局、九键、笔画、手写、数字/符号面板等）；
- **划动符号与长按符号同步**：可编辑上滑或下滑，单符号长按随之同步，其他动作保留；
- **预览同步 XimeGboard 内部外观**：按配置解析真实主题/调色板、键盘背景（纯色/渐变/图片）、玻璃透明与模糊、键帽背景图（含 `.9.png` 九宫格）、圆角/间距/字号/提示位置，键位直接取自 `layout.rows`，不使用示意键位；
- **补全 XimeGboard 1.5.0 外观能力**：主题与 `color_schemes` 覆盖/新建、键盘背景、键帽图、候选栏背景、玻璃参数、按键音效、资源文件（`themes/` `fonts/` `sounds/`）；
- **支持 `.xly` 布局包**：界面与 CLI 均可导出/导入 `.xly`（zip：根级 `xime.custom.yaml` + `themes/`、`fonts/`、`sounds/`），与 XimeGboard 的布局导入格式一致；
- **CLI 入口 `xglk`**：与网页共享同一套核心逻辑，支持 `--json`、`--dry-run`、ops 批量编辑、稳定退出码，适合 AI 辅助与脚本自动化，完整手册见 **[guidance-cli.md](guidance-cli.md)**；
- **产物版本**：导出的配置写入 `metadata.app_version: ">=1.5.0"`，适用于 XimeGboard 1.5.0 及以上。

## 快速开始

环境要求：Node.js 20+（推荐 22+）与 npm。

```bash
npm install
npm run dev        # 启动 Web 编辑器：http://localhost:5173/
```

Windows 用户可直接双击脚本：

| 脚本 | 作用 |
| --- | --- |
| `start_dev.bat` | 安装缺失依赖并执行 `npm run dev`；执行 `start_dev.bat electron` 则以 Electron 窗口热更新模式启动（`npm run electron:dev`） |
| `package_electron.bat` | 安装依赖 → 检查 Electron 二进制 → `npm run build` → `electron-builder --win`，产物输出到 `release/`（NSIS 安装包 + 便携版） |

> Electron 二进制下载慢或失败时，可设置环境变量 `ELECTRON_MIRROR`（例如 `https://cdn.npmmirror.com/binaries/electron/`）后重试；`scripts/ensure-electron.mjs` 会在缺失时自动补装。

## 界面功能

顶部操作栏：**模板 / 导入 YAML / XLY / 导出 YAML / 导出 XLY / 导出增量**，以及（Electron 下）**打开工程 / 保存**；右侧实时显示校验状态（错误 / 警告 / 提示）。

四个页签：

1. **布局与手势**：
   - 左侧按分组切换 18 个键盘段；
   - 中间是**与 XimeGboard 内部渲染对齐的键盘预览**与行布局编辑（点击选键；选中键位后 `←` / `→` 移动、`✕` 移除；支持 `＋ 键`、`＋ 添加行`、`row_align`、`button_layout`、删除整行、合并键）；
   - 预览卡片右上可切换 **浅色 / 深色** 与 **手机 / 平板**，直接按当前配置解析主题、背景、玻璃、键帽图、字体、圆角间距与提示符号；候选栏中的示例词只用于展示候选配色；
   - 右侧键位检查器可编辑：
     - **上滑 / 长按符号**（一致性联动输入框 + 常用符号快捷按钮 + 一致性状态提示）；
     - **点按 tap**、**长按 long_press**（符号候选气泡 / 单项动作，完整增删改与 `default_index`）；
     - **下滑 / 左滑 / 右滑 / 双击**（显示文本、动作、上屏值、显示位置、气泡开关）；
     - **键位属性 / 外观覆盖**（`width`、`corner_radius`、`background*`、`text_color*`、`sound`、`icon`）；
     - **按键音效 sound**（默认 / `standard` / `delete` / `space` / `enter` / `none` / `sounds/…` 资源或自定义路径，可试听）。
2. **外观与元数据**：
   - `metadata`（应用名、最低宿主版本、平台、配置版本、生成器、修改日期）；
   - `style`（浅色/深色主题、`dark_mode`、`inherit_default_color_schemes`）；
   - `color_schemes`：选择内置主题创建/移除覆盖、新建自定义配色、`dynamic_color`、全部颜色字段、**键盘背景 / 按键背景 / 候选栏背景**（纯色 / 渐变 / 图片）编辑器、本地图片载入与缩略图；
   - `keyboard.colors`（全局后备色，含 `keyboard_bg_color`）；
   - `keyboard.background` 玻璃参数（`alpha` / `alpha_dark` / `blur_radius` / `corner_radius`）与 `keyboard.key`（圆角、间距、`alpha` / `alpha_dark` / `rim`、四张键帽背景图）；
   - **按键音效**：快速为任意段/键设置音效，列出并管理所有 `sound` 覆盖项，可试听/恢复默认；
   - `keyboard.shadow`、`keyboard.fonts`；
   - **资源文件**（`themes/` `fonts/` `sounds/`）：添加本地图片/字体/音频、自动分类、预览/试听、超限提示、移除、一键设为当前配色键盘背景。
3. **YAML 源文**：直接编辑完整 YAML，实时解析（失败保留上一个有效配置）、一键格式化（颜色转 `0x` 十六进制、键位/行布局使用紧凑 flow 风格）、复制。
4. **校验**：按 XimeGboard 1.5.0 解析规则给出错误 / 警告 / 提示列表，可点击定位到键盘段与键位，并提供「统一上滑/长按符号」一键修复。

其它：

- 模板弹窗内置 `xime.yaml` 基座模板与 Gboard 风格符号模板；
- 导入局部 `xime.custom.yaml` 时自动与内置基座合并为完整配置；导入 `.xly` 时同时载入 `themes/fonts/sounds` 资源并更新预览；
- 资源保存在浏览器 IndexedDB（`xglk-assets`），草稿配置自动保存到 `localStorage`；
- Electron 下可打开工程目录（含 `xime.custom.yaml` 与可选资源目录）、保存工程与导出文件（支持二进制 `.xly`），其余场景通过浏览器下载/选择文件完成。

## 预览与 XimeGboard 外观同步

预览不是固定示意图，而是按 XimeGboard 1.5.0 的渲染规则实时解析当前配置：

- **主题解析**：内置 25 个主题（对齐 `KeyboardTheme.kt`）+ `color_schemes` 覆盖/自定义 + `style.color_scheme` 浅/深选择 + `dynamic` 近似；`inherit_default_color_schemes` 未开启且自定义声明了 `color_schemes` 时，只列出声明主题（与 App 的 scoping 行为一致）；
- **配色回退**：主题未写的颜色回退 `keyboard.colors`，功能键/回车/候选栏/文字/分隔线按 App 规则取色；
- **背景**：`keyboard_background` 支持纯色、线性渐变（角度、亮暗两套色标）、图片（`fit` cover/contain/stretch/center、`overlay_alpha`、`offset_x/y`、`mask_blur_radius`）；
- **玻璃**：`keyboard.background.{alpha, alpha_dark, blur_radius, corner_radius}` 与 `keyboard.key.{alpha, alpha_dark, rim}` 影响背景层不透明度/模糊与键帽半透明/高光边；
- **键帽背景图**：优先使用主题的 `key_background` 图片，其次 `keyboard.key.background_image(_dark)`，功能键使用 `background_image_special(_dark)`；支持 `.9.png` 九宫格（预览用 canvas 解析引导线）与普通图片拉伸；
- **布局与提示**：键位来自 `layout.rows`（补齐 4 行、最多 5 行）、行宽 `uniform/stretch`、列宽、三列面板（`t9`/`number` 的 `left`/`rows`/`right`）、`button_layout`（standard/compact）、手机/平板档的圆角/间距/提示规则；中文角标取长按首项、英文取上滑、下滑仅在特定条件下显示；
- **字体**：已载入的 `fonts/` 资源会通过 FontFace 在预览中生效。

## 外观与主题编辑（XimeGboard 1.5.0）

### 主题与配色

- `style.color_scheme` 指定浅色/深色主题 id；`style.dark_mode`：`0` 浅色、`1` 深色、`2` 跟随系统。
- `color_schemes.<id>` 可覆盖同名内置主题，或声明全新主题；字段见 `guidance-cli.md §7`。
- **scoping**：XimeGboard 中，若 `xime.custom.yaml` 声明了 `color_schemes` 且 `style.inherit_default_color_schemes` 不为 `true`，主题列表只保留声明的配色。本工具新建的模板默认写入 `inherit_default_color_schemes: true`，保持内置主题可选；关闭时校验会给出 `color-scheme-scope` 警告。
- **覆盖内置主题的字段回退**：未写的颜色字段回退到全局 `keyboard.colors`，而非内置主题原值。因此界面「创建覆盖条目」会预填当前主题解析出的全部颜色与背景，避免只改背景时键帽配色意外整体变化。
- **应用内已选主题优先**：XimeGboard 会把用户上次在应用内选择的主题 id 存入 SharedPreferences；`style.color_scheme` 主要在首次/主题不可用时作为默认回退。要让配置外观在真机上生效，请在 XimeGboard 外观设置里选择对应主题 id（例如修改 `gboard_black` 时把应用主题选为「Gboard 黑」），或新建自定义主题 id 后在应用内选中它。

### 背景配置 `BackgroundConfig`

适用于 `color_schemes.<id>.keyboard_background`、`.key_background`、`.candidate_bar_background`：

- `type`: `solid` | `gradient` | `image`
- 纯色：`color` / `color_dark`
- 渐变：`colors` / `colors_dark`（色标数组）+ `angle`
- 图片：`src` / `src_dark`、`fit`（`cover|contain|stretch|center`）、`overlay_alpha` / `overlay_alpha_dark`（0..1 遮罩）、`offset_x` / `offset_y`（0..1）、`mask_blur_radius`
- 图片路径规则与 XimeGboard 一致：相对 `rime/`（如 `themes/bg.png`），或 `/themes/...`、`rime/themes/...`；资源文件需位于用户目录 `rime/themes/` 下（界面可用「选择本地图片」或导入 `.xly` 自动放入）。
- 图片缺失时预览回退纯色并在预览卡片提示缺失路径；校验会提示未载入/路径异常。

### 玻璃与键帽背景图

- `keyboard.background`：`alpha`（0..100）、`alpha_dark`、`blur_radius`、`corner_radius`；
- `keyboard.key`：`alpha`、`alpha_dark`、`rim`（0..1 高光边），`corner_radius`、`spacing_x` / `spacing_y` 及各段间距；
- 键帽背景图：`keyboard.key.background_image` / `background_image_dark` / `background_image_special` / `background_image_special_dark`；
  - `.9.png` 按九宫格解析（无引导线时等价整图拉伸）；
  - 优先级：主题 `color_schemes.<id>.key_background`（type=image）> 全局 `keyboard.key.background_image(_dark)`；功能键另取 `background_image_special(_dark)`，再回退普通键帽图。
- 平板档 `qwerty_tablet` / `qwerty_en_tablet` 的圆角与间距有固定档位，预览已对齐。

### 按键音效 `sound`

- 写在 `keyboard.<section>.keys.<id>.sound`；
- 取值：内置 `standard` / `delete` / `space` / `enter`、`none`（静音）、或相对 `rime/` 的音频路径（如 `sounds/click.ogg`）；
- XimeGboard 约束：单文件 ≤ 256KB、时长 ≤ 2 秒，最多 48 个自定义音效、总计 ≤ 2MB；支持 OGG / WAV / MP3；超限/缺失/损坏会回退内置兜底并记录日志。本工具校验会给出对应警告，界面资源列表也显示大小与提醒；
- 可在「外观与元数据 → 按键音效」批量管理，或在键位检查器单键设置；添加 `sounds/` 资源后可试听；
- 注意：XimeGboard 的「极简功耗模式」开启时会暂停按键声音与震动，并关闭按压缩放与玻璃模糊。

### 资源文件与 XLY

- 工程目录下的 `themes/`（图片）、`fonts/`（字体）、`sounds/`（音频）会随 `.xly` 一起打包；
- 界面资源管理器支持一次添加多个文件、自动归类到对应前缀目录、图片缩略图、音频播放、字体载入，并保存在浏览器 IndexedDB 中，刷新不丢失；
- 顶栏「导出 XLY」生成 `<工程名>.xly`（zip）：「xime.custom.yaml」+ 资源；「导入 YAML / XLY」选择 `.xly` 后自动恢复配置与资源；
- XimeGboard 的布局包校验规则：zip 只允许根级 `xime.custom.yaml` 与 `themes/`、`fonts/`、`sounds/` 下文件；本工具同样拒绝路径穿越条目，`__MACOSX/`、`._*` 会被忽略。

## 与 XimeGboard 的兼容性

### 目标版本

- **XimeGboard ≥ 1.5.0**（当前仓库版本号 `1.5.0`）。
- 导出配置默认写入 `metadata.app_version: ">=1.5.0"`、`metadata.generator: "XGLayoutKit 0.1.0"`；校验会检查 `app_version` 是否被 1.5.0 满足。XimeGboard 运行时将 `metadata.app_version` 与自身兼容版本比较，不满足仅记录警告，不会阻断加载。
- 校验语义对齐 XimeGboard `KeysConfigHelper.kt`：手势动作与命令枚举、`long_press` 两种写法与 16 项上限、`display` 仅 `bubble` 生效、数组简写不支持、键位字段白名单、section 类型、`layout.rows` / 三列面板布局、`button_layout` 适用范围、颜色字段、背景配置、玻璃参数、键帽图字段与音效范围等。

### 默认布局与编辑行为（与上游 Xime / ximecgen 的差异）

XimeGboard 的默认布局与上游 Xime 不同，XGLayoutKit 以 XimeGboard 1.5.0 内置 `xime.yaml` 为准，而不是 Xime 的上游模板：

- 中文/英文 26 键默认第 4 行为 `mode_change, comma, earth, space, period, enter`；含 `qwerty_tablet` / `qwerty_en_tablet` 平板段（`tab`、`caps`、`shift_left`、`shift_right`、`cursor_left`、`cursor_right` 等键位）；
- 含 `qwerty_14/17/18` 与对应 `_abcde` 合并键布局（合并键 id 为组内字母拼接，如 `qw`、`er`）、`t9`、`stroke`、`handwriting`、`number`、`numbers_pad`、`common_symbols`、`number_tablet`、`common_symbols_tablet`；
- `keys` 合并语义：custom 对同名键默认整体替换；仅写外观/音效字段（`corner_radius` / `background*` / `text_color*` / `sound` / `icon`）时保留基座手势合并；`schemas` 并集追加；`layout.rows` 整段替换；`color_schemes` 按 id 深合并。

**划动符号与长按符号同步**：

- 中文键等「长按为单个符号」的键位：编辑器的「划动 / 长按符号」或 `keys set-symbol --dir up|down` 会同步对应方向和长按首项；`long_press` 中的智能引号（`smart_quote` / `smart_single_quote`）等特殊动作保留在符号之后。
- 英文键 / 合并键的长按是字母变体多候选（如 `["q","Q"]`），编辑符号时只修改对应的划动槽位，避免破坏变体输入；需要完全统一为符号时可使用 `keys set-symbol --sync-variants` 或 `gboard-symbols` 模板。
- 长按为动作菜单（语音、表情/悬浮/设置菜单、删除等）时，编辑符号不会改写长按动作。
- 默认基座中 `qwerty` / `qwerty_tablet` 的 `m` 键上滑为 `\`、长按为 `、`，校验会给出 `symbol-mismatch` 警告；点击「统一符号」或执行 `xglk keys sync-symbols <project>` 即以 `swipe_up` 为准修复（保留原始基座，不擅自改动默认值）。

### 外观覆盖与 XLY 继续编辑

APP 和编辑器共用 XimeGboard 的 `xime.yaml` Gboard 外观基座。XLY 中显式声明的键位、配色、图片和图标覆盖基座；缺省字段继承基座。

- 工具栏点击「打开 YAML / XLY」，选择 `.xly` 即可继续编辑，包内图片、字体和音效一并载入。编辑后用「导出 XLY」保存，默认沿用包名，配置按相对基座的差异导出。
- `keyboard.bubble` 支持 `auto`、`circle`、`rounded`、`attached`、`none`；宽高、圆角、间距、阴影用 dp，字号用 sp，尾部比例为 0–1。圆形的直径取 `width`，缺省时取 `height`。
- `press_bubble_text` 可独立设置键位的按压文字；`tap.bubble: false` 可关闭该键的按压预览。`candidate_bar_icons` 可配置浅色、深色标志及工具栏按钮图标。
- CLI 可用 `schema --json` 查看字段和范围，通过 `set`、`apply`、`validate` 读写和校验。`import <包> <目录> --merge-base` 后继续编辑，使用 `export --format xly --diff` 重新打包。

### 产物格式

- 工作文件与导出文件均为 `xime.custom.yaml`（完整配置）；也可用 CLI `export --diff --out <file>` 导出相对基座的最小增量。
- 导出为规范化 YAML：不保留注释，字段顺序保持，颜色数值以 `0xFFRRGGBB` / `0xAARRGGBB` 等十六进制（无引号数字）输出，键位与行布局使用紧凑 flow 风格；对 Kaml（XimeGboard 的 YAML 解析器）敏感的字符串（如长按候选 `:)`、`:(`）自动加双引号。
- 颜色字段请使用数值（`0x...` 不加引号）；CLI 与界面都会把颜色写为数值。
- 交付到设备：
  - 直接替换：把 `xime.custom.yaml` 放到 XimeGboard 的 `rime/` 用户目录，资源图片放到 `rime/themes/`、字体 `rime/fonts/`、音频 `rime/sounds/`；
  - 布局包：导出 `.xly`，在 XimeGboard 的布局导入/文件导入中导入；或使用 `xglk export --format xly`。

### 真机验证

已在 XimeGboard 1.5.0 真机（Android，`com.ximegboard`）验证：自定义 `color_schemes` 覆盖主题颜色、`keyboard_background` 图片（cover）、`key_background` 键帽背景图均可正常加载显示；本地配置文件需与应用内已选主题 id 对应才会呈现覆盖配色（见上文「应用内已选主题优先」）。

## 内置模板

| id | 名称 | 说明 |
| --- | --- | --- |
| `xgboard-default` | XimeGboard 1.5.0 默认 | 与 XimeGboard 1.5.0 内置 `xime.yaml` 一致的全量基座；元数据整理为 `app_version: ">=1.5.0"`、`generator: XGLayoutKit 0.1.0`，并设置 `style.inherit_default_color_schemes: true` |
| `gboard-symbols` | Gboard 风格符号 | 在默认基座基础上，把单字母键的上滑/长按符号统一为 Gboard 角标符号（保留智能引号等特殊动作） |

> 基座同步：`npm run sync-base` 会从 `../Xime-Gboardlike/app/src/main/assets/xime.yaml` 重新生成 `src/core/baseConfig.ts`（记录 sha256 与来源版本）。XimeGboard 升级默认布局后可重新执行。

## CLI 入口（AI 辅助编辑）

```bash
# 推荐 AI / 脚本调用（纯 JSON 输出）
npx tsx cli/xglk.ts templates list --json
npx tsx cli/xglk.ts init ./layouts/demo --template xgboard-default --json
npx tsx cli/xglk.ts validate ./layouts/demo --json
npx tsx cli/xglk.ts theme list ./layouts/demo --json
npx tsx cli/xglk.ts keys sync-symbols ./layouts/demo --json
npx tsx cli/xglk.ts keys set-symbol ./layouts/demo --section qwerty --key q --symbol '!' --json
npx tsx cli/xglk.ts keys set-sound ./layouts/demo --section qwerty --key space --sound sounds/click.ogg --json
npx tsx cli/xglk.ts set ./layouts/demo --key keyboard.background.blur_radius --value 24 --json
npx tsx cli/xglk.ts layout move-key ./layouts/demo --section qwerty --row 0 --index 0 --dir right --json
npx tsx cli/xglk.ts export ./layouts/demo --format xly --out ./layouts/demo/demo.xly --json
npx tsx cli/xglk.ts export ./layouts/demo --diff --out ./layouts/demo/diff.yaml --json
```

- 统一 JSON 信封 `{ schemaVersion: "xglayoutkit.cli/1", ok, data | error }`，稳定退出码 `0/1/2/3/4`；
- 支持 `--dry-run`、`--strict`、`--json`、ops 批量编辑（`apply --ops file|-`）、stdin 输入（`-`）与 `@file`；
- 支持 `.xly` 导出/导入（资源随包）：`export --format xly`、`import <file.xly> <dir>`；
- 主题/外观/音效命令：`theme list`、`keys set-sound`、`keys list-sounds`、`set` / `apply` 任意路径；
- 核心模块（`src/core/*`）同时服务网页与 CLI，编辑结果与界面导出一致；
- **完整命令参考、字段速查、AI 工作流与排错见 → [guidance-cli.md](guidance-cli.md)**。

## 项目结构

```
XGLayoutKit/
├── cli/xglk.ts                 # CLI 入口（tsx 运行）
├── electron/main.cjs           # Electron 主进程（窗口 / 文件对话框 / 原子写，支持二进制导出）
├── electron/preload.cjs        # contextBridge 暴露 window.xglk
├── electron-builder.yml        # Windows 打包配置（nsis + portable）
├── src/core/                   # 共享核心（网页 + CLI）
│   ├── baseConfig.ts           # 由 Xime-Gboardlike 内置 xime.yaml 自动生成
│   ├── actions.ts / constants.ts / version.ts
│   ├── yaml.ts / pointer.ts    # YAML 读写、JSON Pointer 与 ops
│   ├── gestures.ts / symbols.ts# 手势归一化、长按解析、上滑/长按符号一致性
│   ├── merge.ts / validate.ts  # 合并规则、增量导出、XimeGboard 语义校验
│   ├── layout.ts / templates.ts
│   ├── theme.ts                # 内置主题、color_schemes 覆盖/合并/scoping
│   ├── appearance.ts           # 调色板、背景、玻璃、键帽图、尺寸与提示解析
│   └── xly.ts                  # XLY 布局包打包/解析（fflate）
├── src/lib/                    # 浏览器侧工具（资源 IndexedDB、字段表、Electron 桥、下载）
├── src/components/             # HeroUI 界面：布局面板 / 预览 / 检查器 / 外观 / 校验 / 模板
├── src/App.tsx                 # 工作台（模板、导入导出、资源载入、自动保存、Electron 桥接）
├── src/assets/logo.svg         # 产品 Logo（public/logo.svg 为 favicon 副本）
├── build/                      # 图标资源（icon.ico / icon.png / icons/*.png）
├── scripts/                    # 基座同步、图标生成、Electron 辅助脚本
├── tests/                      # vitest 核心与 CLI 端到端测试
├── guidance-cli.md             # CLI 操作手册
├── start_dev.bat / package_electron.bat
├── electron-builder.yml / package.json / vite.config.ts / tsconfig.json
```

## 开发与验证

```bash
npm run dev        # 开发服务器
npm test           # vitest：核心模型 + CLI 端到端（约 25s）
npm run build      # tsc --noEmit && vite build
npm run icons      # 由 src/assets/logo.svg 重新生成 build/ 图标与 ico
npm run sync-base  # 从 ../Xime-Gboardlike 同步默认 xime.yaml 基座
npm run electron:dev     # Vite 热更新 + Electron 窗口
npm run package:electron # 构建并执行 electron-builder --win（产物在 release/）
```

## 产品 Logo

Logo 位于 `src/assets/logo.svg`：深靛紫渐变圆角键帽 + 上滑箭头（代表上滑/长按手势与符号一致）+ 三枚键位点（代表键盘布局）+ 右上角点缀键（代表可编辑与增量）。`npm run icons` 会从它生成 `build/icon.ico`、`build/icon.png` 与 `build/icons/icon-*.png`（PNG 由 sharp 渲染，ICO 由 Pillow 打包多尺寸）。

## 许可

[GPL-3.0-or-later](LICENSE)。默认配置基座来源于 XimeGboard 仓库的 `app/src/main/assets/xime.yaml`（Xime 系列项目，遵循上游许可）。
