import { useEffect, useState } from 'react'
import type { Board } from '../types'
import type { UiTheme } from '../lib/theme'

interface HeaderProps {
  board: Board
  boards: Board[]
  theme: UiTheme
  onToggleTheme: () => void
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
  onAdd: (tab?: string) => void
  onOpenTiers: () => void
  onOpenStats: () => void
  onOpenMenu: () => void
  onSelectBoard: (id: string) => void
  onNewBoard: () => void
  onRenameBoard: (title: string) => void
}

export function Header({
  board,
  boards,
  theme,
  onToggleTheme,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onAdd,
  onOpenTiers,
  onOpenStats,
  onOpenMenu,
  onSelectBoard,
  onNewBoard,
  onRenameBoard,
}: HeaderProps) {
  const [title, setTitle] = useState(board.title)

  useEffect(() => {
    setTitle(board.title)
  }, [board.id, board.title])

  const commitTitle = () => {
    const next = title.trim()
    if (next && next !== board.title) onRenameBoard(next)
    else setTitle(board.title)
  }

  return (
    <header className="no-print sticky top-0 z-30 border-b border-white/10 bg-[#0f1115]/90 backdrop-blur">
      <div className="mx-auto max-w-6xl px-3 pb-2 pt-2.5 sm:px-5 sm:pb-2.5">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-orange-500 text-[11px] font-black tracking-tight text-black">
            RA
          </span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            onBlur={commitTitle}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.currentTarget.blur()
              }
            }}
            aria-label="榜单名称"
            className="min-w-0 flex-1 rounded-lg bg-transparent px-1 py-0.5 text-base font-black tracking-wide text-white outline-none hover:bg-white/5 focus:bg-white/5 sm:text-xl"
          />
          <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[9px] font-semibold text-slate-400 sm:text-[10px]">
            {board.kind === 'character' ? '人物榜' : '作品榜'}
          </span>
          <span className="hidden text-[11px] text-slate-500 md:block">
            {board.items.length} {board.kind === 'character' ? '位角色' : '部作品'}
          </span>
          <button
            type="button"
            aria-label={board.kind === 'character' ? '添加角色' : '添加作品'}
            onClick={() => onAdd(board.kind === 'character' ? 'byWork' : 'search')}
            className="shrink-0 rounded-xl bg-orange-500 px-3 py-2 text-xs font-black text-black hover:brightness-110 sm:px-4 sm:text-sm"
          >
            + 添加<span className="hidden sm:inline">{board.kind === 'character' ? '角色' : '作品'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? '切换到浅色主题' : '切换到深色主题'}
            title={theme === 'dark' ? '切换到浅色主题' : '切换到深色主题'}
            className="shrink-0 rounded-xl border border-white/10 px-2.5 py-2 text-xs text-slate-300 hover:border-white/25 hover:text-white sm:px-3 sm:text-sm"
          >
            {theme === 'dark' ? '☀' : '🌙'}
          </button>
          <button
            type="button"
            onClick={onOpenMenu}
            className="shrink-0 rounded-xl border border-white/10 px-2.5 py-2 text-xs text-slate-300 hover:border-white/25 hover:text-white sm:px-3 sm:text-sm"
          >
            菜单
          </button>
        </div>

        <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <select
            value={board.id}
            onChange={(event) => onSelectBoard(event.target.value)}
            aria-label="切换榜单"
            className="max-w-[190px] shrink-0 rounded-lg border border-white/10 bg-[#151922] px-2 py-1.5 text-[11px] text-slate-300 outline-none focus:border-orange-400/60 sm:max-w-[260px] sm:text-xs"
          >
            {boards.map((item) => (
              <option key={item.id} value={item.id}>
                {item.kind === 'character' ? '[人物] ' : '[作品] '}
                {item.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onNewBoard}
            className="shrink-0 rounded-lg border border-white/10 px-2 py-1.5 text-[11px] text-slate-400 hover:border-white/25 hover:text-white"
          >
            + 新榜
          </button>

          <button
            type="button"
            onClick={onOpenTiers}
            className="shrink-0 rounded-lg border border-white/10 px-2 py-1.5 text-[11px] text-slate-400 hover:border-white/25 hover:text-white"
          >
            档位
          </button>

          <button
            type="button"
            onClick={onOpenStats}
            className="shrink-0 rounded-lg border border-white/10 px-2 py-1.5 text-[11px] text-slate-400 hover:border-white/25 hover:text-white"
          >
            统计
          </button>

          <div className="ml-auto flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="撤销（Ctrl+Z）"
              aria-label="撤销"
              className="rounded-lg border border-white/10 px-2 py-1.5 text-[11px] text-slate-300 hover:border-white/25 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
            >
              ↶ 撤销
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title="重做（Ctrl+Shift+Z）"
              aria-label="重做"
              className="rounded-lg border border-white/10 px-2 py-1.5 text-[11px] text-slate-300 hover:border-white/25 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
            >
              ↷ 重做
            </button>
          </div>
        </div>
      </div>
    </header>
  )
}
