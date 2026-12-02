import { useEffect, useMemo, useRef, useState } from 'react'
import type { ApiMode, Board, NewItem } from '../types'
import {
  characterToNewItem,
  fetchCharacter,
  fetchCharacterSubjects,
  fetchSubjectCharacters,
  searchCharacters,
  type CharacterHit,
} from '../lib/characters'
import { toast } from '../store/toast'
import { RemoteCover } from './RemoteCover'

export function CharacterSearchPanel({
  board,
  apiMode,
  onAdd,
  onRemove,
}: {
  board: Board
  apiMode: ApiMode
  onAdd: (items: NewItem[]) => number
  onRemove: (ids: string[]) => number
}) {
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<CharacterHit[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [searched, setSearched] = useState(false)
  const [retry, setRetry] = useState(0)
  const [addingId, setAddingId] = useState<number | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const seqRef = useRef(0)

  const addedIds = useMemo(() => {
    const set = new Set<number>()
    for (const item of board.items) {
      if (item.source === 'bangumi' && item.sourceId != null) set.add(item.sourceId)
    }
    return set
  }, [board.items])

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    seqRef.current += 1
    setLoadingMore(false)
    const q = query.trim()
    if (!q) {
      setHits([])
      setTotal(0)
      setSearched(false)
      setLoading(false)
      setError('')
      return
    }

    const controller = new AbortController()
    setLoading(true)
    setError('')
    const timer = window.setTimeout(async () => {
      try {
        const page = await searchCharacters(q, apiMode, controller.signal, 0)
        if (controller.signal.aborted) return
        setHits(page.hits)
        setTotal(page.total)
        setSearched(true)
      } catch (err) {
        if (controller.signal.aborted) return
        setHits([])
        setTotal(0)
        setSearched(true)
        setError(err instanceof Error ? err.message : '搜索角色失败')
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, 420)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [query, apiMode, retry])

  const findBoardItem = (id: number) =>
    board.items.find((item) => item.source === 'bangumi' && item.sourceId === id)

  const toggleHit = async (hit: CharacterHit) => {
    const existing = findBoardItem(hit.id)
    if (existing) {
      onRemove([existing.id])
      return
    }
    if (addingId != null) return
    setAddingId(hit.id)
    try {
      const [detail, subjects] = await Promise.all([
        fetchCharacter(hit.id, apiMode).catch(() => null),
        fetchCharacterSubjects(hit.id, apiMode).catch(() => []),
      ])
      const merged: CharacterHit = detail
        ? {
            ...hit,
            nameCn: detail.nameCn || hit.nameCn,
            cover: detail.cover || hit.cover,
            summary: detail.summary || hit.summary,
            collects: detail.collects ?? hit.collects,
            gender: detail.gender || hit.gender,
          }
        : hit
      const work = subjects[0]
      let actors: string[] | undefined
      let role = work?.staff
      if (work) {
        try {
          const list = await fetchSubjectCharacters(work.id, apiMode)
          const matched = list.find((character) => character.id === hit.id)
          if (matched) {
            if (matched.actors.length > 0) actors = matched.actors
            role = matched.relation || role
          }
        } catch {
          /* 作品角色列表失败时仍保留作品信息 */
        }
      }
      onAdd([
        characterToNewItem(merged, work
          ? {
              workId: work.id,
              workTitle: work.nameCn || work.name,
              workTitleOriginal: work.name,
              role,
              actors,
            }
          : {}),
      ])
    } finally {
      setAddingId(null)
    }
  }

  const addedCount = hits.reduce((count, hit) => count + (addedIds.has(hit.id) ? 1 : 0), 0)
  const hasMore = hits.length < total

  const loadMore = async () => {
    const q = query.trim()
    if (!q || loadingMore) return
    const seq = seqRef.current
    setLoadingMore(true)
    try {
      const page = await searchCharacters(q, apiMode, undefined, hits.length)
      if (seqRef.current !== seq) return
      setHits((previous) => {
        const seen = new Set(previous.map((hit) => hit.id))
        return [...previous, ...page.hits.filter((hit) => !seen.has(hit.id))]
      })
      setTotal(page.total)
    } catch (err) {
      if (seqRef.current === seq) {
        toast(err instanceof Error ? err.message : '加载更多失败')
      }
    } finally {
      if (seqRef.current === seq) setLoadingMore(false)
    }
  }

  const selectAll = () => {
    const pending = hits.filter((hit) => !addedIds.has(hit.id))
    if (pending.length === 0) {
      toast('当前结果都已加入')
      return
    }
    onAdd(pending.map((hit) => characterToNewItem(hit)))
  }

  const deselectAll = () => {
    const ids = hits.flatMap((hit) => {
      const item = findBoardItem(hit.id)
      return item ? [item.id] : []
    })
    if (ids.length === 0) {
      toast('当前结果里没有已加入的角色')
      return
    }
    onRemove(ids)
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="sticky -top-3 z-10 -mx-1 bg-[#141821] px-1 pb-1 pt-1">
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">
            🔍
          </span>
          <input
            ref={inputRef}
            data-testid="character-search-input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索角色名，优先日文名 / 罗马音"
            className="w-full rounded-xl border border-white/10 bg-[#0f1218] py-2.5 pl-9 pr-3 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-orange-400/70"
          />
          {loading ? (
            <span className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin rounded-full border-2 border-orange-400/30 border-t-orange-400" />
          ) : null}
        </div>
        <p className="mt-1 text-[10px] text-slate-600">
          Bangumi 角色搜索对中文名支持较弱；建议用日文名/罗马音，或先按作品选角色。
        </p>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-400/20 bg-rose-400/[0.06] px-3 py-2.5 text-xs text-rose-200">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => setRetry((value) => value + 1)}
            className="mt-2 rounded-lg border border-rose-300/30 px-2.5 py-1 text-[11px] text-rose-100 hover:bg-rose-400/10"
          >
            重试
          </button>
        </div>
      ) : null}

      {hits.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
          <span className="text-[11px] text-slate-400">
            结果 {hits.length} 条 · 已加入 {addedCount}
          </span>
          <div className="ml-auto flex gap-1.5">
            <button
              type="button"
              data-testid="character-search-select-all"
              onClick={selectAll}
              disabled={addedCount === hits.length}
              className="rounded-lg border border-white/10 px-2 py-1 text-[10px] text-slate-300 hover:bg-white/5 disabled:opacity-40"
            >
              全选本页
            </button>
            <button
              type="button"
              onClick={deselectAll}
              disabled={addedCount === 0}
              className="rounded-lg border border-white/10 px-2 py-1 text-[10px] text-slate-400 hover:bg-white/5 disabled:opacity-40"
            >
              取消选择
            </button>
          </div>
        </div>
      ) : null}

      {loading && hits.length === 0 ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={index}
              className="flex animate-pulse gap-2 rounded-xl border border-white/5 bg-white/[0.02] p-2"
            >
              <div className="h-[74px] w-[56px] shrink-0 rounded-lg bg-white/5" />
              <div className="flex flex-1 flex-col gap-2 py-1">
                <div className="h-3 w-4/5 rounded bg-white/5" />
                <div className="h-2.5 w-3/5 rounded bg-white/5" />
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {!loading && searched && hits.length === 0 && !error ? (
        <div className="rounded-xl border border-white/5 bg-white/[0.02] px-4 py-8 text-center text-xs text-slate-500">
          没有找到「{query.trim()}」，试试日文名/罗马音，或按作品选角色。
        </div>
      ) : null}

      {!searched && !loading ? (
        <div className="rounded-xl border border-white/5 bg-white/[0.02] px-4 py-8 text-center">
          <p className="text-xs text-slate-500">输入角色名开始搜索</p>
          <p className="mt-1 text-[10px] text-slate-600">
            中文名命中率较低；也可以切到「按作品」从作品角色列表选择
          </p>
        </div>
      ) : null}

      {hits.length > 0 ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {hits.map((hit) => {
            const isAdded = addedIds.has(hit.id)
            const isAdding = addingId === hit.id
            return (
              <button
                key={hit.id}
                type="button"
                data-testid={`character-search-hit-${hit.id}`}
                aria-pressed={isAdded}
                disabled={isAdding}
                onClick={() => void toggleHit(hit)}
                className={`group flex gap-2 rounded-xl border p-2 text-left transition-colors ${
                  isAdded
                    ? 'border-emerald-400/30 bg-emerald-400/[0.07] hover:border-rose-400/50'
                    : 'border-white/10 bg-white/[0.02] hover:border-orange-400/50'
                }`}
              >
                <RemoteCover
                  src={hit.cover}
                  alt={hit.name}
                  className="h-[74px] w-[56px] shrink-0"
                  fit="contain"
                />
                <div className="min-w-0 flex-1 py-0.5">
                  <div className="line-clamp-2 text-xs font-semibold leading-snug text-slate-100">
                    {hit.nameCn || hit.name}
                  </div>
                  {hit.name && hit.nameCn && hit.name !== hit.nameCn ? (
                    <div className="mt-0.5 truncate text-[10px] text-slate-500">
                      {hit.name}
                    </div>
                  ) : null}
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                    {isAdding ? (
                      <span className="text-sky-300">读取作品 / 详情中…</span>
                    ) : null}
                    {hit.gender ? (
                      <span className="rounded bg-white/5 px-1 py-0.5">
                        {hit.gender === 'male' ? '男' : hit.gender === 'female' ? '女' : hit.gender}
                      </span>
                    ) : null}
                    {hit.collects ? <span>收藏 {hit.collects}</span> : null}
                  </div>
                  {hit.summary ? (
                    <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-slate-600">
                      {hit.summary}
                    </p>
                  ) : null}
                </div>
                <span
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-black ${
                    isAdded
                      ? 'bg-emerald-400/15 text-emerald-300'
                      : 'bg-white/5 text-slate-400 group-hover:text-white'
                  }`}
                >
                  {isAdded ? '✓' : '+'}
                </span>
              </button>
            )
          })}
        </div>
      ) : null}

      {hits.length > 0 && hasMore ? (
        <button
          type="button"
          onClick={() => void loadMore()}
          disabled={loadingMore}
          className="mx-auto rounded-xl border border-white/10 px-4 py-2 text-xs text-slate-300 hover:bg-white/5 disabled:opacity-40"
        >
          {loadingMore ? '加载中…' : '加载更多'}
        </button>
      ) : null}
    </div>
  )
}
