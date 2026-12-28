/** XimeGboard 1.5.0 手势动作与命令注册表（对齐 GestureAction.kt）。 */

export type ValueKind = 'none' | 'text' | 'command' | 'route' | 'repeat_space' | 'optional_text'

export interface ActionInfo {
  id: string
  label: string
  valueKind: ValueKind
  hint?: string
}

export const ACTIONS: ActionInfo[] = [
  { id: 'commit', label: '上屏文本', valueKind: 'text', hint: 'value 为直接上屏的文本' },
  { id: 'send_rime', label: '提交到 Rime', valueKind: 'text', hint: 'value 作为按键值进入 Rime 组合' },
  { id: 'command', label: '内置命令', valueKind: 'command', hint: 'value 为命令名' },
  { id: 'smart_quote', label: '智能双引号', valueKind: 'none', hint: '中文 “ ” 交替' },
  { id: 'smart_single_quote', label: '智能单引号', valueKind: 'none', hint: '中文 ‘ ’ 交替' },
  { id: 'select_all', label: '全选', valueKind: 'none' },
  { id: 'copy', label: '复制', valueKind: 'none' },
  { id: 'cut', label: '剪切', valueKind: 'none' },
  { id: 'paste', label: '粘贴', valueKind: 'none' },
  { id: 'line_start', label: '行首', valueKind: 'none' },
  { id: 'line_end', label: '行尾', valueKind: 'none' },
  { id: 'tab', label: 'Tab 键', valueKind: 'none' },
  { id: 'cursor_left', label: '光标左移', valueKind: 'none' },
  { id: 'cursor_right', label: '光标右移', valueKind: 'none' },
  { id: 'undo', label: '撤销', valueKind: 'none' },
  { id: 'redo', label: '重做', valueKind: 'none' },
  { id: 'none', label: '仅显示无动作', valueKind: 'none' },
  { id: 'repeat', label: '重复上次输入', valueKind: 'none' },
  { id: 'switch_route', label: '打开面板', valueKind: 'route', hint: 'emoji / symbol / clipboard' },
  { id: 'toggle_ascii', label: '中英切换', valueKind: 'none' },
  { id: 'cycle_schema', label: '轮换方案', valueKind: 'none' },
  { id: 'delete', label: '删除 / 退格', valueKind: 'none' },
  { id: 'toggle_symbols', label: '切换符号键盘', valueKind: 'none' },
  { id: 'enter', label: '回车', valueKind: 'none' },
  { id: 'newline', label: '固定换行', valueKind: 'none' },
  { id: 'space', label: '空格', valueKind: 'none' },
  { id: 'repeat_space', label: '重复空格', valueKind: 'repeat_space', hint: 'value 为次数，默认 5' },
  { id: 'clear_all', label: '上滑清空', valueKind: 'none' },
  { id: 'undo_clear', label: '下滑撤回', valueKind: 'none' },
  { id: 'toggle_shift', label: '切换大小写', valueKind: 'none' },
  { id: 'voice', label: '语音输入', valueKind: 'none' },
  { id: 'toggle_floating', label: '悬浮键盘', valueKind: 'none' },
  { id: 'open_settings', label: '打开设置', valueKind: 'none' },
]

export const ACTION_MAP: Record<string, ActionInfo> = Object.fromEntries(
  ACTIONS.map((a) => [a.id, a]),
)

/** command 动作的 value 可选值（xime.yaml 注释与 SetgureAction 对齐）。 */
export const COMMANDS = [
  'clear_composition',
  'show_ime_picker',
  'mode_change',
  'mode_change_number',
  'mode_change_common_symbol',
  'shift_single',
  'shift_caps',
  'emoji',
  'symbol',
] as const

export const SWITCH_ROUTES = ['emoji', 'symbol', 'clipboard'] as const

/** 槽位默认动作：tap 默认 send_rime，其余手势默认 commit。 */
export function defaultActionForSlot(slot: string): string {
  return slot === 'tap' || slot === 'tap.long' ? 'send_rime' : 'commit'
}

/** 功能键（内置行为）的键面默认显示。 */
export const FUNCTION_KEY_LABELS: Record<string, string> = {
  shift: '⇧',
  shift_left: '⇧',
  shift_right: '⇧',
  caps: '⇪',
  delete: '⌫',
  enter: '↵',
  space: '空格',
  mode_change: '?123',
  earth: '中/英',
  emoji: '表情',
  comma: '，',
  period: '。',
  tab: 'Tab',
  symbol: '符号',
  voice: '语音',
  cursor_left: '◀',
  cursor_right: '▶',
  candidates: '候选',
  clear: '重输',
  number: '123',
  back: '返回',
  open_symbols: '符号',
  space_key: '空格',
  back_right: '返回',
  space_bar: '空格',
  load_more: '更多',
}
