import { useEffect, useMemo, useRef, useState } from 'react'
import type { ApiMode, Board, NewItem } from '../types'
import { TYPE_LABEL } from '../types'
import {
  SEARCH_PAGE_SIZE,
  TYPE_FILTERS,
  fetchSubject,
  hitToNewItem,
  parseSubjectId,
  searchSubjects,
  type SearchHit,
} from '../lib/bangumi'
import { toast } from '../store/toast'
import { RemoteCover } from './RemoteCover'

export function SearchPanel({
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
  const [filterKey, setFilterKey] = useState('all')
  const [hits, setHits] = useState<SearchHit[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [searched, setSearched] = useState(false)
  const [retry, setRetry] = useState(0)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [idMode, setIdMode] = useState(false)
  const [idValue, setIdValue] = useState('')
  const [idLoading, setIdLoading] = useState(false)
  const [idError, setIdError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const seqRef = useRef(0)

  const filter = TYPE_FILTERS.find((item) => item.key === filterKey) ?? TYPE_FILTERS[0]
  const typesKey = filter.types.join(',')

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
    setHasMore(false)

    const q = query.trim()
    if (!q) {
      setHits([])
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
        const result = await searchSubjects(q, filter.types, apiMode, controller.signal)
        if (controller.signal.aborted) return
        setHits(result)
        setSearched(true)
        setHasMore(result.length >= SEARCH_PAGE_SIZE)
      } catch (err) {
        if (controller.signal.aborted) return
        setHits([])
        setSearched(true)
        setHasMore(false)
        setError(err instanceof Error ? err.message : '搜索失败，请稍后再试')
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, 420)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, typesKey, apiMode, retry])

  const addHit = (hit: SearchHit): boolean => {
    const existing = board.items.find(
      (item) => item.source === 'bangumi' && item.sourceId === hit.id,
    )
    if (existing) {
      toast('这部作品已经在榜单里了')
      return false
    }
    const count = onAdd([hitToNewItem(hit)])
    if (count === 0) {
      toast('这部作品已经在榜单里了')
      return false
    }
    return true
  }

  const findBoardItem = (hit: SearchHit) =>
    board.items.find((item) => item.source === 'bangumi' && item.sourceId === hit.id)

  const toggleHit = (hit: SearchHit) => {
    const existing = findBoardItem(hit)
    if (existing) {
      onRemove([existing.id])
      return
    }
    onAdd([hitToNewItem(hit)])
  }

  const addedCount = hits.reduce((count, hit) => count + (addedIds.has(hit.id) ? 1 : 0), 0)

  const selectAll = () => {
    const pending = hits.filter((hit) => !addedIds.has(hit.id)).map(hitToNewItem)
    if (pending.length === 0) {
      toast('当前结果都已加入')
      return
    }
    onAdd(pending)
  }

  const deselectAll = () => {
    const ids = hits.flatMap((hit) => {
      const item = findBoardItem(hit)
      return item ? [item.id] : []
    })
    if (ids.length === 0) {
      toast('当前结果里没有已加入的作品')
      return
    }
    onRemove(ids)
  }

  const loadMore = async () => {
    const q = query.trim()
    if (!q || loadingMore) return
    const seq = seqRef.current
    setLoadingMore(true)
    try {
      const next = await searchSubjects(q, filter.types, apiMode, undefined, hits.length)
      if (seqRef.current !== seq) return
      setHits((previous) => {
        const seen = new Set(previous.map((hit) => hit.id))
        return [...previous, ...next.filter((hit) => !seen.has(hit.id))]
      })
      setHasMore(next.length >= SEARCH_PAGE_SIZE)
    } catch (err) {
      if (seqRef.current === seq) {
        toast(err instanceof Error ? err.message : '加载更多失败')
      }
    } finally {
      if (seqRef.current === seq) setLoadingMore(false)
    }
  }

  const addById = async () => {
    const id = parseSubjectId(idValue)
    if (!id) {
      setIdError('请输入 Bangumi 链接或数字 ID，例如 bgm.tv/subject/253')
      return
    }
    setIdLoading(true)
    setIdError('')
    try {
      const hit = await fetchSubject(id, apiMode)
      if (!hit) {
        setIdError('没有找到这个条目')
        return
      }
      if (addHit(hit)) {
        setIdMode(false)
        setIdValue('')
      }
    } catch (err) {
      setIdError(err instanceof Error ? err.message : '读取条目失败')
    } finally {
      setIdLoading(false)
    }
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
            data-testid="search-input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索动画 / 漫画 / 小说 / 游戏，例如：孤独摇滚"
            className="w-full rounded-xl border border-white/10 bg-[#0f1218] py-2.5 pl-9 pr-3 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-orange-400/70"
          />
          {loading ? (
            <span className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin rounded-full border-2 border-orange-400/30 border-t-orange-400" />
          ) : null}
        </div>

        <div className="mt-2 flex flex-wrap gap-1.5">
          {TYPE_FILTERS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilterKey(item.key)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                filterKey === item.key
                  ? 'bg-orange-500 text-black'
                  : 'bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setIdMode((value) => !value)}
            className={`rounded-full border px-2 py-1 text-[10px] font-semibold ${
              idMode
                ? 'border-orange-400/60 bg-orange-400/10 text-orange-200'
                : 'border-white/10 text-slate-400 hover:bg-white/5 hover:text-white'
            }`}
          >
            ID / 链接
          </button>
          <span className="ml-auto self-center text-[10px] text-slate-600">
            数据来源 Bangumi
          </span>
        </div>

        {idMode ? (
          <div className="mt-2 rounded-xl border border-white/10 bg-white/[0.02] p-2">
            <div className="flex flex-wrap gap-2">
              <input
                autoFocus
                value={idValue}
                onChange={(event) => {
                  setIdValue(event.target.value)
                  setIdError('')
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void addById()
                }}
                placeholder="bgm.tv/subject/253 或 253"
                className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#0f1218] px-2.5 py-1.5 text-xs text-slate-100 outline-none placeholder:text-slate-600 focus:border-orange-400/70"
              />
              <button
                type="button"
                data-testid="subject-id-add"
                onClick={() => void addById()}
                disabled={idLoading || !idValue.trim()}
                className="rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-black text-black hover:brightness-110 disabled:opacity-40"
              >
                {idLoading ? '读取中…' : '添加'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIdMode(false)
                  setIdValue('')
                  setIdError('')
                }}
                className="rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-slate-400 hover:bg-white/5"
              >
                取消
              </button>
            </div>
            {idError ? <p className="mt-1 text-[10px] text-rose-300">{idError}</p> : null}
          </div>
        ) : null}
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-400/20 bg-rose-400/[0.06] px-3 py-3 text-xs text-rose-200">
          <p className="font-semibold">搜索失败</p>
          <p className="mt-1 text-rose-200/70">
            可能是网络、CORS 或接口暂时不可用。可以切换到「手动」先添加。
          </p>
          <button
            type="button"
            onClick={() => setRetry((n) => n + 1)}
            className="mt-2 rounded-lg border border-rose-300/30 px-2.5 py-1 text-[11px] text-rose-100 hover:bg-rose-400/10"
          >
            重试
          </button>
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
                <div className="h-2.5 w-2/5 rounded bg-white/5" />
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {!loading && searched && hits.length === 0 && !error ? (
        <div className="rounded-xl border border-white/5 bg-white/[0.02] px-4 py-8 text-center text-xs text-slate-500">
          没有找到「{query.trim()}」，试试原名、日文名，或切换到「手动」添加。
        </div>
      ) : null}

      {!searched && !loading ? (
        <div className="rounded-xl border border-white/5 bg-white/[0.02] px-4 py-8 text-center">
          <p className="text-xs text-slate-500">输入作品名开始搜索</p>
          <p className="mt-1 text-[10px] text-slate-600">
            搜索结果会显示中文名、原名、年份和 Bangumi 评分
          </p>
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
              data-testid="search-select-all"
              onClick={selectAll}
              disabled={addedCount === hits.length}
              className="rounded-lg border border-white/10 px-2 py-1 text-[10px] text-slate-300 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"
            >
              全选本页
            </button>
            <button
              type="button"
              data-testid="search-deselect-all"
              onClick={deselectAll}
              disabled={addedCount === 0}
              className="rounded-lg border border-white/10 px-2 py-1 text-[10px] text-slate-400 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"
            >
              取消选择
            </button>
          </div>
        </div>
      ) : null}

      {hits.length > 0 ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {hits.map((hit) => {
            const isAdded = addedIds.has(hit.id)
            return (
              <button
                key={hit.id}
                type="button"
                data-testid={`search-hit-${hit.id}`}
                aria-pressed={isAdded}
                onClick={() => toggleHit(hit)}
                className={`group flex gap-2 rounded-xl border p-2 text-left transition-colors ${
                  isAdded
                    ? 'border-emerald-400/30 bg-emerald-400/[0.07] hover:border-rose-400/50'
                    : 'border-white/10 bg-white/[0.02] hover:border-orange-400/50 hover:bg-orange-400/[0.05]'
                }`}
              >
                <RemoteCover
                  src={hit.cover}
                  alt={hit.title}
                  className="h-[74px] w-[56px] shrink-0"
                />
                <div className="min-w-0 flex-1 py-0.5">
                  <div className="line-clamp-2 text-xs font-semibold leading-snug text-slate-100">
                    {hit.title}
                  </div>
                  {hit.original && hit.original !== hit.title ? (
                    <div className="mt-0.5 truncate text-[10px] text-slate-500">
                      {hit.original}
                    </div>
                  ) : null}
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                    {hit.year ? <span>{hit.year}</span> : null}
                    <span className="rounded bg-white/5 px-1 py-0.5">
                      {TYPE_LABEL[hit.type] ?? '其他'}
                    </span>
                    {hit.score ? (
                      <span className="text-amber-400/80">★ {hit.score.toFixed(1)}</span>
                    ) : null}
                  </div>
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
          data-testid="search-load-more"
          onClick={() => void loadMore()}
          disabled={loadingMore}
          className="mx-auto rounded-xl border border-white/10 px-4 py-2 text-xs text-slate-300 hover:bg-white/5 disabled:opacity-40"
        >
          {loadingMore ? '加载中…' : '加载更多'}
        </button>
      ) : null}

      {hits.length > 0 ? (
        <p className="text-center text-[10px] text-slate-600">
          没找到？可以把作品名换成日文原名，或切到「手动」添加
        </p>
      ) : null}
    </div>
  )
}
