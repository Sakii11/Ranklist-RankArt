import { useDroppable } from '@dnd-kit/core'
import { SortableContext, rectSortingStrategy } from '@dnd-kit/sortable'
import type { BoardKind, Item } from '../types'
import { ItemCard } from './ItemCard'

const WORK_ACTIONS = [
  { tab: 'search', label: '搜索' },
  { tab: 'manual', label: '手动' },
  { tab: 'batch', label: '批量' },
]

const CHARACTER_ACTIONS = [
  { tab: 'byWork', label: '按作品' },
  { tab: 'characterSearch', label: '人物' },
  { tab: 'manual', label: '手动' },
]

const WORK_EMPTY_ACTIONS = [
  { tab: 'search', label: '搜索 Bangumi' },
  { tab: 'manual', label: '手动添加' },
  { tab: 'batch', label: '批量粘贴' },
]

const CHARACTER_EMPTY_ACTIONS = [
  { tab: 'byWork', label: '按作品选角色' },
  { tab: 'characterSearch', label: '直接搜人物' },
  { tab: 'manual', label: '手动添加' },
]

export function Pool({
  items,
  kind,
  onOpenItem,
  onAddClick,
  onToggleSelection,
  filtering = false,
  selectionMode = false,
  selectedIds,
  onToggleSelect,
}: {
  items: Item[]
  kind: BoardKind
  onOpenItem: (item: Item) => void
  onAddClick: (tab: string) => void
  onToggleSelection: () => void
  filtering?: boolean
  selectionMode?: boolean
  selectedIds?: Set<string>
  onToggleSelect?: (id: string) => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: 'pool' })
  const isCharacter = kind === 'character'
  const actions = isCharacter ? CHARACTER_ACTIONS : WORK_ACTIONS
  const emptyActions = isCharacter ? CHARACTER_EMPTY_ACTIONS : WORK_EMPTY_ACTIONS

  return (
    <section
      data-testid="pool"
      data-empty={items.length === 0 ? 'true' : 'false'}
      className={`pool mt-4 rounded-2xl border p-2.5 transition-colors sm:p-3 ${
        isOver ? 'border-orange-400/70 bg-orange-400/[0.06]' : 'border-white/10 bg-white/[0.02]'
      }`}
    >
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-bold text-slate-200">待排序</h2>
        <span className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
          {items.length}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-1.5 no-print">
          <button
            type="button"
            data-testid="select-mode"
            onClick={onToggleSelection}
            className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${
              selectionMode
                ? 'border-orange-400/50 bg-orange-400/10 text-orange-200'
                : 'border-white/10 text-slate-300 hover:border-white/25 hover:text-white'
            }`}
          >
            {selectionMode ? '退出多选' : '多选'}
          </button>
          <span className="text-[10px] text-slate-600">添加：</span>
          {actions.map((action) => (
            <button
              key={action.tab}
              type="button"
              onClick={() => onAddClick(action.tab)}
              className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-300 hover:border-orange-400/60 hover:text-white"
            >
              {action.label}
            </button>
          ))}
        </div>
      </div>

      <div
        ref={setNodeRef}
        className="min-h-[96px] rounded-xl border border-dashed border-white/[0.08] p-1.5 sm:min-h-[112px] sm:p-2"
      >
        <SortableContext items={items.map((item) => item.id)} strategy={rectSortingStrategy}>
          <div className="flex flex-wrap content-start gap-2">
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
          </div>
        </SortableContext>

        {items.length === 0 ? (
          filtering ? (
            <div className="flex min-h-[84px] items-center justify-center text-[11px] text-slate-600 sm:min-h-[100px]">
              {isCharacter ? '没有匹配的角色' : '没有匹配的作品'}
            </div>
          ) : (
            <div className="flex min-h-[84px] flex-col items-center justify-center gap-2 text-center sm:min-h-[100px]">
              <p className="text-[11px] text-slate-600">
                {isCharacter ? '还没有待排序的角色' : '还没有待排序的作品'}
              </p>
              <div className="flex flex-wrap justify-center gap-1.5 no-print">
                {emptyActions.map((action) => (
                  <button
                    key={action.tab}
                    type="button"
                    onClick={() => onAddClick(action.tab)}
                    className="rounded-lg bg-white/5 px-2.5 py-1.5 text-[11px] text-slate-300 hover:bg-white/10 hover:text-white"
                  >
                    {action.label}
                  </button>
                ))}
              </div>
            </div>
          )
        ) : null}
      </div>
    </section>
  )
}
