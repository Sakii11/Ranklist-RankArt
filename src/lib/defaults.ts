import type { Board, BoardKind, Item, ItemType, Tier } from '../types'
import { uid } from './utils'

export const DEFAULT_TIER_COLORS = ['#ef4444', '#f97316', '#eab308', '#64748b', '#3b82f6']

export const DEFAULT_TIER_LABELS = ['夯', '顶级', '人上人', 'NPC', '拉']

export function defaultTiers(): Tier[] {
  return DEFAULT_TIER_LABELS.map((label, i) => ({
    id: uid('t'),
    label,
    color: DEFAULT_TIER_COLORS[i],
  }))
}

export function makeBoard(title = '我的 ACGN 榜单', kind: BoardKind = 'work'): Board {
  const now = Date.now()
  return {
    id: uid('b'),
    title: kind === 'character' && title === '我的 ACGN 榜单' ? '我的 ACGN 人物榜' : title,
    kind,
    tiers: defaultTiers(),
    items: [],
    createdAt: now,
    updatedAt: now,
  }
}

export function isItemType(value: unknown): value is ItemType {
  return value === 1 || value === 2 || value === 3 || value === 4 || value === 6
}

function uniqueId(seen: Set<string>, prefix: string, raw: unknown): string {
  let id = typeof raw === 'string' && raw.trim() ? raw.trim() : uid(prefix)
  while (seen.has(id)) id = uid(prefix)
  seen.add(id)
  return id
}

export function normalizeBoard(input: unknown): Board | null {
  if (!input || typeof input !== 'object') return null
  const raw = input as Partial<Board> & Record<string, unknown>

  const rawTiers = Array.isArray(raw.tiers) ? raw.tiers : []
  const tierSeen = new Set<string>()
  const tiers: Tier[] = rawTiers.map((t, i) => {
    const item = (t || {}) as Partial<Tier>
    const color =
      typeof item.color === 'string' && /^#[0-9a-f]{6}$/i.test(item.color)
        ? item.color
        : DEFAULT_TIER_COLORS[i % DEFAULT_TIER_COLORS.length]
    return {
      id: uniqueId(tierSeen, 't', item.id),
      label:
        typeof item.label === 'string' && item.label.trim()
          ? item.label.trim().slice(0, 24)
          : `档位 ${i + 1}`,
      color,
      collapsed: item.collapsed === true,
    }
  })

  if (tiers.length === 0) tiers.push(...defaultTiers())

  const tierIds = new Set(tiers.map((t) => t.id))
  const itemSeen = new Set<string>()
  const rawItems = Array.isArray(raw.items) ? raw.items : []
  const items: Item[] = []

  for (const value of rawItems) {
    if (!value || typeof value !== 'object') continue
    const it = value as Partial<Item>
    if (typeof it.title !== 'string' || !it.title.trim()) continue

    const source = it.source === 'bangumi' ? 'bangumi' : 'manual'
    const type = isItemType(it.type) ? it.type : undefined
    const year =
      typeof it.year === 'number' && Number.isFinite(it.year) && it.year > 0
        ? Math.round(it.year)
        : undefined
    const rawTags = Array.isArray(it.tags) ? it.tags : []
    const tags = [
      ...new Set(
        rawTags
          .filter((tag): tag is string => typeof tag === 'string')
          .map((tag) => tag.trim().slice(0, 16))
          .filter(Boolean),
      ),
    ].slice(0, 8)

    items.push({
      id: uniqueId(itemSeen, 'i', it.id),
      source,
      sourceId: typeof it.sourceId === 'number' ? it.sourceId : undefined,
      title: it.title.trim().slice(0, 120),
      titleOriginal:
        typeof it.titleOriginal === 'string' && it.titleOriginal.trim()
          ? it.titleOriginal.trim().slice(0, 160)
          : undefined,
      type,
      year,
      cover: typeof it.cover === 'string' ? it.cover : undefined,
      score: typeof it.score === 'number' && Number.isFinite(it.score) ? it.score : undefined,
      summary: typeof it.summary === 'string' ? it.summary.slice(0, 600) : undefined,
      note: typeof it.note === 'string' && it.note.trim() ? it.note.trim().slice(0, 500) : undefined,
      tags: tags.length > 0 ? tags : undefined,
      workId: typeof it.workId === 'number' ? it.workId : undefined,
      workTitle:
        typeof it.workTitle === 'string' && it.workTitle.trim()
          ? it.workTitle.trim().slice(0, 120)
          : undefined,
      workTitleOriginal:
        typeof it.workTitleOriginal === 'string' && it.workTitleOriginal.trim()
          ? it.workTitleOriginal.trim().slice(0, 160)
          : undefined,
      role:
        typeof it.role === 'string' && it.role.trim() ? it.role.trim().slice(0, 20) : undefined,
      actors: [
        ...new Set(
          (Array.isArray(it.actors) ? it.actors : [])
            .filter((actor): actor is string => typeof actor === 'string')
            .map((actor) => actor.trim().slice(0, 40))
            .filter(Boolean),
        ),
      ].slice(0, 8),
      collects:
        typeof it.collects === 'number' && Number.isFinite(it.collects)
          ? Math.max(0, Math.round(it.collects))
          : undefined,
      gender:
        typeof it.gender === 'string' && it.gender.trim()
          ? it.gender.trim().slice(0, 20)
          : undefined,
      tierId: typeof it.tierId === 'string' && tierIds.has(it.tierId) ? it.tierId : null,
      createdAt:
        typeof it.createdAt === 'number' && Number.isFinite(it.createdAt)
          ? it.createdAt
          : Date.now(),
    })
  }

  const now = Date.now()
  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : uid('b'),
    title:
      typeof raw.title === 'string' && raw.title.trim()
        ? raw.title.trim().slice(0, 60)
        : '未命名榜单',
    kind: raw.kind === 'character' ? 'character' : 'work',
    tiers,
    items,
    createdAt:
      typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt)
        ? raw.createdAt
        : now,
    updatedAt:
      typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt)
        ? raw.updatedAt
        : now,
  }
}
