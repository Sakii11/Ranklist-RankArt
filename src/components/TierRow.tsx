import { useDroppable } from '@dnd-kit/core'
import { SortableContext, rectSortingStrategy, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { BoardKind, Item, Tier } from '../types'
import { contrastText } from '../lib/utils'
import { ItemCard } from './ItemCard'

export function TierRow({
  tier,
  items,
  kind,
  onOpenItem,
  onToggleCollapse,
  filtering = false,
  selectionMode = false,
  selectedIds,
  onToggleSelect,
}: {
  tier: Tier
  items: Item[]
  kind: BoardKind
  onOpenItem: (item: Item) => void
  onToggleCollapse: (id: string) => void
  filtering?: boolean
  selectionMode?: boolean
  selectedIds?: Set<string>
  onToggleSelect?: (id: string) => void
}) {
  const { setNodeRef: setDroppableRef, isOver } = useDroppable({ id: `tier:${tier.id}` })
  const {
    attributes,
    listeners,
    setNodeRef: setSortableRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: tier.id, data: { type: 'tier' } })
  const text = contrastText(tier.color)
  const collapsed = tier.collapsed === true

  const setRefs = (node: HTMLDivElement | null) => {
    setDroppableRef(node)
    setSortableRef(node)
  }

  return (
    <div
      ref={setRefs}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-testid={`tier-${tier.id}`}
      className={`tier-row flex gap-1.5 rounded-2xl border p-1.5 transition-colors sm:gap-2.5 sm:p-2 ${
        isOver ? 'border-orange-400/70 bg-orange-400/[0.05]' : 'border-white/5 bg-white/[0.02]'
      } ${isDragging ? 'relative z-10 opacity-60' : ''}`}
    >
      <div
        className="tier-label relative flex w-14 shrink-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-center sm:w-[118px] sm:px-3"
        style={{ backgroundColor: tier.color, color: text }}
        onClick={(event) => {
          if ((event.target as HTMLElement).closest('button')) return
          onToggleCollapse(tier.id)
        }}
      >
        <button
          type="button"
          {...attributes}
          {...listeners}
          data-testid={`grip-${tier.id}`}
          aria-label={`拖动档位 ${tier.label}`}
          title="拖动调整档位顺序"
          className="absolute left-1 top-1 flex h-5 w-5 touch-none items-center justify-center rounded bg-black/20 text-[11px] leading-none opacity-80 hover:opacity-100"
        >
          ⠿
        </button>
        <span className="break-words text-[13px] font-black leading-tight sm:text-lg">
          {tier.label}
        </span>
        <span
          className="rounded-full px-1.5 py-0.5 text-[9px] font-semibold sm:text-[10px]"
          style={{ backgroundColor: `${text}1f` }}
        >
          {items.length}
        </span>
        <button
          type="button"
          data-testid={`collapse-${tier.id}`}
          aria-expanded={!collapsed}
          title={collapsed ? '展开档位' : '折叠档位'}
          onClick={() => onToggleCollapse(tier.id)}
          className="text-[13px] font-bold leading-none opacity-95"
        >
          {collapsed ? '▸' : '▾'}
        </button>
      </div>

      {collapsed ? (
        <div
          className={`flex min-h-[52px] flex-1 items-center justify-center rounded-xl border border-dashed text-[11px] text-slate-600 ${
            isOver ? 'border-orange-400/70 bg-orange-400/[0.07]' : 'border-white/[0.08]'
          }`}
        >
          已折叠 · {items.length} {kind === 'character' ? '位' : '部'}
        </div>
      ) : (
        <div
          className={`tier-content flex min-h-[106px] flex-1 flex-wrap content-start gap-2 rounded-xl border p-1.5 transition-colors sm:min-h-[132px] sm:p-2.5 ${
            isOver
              ? 'border-orange-400/70 bg-orange-400/[0.07]'
              : 'border-white/[0.06] bg-black/10'
          }`}
        >
          <SortableContext items={items.map((item) => item.id)} strategy={rectSortingStrategy}>
            {items.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                kind={kind}
                onOpen={onOpenItem}
                selectionMode={selectionMode}
                selected={selectedIds?.has(item.id) ?? false}
                onToggleSelect={onToggleSelect}
              />
            ))}
          </SortableContext>
          {items.length === 0 ? (
            <div className="flex h-[92px] w-full items-center justify-center text-[11px] text-slate-600 sm:h-[116px]">
              {filtering
                ? kind === 'character'
                  ? '无匹配角色'
                  : '无匹配作品'
                : kind === 'character'
                  ? '拖角色到这里'
                  : '拖作品到这里'}
            </div>
          ) : null}
        </div>
      )}
    </div>
  )
}
