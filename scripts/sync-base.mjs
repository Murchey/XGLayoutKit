// 从 XimeGboard 仓库同步默认 xime.yaml 基座 → src/core/baseConfig.ts
// 用法: node scripts/sync-base.mjs [xime.yaml 路径]
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const src =
  process.argv[2] ??
  resolve(root, '../Xime-Gboardlike/app/src/main/assets/xime.yaml')
const out = resolve(root, 'src/core/baseConfig.ts')

const text = readFileSync(src, 'utf8').replace(/\r\n/g, '\n')
const sha256 = createHash('sha256').update(text, 'utf8').digest('hex')
const versionMatch = text.match(/app_version:\s*"([^"]+)"/)
const content = `// 由 scripts/sync-base.mjs 自动生成，请勿手改。
// 来源：Xime-Gboardlike/app/src/main/assets/xime.yaml（XimeGboard 1.5.0）
// sha256: ${sha256}
export const BASE_XIME_YAML: string = ${JSON.stringify(text)}
export const BASE_XIME_SHA256 = ${JSON.stringify(sha256)}
export const BASE_XIME_APP_VERSION = ${JSON.stringify(versionMatch?.[1] ?? '')}
`

mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, content, 'utf8')
console.log(`synced ${src} -> ${out}\nsha256=${sha256}`)
