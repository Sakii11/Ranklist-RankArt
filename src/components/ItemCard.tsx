import { useEffect, useState, type ReactNode } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { BoardKind, Item } from '../types'
import { TYPE_COLOR, TYPE_LABEL } from '../types'
import { ROLE_COLOR } from '../lib/characters'
import { hueOf } from '../lib/utils'

function Cover({ item, kind }: { item: Item; kind: BoardKind }) {
  const [plain, setPlain] = useState(false)
  const [broken, setBroken] = useState(false)
  const [bgBroken, setBgBroken] = useState(false)
  const hue = hueOf(item.id)
  const showImage = !!item.cover && !broken
  const isData = !!item.cover && item.cover.startsWith('data:')
  const isCharacter = kind === 'character'
  const badgeLabel = isCharacter ? item.role : item.type ? TYPE_LABEL[item.type] : ''
  const badgeColor = isCharacter
    ? item.role
      ? ROLE_COLOR[item.role] ?? '#64748b'
      : '#64748b'
    : item.type
      ? TYPE_COLOR[item.type] ?? '#64748b'
      : '#64748b'

  useEffect(() => {
    setPlain(false)
    setBroken(false)
    setBgBroken(false)
  }, [item.cover])

  return (
    <div className="relative aspect-[3/4] w-full overflow-hidden rounded-lg bg-[#0f1218]">
      {showImage && isCharacter && !bgBroken ? (
        <img
          key={`bg-${isData ? 'data' : plain ? 'plain' : 'cors'}`}
          src={item.cover}
          alt=""
          aria-hidden="true"
          loading="lazy"
          draggable={false}
          crossOrigin={plain || isData ? undefined : 'anonymous'}
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-45 blur-md"
          onError={() => setBgBroken(true)}
        />
      ) : null}
      {showImage ? (
        <img
          key={isData ? 'data' : plain ? 'plain' : 'cors'}
          src={item.cover}
          alt={item.title}
          loading="lazy"
          draggable={false}
          crossOrigin={plain || isData ? undefined : 'anonymous'}
          referrerPolicy="no-referrer"
          className={`absolute inset-0 h-full w-full ${isCharacter ? 'object-contain' : 'object-cover'}`}
          onError={() => {
            if (!plain) setPlain(true)
            else setBroken(true)
          }}
        />
      ) : (
        <div
          className="flex h-full w-full items-center justify-center"
          style={{
            background: `linear-gradient(135deg, hsl(${hue} 48% 38%), hsl(${(hue + 42) % 360} 48% 22%))`,
          }}
        >
          <span className="text-xl font-black text-white/85">{item.title.slice(0, 1)}</span>
        </div>
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-black/65 to-transparent" />
      {badgeLabel ? (
        <span
          className="absolute bottom-1 left-1 rounded px-1 py-0.5 text-[9px] font-bold text-white/95"
          style={{ backgroundColor: `${badgeColor}cc` }}
        >
          {badgeLabel}
        </span>
      ) : null}
    </div>
  )
}

export function CardView({
  item,
  kind,
  handle,
  overlay = false,
  onClick,
  selectable = false,
  selected = false,
}: {
  item: Item
  kind: BoardKind
  handle?: ReactNode
  overlay?: boolean
  onClick?: () => void
  selectable?: boolean
  selected?: boolean
}) {
  return (
    <div
      className={`group item-card-view relative w-[78px] shrink-0 sm:w-[104px] ${
        overlay ? 'rotate-2 scale-105' : ''
      }`}
    >
      <div
        className={`item-card-inner overflow-hidden rounded-xl border bg-[#151922] shadow-lg shadow-black/30 ${
          selected ? 'border-orange-400 ring-2 ring-orange-400/60' : 'border-white/10'
        }`}
      >
        <button
          type="button"
          aria-label={`${selectable ? '选择' : '查看'} ${item.title}`}
          aria-pressed={selectable ? selected : undefined}
          className="block w-full text-left"
          onClick={onClick}
        >
          <Cover item={item} kind={kind} />
          <div className="px-1.5 pb-1.5 pt-1">
            <div className="item-title line-clamp-2 min-h-[2.4em] text-[10.5px] font-semibold leading-[1.2] text-slate-100 sm:text-[11px]">
              {item.title}
            </div>
            <div className="item-meta mt-0.5 flex items-center gap-1 truncate text-[9px] text-slate-500">
              {kind === 'character' ? (
                <span className="truncate">{item.workTitle || 'Bangumi 角色'}</span>
              ) : (
                <>
                  {item.year ? <span>{item.year}</span> : null}
                  {item.score ? <span className="text-amber-400/80">★{item.score.toFixed(1)}</span> : null}
                </>
              )}
            </div>
          </div>
        </button>
      </div>
      {selectable ? (
        <span
          className={`absolute left-1 top-1 z-10 flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-black ${
            selected
              ? 'border-orange-300 bg-orange-500 text-black'
              : 'border-white/60 bg-black/45 text-transparent'
          }`}
        >
          ✓
        </span>
      ) : null}
      {handle}
    </div>
  )
}

export function ItemCard({
  item,
  kind,
  onOpen,
  selectionMode = false,
  selected = false,
  onToggleSelect,
}: {
  item: Item
  kind: BoardKind
  onOpen: (item: Item) => void
  selectionMode?: boolean
  selected?: boolean
  onToggleSelect?: (id: string) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    data: { tierId: item.tierId, type: 'item' },
    disabled: selectionMode,
  })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-testid={`item-${item.id}`}
      data-selected={selected ? 'true' : 'false'}
      className={`relative ${isDragging ? 'z-10 opacity-30' : ''}`}
    >
      <CardView
        item={item}
        kind={kind}
        selected={selected}
        selectable={selectionMode}
        onClick={() => {
          if (selectionMode) onToggleSelect?.(item.id)
          else onOpen(item)
        }}
        handle={
          selectionMode ? undefined : (
            <button
              type="button"
              data-drag-handle
              {...attributes}
              {...listeners}
              aria-label={`拖动 ${item.title}`}
              className="absolute right-1 top-1 flex h-6 w-6 touch-none items-center justify-center rounded-md bg-black/50 text-[12px] leading-none text-white/85 backdrop-blur hover:bg-black/70"
            >
              ⠿
            </button>
          )
        }
      />
    </div>
  )
}
