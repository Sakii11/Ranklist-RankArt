import { useEffect, useMemo, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  TouchSensor,
  closestCenter,
  closestCorners,
  pointerWithin,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable'
import type { Board, Item } from '../types'
import { useBoardStore } from '../store/useBoardStore'
import { toast } from '../store/toast'
import { TierRow } from './TierRow'
import { Pool } from './Pool'
import { CardView } from './ItemCard'

export function BoardView({
  board,
  onOpenItem,
  onAddClick,
  onOpenTiers,
}: {
  board: Board
  onOpenItem: (item: Item) => void
  onAddClick: (tab: string) => void
  onOpenTiers: () => void
}) {
  const moveItem = useBoardStore((s) => s.moveItem)
  const moveMany = useBoardStore((s) => s.moveMany)
  const removeItems = useBoardStore((s) => s.removeItems)
  const reorderTier = useBoardStore((s) => s.reorderTier)
  const undo = useBoardStore((s) => s.undo)
  const toggleTierCollapsed = useBoardStore((s) => s.toggleTierCollapsed)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [filter, setFilter] = useState('')
  const [selectionMode, setSelectionMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [moveTarget, setMoveTarget] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    if (selectionMode) document.body.dataset.bulk = 'true'
    else delete document.body.dataset.bulk
    return () => {
      delete document.body.dataset.bulk
    }
  }, [selectionMode])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const byTier = useMemo(() => {
    const needle = filter.trim().toLowerCase()
    const match = (item: Item) =>
      !needle ||
      item.title.toLowerCase().includes(needle) ||
      (item.titleOriginal ?? '').toLowerCase().includes(needle) ||
      (item.workTitle ?? '').toLowerCase().includes(needle) ||
      (item.role ?? '').toLowerCase().includes(needle) ||
      (item.actors ?? []).some((actor) => actor.toLowerCase().includes(needle)) ||
      (item.tags ?? []).some((tag) => tag.toLowerCase().includes(needle)) ||
      (item.note ?? '').toLowerCase().includes(needle)

    const map = new Map<string, Item[]>()
    for (const tier of board.tiers) map.set(tier.id, [])
    const unranked: Item[] = []
    let visibleCount = 0
    for (const item of board.items) {
      if (needle && !match(item)) continue
      visibleCount += 1
      if (item.tierId && map.has(item.tierId)) map.get(item.tierId)!.push(item)
      else unranked.push(item)
    }
    return { map, unranked, visibleCount, filtering: !!needle }
  }, [board, filter])

  const activeItem = activeId ? board.items.find((item) => item.id === activeId) : null

  const visibleIds = useMemo(() => {
    const ids: string[] = []
    for (const tier of board.tiers) {
      if (tier.collapsed) continue
      for (const item of byTier.map.get(tier.id) ?? []) ids.push(item.id)
    }
    for (const item of byTier.unranked) ids.push(item.id)
    return ids
  }, [board.tiers, byTier])

  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id))

  const enterSelection = () => {
    setSelectionMode(true)
    setSelectedIds(new Set())
    setMoveTarget('')
    setConfirmDelete(false)
  }

  const exitSelection = () => {
    setSelectionMode(false)
    setSelectedIds(new Set())
    setMoveTarget('')
    setConfirmDelete(false)
  }

  const toggleSelect = (id: string) => {
    setConfirmDelete(false)
    setSelectedIds((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const selectAllVisible = () => {
    setSelectedIds(new Set(visibleIds))
    setConfirmDelete(false)
  }

  const bulkMove = () => {
    if (!moveTarget || selectedIds.size === 0) return
    const ids = [...selectedIds]
    const toTierId = moveTarget === '__pool' ? null : moveTarget
    moveMany(ids, toTierId)
    const label = toTierId
      ? board.tiers.find((tier) => tier.id === toTierId)?.label ?? '档位'
      : '待排序'
    toast(`已移动 ${ids.length} 部到「${label}」`, { actionLabel: '撤销', onAction: undo })
    exitSelection()
  }

  const bulkDelete = () => {
    if (selectedIds.size === 0) return
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    const count = removeItems([...selectedIds])
    if (count > 0) {
      toast(`已删除 ${count} 部作品`, { actionLabel: '撤销', onAction: undo })
    }
    exitSelection()
  }

  const collisionDetection: CollisionDetection = (args) => {
    const activeType = args.active.data.current?.type

    if (activeType === 'tier') {
      const tierIds = new Set(board.tiers.map((tier) => tier.id))
      return closestCenter(args).filter((collision) => tierIds.has(String(collision.id)))
    }

    if (!args.pointerCoordinates) return closestCorners(args)

    const collisions = pointerWithin(args)
    if (collisions.length === 0) return []

    const isContainer = (id: string | number) =>
      id === 'pool' || String(id).startsWith('tier:')
    const isTierSortable = (id: string | number) =>
      board.tiers.some((tier) => tier.id === String(id))

    const itemCollision = collisions.find(
      (collision) =>
        collision.id !== args.active.id &&
        !isContainer(collision.id) &&
        !isTierSortable(collision.id),
    )
    if (itemCollision) return [itemCollision]

    const containerCollision = collisions.find((collision) => isContainer(collision.id))
    if (containerCollision) return [containerCollision]

    return collisions
  }

  const onDragStart = (event: DragStartEvent) => {
    if (event.active.data.current?.type === 'tier') {
      setActiveId(null)
      return
    }
    setActiveId(String(event.active.id))
  }

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event

    if (active.data.current?.type === 'tier') {
      setActiveId(null)
      if (!over) return
      const overTier = board.tiers.find((tier) => tier.id === String(over.id))
      if (!overTier || overTier.id === String(active.id)) return
      reorderTier(String(active.id), overTier.id)
      toast('档位顺序已更新', { actionLabel: '撤销', onAction: undo })
      return
    }

    setActiveId(null)
    if (!over) return

    const overId = String(over.id)
    let toTierId: string | null = null
    let beforeItemId: string | null = null

    if (overId === 'pool') {
      toTierId = null
    } else if (overId.startsWith('tier:')) {
      toTierId = overId.slice(5)
    } else {
      const target = board.items.find((item) => item.id === overId)
      if (!target) return
      toTierId = target.tierId
      beforeItemId = target.id
    }

    moveItem(String(active.id), toTierId, beforeItemId)
    const label = toTierId
      ? board.tiers.find((tier) => tier.id === toTierId)?.label ?? '档位'
      : '待排序'
    toast(`已移动到「${label}」`, { actionLabel: '撤销', onAction: undo })
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      autoScroll={{ threshold: { x: 0.12, y: 0.1 }, acceleration: 12 }}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        setActiveId(null)
      }}
    >
      <div className="no-print mb-2 flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-2.5 py-2">
        <span className="text-xs text-slate-500">🔍</span>
        <input
          data-testid="board-filter"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder="筛选作品标题 / 原名"
          className="min-w-0 flex-1 bg-transparent text-xs text-slate-100 outline-none placeholder:text-slate-600"
        />
        {byTier.filtering ? (
          <>
            <span className="shrink-0 text-[10px] text-slate-500">
              {byTier.visibleCount} / {board.items.length}
            </span>
            <button
              type="button"
              onClick={() => setFilter('')}
              className="shrink-0 rounded-lg border border-white/10 px-2 py-1 text-[10px] text-slate-300 hover:bg-white/5"
            >
              清除
            </button>
          </>
        ) : null}
      </div>

      {selectionMode ? (
        <div className="no-print mb-2 flex flex-wrap items-center gap-2 rounded-xl border border-orange-400/30 bg-orange-400/[0.06] px-3 py-2">
          <span className="text-[11px] font-semibold text-orange-200">
            已选 {selectedIds.size} 部
          </span>
          <button
            type="button"
            data-testid="select-all-visible"
            onClick={selectAllVisible}
            disabled={visibleIds.length === 0 || allVisibleSelected}
            className="rounded-lg border border-white/10 px-2 py-1 text-[10px] text-slate-300 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"
          >
            全选可见
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedIds(new Set())
              setConfirmDelete(false)
            }}
            disabled={selectedIds.size === 0}
            className="rounded-lg border border-white/10 px-2 py-1 text-[10px] text-slate-400 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"
          >
            清空
          </button>
          <span className="text-[10px] text-slate-500">
            点卡片勾选，底部可批量移动或删除
          </span>
        </div>
      ) : null}

      <SortableContext
        items={board.tiers.map((tier) => tier.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="flex flex-col gap-2 sm:gap-2.5">
          {board.tiers.map((tier) => (
            <TierRow
              key={tier.id}
              tier={tier}
              items={byTier.map.get(tier.id) ?? []}
              kind={board.kind}
              onOpenItem={onOpenItem}
              onToggleCollapse={toggleTierCollapsed}
              filtering={byTier.filtering}
              selectionMode={selectionMode}
              selectedIds={selectedIds}
              onToggleSelect={toggleSelect}
            />
          ))}
        </div>
      </SortableContext>

      <button
        type="button"
        onClick={onOpenTiers}
        className="mt-2 w-full rounded-xl border border-dashed border-white/10 py-2 text-[11px] text-slate-500 hover:border-white/20 hover:text-slate-300 no-print"
      >
        + 添加 / 编辑档位
      </button>

      <Pool
        items={byTier.unranked}
        kind={board.kind}
        onOpenItem={onOpenItem}
        onAddClick={onAddClick}
        onToggleSelection={() => (selectionMode ? exitSelection() : enterSelection())}
        filtering={byTier.filtering}
        selectionMode={selectionMode}
        selectedIds={selectedIds}
        onToggleSelect={toggleSelect}
      />

      {selectionMode ? (
        <>
          <div className="h-24 no-print" />
          <div className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#141821]/95 px-3 pb-[calc(10px+env(safe-area-inset-bottom))] pt-2 backdrop-blur">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-200">
                已选 {selectedIds.size} 部
              </span>
              <select
                data-testid="bulk-target"
                value={moveTarget}
                onChange={(event) => setMoveTarget(event.target.value)}
                className="rounded-lg border border-white/10 bg-[#0f1218] px-2 py-1.5 text-[11px] text-slate-200 outline-none focus:border-orange-400/60"
              >
                <option value="">移动到…</option>
                {board.tiers.map((tier) => (
                  <option key={tier.id} value={tier.id}>
                    {tier.label}
                  </option>
                ))}
                <option value="__pool">待排序</option>
              </select>
              <button
                type="button"
                data-testid="bulk-move"
                onClick={bulkMove}
                disabled={selectedIds.size === 0 || !moveTarget}
                className="rounded-lg bg-orange-500 px-3 py-1.5 text-[11px] font-black text-black hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
              >
                移动
              </button>
              <button
                type="button"
                data-testid="bulk-delete"
                onClick={bulkDelete}
                disabled={selectedIds.size === 0}
                className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold ${
                  confirmDelete
                    ? 'bg-rose-500 text-white hover:bg-rose-400'
                    : 'border border-rose-400/25 text-rose-300 hover:bg-rose-400/10'
                } disabled:cursor-not-allowed disabled:opacity-40`}
              >
                {confirmDelete ? '确认删除' : '删除'}
              </button>
              <button
                type="button"
                onClick={exitSelection}
                className="rounded-lg border border-white/10 px-3 py-1.5 text-[11px] text-slate-300 hover:bg-white/5"
              >
                取消
              </button>
            </div>
          </div>
        </>
      ) : null}

      <DragOverlay dropAnimation={null}>
        {activeItem ? <CardView item={activeItem} kind={board.kind} overlay /> : null}
      </DragOverlay>
    </DndContext>
  )
}
