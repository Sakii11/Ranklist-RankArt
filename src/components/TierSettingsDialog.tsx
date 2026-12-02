import { useEffect, useState } from 'react'
import type { Tier } from '../types'
import { DEFAULT_TIER_COLORS } from '../lib/defaults'
import { COLOR_PALETTES, TIER_TEMPLATES, tiersFromTemplate } from '../lib/templates'
import { arrayMove, uid } from '../lib/utils'
import { Modal } from './Modal'

export function TierSettingsDialog({
  open,
  tiers,
  onClose,
  onSave,
}: {
  open: boolean
  tiers: Tier[]
  onClose: () => void
  onSave: (tiers: Tier[]) => void
}) {
  const [draft, setDraft] = useState<Tier[]>(tiers)

  useEffect(() => {
    if (open) setDraft(tiers.map((tier) => ({ ...tier })))
  }, [open, tiers])

  const update = (id: string, patch: Partial<Tier>) => {
    setDraft((prev) => prev.map((tier) => (tier.id === id ? { ...tier, ...patch } : tier)))
  }

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction
    if (target < 0 || target >= draft.length) return
    setDraft((prev) => arrayMove(prev, index, target))
  }

  const addTier = () => {
    const color = DEFAULT_TIER_COLORS[draft.length % DEFAULT_TIER_COLORS.length]
    setDraft((prev) => [...prev, { id: uid('t'), label: '新档位', color }])
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="档位设置"
      subtitle="删掉档位后，里面的作品会回到待排序区"
      size="md"
      footer={
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={addTier}
            className="rounded-xl border border-white/10 px-3 py-2 text-sm text-slate-300 hover:bg-white/5"
          >
            + 添加档位
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/10 px-3 py-2 text-sm text-slate-300 hover:bg-white/5"
            >
              取消
            </button>
            <button
              type="button"
              onClick={() => {
                const cleaned = draft
                  .map((tier) => ({ ...tier, label: tier.label.trim() || '未命名' }))
                  .filter((tier) => tier.id)
                if (cleaned.length === 0) return
                onSave(cleaned)
                onClose()
              }}
              className="rounded-xl bg-orange-500 px-4 py-2 text-sm font-black text-black hover:brightness-110"
            >
              保存
            </button>
          </div>
        </div>
      }
    >
      <div className="mb-3 rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
        <p className="text-xs font-semibold text-slate-300">模板</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {TIER_TEMPLATES.map((template) => (
            <button
              key={template.key}
              type="button"
              data-testid={`template-${template.key}`}
              onClick={() => setDraft(tiersFromTemplate(template))}
              className="rounded-lg border border-white/10 px-2.5 py-1.5 text-left text-[11px] text-slate-300 hover:border-orange-400/50 hover:bg-white/5"
            >
              {template.label}
              <span className="ml-1 text-[9px] text-slate-600">{template.description}</span>
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-[10px] leading-relaxed text-slate-600">
          应用模板会替换当前档位；保存后，原有档位里的作品会回到待排序。
        </p>
      </div>

      <div className="mb-3 rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
        <p className="text-xs font-semibold text-slate-300">配色</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {COLOR_PALETTES.map((palette) => (
            <button
              key={palette.key}
              type="button"
              data-testid={`palette-${palette.key}`}
              onClick={() =>
                setDraft((previous) =>
                  previous.map((tier, index) => ({
                    ...tier,
                    color: palette.colors[index % palette.colors.length],
                  })),
                )
              }
              className="flex items-center gap-1.5 rounded-lg border border-white/10 px-2 py-1.5 text-[11px] text-slate-300 hover:border-orange-400/50 hover:bg-white/5"
            >
              <span className="flex gap-0.5">
                {palette.colors.slice(0, 5).map((color, index) => (
                  <span
                    key={index}
                    className="h-3 w-2 rounded-sm"
                    style={{ backgroundColor: color }}
                  />
                ))}
              </span>
              {palette.label}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-[10px] leading-relaxed text-slate-600">
          配色会按顺序套用到当前档位，保存后生效。
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        {draft.map((tier, index) => (
          <div
            key={tier.id}
            className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] p-2"
          >
            <span className="w-4 shrink-0 text-center text-[10px] text-slate-600">
              {index + 1}
            </span>
            <input
              type="color"
              value={tier.color}
              onChange={(event) => update(tier.id, { color: event.target.value })}
              aria-label={`${tier.label} 的颜色`}
              className="h-8 w-8 shrink-0 cursor-pointer rounded-md border-0 bg-transparent p-0"
            />
            <input
              value={tier.label}
              onChange={(event) => update(tier.id, { label: event.target.value.slice(0, 24) })}
              aria-label="档位名称"
              className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#0f1218] px-2.5 py-1.5 text-sm text-slate-100 outline-none focus:border-orange-400/70"
            />
            <button
              type="button"
              aria-label="上移"
              disabled={index === 0}
              onClick={() => move(index, -1)}
              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-white/5 hover:text-white disabled:opacity-25"
            >
              ↑
            </button>
            <button
              type="button"
              aria-label="下移"
              disabled={index === draft.length - 1}
              onClick={() => move(index, 1)}
              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-white/5 hover:text-white disabled:opacity-25"
            >
              ↓
            </button>
            <button
              type="button"
              aria-label="删除档位"
              disabled={draft.length <= 1}
              onClick={() => setDraft((prev) => prev.filter((item) => item.id !== tier.id))}
              className="flex h-7 w-7 items-center justify-center rounded-md text-rose-300/80 hover:bg-rose-400/10 hover:text-rose-200 disabled:opacity-25"
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </Modal>
  )
}
