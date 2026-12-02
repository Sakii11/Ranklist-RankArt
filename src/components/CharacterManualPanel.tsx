import { useEffect, useRef, useState } from 'react'
import type { Item, NewItem } from '../types'
import { normalizeCover } from '../lib/bangumi'
import { fileToCoverDataUrl } from '../lib/image'
import { toast } from '../store/toast'
import { RemoteCover } from './RemoteCover'

const ROLE_OPTIONS = ['主角', '配角', '客串', '旁白', '其他']

export function CharacterManualPanel({
  initial,
  submitLabel = '添加到待排序',
  onSubmit,
  onCancel,
}: {
  initial?: Item
  submitLabel?: string
  onSubmit: (item: NewItem) => void
  onCancel?: () => void
}) {
  const [name, setName] = useState(initial?.title ?? '')
  const [original, setOriginal] = useState(initial?.titleOriginal ?? '')
  const [workTitle, setWorkTitle] = useState(initial?.workTitle ?? '')
  const [role, setRole] = useState(initial?.role ?? '')
  const [actors, setActors] = useState((initial?.actors ?? []).join(', '))
  const [cover, setCover] = useState(initial?.cover ?? '')
  const [tagsInput, setTagsInput] = useState((initial?.tags ?? []).join(', '))
  const [note, setNote] = useState(initial?.note ?? '')
  const [coverError, setCoverError] = useState('')
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setName(initial?.title ?? '')
    setOriginal(initial?.titleOriginal ?? '')
    setWorkTitle(initial?.workTitle ?? '')
    setRole(initial?.role ?? '')
    setActors((initial?.actors ?? []).join(', '))
    setCover(initial?.cover ?? '')
    setTagsInput((initial?.tags ?? []).join(', '))
    setNote(initial?.note ?? '')
    setCoverError('')
  }, [initial?.id])

  const coverPreview = normalizeCover(cover)
  const isLocalCover = cover.startsWith('data:')

  const onCoverFile = async (file: File | undefined) => {
    if (!file) return
    setUploading(true)
    setCoverError('')
    try {
      const data = await fileToCoverDataUrl(file)
      setCover(data)
      toast('本地封面已压缩并使用')
    } catch (error) {
      setCoverError(error instanceof Error ? error.message : '图片处理失败')
    } finally {
      setUploading(false)
    }
  }

  const submit = () => {
    const nextName = name.trim()
    if (!nextName) return

    const actorList = [
      ...new Set(
        actors
          .split(/[,，、\s]+/)
          .map((actor) => actor.trim().slice(0, 40))
          .filter(Boolean),
      ),
    ].slice(0, 8)
    const tags = [
      ...new Set(
        tagsInput
          .split(/[,，、\s]+/)
          .map((tag) => tag.trim().slice(0, 16))
          .filter(Boolean),
      ),
    ].slice(0, 8)

    const item: NewItem = {
      source: initial?.source ?? 'manual',
      sourceId: initial?.sourceId,
      title: nextName,
      titleOriginal: original.trim() || undefined,
      cover: coverPreview || undefined,
      summary: initial?.summary,
      collects: initial?.collects,
      gender: initial?.gender,
      workId: initial?.workId,
      workTitle: workTitle.trim() || undefined,
      workTitleOriginal: initial?.workTitleOriginal,
      role: role.trim() || undefined,
      actors: actorList.length > 0 ? actorList : undefined,
      tags: tags.length > 0 ? tags : undefined,
      note: note.trim() || undefined,
    }

    onSubmit(item)

    if (!initial) {
      setName('')
      setOriginal('')
      setWorkTitle('')
      setRole('')
      setActors('')
      setCover('')
      setTagsInput('')
      setNote('')
    }
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      <div>
        <label className="mb-1 block text-xs text-slate-400">
          角色名 <span className="text-rose-400">*</span>
        </label>
        <input
          autoFocus
          data-testid="character-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="例如：斯派克·斯皮格尔"
          className="w-full rounded-xl border border-white/10 bg-[#0f1218] px-3 py-2.5 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-orange-400/70"
        />
      </div>

      <div>
        <label className="mb-1 block text-xs text-slate-400">原名 / 日文名 / 英文名</label>
        <input
          data-testid="character-original"
          value={original}
          onChange={(event) => setOriginal(event.target.value)}
          placeholder="可选，例如：スパイク・スピーゲル"
          className="w-full rounded-xl border border-white/10 bg-[#0f1218] px-3 py-2.5 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-orange-400/70"
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="mb-1 block text-xs text-slate-400">所属作品</label>
          <input
            data-testid="character-work"
            value={workTitle}
            onChange={(event) => setWorkTitle(event.target.value)}
            placeholder="可选"
            className="w-full rounded-xl border border-white/10 bg-[#0f1218] px-3 py-2.5 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-orange-400/70"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-slate-400">角色定位</label>
          <select
            data-testid="character-role"
            value={role}
            onChange={(event) => setRole(event.target.value)}
            className="w-full rounded-xl border border-white/10 bg-[#0f1218] px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-orange-400/70"
          >
            <option value="">未指定</option>
            {ROLE_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs text-slate-400">CV</label>
        <input
          data-testid="character-actors"
          value={actors}
          onChange={(event) => setActors(event.target.value)}
          placeholder="用逗号分隔，例如 山寺宏一, Steven Blum"
          className="w-full rounded-xl border border-white/10 bg-[#0f1218] px-3 py-2.5 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-orange-400/70"
        />
      </div>

      <div>
        <label className="mb-1 block text-xs text-slate-400">封面（URL 或本地图片）</label>
        <div className="flex flex-wrap gap-2">
          <input
            value={isLocalCover ? '本地图片（已压缩）' : cover}
            readOnly={isLocalCover}
            onChange={(event) => {
              if (!isLocalCover) setCover(event.target.value)
            }}
            placeholder="可选，粘贴图片地址"
            className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0f1218] px-3 py-2.5 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-orange-400/70"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="rounded-xl border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/5 disabled:opacity-40"
          >
            {uploading ? '处理中…' : '上传图片'}
          </button>
          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-white/10">
            <RemoteCover src={coverPreview} alt={name || '封面'} className="h-full w-full" rounded="" fit="contain" />
          </div>
          <input
            ref={fileRef}
            data-testid="character-cover-file"
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              void onCoverFile(file)
            }}
          />
        </div>
        {cover ? (
          <button
            type="button"
            onClick={() => {
              setCover('')
              setCoverError('')
            }}
            className="mt-1 text-[10px] text-rose-300/80 hover:text-rose-200"
          >
            清除封面
          </button>
        ) : null}
        {coverError ? (
          <p className="mt-1 text-[10px] text-rose-300">{coverError}</p>
        ) : (
          <p className="mt-1 text-[10px] text-slate-600">
            Bangumi 角色图会自动换成可导出的 /r/ 地址；本地图片会压缩后嵌入榜单。
          </p>
        )}
      </div>

      <div>
        <label className="mb-1 block text-xs text-slate-400">标签</label>
        <input
          data-testid="character-tags"
          value={tagsInput}
          onChange={(event) => setTagsInput(event.target.value)}
          placeholder="用逗号分隔，例如 主角, 白毛"
          className="w-full rounded-xl border border-white/10 bg-[#0f1218] px-3 py-2.5 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-orange-400/70"
        />
      </div>

      <div>
        <label className="mb-1 block text-xs text-slate-400">备注</label>
        <textarea
          data-testid="character-note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={2}
          maxLength={500}
          placeholder="一句话评价、理由或备注（只保存在本地）"
          className="w-full resize-y rounded-xl border border-white/10 bg-[#0f1218] px-3 py-2.5 text-sm leading-relaxed text-slate-100 outline-none placeholder:text-slate-600 focus:border-orange-400/70"
        />
      </div>

      {initial ? (
        <p className="rounded-lg border border-sky-400/15 bg-sky-400/[0.04] px-2.5 py-2 text-[10px] leading-relaxed text-sky-200/70">
          这里改的是本地快照，不会影响 Bangumi 上的原始数据。
        </p>
      ) : null}

      <div className="flex items-center justify-end gap-2 pt-1">
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-white/10 px-3 py-2 text-sm text-slate-300 hover:bg-white/5"
          >
            取消
          </button>
        ) : null}
        <button
          type="submit"
          disabled={!name.trim()}
          className="rounded-xl bg-orange-500 px-4 py-2 text-sm font-black text-black hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {submitLabel}
        </button>
      </div>
    </form>
  )
}
