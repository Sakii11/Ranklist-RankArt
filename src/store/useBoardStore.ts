import { create } from 'zustand'
import type { Board, BoardKind, Item, NewItem, Tier } from '../types'
import { arrayMove, uid } from '../lib/utils'
import { makeBoard, normalizeBoard } from '../lib/defaults'
import { loadState } from '../lib/storage'

type Snapshot = { boards: Board[]; activeBoardId: string }

interface BoardStore {
  boards: Board[]
  activeBoardId: string
  hydrated: boolean
  past: Snapshot[]
  future: Snapshot[]
  hydrate: () => Promise<void>
  createBoard: (title?: string, kind?: BoardKind) => string
  deleteBoard: (id: string) => boolean
  duplicateBoard: (id: string) => string | null
  renameBoard: (id: string, title: string) => void
  setActiveBoard: (id: string) => void
  setTiers: (tiers: Tier[]) => void
  toggleTierCollapsed: (id: string) => void
  reorderTier: (activeId: string, overId: string) => void
  addItems: (items: NewItem[]) => number
  updateItem: (id: string, patch: Partial<Item>) => void
  removeItem: (id: string) => void
  removeItems: (ids: string[]) => number
  clearCover: (boardId: string, itemId: string) => number
  clearAllLocalCovers: () => number
  clearBoardItems: (boardId: string) => number
  moveItem: (itemId: string, toTierId: string | null, beforeItemId?: string | null) => void
  moveMany: (itemIds: string[], toTierId: string | null) => void
  clearTier: (tierId: string) => void
  importBoard: (input: unknown) => Board | null
  undo: () => void
  redo: () => void
}

function snapshotOf(boards: Board[], activeBoardId: string): Snapshot {
  return { boards: structuredClone(boards), activeBoardId }
}

function activeBoardOf(state: BoardStore): Board | undefined {
  return state.boards.find((b) => b.id === state.activeBoardId)
}

function commit(
  get: () => BoardStore,
  set: (partial: Partial<BoardStore>) => void,
  mutate: (board: Board) => void,
  history = true,
): void {
  const state = get()
  const index = state.boards.findIndex((b) => b.id === state.activeBoardId)
  if (index < 0) return

  const boards = state.boards.slice()
  const board = structuredClone(state.boards[index])
  mutate(board)
  board.updatedAt = Date.now()
  boards[index] = board

  if (!history) {
    set({ boards })
    return
  }

  set({
    boards,
    past: [...state.past, snapshotOf(state.boards, state.activeBoardId)].slice(-60),
    future: [],
  })
}

function itemKey(item: Pick<Item, 'source' | 'sourceId' | 'title' | 'type' | 'year'>): string {
  if (item.source === 'bangumi' && item.sourceId != null) return `b:${item.sourceId}`
  return `m:${item.title.trim().toLowerCase()}|${item.type ?? 0}|${item.year ?? 0}`
}

let hydratePromise: Promise<void> | null = null

export const useBoardStore = create<BoardStore>()((set, get) => ({
  boards: [],
  activeBoardId: '',
  hydrated: false,
  past: [],
  future: [],

  hydrate: async () => {
    if (get().hydrated) return
    if (!hydratePromise) {
      hydratePromise = (async () => {
        const saved = await loadState()
        if (saved && Array.isArray(saved.boards)) {
          const boards = saved.boards
            .map((board) => normalizeBoard(board))
            .filter((board): board is Board => !!board)
          if (boards.length > 0) {
            const activeBoardId = boards.some((b) => b.id === saved.activeBoardId)
              ? saved.activeBoardId
              : boards[0].id
            set({ boards, activeBoardId, hydrated: true, past: [], future: [] })
            return
          }
        }
        const board = makeBoard()
        set({ boards: [board], activeBoardId: board.id, hydrated: true, past: [], future: [] })
      })().catch(() => {
        const board = makeBoard()
        set({ boards: [board], activeBoardId: board.id, hydrated: true, past: [], future: [] })
      })
    }
    await hydratePromise
  },

  createBoard: (title, kind = 'work') => {
    const state = get()
    const board = makeBoard(title?.trim() || `榜单 ${state.boards.length + 1}`, kind)
    set({
      boards: [...state.boards, board],
      activeBoardId: board.id,
      past: [...state.past, snapshotOf(state.boards, state.activeBoardId)].slice(-60),
      future: [],
    })
    return board.id
  },

  deleteBoard: (id) => {
    const state = get()
    if (state.boards.length <= 1) return false
    const boards = state.boards.filter((b) => b.id !== id)
    const activeBoardId =
      state.activeBoardId === id ? boards[0].id : state.activeBoardId
    set({
      boards,
      activeBoardId,
      past: [...state.past, snapshotOf(state.boards, state.activeBoardId)].slice(-60),
      future: [],
    })
    return true
  },

  duplicateBoard: (id) => {
    const state = get()
    const source = state.boards.find((board) => board.id === id)
    if (!source) return null

    const tierMap = new Map<string, string>()
    const tiers = source.tiers.map((tier) => {
      const nextId = uid('t')
      tierMap.set(tier.id, nextId)
      return { ...tier, id: nextId }
    })
    const items = source.items.map((item) => ({
      ...item,
      id: uid('i'),
      tierId: item.tierId ? tierMap.get(item.tierId) ?? null : null,
    }))
    const now = Date.now()
    const copy: Board = {
      ...source,
      id: uid('b'),
      title: `${source.title} 副本`,
      tiers,
      items,
      createdAt: now,
      updatedAt: now,
    }

    set({
      boards: [...state.boards, copy],
      activeBoardId: copy.id,
      past: [...state.past, snapshotOf(state.boards, state.activeBoardId)].slice(-60),
      future: [],
    })
    return copy.id
  },

  renameBoard: (id, title) => {
    const next = title.trim().slice(0, 60)
    if (!next) return
    const state = get()
    set({
      boards: state.boards.map((b) =>
        b.id === id ? { ...b, title: next, updatedAt: Date.now() } : b,
      ),
    })
  },

  setActiveBoard: (id) => {
    if (!get().boards.some((b) => b.id === id)) return
    set({ activeBoardId: id })
  },

  setTiers: (tiers) => {
    commit(get, set, (board) => {
      const seen = new Set<string>()
      const next: Tier[] = []
      for (const tier of tiers) {
        const id = tier.id || uid('t')
        if (seen.has(id)) continue
        seen.add(id)
        next.push({
          id,
          label: (tier.label.trim() || '未命名').slice(0, 24),
          color: /^#[0-9a-f]{6}$/i.test(tier.color) ? tier.color : '#64748b',
          collapsed: tier.collapsed === true,
        })
      }
      if (next.length === 0) return
      board.tiers = next
      for (const item of board.items) {
        if (item.tierId && !seen.has(item.tierId)) item.tierId = null
      }
    })
  },

  toggleTierCollapsed: (id) => {
    commit(get, set, (board) => {
      const tier = board.tiers.find((item) => item.id === id)
      if (tier) tier.collapsed = !tier.collapsed
    })
  },

  reorderTier: (activeId, overId) => {
    commit(get, set, (board) => {
      const from = board.tiers.findIndex((tier) => tier.id === activeId)
      const to = board.tiers.findIndex((tier) => tier.id === overId)
      if (from < 0 || to < 0 || from === to) return
      board.tiers = arrayMove(board.tiers, from, to)
    })
  },

  addItems: (items) => {
    const state = get()
    const board = activeBoardOf(state)
    if (!board) return 0

    const existing = new Set(board.items.map(itemKey))
    const toAdd: NewItem[] = []
    for (const item of items) {
      if (!item.title || !item.title.trim()) continue
      const key = itemKey(item)
      if (existing.has(key)) continue
      existing.add(key)
      toAdd.push(item)
    }
    if (toAdd.length === 0) return 0

    commit(get, set, (b) => {
      for (const item of toAdd) {
        b.items.push({
          ...item,
          id: uid('i'),
          title: item.title.trim().slice(0, 120),
          tierId: null,
          createdAt: Date.now(),
        })
      }
    })
    return toAdd.length
  },

  updateItem: (id, patch) => {
    commit(get, set, (board) => {
      const item = board.items.find((i) => i.id === id)
      if (!item) return
      Object.assign(item, patch)
      if (typeof item.title === 'string') item.title = item.title.trim().slice(0, 120)
      if (!item.title) item.title = '未命名作品'
    })
  },

  removeItem: (id) => {
    commit(get, set, (board) => {
      board.items = board.items.filter((i) => i.id !== id)
    })
  },

  removeItems: (ids) => {
    const target = new Set(ids)
    if (target.size === 0) return 0
    const state = get()
    const board = activeBoardOf(state)
    if (!board) return 0
    const existing = board.items.filter((item) => target.has(item.id))
    if (existing.length === 0) return 0
    commit(get, set, (b) => {
      b.items = b.items.filter((item) => !target.has(item.id))
    })
    return existing.length
  },

  clearCover: (boardId, itemId) => {
    const state = get()
    const index = state.boards.findIndex((board) => board.id === boardId)
    if (index < 0) return 0
    const source = state.boards[index]
    const item = source.items.find((entry) => entry.id === itemId)
    if (!item?.cover?.startsWith('data:')) return 0

    const boards = state.boards.slice()
    const board = structuredClone(source)
    const target = board.items.find((entry) => entry.id === itemId)
    if (!target) return 0
    target.cover = undefined
    board.updatedAt = Date.now()
    boards[index] = board
    set({
      boards,
      past: [...state.past, snapshotOf(state.boards, state.activeBoardId)].slice(-60),
      future: [],
    })
    return 1
  },

  clearAllLocalCovers: () => {
    const state = get()
    const boards = structuredClone(state.boards)
    let count = 0
    const now = Date.now()
    for (const board of boards) {
      let changed = false
      for (const item of board.items) {
        if (item.cover?.startsWith('data:')) {
          item.cover = undefined
          count += 1
          changed = true
        }
      }
      if (changed) board.updatedAt = now
    }
    if (count === 0) return 0

    set({
      boards,
      past: [...state.past, snapshotOf(state.boards, state.activeBoardId)].slice(-60),
      future: [],
    })
    return count
  },

  clearBoardItems: (boardId) => {
    const state = get()
    const index = state.boards.findIndex((board) => board.id === boardId)
    if (index < 0) return 0
    const source = state.boards[index]
    const count = source.items.length
    if (count === 0) return 0

    const boards = state.boards.slice()
    const board = structuredClone(source)
    board.items = []
    board.updatedAt = Date.now()
    boards[index] = board
    set({
      boards,
      past: [...state.past, snapshotOf(state.boards, state.activeBoardId)].slice(-60),
      future: [],
    })
    return count
  },

  moveItem: (itemId, toTierId, beforeItemId) => {
    commit(get, set, (board) => {
      const fromIndex = board.items.findIndex((i) => i.id === itemId)
      if (fromIndex < 0) return
      const item = board.items[fromIndex]
      if (beforeItemId === itemId) return

      if (item.tierId === toTierId && beforeItemId) {
        const overIndex = board.items.findIndex((i) => i.id === beforeItemId)
        if (overIndex < 0) return
        board.items = arrayMove(board.items, fromIndex, overIndex)
        return
      }

      if (item.tierId === toTierId && !beforeItemId) {
        const sameTier = board.items.filter((i) => i.tierId === toTierId && i.id !== itemId)
        if (sameTier.length === 0) return
        const last = sameTier[sameTier.length - 1]
        const lastIndex = board.items.findIndex((i) => i.id === last.id)
        if (lastIndex === fromIndex) return
        board.items = arrayMove(board.items, fromIndex, lastIndex)
        return
      }

      board.items.splice(fromIndex, 1)
      item.tierId = toTierId

      let insertAt = board.items.length
      if (beforeItemId) {
        const overIndex = board.items.findIndex((i) => i.id === beforeItemId)
        if (overIndex >= 0) insertAt = overIndex
      } else {
        const tierItems = board.items.filter((i) => i.tierId === toTierId)
        if (tierItems.length > 0) {
          const last = tierItems[tierItems.length - 1]
          insertAt = board.items.findIndex((i) => i.id === last.id) + 1
        }
      }
      board.items.splice(insertAt, 0, item)
    })
  },

  moveMany: (itemIds, toTierId) => {
    const ids = new Set(itemIds)
    if (ids.size === 0) return
    commit(get, set, (board) => {
      const moving = board.items.filter((i) => ids.has(i.id))
      if (moving.length === 0) return
      board.items = board.items.filter((i) => !ids.has(i.id))
      for (const item of moving) {
        item.tierId = toTierId
        board.items.push(item)
      }
    })
  },

  clearTier: (tierId) => {
    commit(get, set, (board) => {
      for (const item of board.items) {
        if (item.tierId === tierId) item.tierId = null
      }
    })
  },

  importBoard: (input) => {
    const normalized = normalizeBoard(input)
    if (!normalized) return null
    const state = get()
    const hasSameTitle = state.boards.some((b) => b.title === normalized.title)
    const board: Board = {
      ...normalized,
      id: uid('b'),
      title: hasSameTitle ? `${normalized.title}（导入）` : normalized.title,
    }
    set({
      boards: [...state.boards, board],
      activeBoardId: board.id,
      past: [...state.past, snapshotOf(state.boards, state.activeBoardId)].slice(-60),
      future: [],
    })
    return board
  },

  undo: () => {
    const state = get()
    if (state.past.length === 0) return
    const prev = state.past[state.past.length - 1]
    set({
      past: state.past.slice(0, -1),
      future: [...state.future, snapshotOf(state.boards, state.activeBoardId)].slice(-60),
      boards: prev.boards,
      activeBoardId: prev.activeBoardId,
    })
  },

  redo: () => {
    const state = get()
    if (state.future.length === 0) return
    const next = state.future[state.future.length - 1]
    set({
      future: state.future.slice(0, -1),
      past: [...state.past, snapshotOf(state.boards, state.activeBoardId)].slice(-60),
      boards: next.boards,
      activeBoardId: next.activeBoardId,
    })
  },
}))
