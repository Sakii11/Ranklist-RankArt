export interface SaveResult {
  saved: boolean
  path?: string
  shared?: boolean
}

interface CapacitorWindow {
  Capacitor?: {
    isNativePlatform?: () => boolean
    getPlatform?: () => string
  }
}

function capWindow(): CapacitorWindow {
  return window as unknown as CapacitorWindow
}

export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

export function isCapacitorNative(): boolean {
  return !!capWindow().Capacitor?.isNativePlatform?.()
}

export function isNativeApp(): boolean {
  return isTauri() || isCapacitorNative()
}

function sanitizeName(filename: string): string {
  return filename.replace(/[\\/:*?"<>|]/g, '_')
}

function webDownload(filename: string, blob: Blob): SaveResult {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = sanitizeName(filename)
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10000)
  return { saved: true }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('读取文件失败'))
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : ''
      const comma = result.indexOf(',')
      resolve(comma >= 0 ? result.slice(comma + 1) : result)
    }
    reader.readAsDataURL(blob)
  })
}

async function saveWithTauri(filename: string, blob: Blob): Promise<SaveResult> {
  const [{ invoke }, buffer] = await Promise.all([
    import('@tauri-apps/api/core'),
    blob.arrayBuffer(),
  ])
  const bytes = Array.from(new Uint8Array(buffer))
  const path = await invoke<string | null>('save_file', { filename, bytes })
  return path ? { saved: true, path } : { saved: false }
}

async function saveWithCapacitor(filename: string, blob: Blob): Promise<SaveResult> {
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([
    import('@capacitor/filesystem'),
    import('@capacitor/share'),
  ])
  const data = await blobToBase64(blob)
  const safe = sanitizeName(filename)
  await Filesystem.writeFile({
    path: safe,
    data,
    directory: Directory.Cache,
    recursive: true,
  })
  const uri = await Filesystem.getUri({ path: safe, directory: Directory.Cache })
  await Share.share({
    title: safe,
    files: [uri.uri],
    dialogTitle: '保存或分享文件',
  })
  return { saved: true, path: uri.uri, shared: true }
}

export async function saveBlob(filename: string, blob: Blob): Promise<SaveResult> {
  if (isTauri()) return saveWithTauri(filename, blob)
  if (isCapacitorNative()) return saveWithCapacitor(filename, blob)
  return webDownload(filename, blob)
}

export async function saveText(
  filename: string,
  text: string,
  type = 'application/json',
): Promise<SaveResult> {
  return saveBlob(filename, new Blob([text], { type }))
}

export async function saveCanvas(
  filename: string,
  canvas: HTMLCanvasElement,
): Promise<SaveResult> {
  if (isTauri()) {
    const dataUrl = canvas.toDataURL('image/png')
    const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1)
    const [{ invoke }] = await Promise.all([import('@tauri-apps/api/core')])
    const bytes = Array.from(Uint8Array.from(atob(base64), (char) => char.charCodeAt(0)))
    const path = await invoke<string | null>('save_file', { filename, bytes })
    return path ? { saved: true, path } : { saved: false }
  }

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('图片生成失败')
  return saveBlob(filename, blob)
}
