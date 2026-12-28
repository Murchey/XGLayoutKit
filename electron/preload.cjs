const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('xglk', {
  isElectron: true,
  openProject: () => ipcRenderer.invoke('xglk:openProject'),
  openYamlFile: () => ipcRenderer.invoke('xglk:openYamlFile'),
  saveProject: (yaml, file) => ipcRenderer.invoke('xglk:saveProject', yaml, file),
  exportFile: (defaultName, content) => ipcRenderer.invoke('xglk:exportFile', defaultName, content),
  revealPath: (file) => ipcRenderer.invoke('xglk:revealPath', file),
})
