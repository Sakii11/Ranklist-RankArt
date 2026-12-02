const TARGET_W = 360
const TARGET_H = 480
const MAX_FILE = 8 * 1024 * 1024
const MAX_DATA = 260_000

async function loadSource(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file)
    } catch {
      /* fall through */
    }
  }

  const url = URL.createObjectURL(file)
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error('图片读取失败'))
      img.src = url
    })
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

export async function fileToCoverDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('请选择图片文件')
  if (file.size > MAX_FILE) throw new Error('图片超过 8MB，请换一张')

  const source = await loadSource(file)
  const sourceW = source.width
  const sourceH = source.height
  if (!sourceW || !sourceH) throw new Error('图片尺寸无效')

  const canvas = document.createElement('canvas')
  canvas.width = TARGET_W
  canvas.height = TARGET_H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('浏览器不支持 Canvas')

  const scale = Math.max(TARGET_W / sourceW, TARGET_H / sourceH)
  const cropW = TARGET_W / scale
  const cropH = TARGET_H / scale
  ctx.drawImage(
    source as CanvasImageSource,
    (sourceW - cropW) / 2,
    (sourceH - cropH) / 2,
    cropW,
    cropH,
    0,
    0,
    TARGET_W,
    TARGET_H,
  )

  let data = canvas.toDataURL('image/webp', 0.82)
  if (!data.startsWith('data:image/webp')) {
    data = canvas.toDataURL('image/jpeg', 0.82)
  }
  if (data.length > 180_000) {
    data = canvas.toDataURL('image/jpeg', 0.7)
  }
  if (data.length > MAX_DATA) {
    throw new Error('压缩后仍然太大，请换一张更小的图片')
  }

  if ('close' in source) source.close()
  return data
}
