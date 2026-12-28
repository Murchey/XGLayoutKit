export interface OpenResult {
  file: string
  yaml: string
}

export interface SaveResult {
  file: string
}

export interface XglkBridge {
  isElectron: true
  openProject: () => Promise<OpenResult | null>
  saveProject: (yaml: string, file?: string | null) => Promise<SaveResult | null>
  exportFile: (defaultName: string, content: string | Uint8Array) => Promise<SaveResult | null>
  openYamlFile: () => Promise<OpenResult | null>
  revealPath?: (file: string) => Promise<void>
}

declare global {
  interface Window {
    xglk?: XglkBridge
  }
}

export function electronBridge(): XglkBridge | undefined {
  if (typeof window === 'undefined') return undefined
  return window.xglk
}
