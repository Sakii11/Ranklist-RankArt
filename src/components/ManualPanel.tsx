import { useEffect, useRef, useState } from 'react'
import type { Item, ItemType, NewItem } from '../types'
import { normalizeCover } from '../lib/bangumi'
import { fileToCoverDataUrl } from '../lib/image'
import { toast } from '../store/toast'
import { RemoteCover } from './RemoteCover'

const TYPE_OPTIONS: { value: string; label: string }[] = [
  { value: '2', label: '动画' },
  { value: '1', label: '书籍 / 漫画 / 小说' },
  { value: '4', label: '游戏' },
  { value: '3', label: '音乐' },
  { value: '6', label: '其他 / 三次元' },
]

export function ManualPanel({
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
  const [title, setTitle] = useState(initial?.title ?? '')
  const [original, setOriginal] = useState(initial?.titleOriginal ?? '')
  const [type, setType] = useState(initial?.type ? String(initial.type) : '')
  const [year, setYear] = useState(initial?.year ? String(initial.year) : '')
  const [cover, setCover] = useState(initial?.cover ?? '')
  const [tagsInput, setTagsInput] = useState((initial?.tags ?? []).join(', '))
  const [note, setNote] = useState(initial?.note ?? '')
  const [coverError, setCoverError] = useState('')
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setTitle(initial?.title ?? '')
    setOriginal(initial?.titleOriginal ?? '')
    setType(initial?.type ? String(initial.type) : '')
    setYear(initial?.year ? String(initial.year) : '')
    setCover(initial?.cover ?? '')
    setTagsInput((initial?.tags ?? []).join(', '))
    setNote(initial?.note ?? '')
    setCoverError('')
  }, [initial?.id])

  const coverPreview = normalizeCover(cover)
  const isLocalCover = cover.startsWith('data:')
  const yearNumber = Number(year)
  const validYear = Number.isFinite(yearNumber) && yearNumber > 1900 ? Math.round(yearNumber) : undefined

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
    const nextTitle = title.trim()
    if (!nextTitle) return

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
      title: nextTitle,
      titleOriginal: original.trim() || undefined,
      type: type ? (Number(type) as ItemType) : undefined,
      year: validYear,
      cover: coverPreview || undefined,
      score: initial?.score,
      summary: initial?.summary,
      note: note.trim() || undefined,
      tags: tags.length > 0 ? tags : undefined,
    }

    onSubmit(item)

    if (!initial) {
      setTitle('')
      setOriginal('')
      setYear('')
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
          标题 <span className="text-rose-400">*</span>
        </label>
        <input
          autoFocus
          data-testid="manual-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="例如：孤独摇滚"
          className="w-full rounded-xl border border-white/10 bg-[#0f1218] px-3 py-2.5 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-orange-400/70"
        />
      </div>

      <div>
        <label className="mb-1 block text-xs text-slate-400">原名 / 日文名 / 英文名</label>
        <input
          value={original}
          onChange={(event) => setOriginal(event.target.value)}
          placeholder="可选，例如：ぼっち・ざ・ろっく！"
          className="w-full rounded-xl border border-white/10 bg-[#0f1218] px-3 py-2.5 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-orange-400/70"
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="mb-1 block text-xs text-slate-400">类型</label>
          <select
            value={type}
            onChange={(event) => setType(event.target.value)}
            className="w-full rounded-xl border border-white/10 bg-[#0f1218] px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-orange-400/70"
          >
            <option value="">未指定</option>
            {TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs text-slate-400">年份</label>
          <input
            inputMode="numeric"
            value={year}
            onChange={(event) => setYear(event.target.value.replace(/[^\d]/g, '').slice(0, 4))}
            placeholder="可选"
            className="w-full rounded-xl border border-white/10 bg-[#0f1218] px-3 py-2.5 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-orange-400/70"
          />
        </div>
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
            <RemoteCover src={coverPreview} alt={title || '封面'} className="h-full w-full" rounded="" />
          </div>
          <input
            ref={fileRef}
            data-testid="cover-file"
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
            Bangumi 封面会自动换成可导出的 /r/ 地址；本地图片会压缩后嵌入榜单，建议单张 &lt;100KB。
          </p>
        )}
      </div>

      <div>
        <label className="mb-1 block text-xs text-slate-400">标签</label>
        <input
          data-testid="manual-tags"
          value={tagsInput}
          onChange={(event) => setTagsInput(event.target.value)}
          placeholder="用逗号分隔，例如 神作, 2025, 动画电影"
          className="w-full rounded-xl border border-white/10 bg-[#0f1218] px-3 py-2.5 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-orange-400/70"
        />
      </div>

      <div>
        <label className="mb-1 block text-xs text-slate-400">备注</label>
        <textarea
          data-testid="manual-note"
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
          disabled={!title.trim()}
          className="rounded-xl bg-orange-500 px-4 py-2 text-sm font-black text-black hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {submitLabel}
        </button>
      </div>
    </form>
  )
}
