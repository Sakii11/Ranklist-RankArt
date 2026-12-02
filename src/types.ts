export type ItemType = 1 | 2 | 3 | 4 | 6
export type ItemSource = 'bangumi' | 'manual'
export type ApiMode = 'auto' | 'mirror' | 'official'
export type BoardKind = 'work' | 'character'

export interface Tier {
  id: string
  label: string
  color: string
  collapsed?: boolean
}

export interface Item {
  id: string
  source: ItemSource
  sourceId?: number
  title: string
  titleOriginal?: string
  type?: ItemType
  year?: number
  cover?: string
  score?: number
  summary?: string
  note?: string
  tags?: string[]
  workId?: number
  workTitle?: string
  workTitleOriginal?: string
  role?: string
  actors?: string[]
  collects?: number
  gender?: string
  tierId: string | null
  createdAt: number
}

export interface Board {
  id: string
  title: string
  kind: BoardKind
  tiers: Tier[]
  items: Item[]
  createdAt: number
  updatedAt: number
}

export interface PersistedState {
  version: 1
  boards: Board[]
  activeBoardId: string
}

export type NewItem = Omit<Item, 'id' | 'tierId' | 'createdAt'>

export const TYPE_LABEL: Record<number, string> = {
  1: '书籍',
  2: '动画',
  3: '音乐',
  4: '游戏',
  6: '三次元',
}

export const TYPE_COLOR: Record<number, string> = {
  1: '#22c55e',
  2: '#f97316',
  3: '#06b6d4',
  4: '#8b5cf6',
  6: '#64748b',
}
