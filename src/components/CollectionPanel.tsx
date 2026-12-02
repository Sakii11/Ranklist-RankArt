import { useMemo, useState } from 'react'
import type { ApiMode, Board, ItemType, NewItem } from '../types'
import { TYPE_LABEL } from '../types'
import {
  fetchCollection,
  hitToNewItem,
  parseUsername,
  type SearchHit,
} from '../lib/bangumi'
import { toast } from '../store/toast'
import { RemoteCover } from './RemoteCover'

const SUBJECT_TYPES: { value: ItemType; label: string }[] = [
  { value: 2, label: '动画' },
  { value: 1, label: '书籍' },
  { value: 4, label: '游戏' },
  { value: 3, label: '音乐' },
]

const STATUS_OPTIONS: { value: number; label: string }[] = [
  { value: 1, label: '想看 / 想玩' },
  { value: 2, label: '看过 / 玩过' },
  { value: 3, label: '在看 / 在玩' },
  { value: 4, label: '搁置' },
  { value: 5, label: '抛弃' },
]

function mergeHits(previous: SearchHit[], next: SearchHit[]): SearchHit[] {
  const map = new Map<number, SearchHit>()
  for (const hit of previous) map.set(hit.id, hit)
  for (const hit of next) map.set(hit.id, hit)
  return [...map.values()]
}

export function CollectionPanel({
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
  const [username, setUsername] = useState('')
  const [subjectType, setSubjectType] = useState<ItemType>(2)
  const [status, setStatus] = useState(2)
  const [hits, setHits] = useState<SearchHit[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')

  const addedIds = useMemo(() => {
    const set = new Set<number>()
    for (const item of board.items) {
      if (item.source === 'bangumi' && item.sourceId != null) set.add(item.sourceId)
    }
    return set
  }, [board.items])

  const findBoardItem = (hit: SearchHit) =>
    board.items.find((item) => item.source === 'bangumi' && item.sourceId === hit.id)

  const addedCount = hits.reduce((count, hit) => count + (addedIds.has(hit.id) ? 1 : 0), 0)

  const resetResults = () => {
    setHits([])
    setTotal(0)
    setLoaded(false)
    setError('')
  }

  const load = async (offset = 0) => {
    const user = parseUsername(username)
    if (!user) {
      setError('请输入 Bangumi 用户名或主页链接')
      return
    }

    if (offset === 0) {
      setLoading(true)
      resetResults()
    } else {
      setLoadingMore(true)
    }
    setError('')

    try {
      const page = await fetchCollection(user, subjectType, status, offset, apiMode)
      setHits((previous) => (offset === 0 ? page.hits : mergeHits(previous, page.hits)))
      setTotal(page.total)
      setLoaded(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : '读取收藏失败')
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }

  const toggleHit = (hit: SearchHit) => {
    const existing = findBoardItem(hit)
    if (existing) {
      onRemove([existing.id])
      return
    }
    onAdd([hitToNewItem(hit)])
  }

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

  const changeType = (value: ItemType) => {
    setSubjectType(value)
    resetResults()
  }

  const changeStatus = (value: number) => {
    setStatus(value)
    resetResults()
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
        <label className="mb-1 block text-xs text-slate-400">Bangumi 用户名 / 主页链接</label>
        <div className="flex flex-wrap gap-2">
          <input
            data-testid="collection-username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void load(0)
            }}
            placeholder="例如：sai 或 https://bgm.tv/user/sai"
            className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0f1218] px-3 py-2.5 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-orange-400/70"
          />
          <button
            type="button"
            data-testid="collection-load"
            onClick={() => void load(0)}
            disabled={loading || !username.trim()}
            className="rounded-xl bg-orange-500 px-4 py-2 text-sm font-black text-black hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {loading ? '读取中…' : '读取收藏'}
          </button>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {SUBJECT_TYPES.map((type) => (
            <button
              key={type.value}
              type="button"
              onClick={() => changeType(type.value)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                subjectType === type.value
                  ? 'bg-orange-500 text-black'
                  : 'bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white'
              }`}
            >
              {type.label}
            </button>
          ))}
          <select
            value={status}
            onChange={(event) => changeStatus(Number(event.target.value))}
            className="ml-auto rounded-lg border border-white/10 bg-[#0f1218] px-2 py-1.5 text-[11px] text-slate-300 outline-none focus:border-orange-400/60"
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <p className="mt-1.5 text-[10px] leading-relaxed text-slate-600">
          只读取公开收藏；私有收藏需要 OAuth，暂不支持。每页 100 条。点击卡片加入，再点一次移除。
        </p>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-400/20 bg-rose-400/[0.06] px-3 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      ) : null}

      {loading ? (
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

      {!loading && !loaded ? (
        <div className="rounded-xl border border-white/5 bg-white/[0.02] px-4 py-8 text-center">
          <p className="text-xs text-slate-500">输入用户名，读取你的 Bangumi 公开收藏</p>
          <p className="mt-1 text-[10px] text-slate-600">
            读取后点击卡片即可加入，再点一次移除
          </p>
        </div>
      ) : null}

      {loaded ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
          <span className="text-[11px] text-slate-400">
            共 {total} 条，已加载 {hits.length} 条
          </span>
          <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
            已加入 {addedCount}
          </span>
          <div className="ml-auto flex gap-1.5">
            <button
              type="button"
              data-testid="collection-select-all"
              onClick={selectAll}
              disabled={addedCount === hits.length && hits.length > 0}
              className="rounded-lg border border-white/10 px-2 py-1 text-[10px] text-slate-300 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"
            >
              全选本页
            </button>
            <button
              type="button"
              data-testid="collection-deselect-all"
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
                data-testid={`collection-hit-${hit.id}`}
                aria-pressed={isAdded}
                onClick={() => toggleHit(hit)}
                className={`group flex gap-2 rounded-xl border p-2 text-left transition-colors ${
                  isAdded
                    ? 'border-emerald-400/30 bg-emerald-400/[0.06] hover:border-rose-400/50'
                    : 'border-white/10 bg-white/[0.02] hover:border-orange-400/40'
                }`}
              >
                <div className="relative shrink-0">
                  <RemoteCover
                    src={hit.cover}
                    alt={hit.title}
                    className="h-[74px] w-[56px]"
                  />
                  <span
                    className={`absolute left-1 top-1 flex h-4 w-4 items-center justify-center rounded border text-[9px] font-black ${
                      isAdded
                        ? 'border-emerald-300 bg-emerald-400 text-black'
                        : 'border-white/40 bg-black/50 text-transparent'
                    }`}
                  >
                    ✓
                  </span>
                </div>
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
                    {hit.userScore ? (
                      <span className="text-sky-300/80">我的 {hit.userScore}</span>
                    ) : null}
                  </div>
                </div>
                {isAdded ? (
                  <span className="self-center text-[10px] text-emerald-300">已在榜中</span>
                ) : null}
              </button>
            )
          })}
        </div>
      ) : null}

      {loaded && hits.length === 0 ? (
        <div className="rounded-xl border border-white/5 bg-white/[0.02] px-4 py-8 text-center text-xs text-slate-500">
          这个收藏夹是空的，或者没有符合当前筛选的作品。
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {hits.length < total ? (
          <button
            type="button"
            onClick={() => void load(hits.length)}
            disabled={loadingMore}
            className="rounded-xl border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/5 disabled:opacity-40"
          >
            {loadingMore ? '加载中…' : '加载更多'}
          </button>
        ) : null}
        {loaded && hits.length > 0 ? (
          <span className="text-[10px] text-slate-600">
            已加载 {hits.length} / {total}
          </span>
        ) : null}
      </div>
    </div>
  )
}
