import type { ApiMode, NewItem } from '../types'
import { getApiMode } from './storage'
import { normalizeCover } from './bangumi'

const BASES: Record<Exclude<ApiMode, 'auto'>, string> = {
  mirror: 'https://api.bgm.lat',
  official: 'https://api.bgm.tv',
}

export const ROLE_ORDER = ['主角', '配角', '客串', '旁白']
export const ROLE_COLOR: Record<string, string> = {
  主角: '#f97316',
  配角: '#3b82f6',
  客串: '#64748b',
  旁白: '#8b5cf6',
}

export interface CharacterHit {
  id: number
  name: string
  nameCn?: string
  cover: string
  summary?: string
  collects?: number
  gender?: string
}

export interface SubjectCharacterHit {
  id: number
  name: string
  nameCn?: string
  cover: string
  relation?: string
  actors: string[]
  summary?: string
}

export interface CharacterPage {
  hits: CharacterHit[]
  total: number
}

export interface CharacterContext {
  workId?: number
  workTitle?: string
  workTitleOriginal?: string
  role?: string
  actors?: string[]
}

export interface CharacterSubjectHit {
  id: number
  name: string
  nameCn?: string
  staff?: string
  type?: number
  cover: string
}

interface FetchResult {
  ok: boolean
  status: number
  data: unknown
  text?: string
  error?: string
}

const CACHE_TTL = 5 * 60 * 1000
const searchCache = new Map<string, { at: number; page: CharacterPage }>()
const subjectCache = new Map<string, { at: number; hits: SubjectCharacterHit[] }>()
const worksCache = new Map<string, { at: number; hits: CharacterSubjectHit[] }>()
const detailCache = new Map<string, { at: number; hit: CharacterHit | null }>()

function basesFor(mode: ApiMode): string[] {
  if (mode === 'mirror') return [BASES.mirror]
  if (mode === 'official') return [BASES.official]
  return [BASES.mirror, BASES.official]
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
    if (timedOut) return { ok: false, status: 0, data: null, error: 'timeout' }
    return {
      ok: false,
      status: 0,
      data: null,
      error: error instanceof Error ? error.message : 'network error',
    }
  } finally {
    clearTimeout(timer)
    outerSignal?.removeEventListener('abort', onAbort)
  }
}

function chineseNameFromInfobox(infobox: unknown): string | undefined {
  if (!Array.isArray(infobox)) return undefined
  for (const entry of infobox) {
    if (!entry || typeof entry !== 'object') continue
    const item = entry as { key?: unknown; value?: unknown }
    if (typeof item.key !== 'string' || typeof item.value !== 'string') continue
    if (
      item.key.includes('简体中文名') ||
      item.key.includes('中文名') ||
      item.key.includes('中文译名')
    ) {
      const value = item.value.trim()
      if (value) return value
    }
  }
  return undefined
}

function pickCover(images: unknown): string {
  if (!images || typeof images !== 'object') return ''
  const map = images as Record<string, unknown>
  const value =
    map.medium || map.common || map.large || map.small || map.grid || ''
  return typeof value === 'string' ? normalizeCover(value) : ''
}

function collectCount(stat: unknown): number | undefined {
  if (!stat || typeof stat !== 'object') return undefined
  const value = (stat as Record<string, unknown>).collects
  return typeof value === 'number' ? value : undefined
}

function mapCharacter(raw: unknown): CharacterHit | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Record<string, unknown>
  const id = typeof item.id === 'number' ? item.id : Number(item.id)
  const name = typeof item.name === 'string' ? item.name.trim() : ''
  if (!Number.isFinite(id) || !name) return null
  const nameCnRaw =
    typeof item.name_cn === 'string' ? item.name_cn.trim() : ''
  const nameCn = nameCnRaw || chineseNameFromInfobox(item.infobox)
  return {
    id,
    name,
    nameCn: nameCn || undefined,
    cover: pickCover(item.images),
    summary: typeof item.summary === 'string' ? item.summary : undefined,
    collects: collectCount(item.stat),
    gender: typeof item.gender === 'string' ? item.gender : undefined,
  }
}

function mapSubjectCharacter(raw: unknown): SubjectCharacterHit | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Record<string, unknown>
  const id = typeof item.id === 'number' ? item.id : Number(item.id)
  const name = typeof item.name === 'string' ? item.name.trim() : ''
  if (!Number.isFinite(id) || !name) return null

  const actors = Array.isArray(item.actors)
    ? item.actors
        .map((actor) => {
          if (!actor || typeof actor !== 'object') return ''
          const value = (actor as Record<string, unknown>).name
          return typeof value === 'string' ? value.trim() : ''
        })
        .filter(Boolean)
    : []

  return {
    id,
    name,
    cover: pickCover(item.images),
    relation: typeof item.relation === 'string' ? item.relation : undefined,
    actors,
    summary: typeof item.summary === 'string' ? item.summary : undefined,
  }
}

function sortSubjectCharacters(hits: SubjectCharacterHit[]): SubjectCharacterHit[] {
  return hits.slice().sort((a, b) => {
    const ai = a.relation ? ROLE_ORDER.indexOf(a.relation) : -1
    const bi = b.relation ? ROLE_ORDER.indexOf(b.relation) : -1
    const ar = ai < 0 ? 99 : ai
    const br = bi < 0 ? 99 : bi
    if (ar !== br) return ar - br
    return a.id - b.id
  })
}

export async function searchCharacters(
  keyword: string,
  mode: ApiMode = getApiMode(),
  signal?: AbortSignal,
  offset = 0,
): Promise<CharacterPage> {
  const q = keyword.trim()
  if (!q) return { hits: [], total: 0 }

  const cacheKey = `${mode}|${q.toLowerCase()}|${offset}`
  const cached = searchCache.get(cacheKey)
  if (cached && Date.now() - cached.at < CACHE_TTL) return cached.page

  let anyResponse = false
  for (const base of basesFor(mode)) {
    try {
      const result = await fetchJson(
        `${base}/v0/search/characters?limit=20&offset=${offset}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ keyword: q }),
        },
        15000,
        signal,
      )
      if (result.ok && result.data && typeof result.data === 'object') {
        anyResponse = true
        const payload = result.data as { data?: unknown[]; total?: number }
        const hits = Array.isArray(payload.data)
          ? payload.data.map(mapCharacter).filter((hit): hit is CharacterHit => !!hit)
          : []
        const page = {
          hits,
          total: typeof payload.total === 'number' ? payload.total : hits.length,
        }
        searchCache.set(cacheKey, { at: Date.now(), page })
        return page
      }
    } catch (error) {
      if (isAbort(error, signal)) throw error
    }
  }

  if (!anyResponse) {
    throw new Error('Bangumi 接口不可用，请检查网络或切换接口')
  }
  return { hits: [], total: 0 }
}

export async function fetchSubjectCharacters(
  subjectId: number,
  mode: ApiMode = getApiMode(),
  signal?: AbortSignal,
): Promise<SubjectCharacterHit[]> {
  const cacheKey = `${mode}|${subjectId}`
  const cached = subjectCache.get(cacheKey)
  if (cached && Date.now() - cached.at < CACHE_TTL) return cached.hits

  let anyResponse = false
  for (const base of basesFor(mode)) {
    try {
      const result = await fetchJson(
        `${base}/v0/subjects/${subjectId}/characters`,
        { headers: { Accept: 'application/json' } },
        15000,
        signal,
      )
      if (result.ok && Array.isArray(result.data)) {
        anyResponse = true
        const hits = sortSubjectCharacters(
          result.data
            .map(mapSubjectCharacter)
            .filter((hit): hit is SubjectCharacterHit => !!hit),
        )
        subjectCache.set(cacheKey, { at: Date.now(), hits })
        return hits
      }
    } catch (error) {
      if (isAbort(error, signal)) throw error
    }
  }

  if (!anyResponse) {
    throw new Error('Bangumi 接口不可用，请检查网络或切换接口')
  }
  return []
}

export async function fetchCharacter(
  id: number,
  mode: ApiMode = getApiMode(),
  signal?: AbortSignal,
): Promise<CharacterHit | null> {
  const cacheKey = `${mode}|${id}`
  const cached = detailCache.get(cacheKey)
  if (cached && Date.now() - cached.at < CACHE_TTL) return cached.hit

  let anyResponse = false
  for (const base of basesFor(mode)) {
    try {
      const result = await fetchJson(
        `${base}/v0/characters/${id}`,
        { headers: { Accept: 'application/json' } },
        15000,
        signal,
      )
      if (result.status === 404) return null
      if (result.ok && result.data) {
        anyResponse = true
        const hit = mapCharacter(result.data)
        detailCache.set(cacheKey, { at: Date.now(), hit })
        return hit
      }
    } catch (error) {
      if (isAbort(error, signal)) throw error
    }
  }

  if (!anyResponse) {
    throw new Error('Bangumi 接口不可用，请检查网络或切换接口')
  }
  return null
}

function mapCharacterSubject(raw: unknown): CharacterSubjectHit | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Record<string, unknown>
  const id = typeof item.id === 'number' ? item.id : Number(item.id)
  const name = typeof item.name === 'string' ? item.name.trim() : ''
  if (!Number.isFinite(id) || !name) return null
  const nameCn = typeof item.name_cn === 'string' ? item.name_cn.trim() : ''
  const image = typeof item.image === 'string' ? item.image : ''
  return {
    id,
    name,
    nameCn: nameCn || undefined,
    staff: typeof item.staff === 'string' ? item.staff : undefined,
    type: typeof item.type === 'number' ? item.type : undefined,
    cover: image ? normalizeCover(image) : '',
  }
}

export async function fetchCharacterSubjects(
  id: number,
  mode: ApiMode = getApiMode(),
  signal?: AbortSignal,
): Promise<CharacterSubjectHit[]> {
  const cacheKey = `${mode}|${id}`
  const cached = worksCache.get(cacheKey)
  if (cached && Date.now() - cached.at < CACHE_TTL) return cached.hits

  let anyResponse = false
  for (const base of basesFor(mode)) {
    try {
      const result = await fetchJson(
        `${base}/v0/characters/${id}/subjects`,
        { headers: { Accept: 'application/json' } },
        15000,
        signal,
      )
      if (result.ok && Array.isArray(result.data)) {
        anyResponse = true
        const hits = result.data
          .map(mapCharacterSubject)
          .filter((hit): hit is CharacterSubjectHit => !!hit)
          .sort((a, b) => {
            const ai = a.staff ? ROLE_ORDER.indexOf(a.staff) : -1
            const bi = b.staff ? ROLE_ORDER.indexOf(b.staff) : -1
            const ar = ai < 0 ? 99 : ai
            const br = bi < 0 ? 99 : bi
            if (ar !== br) return ar - br
            const typeRank = (type?: number) =>
              type === 2 ? 0 : type === 1 ? 1 : type === 4 ? 2 : type === 6 ? 3 : 9
            const at = typeRank(a.type)
            const bt = typeRank(b.type)
            if (at !== bt) return at - bt
            return a.id - b.id
          })
        worksCache.set(cacheKey, { at: Date.now(), hits })
        return hits
      }
    } catch (error) {
      if (isAbort(error, signal)) throw error
    }
  }

  if (!anyResponse) {
    throw new Error('Bangumi 接口不可用，请检查网络或切换接口')
  }
  return []
}

export function characterToNewItem(
  hit: CharacterHit | SubjectCharacterHit,
  context: CharacterContext = {},
): NewItem {
  return {
    source: 'bangumi',
    sourceId: hit.id,
    title: ('nameCn' in hit && hit.nameCn) || hit.name,
    titleOriginal: hit.name,
    cover: hit.cover,
    summary: hit.summary,
    collects: 'collects' in hit ? hit.collects : undefined,
    gender: 'gender' in hit ? hit.gender : undefined,
    workId: context.workId,
    workTitle: context.workTitle,
    workTitleOriginal: context.workTitleOriginal,
    role:
      context.role ||
      ('relation' in hit ? hit.relation : undefined),
    actors: context.actors || ('actors' in hit ? hit.actors : undefined),
  }
}
