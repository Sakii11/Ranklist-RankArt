import { useMemo } from 'react'
import type { Board } from '../types'
import { TYPE_LABEL } from '../types'
import { ROLE_ORDER } from '../lib/characters'
import { Modal } from './Modal'

export function StatsDialog({
  open,
  board,
  onClose,
}: {
  open: boolean
  board: Board
  onClose: () => void
}) {
  const stats = useMemo(() => {
    const isCharacter = board.kind === 'character'
    const total = board.items.length
    const tierRows = board.tiers.map((tier) => ({
      ...tier,
      count: board.items.filter((item) => item.tierId === tier.id).length,
    }))
    const unranked = board.items.filter(
      (item) => !item.tierId || !board.tiers.some((tier) => tier.id === item.tierId),
    ).length

    const scored = board.items.filter(
      (item): item is typeof item & { score: number } => typeof item.score === 'number',
    )
    const averageScore =
      scored.length > 0
        ? scored.reduce((sum, item) => sum + item.score, 0) / scored.length
        : null

    const typeCounts = new Map<string, number>()
    for (const item of board.items) {
      const key = item.type ? TYPE_LABEL[item.type] ?? '其他' : '未指定'
      typeCounts.set(key, (typeCounts.get(key) ?? 0) + 1)
    }
    const typeRows = [...typeCounts.entries()].sort((a, b) => b[1] - a[1])

    const roleCounts = new Map<string, number>()
    for (const item of board.items) {
      const key = item.role || '未标注'
      roleCounts.set(key, (roleCounts.get(key) ?? 0) + 1)
    }
    const roleRows = [...roleCounts.entries()].sort((a, b) => {
      const ai = ROLE_ORDER.indexOf(a[0])
      const bi = ROLE_ORDER.indexOf(b[0])
      return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi)
    })

    const workCounts = new Map<string, number>()
    for (const item of board.items) {
      const key = item.workTitle || '未填写'
      workCounts.set(key, (workCounts.get(key) ?? 0) + 1)
    }
    const workRows = [...workCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
    const workCount = new Set(
      board.items.map((item) => item.workTitle).filter((value): value is string => !!value),
    ).size

    const tagCounts = new Map<string, number>()
    for (const item of board.items) {
      for (const tag of item.tags ?? []) {
        tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1)
      }
    }
    const topTags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)

    return {
      isCharacter,
      total,
      tierRows,
      unranked,
      scoredCount: scored.length,
      averageScore,
      typeRows,
      roleRows,
      workRows,
      workCount,
      topTags,
      noteCount: board.items.filter((item) => !!item.note?.trim()).length,
      tagItemCount: board.items.filter((item) => (item.tags?.length ?? 0) > 0).length,
      localCoverCount: board.items.filter((item) => item.cover?.startsWith('data:')).length,
    }
  }, [board])

  const pct = (count: number) =>
    stats.total > 0 ? Math.round((count / stats.total) * 100) : 0

  const unit = stats.isCharacter ? '位' : '部'

  const summary = stats.isCharacter
    ? [
        { label: '总角色', value: String(stats.total) },
        { label: '已入档', value: String(stats.total - stats.unranked) },
        { label: '待排序', value: String(stats.unranked) },
        { label: '涉及作品', value: String(stats.workCount), hint: '按作品名统计' },
      ]
    : [
        { label: '总作品', value: String(stats.total) },
        { label: '已入档', value: String(stats.total - stats.unranked) },
        { label: '待排序', value: String(stats.unranked) },
        {
          label: '平均 Bangumi 评分',
          value: stats.averageScore != null ? stats.averageScore.toFixed(1) : '—',
          hint: `${stats.scoredCount} 部有评分`,
        },
      ]

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="统计"
      subtitle={`${board.title} · ${stats.isCharacter ? '人物榜' : '作品榜'}`}
      size="md"
      footer={
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-orange-500 px-4 py-2 text-sm font-black text-black hover:brightness-110"
          >
            关闭
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-4" data-testid="stats-dialog">
        <div className="grid grid-cols-2 gap-2">
          {summary.map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5"
            >
              <p className="text-[10px] text-slate-500">{item.label}</p>
              <p className="mt-0.5 text-lg font-black text-slate-100">{item.value}</p>
              {item.hint ? <p className="text-[9px] text-slate-600">{item.hint}</p> : null}
            </div>
          ))}
        </div>

        <div>
          <h3 className="mb-2 text-xs font-bold text-slate-200">档位分布</h3>
          <div className="flex flex-col gap-2">
            {stats.tierRows.map((tier) => (
              <div key={tier.id}>
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1.5 text-slate-300">
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-sm"
                      style={{ backgroundColor: tier.color }}
                    />
                    {tier.label}
                  </span>
                  <span className="text-slate-500">
                    {tier.count} {unit} · {pct(tier.count)}%
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/5">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${pct(tier.count)}%`, backgroundColor: tier.color }}
                  />
                </div>
              </div>
            ))}
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1.5 text-slate-300">
                  <span className="inline-block h-2.5 w-2.5 rounded-sm bg-slate-500" />
                  待排序
                </span>
                <span className="text-slate-500">
                  {stats.unranked} {unit} · {pct(stats.unranked)}%
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/5">
                <div
                  className="h-full rounded-full bg-slate-500 transition-all"
                  style={{ width: `${pct(stats.unranked)}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {stats.isCharacter ? (
          <>
            <div>
              <h3 className="mb-2 text-xs font-bold text-slate-200">角色定位</h3>
              {stats.roleRows.length === 0 ? (
                <p className="text-[11px] text-slate-600">还没有角色</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {stats.roleRows.map(([label, count]) => (
                    <span
                      key={label}
                      className="rounded-full border border-white/10 bg-white/[0.02] px-2.5 py-1 text-[11px] text-slate-300"
                    >
                      {label} <span className="text-slate-500">{count}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="mb-2 text-xs font-bold text-slate-200">作品分布</h3>
              {stats.workRows.length === 0 ? (
                <p className="text-[11px] text-slate-600">还没有关联作品</p>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {stats.workRows.map(([label, count]) => (
                    <div
                      key={label}
                      className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.02] px-2.5 py-1.5"
                    >
                      <span className="min-w-0 flex-1 truncate text-[11px] text-slate-300">
                        {label}
                      </span>
                      <span className="shrink-0 text-[10px] text-slate-500">{count} 位</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : (
          <div>
            <h3 className="mb-2 text-xs font-bold text-slate-200">类型分布</h3>
            {stats.typeRows.length === 0 ? (
              <p className="text-[11px] text-slate-600">还没有作品</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {stats.typeRows.map(([label, count]) => (
                  <span
                    key={label}
                    className="rounded-full border border-white/10 bg-white/[0.02] px-2.5 py-1 text-[11px] text-slate-300"
                  >
                    {label} <span className="text-slate-500">{count}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        <div>
          <h3 className="mb-2 text-xs font-bold text-slate-200">常用标签</h3>
          {stats.topTags.length === 0 ? (
            <p className="text-[11px] text-slate-600">还没有标签</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {stats.topTags.map(([tag, count]) => (
                <span
                  key={tag}
                  className="rounded-full bg-white/5 px-2 py-1 text-[10px] text-slate-300"
                >
                  #{tag} <span className="text-slate-500">×{count}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-3 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-[10px] text-slate-500">
          <span>有备注 {stats.noteCount} {unit}</span>
          <span>有标签 {stats.tagItemCount} {unit}</span>
          <span>本地封面 {stats.localCoverCount} 张</span>
        </div>
      </div>
    </Modal>
  )
}
