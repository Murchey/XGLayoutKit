const { app, BrowserWindow, dialog, ipcMain } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const APP_TITLE = 'XGLayoutKit'

function createWindow() {
  const iconPath = path.join(__dirname, '..', 'build', 'icon.ico')
  const win = new BrowserWindow({
    width: 1480,
    height: 940,
    minWidth: 1120,
    minHeight: 720,
    backgroundColor: '#090b12',
    title: APP_TITLE,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })
  const devUrl = process.env.XGLK_DEV_SERVER_URL
  if (devUrl) win.loadURL(devUrl)
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
}

app.whenReady().then(() => {
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

function writeAtomic(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`
  fs.writeFileSync(tmp, content, 'utf8')
  fs.renameSync(tmp, file)
}

const YAML_FILTERS = [
  { name: 'YAML 配置', extensions: ['yaml', 'yml'] },
  { name: '所有文件', extensions: ['*'] },
]

ipcMain.handle('xglk:openProject', async () => {
  const dirRes = await dialog.showOpenDialog({
    title: '选择 XGLayoutKit 工程目录（含 xime.custom.yaml）',
    properties: ['openDirectory'],
  })
  if (dirRes.canceled || !dirRes.filePaths[0]) return null
  const dir = dirRes.filePaths[0]
  let file = path.join(dir, 'xime.custom.yaml')
  if (!fs.existsSync(file)) {
    const fileRes = await dialog.showOpenDialog({
      title: '该目录下没有 xime.custom.yaml，请选择要打开的 YAML 文件',
      properties: ['openFile'],
      filters: YAML_FILTERS,
    })
    if (fileRes.canceled || !fileRes.filePaths[0]) return null
    file = fileRes.filePaths[0]
  }
  return { file, yaml: fs.readFileSync(file, 'utf8') }
})

ipcMain.handle('xglk:openYamlFile', async () => {
  const res = await dialog.showOpenDialog({
    title: '选择 YAML 配置',
    properties: ['openFile'],
    filters: YAML_FILTERS,
  })
  if (res.canceled || !res.filePaths[0]) return null
  const file = res.filePaths[0]
  return { file, yaml: fs.readFileSync(file, 'utf8') }
})

ipcMain.handle('xglk:saveProject', async (_event, yaml, file) => {
  let target = file || ''
  if (!target) {
    const res = await dialog.showSaveDialog({
      title: '保存工程（xime.custom.yaml）',
      defaultPath: 'xime.custom.yaml',
      filters: YAML_FILTERS,
    })
    if (res.canceled || !res.filePath) return null
    target = res.filePath
  }
  writeAtomic(target, String(yaml ?? ''))
  return { file: target }
})

ipcMain.handle('xglk:exportFile', async (_event, defaultName, content) => {
  const isBinary = content instanceof Uint8Array || Buffer.isBuffer(content)
  const filters = isBinary
    ? [{ name: 'XimeGboard 布局包', extensions: ['xly'] }, ...YAML_FILTERS]
    : YAML_FILTERS
  const res = await dialog.showSaveDialog({
    title: isBinary ? '导出 XLY 布局包' : '导出 YAML',
    defaultPath: defaultName || (isBinary ? 'xime-layout.xly' : 'xime.custom.yaml'),
    filters,
  })
  if (res.canceled || !res.filePath) return null
  if (isBinary) {
    fs.mkdirSync(path.dirname(res.filePath), { recursive: true })
    const tmp = `${res.filePath}.tmp-${process.pid}-${Date.now()}`
    fs.writeFileSync(tmp, Buffer.from(content))
    fs.renameSync(tmp, res.filePath)
  } else {
    writeAtomic(res.filePath, String(content ?? ''))
  }
  return { file: res.filePath }
})

ipcMain.handle('xglk:revealPath', async (_event, file) => {
  const { shell } = require('electron')
  if (file && fs.existsSync(file)) shell.showItemInFolder(file)
})
