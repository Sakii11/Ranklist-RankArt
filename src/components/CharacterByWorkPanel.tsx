import { useEffect, useMemo, useRef, useState } from 'react'
import type { ApiMode, Board, NewItem } from '../types'
import { TYPE_LABEL } from '../types'
import { ALL_TYPES, searchSubjects, type SearchHit } from '../lib/bangumi'
import {
  ROLE_COLOR,
  characterToNewItem,
  fetchCharacter,
  fetchSubjectCharacters,
  type SubjectCharacterHit,
} from '../lib/characters'
import { toast } from '../store/toast'
import { RemoteCover } from './RemoteCover'

export function CharacterByWorkPanel({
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
  const [subjects, setSubjects] = useState<SearchHit[]>([])
  const [subjectLoading, setSubjectLoading] = useState(false)
  const [subjectError, setSubjectError] = useState('')
  const [searched, setSearched] = useState(false)
  const [selected, setSelected] = useState<SearchHit | null>(null)
  const [characters, setCharacters] = useState<SubjectCharacterHit[]>([])
  const [charLoading, setCharLoading] = useState(false)
  const [charError, setCharError] = useState('')
  const [charFilter, setCharFilter] = useState('')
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
    const q = query.trim()
    if (!q || selected) {
      setSubjects([])
      setSubjectLoading(false)
      setSubjectError('')
      setSearched(false)
      return
    }

    const controller = new AbortController()
    setSubjectLoading(true)
    setSubjectError('')
    const timer = window.setTimeout(async () => {
      try {
        const result = await searchSubjects(q, ALL_TYPES, apiMode, controller.signal)
        if (controller.signal.aborted) return
        setSubjects(result)
        setSearched(true)
      } catch (error) {
        if (controller.signal.aborted) return
        setSubjects([])
        setSearched(true)
        setSubjectError(error instanceof Error ? error.message : '搜索作品失败')
      } finally {
        if (!controller.signal.aborted) setSubjectLoading(false)
      }
    }, 420)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [query, apiMode, selected])

  const openSubject = async (subject: SearchHit) => {
    setSelected(subject)
    setCharacters([])
    setCharFilter('')
    setCharError('')
    setCharLoading(true)
    try {
      const result = await fetchSubjectCharacters(subject.id, apiMode)
      setCharacters(result)
    } catch (error) {
      setCharError(error instanceof Error ? error.message : '读取角色失败')
    } finally {
      setCharLoading(false)
    }
  }

  const findBoardItem = (characterId: number) =>
    board.items.find((item) => item.source === 'bangumi' && item.sourceId === characterId)

  const contextFor = (character: SubjectCharacterHit) => ({
    workId: selected?.id,
    workTitle: selected?.title,
    workTitleOriginal: selected?.original,
    role: character.relation,
    actors: character.actors,
  })

  const toggleCharacter = async (character: SubjectCharacterHit) => {
    const existing = findBoardItem(character.id)
    if (existing) {
      onRemove([existing.id])
      return
    }
    if (addingId != null) return
    setAddingId(character.id)
    try {
      let detail: Awaited<ReturnType<typeof fetchCharacter>> = null
      try {
        detail = await fetchCharacter(character.id, apiMode)
      } catch {
        detail = null
      }
      const hit = detail
        ? {
            ...character,
            nameCn: detail.nameCn || character.nameCn,
            cover: detail.cover || character.cover,
            summary: detail.summary || character.summary,
            collects: detail.collects,
            gender: detail.gender,
          }
        : character
      onAdd([characterToNewItem(hit, contextFor(character))])
    } finally {
      setAddingId(null)
    }
  }

  const addedCount = characters.reduce(
    (count, character) => count + (addedIds.has(character.id) ? 1 : 0),
    0,
  )

  const visibleCharacters = useMemo(() => {
    const needle = charFilter.trim().toLowerCase()
    if (!needle) return characters
    return characters.filter(
      (character) =>
        character.name.toLowerCase().includes(needle) ||
        character.relation?.toLowerCase().includes(needle) ||
        character.actors.some((actor) => actor.toLowerCase().includes(needle)),
    )
  }, [characters, charFilter])

  const selectAll = () => {
    if (!selected) return
    const pending = characters.filter((character) => !addedIds.has(character.id))
    if (pending.length === 0) {
      toast('当前作品的角色都已加入')
      return
    }
    onAdd(pending.map((character) => characterToNewItem(character, contextFor(character))))
  }

  const deselectAll = () => {
    const ids = characters.flatMap((character) => {
      const item = findBoardItem(character.id)
      return item ? [item.id] : []
    })
    if (ids.length === 0) {
      toast('当前作品没有已加入的角色')
      return
    }
    onRemove(ids)
  }

  if (selected) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
          <RemoteCover
            src={selected.cover}
            alt={selected.title}
            className="h-16 w-12 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold text-slate-100">{selected.title}</div>
            <div className="truncate text-[10px] text-slate-500">
              {selected.original} · {selected.year || '年份未知'} · {TYPE_LABEL[selected.type] ?? '作品'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setSelected(null)
              setCharacters([])
              setCharFilter('')
              setQuery('')
            }}
            className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-300 hover:bg-white/5"
          >
            换一部作品
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            value={charFilter}
            onChange={(event) => setCharFilter(event.target.value)}
            placeholder="筛选角色名 / 定位 / CV"
            className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0f1218] px-3 py-2 text-xs text-slate-100 outline-none placeholder:text-slate-600 focus:border-orange-400/70"
          />
          <span className="text-[10px] text-slate-500">
            共 {characters.length} 位 · 已加入 {addedCount}
          </span>
          <button
            type="button"
            data-testid="character-select-all"
            onClick={selectAll}
            disabled={addedCount === characters.length && characters.length > 0}
            className="rounded-lg border border-white/10 px-2 py-1.5 text-[10px] text-slate-300 hover:bg-white/5 disabled:opacity-40"
          >
            全选本页
          </button>
          <button
            type="button"
            onClick={deselectAll}
            disabled={addedCount === 0}
            className="rounded-lg border border-white/10 px-2 py-1.5 text-[10px] text-slate-400 hover:bg-white/5 disabled:opacity-40"
          >
            取消选择
          </button>
        </div>

        <p className="text-[10px] leading-relaxed text-slate-600">
          单张加入会额外读取一次角色详情补中文名；「全选本页」批量加入使用角色原名，不再逐条请求。
        </p>

        {charError ? (
          <div className="rounded-xl border border-rose-400/20 bg-rose-400/[0.06] px-3 py-2.5 text-xs text-rose-200">
            {charError}
          </div>
        ) : null}

        {charLoading ? (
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

        {!charLoading && characters.length > 0 ? (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {visibleCharacters.map((character) => {
              const isAdded = addedIds.has(character.id)
              const isAdding = addingId === character.id
              const roleColor = character.relation ? ROLE_COLOR[character.relation] ?? '#64748b' : '#64748b'
              return (
                <button
                  key={character.id}
                  type="button"
                  data-testid={`character-hit-${character.id}`}
                  aria-pressed={isAdded}
                  disabled={isAdding}
                  onClick={() => void toggleCharacter(character)}
                  className={`group flex gap-2 rounded-xl border p-2 text-left transition-colors ${
                    isAdded
                      ? 'border-emerald-400/30 bg-emerald-400/[0.07] hover:border-rose-400/50'
                      : 'border-white/10 bg-white/[0.02] hover:border-orange-400/50'
                  }`}
                >
                  <div className="relative shrink-0">
                    <RemoteCover
                      src={character.cover}
                      alt={character.name}
                      className="h-[74px] w-[56px]"
                      fit="contain"
                    />
                    {character.relation ? (
                      <span
                        className="absolute bottom-1 left-1 rounded px-1 py-0.5 text-[9px] font-bold text-white/95"
                        style={{ backgroundColor: `${roleColor}cc` }}
                      >
                        {character.relation}
                      </span>
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1 py-0.5">
                    <div className="line-clamp-2 text-xs font-semibold leading-snug text-slate-100">
                      {character.name}
                    </div>
                    {character.actors.length > 0 ? (
                      <div className="mt-0.5 truncate text-[10px] text-slate-500">
                        CV {character.actors.slice(0, 2).join(' / ')}
                      </div>
                    ) : null}
                    <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-500">
                      {isAdding ? <span className="text-sky-300">读取详情中…</span> : null}
                      {isAdded ? <span className="text-emerald-300">已在榜中</span> : null}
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

        {!charLoading && characters.length > 0 && visibleCharacters.length === 0 ? (
          <div className="rounded-xl border border-white/5 bg-white/[0.02] px-4 py-8 text-center text-xs text-slate-500">
            没有匹配的角色。
          </div>
        ) : null}

        {!charLoading && characters.length === 0 && !charError ? (
          <div className="rounded-xl border border-white/5 bg-white/[0.02] px-4 py-8 text-center text-xs text-slate-500">
            这部作品暂时没有角色数据。
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">
          🔍
        </span>
        <input
          ref={inputRef}
          data-testid="character-work-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索作品，例如：星际牛仔、孤独摇滚"
          className="w-full rounded-xl border border-white/10 bg-[#0f1218] py-2.5 pl-9 pr-3 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-orange-400/70"
        />
        {subjectLoading ? (
          <span className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin rounded-full border-2 border-orange-400/30 border-t-orange-400" />
        ) : null}
      </div>

      <p className="text-[10px] leading-relaxed text-slate-600">
        先搜作品，再点作品进入角色列表；这是人物榜最可靠的添加方式。
      </p>

      {subjectError ? (
        <div className="rounded-xl border border-rose-400/20 bg-rose-400/[0.06] px-3 py-2.5 text-xs text-rose-200">
          {subjectError}
        </div>
      ) : null}

      {!searched && !subjectLoading ? (
        <div className="rounded-xl border border-white/5 bg-white/[0.02] px-4 py-8 text-center">
          <p className="text-xs text-slate-500">输入作品名开始搜索</p>
          <p className="mt-1 text-[10px] text-slate-600">
            选择作品后，会列出该作品的角色、定位和 CV
          </p>
        </div>
      ) : null}

      {subjects.length > 0 ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {subjects.map((subject) => (
            <button
              key={subject.id}
              type="button"
              data-testid={`character-subject-${subject.id}`}
              onClick={() => void openSubject(subject)}
              className="flex gap-2 rounded-xl border border-white/10 bg-white/[0.02] p-2 text-left transition-colors hover:border-orange-400/50 hover:bg-orange-400/[0.05]"
            >
              <RemoteCover
                src={subject.cover}
                alt={subject.title}
                className="h-[74px] w-[56px] shrink-0"
              />
              <div className="min-w-0 flex-1 py-0.5">
                <div className="line-clamp-2 text-xs font-semibold leading-snug text-slate-100">
                  {subject.title}
                </div>
                {subject.original && subject.original !== subject.title ? (
                  <div className="mt-0.5 truncate text-[10px] text-slate-500">
                    {subject.original}
                  </div>
                ) : null}
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                  {subject.year ? <span>{subject.year}</span> : null}
                  <span className="rounded bg-white/5 px-1 py-0.5">
                    {TYPE_LABEL[subject.type] ?? '作品'}
                  </span>
                </div>
              </div>
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/5 text-xs text-slate-400">
                →
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
