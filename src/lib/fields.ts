export interface FieldDef {
  key: string
  label: string
  type: 'text' | 'number' | 'color' | 'boolean' | 'select'
  options?: string[]
  placeholder?: string
  help?: string
}

export const METADATA_FIELDS: FieldDef[] = [
  { key: 'app_name', label: '应用名称 app_name', type: 'text' },
  { key: 'app_version', label: '最低宿主版本 app_version', type: 'text', placeholder: '>=1.5.0', help: '目标 XimeGboard 1.5.0+ 请保持 >=1.5.0' },
  { key: 'platform', label: '平台 platform', type: 'text', placeholder: 'android' },
  { key: 'config_version', label: '配置版本 config_version', type: 'number' },
  { key: 'generator', label: '生成器 generator', type: 'text' },
  { key: 'modified_time', label: '修改日期 modified_time', type: 'text', placeholder: 'YYYY-MM-DD' },
]

export const STYLE_FIELDS: FieldDef[] = [
  { key: 'color_scheme/light', label: '浅色主题 color_scheme.light', type: 'text', placeholder: 'gboard_black' },
  { key: 'color_scheme/dark', label: '深色主题 color_scheme.dark', type: 'text', placeholder: 'gboard_black' },
  { key: 'dark_mode', label: '显示模式 dark_mode', type: 'select', options: ['0', '1', '2'], help: '0 浅色 / 1 深色 / 2 跟随系统' },
]

export const COLOR_FIELDS: FieldDef[] = [
  { key: 'keyboard_bg_color', label: '键盘背景后备色（浅） keyboard_bg_color', type: 'color' },
  { key: 'keyboard_bg_color_dark', label: '键盘背景后备色（深） keyboard_bg_color_dark', type: 'color' },
  { key: 'key_bg_color', label: '按键底色（浅）', type: 'color' },
  { key: 'key_bg_color_dark', label: '按键底色（深）', type: 'color' },
  { key: 'special_key_bg_color', label: '功能键底色（浅）', type: 'color' },
  { key: 'special_key_bg_color_dark', label: '功能键底色（深）', type: 'color' },
  { key: 'key_text_color', label: '按键文字（浅）', type: 'color' },
  { key: 'key_text_color_dark', label: '按键文字（深）', type: 'color' },
  { key: 'candidate_text_color', label: '候选文字（浅）', type: 'color' },
  { key: 'candidate_text_color_dark', label: '候选文字（深）', type: 'color' },
  { key: 'candidate_bar_bg_color', label: '候选栏底色（浅）', type: 'color' },
  { key: 'candidate_bar_bg_color_dark', label: '候选栏底色（深）', type: 'color' },
]

export const KEY_GLOBAL_FIELDS: FieldDef[] = [
  { key: 'corner_radius', label: '按键圆角 corner_radius', type: 'number' },
  { key: 'spacing_x', label: '横向间距 spacing_x', type: 'number' },
  { key: 'spacing_y', label: '纵向间距 spacing_y', type: 'number' },
]

export const SHADOW_FIELDS: FieldDef[] = [
  { key: 'enabled', label: '启用阴影 enabled', type: 'boolean' },
  { key: 'elevation', label: '阴影高度 elevation', type: 'number' },
  { key: 'shape_radius', label: '阴影圆角 shape_radius', type: 'number' },
]

export const FONT_FIELDS: FieldDef[] = [
  { key: 'key_font', label: '键帽字体 key_font', type: 'text', placeholder: '留空用系统默认' },
  { key: 'key_label_font', label: '手势标签字体 key_label_font', type: 'text', placeholder: '留空用内置 ChaiPUA' },
  { key: 'candidate_font', label: '候选字体 candidate_font', type: 'text', placeholder: '留空用系统默认' },
  { key: 'comment_font', label: '注释字体 comment_font', type: 'text', placeholder: '留空用系统默认' },
]
