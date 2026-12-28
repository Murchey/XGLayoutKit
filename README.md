<p align="center">
  <img src="src/assets/logo.svg" width="132" alt="XGLayoutKit logo" />
</p>

<h1 align="center">XGLayoutKit</h1>

<p align="center">
  面向 <a href="https://github.com/Murchey/Xime-Gboardlike">XimeGboard</a>（Xime-Gboardlike）的可视化键盘布局与手势编辑器 —— 编辑 <code>xime.yaml</code> / <code>xime.custom.yaml</code>，并支持 AI 友好的命令行入口。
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
- **上滑符号与长按符号保持一致**：本项目约定符号型键位的上滑符号必须等于长按符号（长按气泡首项），编辑时同步写入 `swipe_up` 与 `long_press`；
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

顶部操作栏：**模板 / 导入 YAML / 导出 YAML / 导出增量**，以及（Electron 下）**打开工程 / 保存**；右侧实时显示校验状态（错误 / 警告 / 提示）。

四个页签：

1. **布局与手势**：左侧按分组切换 18 个键盘段；中间是可视化键盘预览（点击选键）与行布局编辑（选中键位后 `←` / `→` 移动、`✕` 移除，支持 `＋ 键`、`＋ 添加行`、`row_align`、`button_layout`、删除整行、合并键）；右侧键位检查器可编辑：
   - **上滑 / 长按符号**（一致性联动输入框 + 常用符号快捷按钮 + 一致性状态提示）；
   - **点按 tap**、**长按 long_press**（符号候选气泡 / 单项动作，完整增删改与 `default_index`）；
   - **下滑 / 左滑 / 右滑 / 双击**（显示文本、动作、上屏值、显示位置、气泡开关）；
   - **键位属性 / 外观覆盖**（`width`、`corner_radius`、`background*`、`text_color*`、`sound`、`icon`）。
2. **外观与元数据**：`metadata`（应用名、最低宿主版本、平台、配置版本、生成器、修改日期）、`style`（浅/深色主题、显示模式）、`keyboard.colors`、`keyboard.key` 全局圆角/间距、`keyboard.shadow`、`keyboard.fonts`。
3. **YAML 源文**：直接编辑完整 YAML，实时解析（失败保留上一个有效配置）、一键格式化（颜色转 `0x` 十六进制、键位/行布局使用紧凑 flow 风格）、复制。
4. **校验**：按 XimeGboard 1.5.0 解析规则给出错误 / 警告 / 提示列表，可点击定位到键盘段与键位，并提供「统一上滑/长按符号」一键修复。

其它：

- 模板弹窗内置 `xime.yaml` 基座模板与 Gboard 风格符号模板；
- 导入局部 `xime.custom.yaml` 时自动与内置基座合并为完整配置；
- 草稿自动保存到浏览器 `localStorage`；
- Electron 下可打开工程目录（含 `xime.custom.yaml`）、保存工程与导出文件，其余场景通过浏览器下载/选择文件完成。

## 与 XimeGboard 的兼容性

### 目标版本

- **XimeGboard ≥ 1.5.0**（当前仓库版本号 `1.5.0`）。
- 导出配置默认写入 `metadata.app_version: ">=1.5.0"`、`metadata.generator: "XGLayoutKit 0.1.0"`；校验会检查 `app_version` 是否被 1.5.0 满足。XimeGboard 运行时将 `metadata.app_version` 与自身兼容版本比较，不满足仅记录警告，不会阻断加载。
- 校验语义对齐 XimeGboard `KeysConfigHelper.kt`：手势动作与命令枚举、`long_press` 两种写法与 16 项上限、`display` 仅 `bubble` 生效、数组简写不支持、键位字段白名单、section 类型、`layout.rows` / 三列面板布局、`button_layout` 适用范围等。

### 默认布局与编辑行为（与上游 Xime / ximecgen 的差异）

XimeGboard 的默认布局与上游 Xime 不同，XGLayoutKit 以 XimeGboard 1.5.0 内置 `xime.yaml` 为准，而不是 Xime 的上游模板：

- 中文/英文 26 键默认第 4 行为 `mode_change, comma, earth, space, period, enter`；含 `qwerty_tablet` / `qwerty_en_tablet` 平板段（`tab`、`caps`、`shift_left`、`shift_right`、`cursor_left`、`cursor_right` 等键位）；
- 含 `qwerty_14/17/18` 与对应 `_abcde` 合并键布局（合并键 id 为组内字母拼接，如 `qw`、`er`）、`t9`、`stroke`、`handwriting`、`number`、`numbers_pad`、`common_symbols`、`number_tablet`、`common_symbols_tablet`；
- `keys` 合并语义：custom 对同名键默认整体替换；仅写外观/音效字段（`corner_radius` / `background*` / `text_color*` / `sound` / `icon`）时保留基座手势合并；`schemas` 并集追加；`layout.rows` 整段替换；`color_schemes` 按 id 深合并。

**上滑符号 = 长按符号（本项目规则）**：

- 中文键等「长按为单个符号」的键位：`swipe_up` 与 `long_press.values[0]` 必须一致。编辑器中的「上滑 / 长按符号」输入框与 `keys set-symbol` 会同时写入两处；`long_press` 中的智能引号（`smart_quote` / `smart_single_quote`）等特殊动作保留在符号之后。
- 英文键 / 合并键的长按是字母变体多候选（如 `["q","Q"]`），编辑符号时只修改 `swipe_up`，避免破坏变体输入；需要完全统一为符号时可使用 `keys set-symbol --sync-variants` 或 `gboard-symbols` 模板。
- 长按为动作菜单（语音、表情/悬浮/设置菜单、删除等）时，编辑符号不会改写长按动作。
- 默认基座中 `qwerty` / `qwerty_tablet` 的 `m` 键上滑为 `\`、长按为 `、`，校验会给出 `symbol-mismatch` 警告；点击「统一符号」或执行 `xglk keys sync-symbols <project>` 即以 `swipe_up` 为准修复（保留原始基座，不擅自改动默认值）。

### 产物格式

- 工作文件与导出文件均为 `xime.custom.yaml`（完整配置）；也可用 CLI `export --diff --out <file>` 导出相对基座的最小增量。
- 导出为规范化 YAML：不保留注释，字段顺序保持，颜色数值以 `0xRRGGBB` / `0xAARRGGBB` 输出，键位与行布局使用紧凑 flow 风格；对 Kaml（XimeGboard 的 YAML 解析器）敏感的字符串（如长按候选 `:)`、`:(`）自动加双引号，已在真机 XimeGboard 1.5.0 验证可正常加载并生效。
- 交付到设备：把 `xime.custom.yaml` 放入 XimeGboard 的 `rime/` 用户目录；或打包为 `.xly`（zip 容器，含 `xime.custom.yaml` 与可选 `themes/fonts/sounds`）后通过应用内布局导入。

## 内置模板

| id | 名称 | 说明 |
| --- | --- | --- |
| `xgboard-default` | XimeGboard 1.5.0 默认 | 与 XimeGboard 1.5.0 内置 `xime.yaml` 一致的全量基座；元数据整理为 `app_version: ">=1.5.0"`、`generator: XGLayoutKit 0.1.0` |
| `gboard-symbols` | Gboard 风格符号 | 在默认基座基础上，把单字母键的上滑/长按符号统一为 Gboard 角标符号（保留智能引号等特殊动作） |

> 基座同步：`npm run sync-base` 会从 `../Xime-Gboardlike/app/src/main/assets/xime.yaml` 重新生成 `src/core/baseConfig.ts`（记录 sha256 与来源版本）。XimeGboard 升级默认布局后可重新执行。

## CLI 入口（AI 辅助编辑）

```bash
# 推荐 AI / 脚本调用（纯 JSON 输出）
npx tsx cli/xglk.ts templates list --json
npx tsx cli/xglk.ts init ./layouts/demo --template xgboard-default --json
npx tsx cli/xglk.ts validate ./layouts/demo --json
npx tsx cli/xglk.ts keys sync-symbols ./layouts/demo --json
npx tsx cli/xglk.ts keys set-symbol ./layouts/demo --section qwerty --key q --symbol '!' --json
npx tsx cli/xglk.ts layout move-key ./layouts/demo --section qwerty --row 0 --index 0 --dir right --json
npx tsx cli/xglk.ts export ./layouts/demo --diff --out ./layouts/demo/diff.yaml --json
```

- 统一 JSON 信封 `{ schemaVersion: "xglayoutkit.cli/1", ok, data | error }`，稳定退出码 `0/1/2/3/4`；
- 支持 `--dry-run`、`--strict`、`--json`、ops 批量编辑（`apply --ops file|-`）、stdin 输入（`-`）与 `@file`；
- 核心模块（`src/core/*`）同时服务网页与 CLI，编辑结果与界面导出一致；
- **完整命令参考、字段速查、AI 工作流与排错见 → [guidance-cli.md](guidance-cli.md)**。

## 项目结构

```
XGLayoutKit/
├── cli/xglk.ts                 # CLI 入口（tsx 运行）
├── electron/main.cjs           # Electron 主进程（窗口 / 文件对话框 / 原子写）
├── electron/preload.cjs        # contextBridge 暴露 window.xglk
├── electron-builder.yml        # Windows 打包配置（nsis + portable）
├── src/core/                   # 共享核心（网页 + CLI）
│   ├── baseConfig.ts           # 由 Xime-Gboardlike 内置 xime.yaml 自动生成
│   ├── actions.ts / constants.ts / version.ts
│   ├── yaml.ts / pointer.ts    # YAML 读写、JSON Pointer 与 ops
│   ├── gestures.ts / symbols.ts# 手势归一化、长按解析、上滑/长按符号一致性
│   ├── merge.ts / validate.ts  # 合并规则、增量导出、XimeGboard 语义校验
│   ├── layout.ts / templates.ts
├── src/components/             # HeroUI 界面：布局面板 / 预览 / 检查器 / 外观 / 校验 / 模板
├── src/App.tsx                 # 工作台（模板、导入导出、自动保存、Electron 桥接）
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
npm test           # vitest：核心模型 + CLI 端到端（约 20s）
npm run build      # tsc --noEmit && vite build
npm run icons      # 由 src/assets/logo.svg 重新生成 build/ 图标与 ico
npm run sync-base  # 从 ../Xime-Gboardlike 同步默认 xime.yaml 基座
npm run electron:dev    # Vite 热更新 + Electron 窗口
npm run package:electron # 构建并执行 electron-builder --win（产物在 release/）
```

## 产品 Logo

Logo 位于 `src/assets/logo.svg`：深靛紫渐变圆角键帽 + 上滑箭头（代表上滑/长按手势与符号一致）+ 三枚键位点（代表键盘布局）+ 右上角点缀键（代表可编辑与增量）。`npm run icons` 会从它生成 `build/icon.ico`、`build/icon.png` 与 `build/icons/icon-*.png`（PNG 由 sharp 渲染，ICO 由 Pillow 打包多尺寸）。

## 许可

[GPL-3.0-or-later](LICENSE)。默认配置基座来源于 XimeGboard 仓库的 `app/src/main/assets/xime.yaml`（Xime 系列项目，遵循上游许可）。
