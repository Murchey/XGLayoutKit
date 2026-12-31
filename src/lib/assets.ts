/** 布局包资源（themes/ fonts/ sounds/）的本地持久化与 MIME 工具。 */
import { normalizeAssetPath } from '../core/appearance'

export interface AssetEntry {
  path: string
  mime: string
  bytes: Uint8Array
}

export type AssetMap = Record<string, AssetEntry>

const DB_NAME = 'xglk-assets'
const STORE = 'assets'

export function guessMime(path: string): string {
  const ext = path.toLowerCase().split('.').pop() ?? ''
  switch (ext) {
    case 'png':
      return 'image/png'
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg'
    case 'webp':
      return 'image/webp'
    case 'gif':
      return 'image/gif'
    case 'svg':
      return 'image/svg+xml'
    case 'ogg':
      return 'audio/ogg'
    case 'wav':
      return 'audio/wav'
    case 'mp3':
      return 'audio/mpeg'
    case 'ttf':
      return 'font/ttf'
    case 'otf':
      return 'font/otf'
    case 'ttc':
      return 'font/collection'
    default:
      return 'application/octet-stream'
  }
}

export function isImageAsset(path: string): boolean {
  return guessMime(path).startsWith('image/')
}

export function isAudioAsset(path: string): boolean {
  return guessMime(path).startsWith('audio/')
}

export function isFontAsset(path: string): boolean {
  const mime = guessMime(path)
  return mime.startsWith('font/') || /\.(ttf|otf|ttc)$/i.test(path)
}

export function suggestAssetPath(fileName: string, data: Uint8Array | ArrayBuffer): string | null {
  const mime = guessMime(fileName)
  const base = fileName.replace(/[\\/:*?"<>|]/g, '_')
  void data
  if (mime.startsWith('image/')) return normalizeAssetPath(`themes/${base}`)
  if (mime.startsWith('audio/')) return normalizeAssetPath(`sounds/${base}`)
  if (mime.startsWith('font/') || /\.(ttf|otf|ttc)$/i.test(fileName)) return normalizeAssetPath(`fonts/${base}`)
  return null
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'path' })
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

export async function loadStoredAssets(): Promise<AssetMap> {
  const db = await openDb()
  if (!db) return {}
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readonly')
      const req = tx.objectStore(STORE).getAll()
      req.onsuccess = () => {
        const out: AssetMap = {}
        for (const rec of req.result as Array<{ path: string; mime: string; bytes: ArrayBuffer | Uint8Array }>) {
          if (!rec?.path) continue
          out[rec.path] = {
            path: rec.path,
            mime: rec.mime || guessMime(rec.path),
            bytes: rec.bytes instanceof Uint8Array ? rec.bytes : new Uint8Array(rec.bytes),
          }
        }
        resolve(out)
      }
      req.onerror = () => resolve({})
    } catch {
      resolve({})
    }
  })
}

export async function storeAsset(entry: AssetEntry): Promise<void> {
  const db = await openDb()
  if (!db) return
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite')
      const bytes = entry.bytes.buffer.slice(entry.bytes.byteOffset, entry.bytes.byteOffset + entry.bytes.byteLength)
      tx.objectStore(STORE).put({ path: entry.path, mime: entry.mime, bytes })
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    } catch {
      resolve()
    }
  })
}

export async function deleteStoredAsset(path: string): Promise<void> {
  const db = await openDb()
  if (!db) return
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).delete(path)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    } catch {
      resolve()
    }
  })
}

export async function replaceStoredAssets(assets: AssetMap): Promise<void> {
  const db = await openDb()
  if (!db) return
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite')
      const store = tx.objectStore(STORE)
      store.clear()
      for (const entry of Object.values(assets)) {
        const bytes = entry.bytes.buffer.slice(entry.bytes.byteOffset, entry.bytes.byteOffset + entry.bytes.byteLength)
        store.put({ path: entry.path, mime: entry.mime, bytes })
      }
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    } catch {
      resolve()
    }
  })
}

export function buildAssetUrls(assets: AssetMap): Record<string, string> {
  const urls: Record<string, string> = {}
  for (const [path, entry] of Object.entries(assets)) {
    try {
      const buf = entry.bytes.buffer.slice(entry.bytes.byteOffset, entry.bytes.byteOffset + entry.bytes.byteLength) as ArrayBuffer
      urls[path] = URL.createObjectURL(new Blob([buf], { type: entry.mime }))
    } catch {
      /* ignore */
    }
  }
  return urls
}
