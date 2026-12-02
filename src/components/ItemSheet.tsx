import { useEffect, useState } from 'react'
import type { BoardKind, Item, Tier } from '../types'
import { TYPE_LABEL } from '../types'
import { contrastText } from '../lib/utils'
import { Modal } from './Modal'
import { RemoteCover } from './RemoteCover'

export function ItemSheet({
  item,
  kind,
  tiers,
  onClose,
  onMove,
  onEdit,
  onDelete,
}: {
  item: Item | null
  kind: BoardKind
  tiers: Tier[]
  onClose: () => void
  onMove: (tierId: string | null) => void
  onEdit: () => void
  onDelete: () => void
}) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const isCharacter = kind === 'character'

  useEffect(() => {
    setConfirmDelete(false)
  }, [item?.id])

  if (!item) return null

  return (
    <Modal
      open
      onClose={onClose}
      title={isCharacter ? '角色操作' : '作品操作'}
      subtitle={item.titleOriginal && item.titleOriginal !== item.title ? item.titleOriginal : undefined}
      size="sm"
      footer={
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              if (!confirmDelete) {
                setConfirmDelete(true)
                return
              }
              onDelete()
              onClose()
            }}
            className={`rounded-xl px-3 py-2 text-sm font-semibold ${
              confirmDelete
                ? 'bg-rose-500 text-white hover:bg-rose-400'
                : 'border border-rose-400/25 text-rose-300 hover:bg-rose-400/10'
            }`}
          >
            {confirmDelete ? '确认删除' : isCharacter ? '删除角色' : '删除作品'}
          </button>
          <button
            type="button"
            onClick={onEdit}
            className="rounded-xl border border-white/10 px-3 py-2 text-sm text-slate-200 hover:bg-white/5"
          >
            编辑信息
          </button>
        </div>
      }
    >
      <div className="flex gap-3">
        <RemoteCover
          src={item.cover}
          alt={item.title}
          className="h-[120px] w-[90px] shrink-0"
          rounded="rounded-xl"
          fit={isCharacter ? 'contain' : 'cover'}
        />
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-bold leading-snug text-slate-100">{item.title}</h3>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
            {isCharacter ? (
              <>
                {item.workTitle ? (
                  <span className="max-w-full truncate rounded bg-white/5 px-1 py-0.5">
                    {item.workTitle}
                  </span>
                ) : null}
                {item.role ? (
                  <span className="rounded bg-white/5 px-1 py-0.5">{item.role}</span>
                ) : null}
                {item.collects ? <span>收藏 {item.collects}</span> : null}
                {item.gender ? (
                  <span>
                    {item.gender === 'male' ? '男' : item.gender === 'female' ? '女' : item.gender}
                  </span>
                ) : null}
              </>
            ) : (
              <>
                {item.year ? <span>{item.year}</span> : null}
                {item.type ? (
                  <span className="rounded bg-white/5 px-1 py-0.5">{TYPE_LABEL[item.type]}</span>
                ) : null}
                {item.score ? (
                  <span className="text-amber-400/80">★ {item.score.toFixed(1)}</span>
                ) : null}
              </>
            )}
            <span className="rounded bg-white/5 px-1 py-0.5">
              {item.source === 'bangumi' ? 'Bangumi' : '手动'}
            </span>
          </div>
          {isCharacter && item.actors && item.actors.length > 0 ? (
            <p className="mt-1 text-[10px] text-slate-500">
              CV：{item.actors.join(' / ')}
            </p>
          ) : null}
          {item.summary ? (
            <p className="mt-2 line-clamp-3 text-[10px] leading-relaxed text-slate-500">
              {item.summary}
            </p>
          ) : null}
          {item.tags && item.tags.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1">
              {item.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-white/5 px-1.5 py-0.5 text-[9px] text-slate-300"
                >
                  #{tag}
                </span>
              ))}
            </div>
          ) : null}
          {item.note ? (
            <div className="mt-2 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5 text-[10px] leading-relaxed text-slate-300">
              <span className="text-slate-500">备注：</span>
              {item.note}
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-4">
        <p className="mb-2 text-xs text-slate-400">移动到</p>
        <div className="grid grid-cols-2 gap-1.5">
          {tiers.map((tier) => {
            const active = item.tierId === tier.id
            return (
              <button
                key={tier.id}
                type="button"
                onClick={() => {
                  onMove(tier.id)
                  onClose()
                }}
                className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs font-semibold ${
                  active
                    ? 'border-white/25 bg-white/10 text-white'
                    : 'border-white/10 bg-white/[0.02] text-slate-300 hover:bg-white/5'
                }`}
              >
                <span
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[10px] font-black"
                  style={{ backgroundColor: tier.color, color: contrastText(tier.color) }}
                >
                  {tier.label.slice(0, 1)}
                </span>
                <span className="min-w-0 flex-1 truncate">{tier.label}</span>
                {active ? <span className="text-emerald-300">✓</span> : null}
              </button>
            )
          })}
          <button
            type="button"
            onClick={() => {
              onMove(null)
              onClose()
            }}
            className={`col-span-2 flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs font-semibold ${
              item.tierId === null
                ? 'border-white/25 bg-white/10 text-white'
                : 'border-white/10 bg-white/[0.02] text-slate-300 hover:bg-white/5'
            }`}
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-600 text-[10px] font-black text-white">
              待
            </span>
            <span className="flex-1">待排序</span>
            {item.tierId === null ? <span className="text-emerald-300">✓</span> : null}
          </button>
        </div>
      </div>
    </Modal>
  )
}
