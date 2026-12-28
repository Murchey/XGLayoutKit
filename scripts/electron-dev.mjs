// Electron 开发模式：启动 Vite 开发服务器 + Electron 窗口（热更新）
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { createServer } from 'vite'

const require = createRequire(import.meta.url)
const electronPath = require('electron')

const server = await createServer({ server: { port: 5173, strictPort: false } })
await server.listen()
const address = server.httpServer?.address()
const port = typeof address === 'object' && address ? address.port : 5173
const url = `http://127.0.0.1:${port}/`
server.printUrls()

const env = { ...process.env, XGLK_DEV_SERVER_URL: url, XGLK_DEV: '1' }
const child = spawn(electronPath, ['.'], { stdio: 'inherit', env })
child.on('close', async (code) => {
  await server.close()
  process.exit(code ?? 0)
})
