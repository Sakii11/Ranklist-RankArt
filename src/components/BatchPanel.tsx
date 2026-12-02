import { useEffect, useRef, useState } from 'react'
import type { ApiMode, Board, NewItem } from '../types'
import { TYPE_LABEL } from '../types'
import { ALL_TYPES, bestMatch, hitToNewItem, searchSubjects, type SearchHit } from '../lib/bangumi'
import { sleep, uid } from '../lib/utils'
import { toast } from '../store/toast'
import { RemoteCover } from './RemoteCover'

type RowStatus = 'pending' | 'searching' | 'found' | 'notfound' | 'error' | 'added'

interface BatchRow {
  id: string
  query: string
  status: RowStatus
  candidates: SearchHit[]
  selected: number
}

export function BatchPanel({
  apiMode,
  onAdd,
}: {
  board: Board
  apiMode: ApiMode
  onAdd: (items: NewItem[], options?: { silent?: boolean }) => number
}) {
  const [text, setText] = useState('')
  const [rows, setRows] = useState<BatchRow[]>([])
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const cancelledRef = useRef(false)
  const runIdRef = useRef(0)

  useEffect(() => {
    return () => {
      cancelledRef.current = true
      runIdRef.current += 1
    }
  }, [])

  const start = async () => {
    const queries = [...new Set(
      text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean),
    )].slice(0, 30)

    if (queries.length === 0) {
      toast('先粘贴作品名，一行一个')
      return
    }

    const runId = runIdRef.current + 1
    runIdRef.current = runId
    cancelledRef.current = false
    setRunning(true)
    setProgress({ done: 0, total: queries.length })

    const initial: BatchRow[] = queries.map((query) => ({
      id: uid('row'),
      query,
      status: 'pending',
      candidates: [],
      selected: 0,
    }))
    setRows(initial)

    for (let index = 0; index < initial.length; index += 1) {
      if (cancelledRef.current || runIdRef.current !== runId) break

      setRows((prev) =>
        prev.map((row, i) => (i === index ? { ...row, status: 'searching' } : row)),
      )

      try {
        const hits = await searchSubjects(queries[index], ALL_TYPES, apiMode)
        if (cancelledRef.current || runIdRef.current !== runId) break

        const best = bestMatch(queries[index], hits)
        const candidates = best
          ? [best, ...hits.filter((hit) => hit.id !== best.id).slice(0, 4)]
          : hits.slice(0, 5)

        setRows((prev) =>
          prev.map((row, i) =>
            i === index
              ? {
                  ...row,
                  status: best ? 'found' : 'notfound',
                  candidates,
                  selected: 0,
                }
              : row,
          ),
        )
      } catch {
        if (cancelledRef.current || runIdRef.current !== runId) break
        setRows((prev) =>
          prev.map((row, i) => (i === index ? { ...row, status: 'error' } : row)),
        )
      }

      setProgress({ done: index + 1, total: initial.length })
      await sleep(320)
    }

    if (runIdRef.current === runId) setRunning(false)
  }

  const cancel = () => {
    cancelledRef.current = true
    runIdRef.current += 1
    setRunning(false)
    toast('已停止匹配')
  }

  const selectedHits = rows
    .filter((row) => row.candidates.length > 0 && row.selected >= 0)
    .map((row) => row.candidates[row.selected])
    .filter((hit): hit is SearchHit => !!hit)

  const addAll = () => {
    const unique = new Map<number, SearchHit>()
    for (const hit of selectedHits) unique.set(hit.id, hit)
    if (unique.size === 0) {
      toast('没有可加入的作品')
      return
    }

    const items = [...unique.values()].map(hitToNewItem)
    const added = onAdd(items, { silent: true })
    const addedIds = new Set(items.map((item) => item.sourceId).filter(Boolean) as number[])

    setRows((prev) =>
      prev.map((row) =>
        row.candidates[row.selected] && addedIds.has(row.candidates[row.selected].id)
          ? { ...row, status: 'added' }
          : row,
      ),
    )

    if (added > 0) {
      toast(`已加入 ${added} 部作品到待排序${added < items.length ? `（${items.length - added} 部已在榜中）` : ''}`)
    } else {
      toast('这些作品都已经在榜里了')
    }
  }

  const statusText: Record<RowStatus, string> = {
    pending: '等待',
    searching: '匹配中',
    found: '已匹配',
    notfound: '未找到',
    error: '失败',
    added: '已加入',
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <label className="mb-1.5 block text-xs text-slate-400">
          一行一个作品名，最多 30 行
        </label>
        <textarea
          data-testid="batch-input"
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={5}
          placeholder={'孤独摇滚\n葬送的芙莉莲\n极乐迪斯科\n星际牛仔'}
          className="w-full resize-y rounded-xl border border-white/10 bg-[#0f1218] px-3 py-2.5 text-sm leading-relaxed text-slate-100 outline-none placeholder:text-slate-600 focus:border-orange-400/70"
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {!running ? (
            <button
              type="button"
              onClick={start}
              disabled={!text.trim()}
              className="rounded-xl bg-orange-500 px-4 py-2 text-sm font-black text-black hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
            >
              开始匹配
            </button>
          ) : (
            <button
              type="button"
              onClick={cancel}
              className="rounded-xl border border-rose-400/30 px-4 py-2 text-sm font-semibold text-rose-200 hover:bg-rose-400/10"
            >
              停止匹配
            </button>
          )}
          <span className="text-[10px] text-slate-500">
            逐条查询，约 0.3–1 秒/条，避免请求过快
          </span>
        </div>
      </div>

      {progress.total > 0 ? (
        <div>
          <div className="mb-1 flex justify-between text-[10px] text-slate-500">
            <span>匹配进度</span>
            <span>
              {progress.done} / {progress.total}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/5">
            <div
              className="h-full rounded-full bg-orange-500 transition-all"
              style={{ width: `${(progress.done / progress.total) * 100}%` }}
            />
          </div>
        </div>
      ) : null}

      {rows.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          {rows.map((row, index) => {
            const candidate = row.candidates[row.selected]
            return (
              <div
                key={row.id}
                className={`flex items-center gap-2 rounded-xl border p-2 ${
                  row.status === 'added'
                    ? 'border-emerald-400/20 bg-emerald-400/[0.04]'
                    : 'border-white/10 bg-white/[0.02]'
                }`}
              >
                <span className="w-4 shrink-0 text-center text-[10px] text-slate-600">
                  {index + 1}
                </span>
                <RemoteCover
                  src={candidate?.cover}
                  alt={candidate?.title || row.query}
                  className="h-12 w-9 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[10px] text-slate-500">{row.query}</div>
                  <div className="truncate text-xs font-semibold text-slate-100">
                    {candidate ? candidate.title : statusText[row.status]}
                  </div>
                  {row.candidates.length > 1 ? (
                    <select
                      value={row.selected}
                      onChange={(event) => {
                        const selected = Number(event.target.value)
                        setRows((prev) =>
                          prev.map((item, i) => (i === index ? { ...item, selected } : item)),
                        )
                      }}
                      className="mt-1 w-full rounded-md border border-white/10 bg-[#0f1218] px-1.5 py-1 text-[10px] text-slate-300 outline-none"
                    >
                      {row.candidates.map((hit, hitIndex) => (
                        <option key={hit.id} value={hitIndex}>
                          {hit.title}
                          {hit.year ? ` · ${hit.year}` : ''}
                          {hit.original && hit.original !== hit.title ? ` / ${hit.original}` : ''}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </div>
                <div className="shrink-0 text-right">
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
                      row.status === 'found'
                        ? 'bg-emerald-400/10 text-emerald-300'
                        : row.status === 'added'
                          ? 'bg-emerald-400/10 text-emerald-300'
                          : row.status === 'searching'
                            ? 'bg-sky-400/10 text-sky-300'
                            : row.status === 'notfound'
                              ? 'bg-amber-400/10 text-amber-300'
                              : row.status === 'error'
                                ? 'bg-rose-400/10 text-rose-300'
                                : 'bg-white/5 text-slate-500'
                    }`}
                  >
                    {statusText[row.status]}
                  </span>
                  {candidate ? (
                    <div className="mt-1 text-[9px] text-slate-500">
                      {TYPE_LABEL[candidate.type] ?? '其他'}
                      {candidate.year ? ` · ${candidate.year}` : ''}
                    </div>
                  ) : null}
                </div>
              </div>
            )
          })}
        </div>
      ) : null}

      {rows.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={addAll}
            disabled={selectedHits.length === 0 || running}
            className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-black text-black hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
          >
            加入待排序（{new Set(selectedHits.map((hit) => hit.id)).size}）
          </button>
          <span className="text-[10px] text-slate-500">
            未找到的行可以切到「手动」逐个添加
          </span>
        </div>
      ) : null}
    </div>
  )
}
