import type { Board, Item, Tier } from '../types'
import { TYPE_COLOR, TYPE_LABEL } from '../types'
import { ROLE_COLOR } from './characters'
import { saveCanvas, type SaveResult } from './platform'
import { contrastText, hueOf, sanitizeFilename } from './utils'

const W = 1400
const PAD = 48
const HEADER_H = 136
const FOOTER_H = 56
const LABEL_W = 132
const ROW_PAD = 16
const ROW_GAP = 14
const CARD_W = 108
const COVER_H = 144
const CARD_H = COVER_H + 54
const CHARACTER_CARD_H = COVER_H + 70
const GAP = 10
const MIN_ROW_H = 176
const FONT = '"Microsoft YaHei", "PingFang SC", system-ui, sans-serif'

export type ExportTheme = 'dark' | 'light'

export interface ExportOptions {
  theme?: ExportTheme
  includeCovers?: boolean
  includePool?: boolean
  onProgress?: (done: number, total: number) => void
}

interface Palette {
  background: string
  row: string
  border?: string
  title: string
  meta: string
  empty: string
  footer: string
  subtitle: string
}

const PALETTES: Record<ExportTheme, Palette> = {
  dark: {
    background: '#0f1115',
    row: '#171b24',
    title: '#e8eaf0',
    meta: '#8b93a3',
    empty: '#4b5563',
    footer: '#6b7280',
    subtitle: '#9aa3b2',
  },
  light: {
    background: '#ffffff',
    row: '#f5f6f8',
    border: '#e5e7eb',
    title: '#111827',
    meta: '#6b7280',
    empty: '#9ca3af',
    footer: '#9ca3af',
    subtitle: '#4b5563',
  },
}

interface Row {
  key: string
  label: string
  color: string
  items: Item[]
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

function fillRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
) {
  roundRectPath(ctx, x, y, w, h, r)
  ctx.fillStyle = fill
  ctx.fill()
}

function strokeRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  stroke: string,
) {
  roundRectPath(ctx, x, y, w, h, r)
  ctx.strokeStyle = stroke
  ctx.lineWidth = 1
  ctx.stroke()
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const chars = [...text]
  const lines: string[] = []
  let current = ''

  for (const char of chars) {
    const next = current + char
    if (ctx.measureText(next).width > maxWidth && current) {
      lines.push(current)
      current = char
      if (lines.length === maxLines) break
    } else {
      current = next
    }
  }

  if (lines.length < maxLines && current) lines.push(current)
  if (lines.length === maxLines && lines[maxLines - 1] !== current) {
    let last = lines[maxLines - 1]
    while (last && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1)
    if (last !== lines[maxLines - 1]) lines[maxLines - 1] = `${last}…`
  }

  return lines.slice(0, maxLines)
}

const imageCache = new Map<string, HTMLImageElement | null>()

function loadImage(url: string): Promise<HTMLImageElement | null> {
  const cached = imageCache.get(url)
  if (cached !== undefined) return Promise.resolve(cached)

  return new Promise((resolve) => {
    const img = new Image()
    let settled = false
    const finish = (value: HTMLImageElement | null) => {
      if (settled) return
      settled = true
      imageCache.set(url, value)
      resolve(value)
    }
    const timer = window.setTimeout(() => finish(null), 9000)
    if (!url.startsWith('data:')) img.crossOrigin = 'anonymous'
    img.referrerPolicy = 'no-referrer'
    img.onload = () => {
      window.clearTimeout(timer)
      finish(img)
    }
    img.onerror = () => {
      window.clearTimeout(timer)
      finish(null)
    }
    img.src = url
  })
}

function drawCard(
  ctx: CanvasRenderingContext2D,
  item: Item,
  x: number,
  y: number,
  image: HTMLImageElement | null,
  includeCovers: boolean,
  palette: Palette,
  kind: 'work' | 'character',
) {
  ctx.save()
  roundRectPath(ctx, x, y, CARD_W, COVER_H, 10)
  ctx.clip()

  if (includeCovers && image && image.width > 0 && image.height > 0) {
    if (kind === 'character') {
      // 模糊铺底 + 完整角色图，避免竖图被裁掉
      const bgScale = Math.max(CARD_W / image.width, COVER_H / image.height)
      const bw = CARD_W / bgScale
      const bh = COVER_H / bgScale
      ctx.save()
      ctx.globalAlpha = 0.45
      ctx.filter = 'blur(8px)'
      ctx.drawImage(
        image,
        (image.width - bw) / 2,
        (image.height - bh) / 2,
        bw,
        bh,
        x,
        y,
        CARD_W,
        COVER_H,
      )
      ctx.filter = 'none'
      ctx.globalAlpha = 1
      ctx.restore()

      ctx.fillStyle = 'rgba(0,0,0,.18)'
      ctx.fillRect(x, y, CARD_W, COVER_H)

      const scale = Math.min(CARD_W / image.width, COVER_H / image.height)
      const dw = image.width * scale
      const dh = image.height * scale
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(image, x + (CARD_W - dw) / 2, y + (COVER_H - dh) / 2, dw, dh)
    } else {
      const scale = Math.max(CARD_W / image.width, COVER_H / image.height)
      const sw = CARD_W / scale
      const sh = COVER_H / scale
      const sx = (image.width - sw) / 2
      const sy = (image.height - sh) / 2
      ctx.drawImage(image, sx, sy, sw, sh, x, y, CARD_W, COVER_H)
    }
  } else {
    const hue = hueOf(item.id)
    const gradient = ctx.createLinearGradient(x, y, x + CARD_W, y + COVER_H)
    gradient.addColorStop(0, `hsl(${hue} 48% 38%)`)
    gradient.addColorStop(1, `hsl(${(hue + 42) % 360} 48% 22%)`)
    ctx.fillStyle = gradient
    ctx.fillRect(x, y, CARD_W, COVER_H)
    ctx.fillStyle = 'rgba(255,255,255,.85)'
    ctx.font = `900 34px ${FONT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(item.title.slice(0, 1), x + CARD_W / 2, y + COVER_H / 2)
  }
  ctx.restore()

  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'

  if (kind === 'character') {
    if (item.role) {
      const label = item.role
      ctx.font = `700 11px ${FONT}`
      const width = ctx.measureText(label).width + 10
      ctx.globalAlpha = 0.88
      fillRoundRect(ctx, x + 6, y + COVER_H - 20, width, 15, 4, ROLE_COLOR[label] ?? '#64748b')
      ctx.globalAlpha = 1
      ctx.fillStyle = '#ffffff'
      ctx.fillText(label, x + 11, y + COVER_H - 16)
    }
  } else if (item.type) {
    const label = TYPE_LABEL[item.type] ?? '其他'
    ctx.font = `700 11px ${FONT}`
    const width = ctx.measureText(label).width + 10
    ctx.globalAlpha = 0.88
    fillRoundRect(ctx, x + 6, y + COVER_H - 20, width, 15, 4, TYPE_COLOR[item.type] ?? '#64748b')
    ctx.globalAlpha = 1
    ctx.fillStyle = '#ffffff'
    ctx.fillText(label, x + 11, y + COVER_H - 16)
  }

  ctx.fillStyle = palette.title
  ctx.font = `600 14px ${FONT}`
  const lines = wrapText(ctx, item.title, CARD_W, 2)
  lines.forEach((line, index) => {
    ctx.fillText(line, x, y + COVER_H + 8 + index * 17)
  })

  if (kind === 'character') {
    const workLine = wrapText(ctx, item.workTitle || '作品未填写', CARD_W, 1)[0] ?? ''
    ctx.fillStyle = palette.meta
    ctx.font = `400 11px ${FONT}`
    ctx.fillText(workLine, x, y + COVER_H + 8 + lines.length * 17 + 1)
    const cv = item.actors && item.actors.length > 0
      ? `CV ${item.actors.slice(0, 2).join(' / ')}`
      : ''
    if (cv) {
      ctx.font = `400 10px ${FONT}`
      ctx.fillStyle = palette.meta
      ctx.fillText(cv, x, y + COVER_H + 8 + lines.length * 17 + 14)
    }
  } else {
    const meta = [
      item.year ? String(item.year) : '',
      item.score ? `★${item.score.toFixed(1)}` : '',
    ]
      .filter(Boolean)
      .join(' · ')
    if (meta) {
      ctx.fillStyle = palette.meta
      ctx.font = `400 11px ${FONT}`
      ctx.fillText(meta, x, y + COVER_H + 8 + lines.length * 17 + 2)
    }
  }
}

export async function exportBoardPng(
  board: Board,
  options: ExportOptions = {},
): Promise<SaveResult> {
  if (document.fonts) await document.fonts.ready
  imageCache.clear()

  const theme = options.theme ?? 'dark'
  const includeCovers = options.includeCovers ?? true
  const includePool = options.includePool ?? true
  const palette = PALETTES[theme]
  const kind = board.kind
  const cardH = kind === 'character' ? CHARACTER_CARD_H : CARD_H
  const unit = kind === 'character' ? '位角色' : '部作品'

  const rows: Row[] = board.tiers.map((tier: Tier) => ({
    key: tier.id,
    label: tier.label,
    color: tier.color,
    items: board.items.filter((item) => item.tierId === tier.id),
  }))

  const unranked = board.items.filter(
    (item) => !item.tierId || !board.tiers.some((t) => t.id === item.tierId),
  )
  if (includePool && unranked.length > 0) {
    rows.push({ key: '__pool', label: '待排序', color: '#475569', items: unranked })
  }

  const contentW = W - PAD * 2 - ROW_PAD * 2 - LABEL_W - 18
  const columns = Math.max(1, Math.floor((contentW + GAP) / (CARD_W + GAP)))

  const layout = rows.map((row) => {
    const lineCount = Math.max(1, Math.ceil(row.items.length / columns))
    const rowH = Math.max(
      MIN_ROW_H,
      lineCount * cardH + (lineCount - 1) * GAP + ROW_PAD * 2,
    )
    return { row, rowH, lineCount }
  })

  const baseHeight =
    HEADER_H +
    PAD +
    layout.reduce((sum, item) => sum + item.rowH + ROW_GAP, 0) -
    ROW_GAP +
    FOOTER_H +
    PAD
  const height = Math.max(baseHeight, HEADER_H + FOOTER_H + PAD * 2 + 120)

  if (height > 16000) {
    throw new Error(`作品太多，画布会超出浏览器限制。请先导出 JSON 或分成多个榜单。`)
  }

  const scale = height * 2 <= 16000 ? 2 : 1
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(W * scale)
  canvas.height = Math.round(height * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('浏览器不支持 Canvas')
  ctx.scale(scale, scale)

  ctx.fillStyle = palette.background
  ctx.fillRect(0, 0, W, height)

  // header
  fillRoundRect(ctx, PAD, PAD, 46, 46, 10, '#f97316')
  ctx.fillStyle = '#111318'
  ctx.font = `900 18px ${FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('RA', PAD + 23, PAD + 24)

  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = palette.title
  ctx.font = `900 46px ${FONT}`
  ctx.fillText(board.title, PAD + 64, PAD + 36)

  ctx.fillStyle = palette.subtitle
  ctx.font = `400 20px ${FONT}`
  ctx.fillText(`夯 → 拉 · ${board.items.length} ${unit}`, PAD + 64, PAD + 72)

  ctx.textAlign = 'right'
  ctx.fillStyle = palette.footer
  ctx.font = `400 15px ${FONT}`
  ctx.fillText(new Date().toLocaleDateString('zh-CN'), W - PAD, PAD + 30)
  ctx.textAlign = 'left'

  // preload covers
  if (includeCovers) {
    const urls = [
      ...new Set(board.items.map((item) => item.cover).filter(Boolean) as string[]),
    ]
    for (let index = 0; index < urls.length; index += 8) {
      await Promise.all(urls.slice(index, index + 8).map((url) => loadImage(url)))
      options.onProgress?.(Math.min(index + 8, urls.length), urls.length)
    }
  }

  let y = HEADER_H + PAD
  for (const { row, rowH } of layout) {
    fillRoundRect(ctx, PAD, y, W - PAD * 2, rowH, 18, palette.row)
    if (palette.border) {
      strokeRoundRect(ctx, PAD, y, W - PAD * 2, rowH, 18, palette.border)
    }

    const labelX = PAD + ROW_PAD
    const labelY = y + ROW_PAD
    const labelH = rowH - ROW_PAD * 2
    fillRoundRect(ctx, labelX, labelY, LABEL_W, labelH, 14, row.color)

    const labelText = contrastText(row.color)
    let fontSize = 28
    ctx.font = `900 ${fontSize}px ${FONT}`
    while (ctx.measureText(row.label).width > LABEL_W - 20 && fontSize > 14) {
      fontSize -= 2
      ctx.font = `900 ${fontSize}px ${FONT}`
    }

    ctx.fillStyle = labelText
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(row.label, labelX + LABEL_W / 2, labelY + labelH / 2 - 8)

    ctx.font = `600 14px ${FONT}`
    ctx.fillStyle =
      labelText === '#ffffff' ? 'rgba(255,255,255,.72)' : 'rgba(0,0,0,.62)'
    ctx.fillText(`${row.items.length} ${kind === 'character' ? '位' : '部'}`, labelX + LABEL_W / 2, labelY + labelH / 2 + 20)

    const startX = labelX + LABEL_W + 18
    const startY = y + ROW_PAD

    if (row.items.length === 0) {
      ctx.fillStyle = palette.empty
      ctx.font = `500 16px ${FONT}`
      ctx.fillText('空', startX + contentW / 2, y + rowH / 2)
    } else {
      row.items.forEach((item, index) => {
        const col = index % columns
        const line = Math.floor(index / columns)
        const x = startX + col * (CARD_W + GAP)
        const itemY = startY + line * (cardH + GAP)
        drawCard(
          ctx,
          item,
          x,
          itemY,
          item.cover ? imageCache.get(item.cover) ?? null : null,
          includeCovers,
          palette,
          kind,
        )
      })
    }

    y += rowH + ROW_GAP
  }

  // footer
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = palette.footer
  ctx.font = `400 13px ${FONT}`
  ctx.fillText('数据来源 Bangumi · 本地生成 · 非商业用途', PAD, height - PAD - 10)
  ctx.textAlign = 'right'
  ctx.fillText(`${board.items.length} ${unit}`, W - PAD, height - PAD - 10)
  ctx.textAlign = 'left'

  const filename = `${sanitizeFilename(board.title)}-${new Date().toISOString().slice(0, 10)}-${theme === 'light' ? '浅色' : '深色'}.png`
  return saveCanvas(filename, canvas)
}
