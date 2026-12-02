import { useEffect, useMemo, useState } from 'react'
import type { Board } from '../types'
import { formatBytes } from '../lib/utils'
import { Modal } from './Modal'
import { RemoteCover } from './RemoteCover'

interface CoverEntry {
  boardId: string
  boardTitle: string
  itemId: string
  title: string
  cover: string
  bytes: number
}

export function StorageDialog({
  open,
  boards,
  activeBoardId,
  onClose,
  onClearCover,
  onClearAll,
}: {
  open: boolean
  boards: Board[]
  activeBoardId: string
  onClose: () => void
  onClearCover: (boardId: string, itemId: string) => number
  onClearAll: () => number
}) {
  const [confirmAll, setConfirmAll] = useState(false)

  useEffect(() => {
    if (open) setConfirmAll(false)
  }, [open])

  const entries = useMemo(() => {
    const list: CoverEntry[] = []
    for (const board of boards) {
      for (const item of board.items) {
        if (!item.cover?.startsWith('data:')) continue
        const comma = item.cover.indexOf(',')
        const base64 = comma >= 0 ? item.cover.slice(comma + 1) : ''
        list.push({
          boardId: board.id,
          boardTitle: board.title,
          itemId: item.id,
          title: item.title,
          cover: item.cover,
          bytes: Math.floor(base64.length * 0.75),
        })
      }
    }
    return list
  }, [boards])

  const totalBytes = entries.reduce((sum, entry) => sum + entry.bytes, 0)
  const totalItems = boards.reduce((sum, board) => sum + board.items.length, 0)
  const totalDataBytes = new Blob([JSON.stringify(boards)]).size

  const boardStats = boards.map((board) => {
    const localCovers = board.items.filter((item) => item.cover?.startsWith('data:'))
    const localBytes = localCovers.reduce((sum, item) => {
      const cover = item.cover ?? ''
      const comma = cover.indexOf(',')
      const base64 = comma >= 0 ? cover.slice(comma + 1) : ''
      return sum + Math.floor(base64.length * 0.75)
    }, 0)
    return {
      board,
      items: board.items.length,
      localCovers: localCovers.length,
      localBytes,
      dataBytes: new Blob([JSON.stringify(board)]).size,
    }
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="存储明细 / 清理"
      subtitle="查看各榜单占用，清理本地封面上传的图片"
      size="md"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            data-testid="clear-all-covers"
            onClick={() => {
              if (!confirmAll) {
                setConfirmAll(true)
                return
              }
              onClearAll()
              setConfirmAll(false)
            }}
            disabled={entries.length === 0}
            className={`rounded-xl px-3 py-2 text-sm font-semibold ${
              confirmAll
                ? 'bg-rose-500 text-white hover:bg-rose-400'
                : 'border border-rose-400/25 text-rose-300 hover:bg-rose-400/10'
            } disabled:cursor-not-allowed disabled:opacity-40`}
          >
            {confirmAll ? '确认清除全部' : '清除全部本地封面'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-orange-500 px-4 py-2 text-sm font-black text-black hover:brightness-110"
          >
            关闭
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-3" data-testid="storage-dialog">
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
          <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-500">
            <div>
              榜单数
              <p className="mt-0.5 text-sm font-black text-slate-100">{boards.length}</p>
            </div>
            <div>
              作品总数
              <p className="mt-0.5 text-sm font-black text-slate-100">{totalItems}</p>
            </div>
            <div>
              榜单数据
              <p className="mt-0.5 text-sm font-black text-slate-100">
                {formatBytes(totalDataBytes)}
              </p>
            </div>
            <div>
              本地封面
              <p className="mt-0.5 text-sm font-black text-slate-100">
                {entries.length} 张 · {formatBytes(totalBytes)}
              </p>
            </div>
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
            估算值，不含浏览器额外开销；本地封面已包含在榜单数据里。
          </p>
        </div>

        <div>
          <h3 className="mb-1.5 text-xs font-bold text-slate-200">各榜单</h3>
          <div className="flex flex-col gap-1">
            {boardStats.map((stat) => (
              <div
                key={stat.board.id}
                className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 rounded-lg border border-white/10 bg-white/[0.02] px-2.5 py-1.5"
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate text-[11px] text-slate-300">
                    {stat.board.title}
                  </span>
                  {stat.board.id === activeBoardId ? (
                    <span className="shrink-0 rounded-full bg-orange-500/15 px-1.5 py-0.5 text-[9px] text-orange-300">
                      当前
                    </span>
                  ) : null}
                </div>
                <span className="shrink-0 text-[10px] text-slate-500">
                  {stat.items} 部 · 封面 {stat.localCovers} 张 · {formatBytes(stat.dataBytes)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div>
          <h3 className="text-xs font-bold text-slate-200">本地封面明细</h3>
          <p className="mt-0.5 text-[10px] leading-relaxed text-slate-500">
            本地封面 {entries.length} 张 · 约 {formatBytes(totalBytes)}；清除后作品保留，封面会变为占位图，可以用撤销恢复。
          </p>
        </div>

        {entries.length === 0 ? (
          <div className="rounded-xl border border-white/5 bg-white/[0.02] px-4 py-8 text-center text-xs text-slate-500">
            没有本地封面需要清理。
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {entries.map((entry) => (
              <div
                key={`${entry.boardId}:${entry.itemId}`}
                className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] p-2"
              >
                <RemoteCover
                  src={entry.cover}
                  alt={entry.title}
                  className="h-12 w-9 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-slate-200">
                    {entry.title}
                  </div>
                  <div className="truncate text-[10px] text-slate-500">
                    {entry.boardTitle} · {formatBytes(entry.bytes)}
                  </div>
                </div>
                <button
                  type="button"
                  data-testid={`clear-cover-${entry.itemId}`}
                  onClick={() => onClearCover(entry.boardId, entry.itemId)}
                  className="shrink-0 rounded-lg border border-rose-400/25 px-2.5 py-1.5 text-[10px] text-rose-300 hover:bg-rose-400/10"
                >
                  清除
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}
