import { useEffect, useState } from 'react'
import type { BoardKind } from '../types'
import { Modal } from './Modal'

export function NewBoardDialog({
  open,
  initialName,
  onClose,
  onCreate,
}: {
  open: boolean
  initialName: string
  onClose: () => void
  onCreate: (title: string, kind: BoardKind) => void
}) {
  const [name, setName] = useState(initialName)
  const [kind, setKind] = useState<BoardKind>('work')

  useEffect(() => {
    if (open) {
      setName(initialName)
      setKind('work')
    }
  }, [open, initialName])

  const create = () => {
    const title = name.trim()
    if (!title) return
    onCreate(title, kind)
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="新建榜单"
      subtitle="选择榜单类型；创建后类型固定"
      size="sm"
      footer={
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/10 px-3 py-2 text-sm text-slate-300 hover:bg-white/5"
          >
            取消
          </button>
          <button
            type="button"
            data-testid="new-board-create"
            onClick={create}
            disabled={!name.trim()}
            className="rounded-xl bg-orange-500 px-4 py-2 text-sm font-black text-black hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
          >
            创建
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-3" data-testid="new-board-dialog">
        <div>
          <label className="mb-1 block text-xs text-slate-400">榜单名称</label>
          <input
            autoFocus
            data-testid="new-board-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') create()
            }}
            className="w-full rounded-xl border border-white/10 bg-[#0f1218] px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-orange-400/70"
          />
        </div>

        <div>
          <p className="mb-1 text-xs text-slate-400">类型</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="board-kind-work"
              aria-pressed={kind === 'work'}
              onClick={() => setKind('work')}
              className={`rounded-xl border p-3 text-left ${
                kind === 'work'
                  ? 'border-orange-400/70 bg-orange-400/[0.08]'
                  : 'border-white/10 bg-white/[0.02] hover:border-white/25'
              }`}
            >
              <div className="text-lg">▦</div>
              <div className="mt-1 text-sm font-bold text-slate-100">作品榜</div>
              <div className="mt-0.5 text-[10px] leading-relaxed text-slate-500">
                动画 / 漫画 / 小说 / 游戏
              </div>
            </button>
            <button
              type="button"
              data-testid="board-kind-character"
              aria-pressed={kind === 'character'}
              onClick={() => setKind('character')}
              className={`rounded-xl border p-3 text-left ${
                kind === 'character'
                  ? 'border-orange-400/70 bg-orange-400/[0.08]'
                  : 'border-white/10 bg-white/[0.02] hover:border-white/25'
              }`}
            >
              <div className="text-lg">☺</div>
              <div className="mt-1 text-sm font-bold text-slate-100">人物榜</div>
              <div className="mt-0.5 text-[10px] leading-relaxed text-slate-500">
                按作品选角色，或直接搜人物
              </div>
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
