import { useEffect, useState } from 'react'
import type { ApiMode, Board, NewItem } from '../types'
import { Modal } from './Modal'
import { SearchPanel } from './SearchPanel'
import { BatchPanel } from './BatchPanel'
import { CollectionPanel } from './CollectionPanel'
import { ManualPanel } from './ManualPanel'
import { CharacterByWorkPanel } from './CharacterByWorkPanel'
import { CharacterSearchPanel } from './CharacterSearchPanel'
import { CharacterManualPanel } from './CharacterManualPanel'

type Tab = string

const WORK_TABS: { key: Tab; label: string; hint: string }[] = [
  { key: 'search', label: '搜索', hint: 'Bangumi' },
  { key: 'batch', label: '批量', hint: '一行一个' },
  { key: 'collection', label: '收藏', hint: '公开收藏' },
  { key: 'manual', label: '手动', hint: '搜不到时' },
]

const CHARACTER_TABS: { key: Tab; label: string; hint: string }[] = [
  { key: 'byWork', label: '按作品', hint: '选作品→角色' },
  { key: 'characterSearch', label: '人物', hint: '直接搜' },
  { key: 'manual', label: '手动', hint: '搜不到时' },
]

export function AddItemDialog({
  open,
  initialTab = 'search',
  board,
  apiMode,
  onClose,
  onAdd,
  onRemove,
}: {
  open: boolean
  initialTab?: string
  board: Board
  apiMode: ApiMode
  onClose: () => void
  onAdd: (items: NewItem[], options?: { silent?: boolean }) => number
  onRemove: (ids: string[]) => number
}) {
  const tabs = board.kind === 'character' ? CHARACTER_TABS : WORK_TABS
  const defaultTab = board.kind === 'character' ? 'byWork' : 'search'
  const normalizeTab = (value: string) =>
    tabs.some((tab) => tab.key === value) ? value : defaultTab
  const [tab, setTab] = useState<Tab>(() => normalizeTab(initialTab))

  useEffect(() => {
    if (open) setTab(normalizeTab(initialTab))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialTab, board.kind])

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={board.kind === 'character' ? '添加角色' : '添加作品'}
      subtitle={
        board.kind === 'character'
          ? '按作品选角色、直接搜人物，或手动添加'
          : '搜索、批量粘贴、导入公开收藏，或手动添加'
      }
      size="full"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500">
            当前榜单共 {board.items.length} {board.kind === 'character' ? '位角色' : '部作品'} · 关闭后可在「待排序」拖动到档位
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-orange-500 px-4 py-2 text-sm font-black text-black hover:brightness-110"
          >
            完成
          </button>
        </div>
      }
    >
      <div className="mb-3 flex gap-1.5 rounded-xl bg-black/20 p-1">
        {tabs.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${
              tab === item.key
                ? 'bg-orange-500 text-black'
                : 'text-slate-400 hover:bg-white/5 hover:text-white'
            }`}
          >
            {item.label}
            <span className={`ml-1 hidden text-[9px] sm:inline ${tab === item.key ? 'text-black/60' : 'text-slate-600'}`}>
              {item.hint}
            </span>
          </button>
        ))}
      </div>

      {board.kind === 'work' ? (
        <>
          {tab === 'search' ? (
            <SearchPanel board={board} apiMode={apiMode} onAdd={onAdd} onRemove={onRemove} />
          ) : null}
          {tab === 'batch' ? (
            <BatchPanel board={board} apiMode={apiMode} onAdd={onAdd} />
          ) : null}
          {tab === 'collection' ? (
            <CollectionPanel board={board} apiMode={apiMode} onAdd={onAdd} onRemove={onRemove} />
          ) : null}
          {tab === 'manual' ? (
            <ManualPanel
              onSubmit={(item) => {
                onAdd([item])
              }}
            />
          ) : null}
        </>
      ) : (
        <>
          {tab === 'byWork' ? (
            <CharacterByWorkPanel
              board={board}
              apiMode={apiMode}
              onAdd={onAdd}
              onRemove={onRemove}
            />
          ) : null}
          {tab === 'characterSearch' ? (
            <CharacterSearchPanel
              board={board}
              apiMode={apiMode}
              onAdd={onAdd}
              onRemove={onRemove}
            />
          ) : null}
          {tab === 'manual' ? (
            <CharacterManualPanel
              onSubmit={(item) => {
                onAdd([item])
              }}
            />
          ) : null}
        </>
      )}
    </Modal>
  )
}
