import type { ApiMode, ItemType, NewItem } from '../types'
import { getApiMode } from './storage'

const BASES: Record<Exclude<ApiMode, 'auto'>, string> = {
  mirror: 'https://api.bgm.lat',
  official: 'https://api.bgm.tv',
}

export const ALL_TYPES: ItemType[] = [1, 2, 4]
export const TYPE_FILTERS: { key: string; label: string; types: ItemType[] }[] = [
  { key: 'all', label: '全部', types: ALL_TYPES },
  { key: 'anime', label: '动画', types: [2] },
  { key: 'book', label: '书籍', types: [1] },
  { key: 'game', label: '游戏', types: [4] },
  { key: 'music', label: '音乐', types: [3] },
]

export interface SearchHit {
  id: number
  title: string
  original: string
  type: ItemType
  year?: number
  cover: string
  score?: number
  userScore?: number
  summary?: string
}

export interface CollectionPage {
  hits: SearchHit[]
  total: number
}

export const SEARCH_PAGE_SIZE = 20

interface FetchResult {
  ok: boolean
  status: number
  data: unknown
  text?: string
  timeout?: boolean
  error?: string
}

const CACHE_TTL = 5 * 60 * 1000
const cache = new Map<string, { at: number; hits: SearchHit[] }>()
const collectionCache = new Map<string, { at: number; page: CollectionPage }>()

function basesFor(mode: ApiMode): string[] {
  if (mode === 'mirror') return [BASES.mirror]
  if (mode === 'official') return [BASES.official]
  return [BASES.mirror, BASES.official]
}

function asItemType(value: unknown): ItemType | undefined {
  return value === 1 || value === 2 || value === 3 || value === 4 || value === 6
    ? value
    : undefined
}

function yearOf(value: unknown): number | undefined {
  if (typeof value !== 'string') return undefined
  const year = parseInt(value.slice(0, 4), 10)
  return Number.isFinite(year) && year > 1900 ? year : undefined
}

export function normalizeCover(url?: string | null): string {
  if (!url) return ''
  let value = String(url).trim()
  if (!value) return ''
  if (value.startsWith('//')) value = `https:${value}`
  value = value.replace(/^http:\/\//i, 'https://')

  const m = value.match(/^https:\/\/(lain\.bgm\.(?:lat|tv))(\/.*)$/i)
  if (!m) return value

  const host = m[1]
  let path = m[2]
  if (path.startsWith('/r/')) return value

  if (path.startsWith('/pic/cover/')) {
    path = path.replace(/^\/pic\/cover\/[cmgs]\//i, '/pic/cover/l/')
    if (!path.startsWith('/pic/cover/l/')) return value
    return `https://${host}/r/400${path}`
  }

  if (path.startsWith('/pic/crt/')) {
    path = path.replace(/^\/pic\/crt\/[smg]\//i, '/pic/crt/l/')
    if (!path.startsWith('/pic/crt/l/')) return value
    return `https://${host}/r/400${path}`
  }

  return value
}

function mapV0(raw: unknown): SearchHit | null {
  if (!raw || typeof raw !== 'object') return null
  const s = raw as Record<string, unknown>
  const id = typeof s.id === 'number' ? s.id : Number(s.id)
  const name = typeof s.name === 'string' ? s.name : ''
  if (!Number.isFinite(id) || !name) return null

  const images = (s.images || {}) as Record<string, string>
  const rating = (s.rating || {}) as Record<string, unknown>
  const rawScore =
    typeof rating.score === 'number' ? rating.score : typeof s.score === 'number' ? s.score : 0
  const score = rawScore > 0 ? rawScore : undefined
  const title =
    typeof s.name_cn === 'string' && s.name_cn.trim() ? s.name_cn.trim() : name.trim()

  return {
    id,
    title,
    original: name.trim(),
    type: asItemType(s.type) ?? 2,
    year: yearOf(s.date),
    cover: normalizeCover(images.common || images.large || images.medium || images.small),
    score,
    summary:
      typeof s.summary === 'string'
        ? s.summary
        : typeof s.short_summary === 'string'
          ? s.short_summary
          : undefined,
  }
}

function mapLegacy(raw: unknown): SearchHit | null {
  if (!raw || typeof raw !== 'object') return null
  const s = raw as Record<string, unknown>
  const id = typeof s.id === 'number' ? s.id : Number(s.id)
  const name = typeof s.name === 'string' ? s.name : ''
  if (!Number.isFinite(id) || !name) return null

  const images = (s.images || {}) as Record<string, string>
  const title =
    typeof s.name_cn === 'string' && s.name_cn.trim() ? s.name_cn.trim() : name.trim()
  const scoreRaw = (s.rating || {}) as Record<string, unknown>

  return {
    id,
    title,
    original: name.trim(),
    type: asItemType(s.type) ?? 2,
    year: yearOf(s.air_date) ?? yearOf(s.date),
    cover: normalizeCover(images.common || images.large || images.medium || images.small),
    score: typeof scoreRaw.score === 'number' && scoreRaw.score > 0 ? scoreRaw.score : undefined,
    summary: typeof s.summary === 'string' ? s.summary : undefined,
  }
}

function isAbort(error: unknown, signal?: AbortSignal): boolean {
  return !!signal?.aborted || (error instanceof DOMException && error.name === 'AbortError')
}

async function fetchJson(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  outerSignal?: AbortSignal,
): Promise<FetchResult> {
  const controller = new AbortController()
  let timedOut = false
  const timer = window.setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)
  const onAbort = () => controller.abort()
  outerSignal?.addEventListener('abort', onAbort)

  try {
    if (outerSignal?.aborted) throw new DOMException('Aborted', 'AbortError')
    const res = await fetch(url, { ...init, signal: controller.signal, cache: 'no-store' })
    const text = await res.text()
    let data: unknown = null
    try {
      data = JSON.parse(text)
    } catch {
      /* not json */
    }
    return { ok: res.ok, status: res.status, data, text }
  } catch (error) {
    if (outerSignal?.aborted) throw new DOMException('Aborted', 'AbortError')
    if (timedOut) return { ok: false, status: 0, data: null, timeout: true, error: 'timeout' }
    return {
      ok: false,
      status: 0,
      data: null,
      error: error instanceof Error ? error.message : 'network error',
    }
  } finally {
    window.clearTimeout(timer)
    outerSignal?.removeEventListener('abort', onAbort)
  }
}

export async function searchSubjects(
  keyword: string,
  types: ItemType[],
  mode: ApiMode = getApiMode(),
  signal?: AbortSignal,
  offset = 0,
): Promise<SearchHit[]> {
  const q = keyword.trim()
  if (!q) return []

  const typeKey = [...types].sort().join(',')
  const cacheKey = `${mode}|${typeKey}|${q.toLowerCase()}|${offset}`
  const cached = cache.get(cacheKey)
  if (cached && Date.now() - cached.at < CACHE_TTL) return cached.hits

  let anyResponse = false

  for (const base of basesFor(mode)) {
    try {
      const result = await fetchJson(
        `${base}/v0/search/subjects?limit=${SEARCH_PAGE_SIZE}&offset=${offset}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ keyword: q, filter: { type: types, nsfw: false } }),
        },
        15000,
        signal,
      )
      if (result.ok && result.data && typeof result.data === 'object') {
        anyResponse = true
        const payload = result.data as { data?: unknown[]; total?: number }
        if (Array.isArray(payload.data)) {
          const hits = sortHits(
            payload.data.map(mapV0).filter((h): h is SearchHit => !!h),
            q,
          )
          if (hits.length > 0 || payload.total === 0) {
            cache.set(cacheKey, { at: Date.now(), hits })
            return hits
          }
        }
      }
    } catch (error) {
      if (isAbort(error, signal)) throw error
    }
  }

  // legacy GET 兜底：一次只能查一个类型，逐个查再合并
  // 旧接口没有分页，加载更多时不再回退，避免重复结果。
  if (offset > 0) {
    if (!anyResponse) {
      throw new Error('Bangumi 接口不可用，请检查网络或切换接口')
    }
    return []
  }

  for (const base of basesFor(mode)) {
    const merged = new Map<number, SearchHit>()
    for (const type of types) {
      try {
        const result = await fetchJson(
          `${base}/search/subject/${encodeURIComponent(q)}?type=${type}&responseGroup=large&max_results=10`,
          { headers: { Accept: 'application/json' } },
          10000,
          signal,
        )
        if (result.ok && result.data && typeof result.data === 'object') {
          anyResponse = true
          const payload = result.data as { list?: unknown[] }
          if (Array.isArray(payload.list)) {
            for (const raw of payload.list) {
              const hit = mapLegacy(raw)
              if (hit) merged.set(hit.id, hit)
            }
          }
        }
      } catch (error) {
        if (isAbort(error, signal)) throw error
      }
    }
    if (merged.size > 0) {
      const hits = sortHits([...merged.values()].slice(0, SEARCH_PAGE_SIZE), q)
      cache.set(cacheKey, { at: Date.now(), hits })
      return hits
    }
  }

  if (!anyResponse) {
    throw new Error('Bangumi 接口不可用，请检查网络或切换接口')
  }

  cache.set(cacheKey, { at: Date.now(), hits: [] })
  return []
}

function normalizeText(value: string): string {
  return value.toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '')
}

function relevanceOf(hit: SearchHit, query: string): number {
  const q = normalizeText(query)
  const title = normalizeText(hit.title)
  const original = normalizeText(hit.original)
  if (title === q || original === q) return 0
  if (title.startsWith(q) || original.startsWith(q)) return 1
  if (title.includes(q) || original.includes(q)) return 2
  return 3
}

function sortHits(hits: SearchHit[], query: string): SearchHit[] {
  return hits.slice().sort((a, b) => {
    const ra = relevanceOf(a, query)
    const rb = relevanceOf(b, query)
    if (ra !== rb) return ra - rb
    const sa = a.score ?? 0
    const sb = b.score ?? 0
    if (sa !== sb) return sb - sa
    return 0
  })
}

function mapCollection(raw: unknown): SearchHit | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Record<string, unknown>
  const hit = mapV0(item.subject)
  if (!hit) return null
  const rate = typeof item.rate === 'number' && item.rate > 0 ? item.rate : undefined
  return rate ? { ...hit, userScore: rate } : hit
}

export function parseUsername(input: string): string {
  const value = input.trim()
  if (!value) return ''
  const m = value.match(/(?:bgm\.tv|bangumi\.tv)\/user\/([^/?#]+)/i)
  if (m) {
    try {
      return decodeURIComponent(m[1])
    } catch {
      return m[1]
    }
  }
  return value.replace(/^@/, '')
}

export function parseSubjectId(input: string): number | null {
  const value = input.trim()
  if (!value) return null
  const m = value.match(/subject\/(\d{1,8})/i)
  if (m) return Number(m[1])
  if (/^\d{1,8}$/.test(value)) return Number(value)
  return null
}

export async function fetchSubject(
  id: number,
  mode: ApiMode = getApiMode(),
  signal?: AbortSignal,
): Promise<SearchHit | null> {
  let anyResponse = false
  for (const base of basesFor(mode)) {
    try {
      const result = await fetchJson(
        `${base}/v0/subjects/${id}`,
        { headers: { Accept: 'application/json' } },
        15000,
        signal,
      )
      if (result.status === 404) return null
      if (result.ok && result.data) {
        anyResponse = true
        return mapV0(result.data)
      }
    } catch (error) {
      if (isAbort(error, signal)) throw error
    }
  }
  if (!anyResponse) throw new Error('Bangumi 接口不可用，请检查网络或切换接口')
  return null
}

export async function fetchCollection(
  username: string,
  subjectType: ItemType,
  status: number,
  offset = 0,
  mode: ApiMode = getApiMode(),
  signal?: AbortSignal,
): Promise<CollectionPage> {
  const user = parseUsername(username)
  if (!user) throw new Error('请输入 Bangumi 用户名')

  const cacheKey = `${mode}|${user}|${subjectType}|${status}|${offset}`
  const cached = collectionCache.get(cacheKey)
  if (cached && Date.now() - cached.at < CACHE_TTL) return cached.page

  let anyResponse = false
  for (const base of basesFor(mode)) {
    try {
      const result = await fetchJson(
        `${base}/v0/users/${encodeURIComponent(user)}/collections?subject_type=${subjectType}&type=${status}&limit=100&offset=${offset}`,
        { headers: { Accept: 'application/json' } },
        15000,
        signal,
      )
      if (result.status === 404) {
        throw new Error('没有找到这个用户，或收藏未公开')
      }
      if (result.ok && result.data && typeof result.data === 'object') {
        anyResponse = true
        const payload = result.data as { data?: unknown[]; total?: number }
        const hits = Array.isArray(payload.data)
          ? payload.data.map(mapCollection).filter((hit): hit is SearchHit => !!hit)
          : []
        const page: CollectionPage = {
          hits,
          total: typeof payload.total === 'number' ? payload.total : hits.length,
        }
        collectionCache.set(cacheKey, { at: Date.now(), page })
        return page
      }
    } catch (error) {
      if (isAbort(error, signal)) throw error
      if (error instanceof Error && error.message.includes('没有找到')) throw error
    }
  }

  if (!anyResponse) throw new Error('Bangumi 接口不可用，请检查网络或切换接口')
  return { hits: [], total: 0 }
}

export function bestMatch(query: string, hits: SearchHit[]): SearchHit | null {
  if (hits.length === 0) return null
  const q = normalizeText(query)
  if (!q) return hits[0]

  const exact = hits.find((h) => normalizeText(h.title) === q || normalizeText(h.original) === q)
  if (exact) return exact

  const starts = hits.find(
    (h) => normalizeText(h.title).startsWith(q) || normalizeText(h.original).startsWith(q),
  )
  if (starts) return starts

  const includes = hits.find(
    (h) => normalizeText(h.title).includes(q) || normalizeText(h.original).includes(q),
  )
  if (includes) return includes

  return hits[0]
}

export function hitToNewItem(hit: SearchHit): NewItem {
  return {
    source: 'bangumi',
    sourceId: hit.id,
    title: hit.title,
    titleOriginal: hit.original,
    type: hit.type,
    year: hit.year,
    cover: normalizeCover(hit.cover),
    score: hit.score,
    summary: hit.summary,
  }
}

export function apiModeLabel(mode: ApiMode): string {
  if (mode === 'mirror') return '仅镜像 api.bgm.lat'
  if (mode === 'official') return '仅官方 api.bgm.tv'
  return '自动（先镜像，再官方）'
}
