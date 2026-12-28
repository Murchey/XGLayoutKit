// 确保 electron 二进制已下载（部分 npm 版本会跳过 postinstall）
import { existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'

const require = createRequire(import.meta.url)
let pkgDir
try {
  pkgDir = path.dirname(require.resolve('electron/package.json'))
} catch {
  console.error('未找到 electron 依赖，请先运行 npm install')
  process.exit(1)
}
const exe = path.join(pkgDir, 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron')
if (existsSync(exe)) {
  console.log('electron 已就绪：', exe)
  process.exit(0)
}
console.log('正在下载 electron 二进制…（如网络受限可设置 ELECTRON_MIRROR 镜像）')
const res = spawnSync(process.execPath, [path.join(pkgDir, 'install.js')], { stdio: 'inherit', env: process.env })
if (res.status !== 0 || !existsSync(exe)) {
  console.error('electron 下载失败。可尝试设置环境变量 ELECTRON_MIRROR=https://cdn.npmmirror.com/binaries/electron/ 后重试')
  process.exit(1)
}
console.log('electron 已就绪：', exe)
