import type { Board } from '../types'
import { saveText, type SaveResult } from './platform'
import { sanitizeFilename } from './utils'

export async function downloadBoardJson(board: Board): Promise<SaveResult> {
  const payload = {
    format: 'acgn-rank',
    version: 1,
    exportedAt: new Date().toISOString(),
    board,
  }
  return saveText(
    `${sanitizeFilename(board.title)}-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(payload, null, 2),
    'application/json',
  )
}

export async function downloadAllBoards(
  boards: Board[],
  activeBoardId: string,
): Promise<SaveResult> {
  const payload = {
    format: 'acgn-rank',
    version: 2,
    exportedAt: new Date().toISOString(),
    boards,
    activeBoardId,
  }
  return saveText(
    `RankArt榜单备份-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(payload, null, 2),
    'application/json',
  )
}

export function parseImport(text: string): unknown[] {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('不是有效的 JSON 文件')
  }

  if (!data || typeof data !== 'object') throw new Error('文件内容为空')
  const record = data as Record<string, unknown>

  if (record.format === 'acgn-rank' && record.board) return [record.board]
  if (Array.isArray(record.boards)) return record.boards
  if (record.board) return [record.board]
  if (Array.isArray(data)) return data
  if (record.title && record.tiers) return [record]

  throw new Error('无法识别的榜单文件格式')
}
