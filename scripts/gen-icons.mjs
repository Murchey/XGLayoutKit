// 将 src/assets/logo.svg 渲染为 PNG 与 Windows ICO（build/icon.ico、build/icon.png、build/icons/*.png）
import { mkdirSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const svg = resolve(root, 'src/assets/logo.svg')
const outDir = resolve(root, 'build')
mkdirSync(resolve(outDir, 'icons'), { recursive: true })

const sizes = [16, 24, 32, 48, 64, 128, 256, 512]
for (const size of sizes) {
  const png = await sharp(svg, { density: Math.max(96, (size / 512) * 384) })
    .resize(size, size)
    .png()
    .toBuffer()
  writeFileSync(resolve(outDir, 'icons', `icon-${size}.png`), png)
  if (size === 512) writeFileSync(resolve(outDir, 'icon.png'), png)
}
// ICO 含多尺寸（16~256）
const py = `
from PIL import Image
import sys
base = sys.argv[1]
img = Image.open(base + '/icons/icon-256.png')
img.save(base + '/icon.ico', format='ICO', sizes=[(16,16),(24,24),(32,32),(48,48),(64,64),(128,128),(256,256)])
print('ico written')
`
execFileSync('python', ['-c', py, outDir], { stdio: 'inherit' })
console.log('icons generated in build/')
