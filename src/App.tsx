import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import type { ApiMode, BoardKind, Item, NewItem } from './types'
import { apiModeLabel } from './lib/bangumi'
import { getApiMode, saveApiMode } from './lib/storage'
import { downloadAllBoards, downloadBoardJson, parseImport } from './lib/transfer'
import { formatBytes } from './lib/utils'
import { applyUiTheme, getUiTheme, type UiTheme } from './lib/theme'
import { useBoardStore } from './store/useBoardStore'
import { toast } from './store/toast'
import { usePersistence } from './hooks/usePersistence'
import { useShortcuts } from './hooks/useShortcuts'
import { Header } from './components/Header'
import { BoardView } from './components/BoardView'
import { NewBoardDialog } from './components/NewBoardDialog'
import { AddItemDialog } from './components/AddItemDialog'
import { AppMenu } from './components/AppMenu'
import { ExportDialog } from './components/ExportDialog'
import { StatsDialog } from './components/StatsDialog'
import { StorageDialog } from './components/StorageDialog'
import { ItemSheet } from './components/ItemSheet'
import { TierSettingsDialog } from './components/TierSettingsDialog'
import { ManualPanel } from './components/ManualPanel'
import { CharacterManualPanel } from './components/CharacterManualPanel'
import { Modal } from './components/Modal'
import { PromptDialog } from './components/PromptDialog'
import { ConfirmDialog } from './components/ConfirmDialog'
import { ToastHost } from './components/ToastHost'

export default function App() {
  const boards = useBoardStore((s) => s.boards)
  const activeBoardId = useBoardStore((s) => s.activeBoardId)
  const hydrated = useBoardStore((s) => s.hydrated)
  const past = useBoardStore((s) => s.past)
  const future = useBoardStore((s) => s.future)

  const hydrate = useBoardStore((s) => s.hydrate)
  const undo = useBoardStore((s) => s.undo)
  const redo = useBoardStore((s) => s.redo)
  const createBoard = useBoardStore((s) => s.createBoard)
  const deleteBoard = useBoardStore((s) => s.deleteBoard)
  const duplicateBoard = useBoardStore((s) => s.duplicateBoard)
  const renameBoard = useBoardStore((s) => s.renameBoard)
  const setActiveBoard = useBoardStore((s) => s.setActiveBoard)
  const setTiers = useBoardStore((s) => s.setTiers)
  const addItems = useBoardStore((s) => s.addItems)
  const updateItem = useBoardStore((s) => s.updateItem)
  const removeItem = useBoardStore((s) => s.removeItem)
  const removeItems = useBoardStore((s) => s.removeItems)
  const clearCover = useBoardStore((s) => s.clearCover)
  const clearAllLocalCovers = useBoardStore((s) => s.clearAllLocalCovers)
  const clearBoardItems = useBoardStore((s) => s.clearBoardItems)
  const moveItem = useBoardStore((s) => s.moveItem)
  const importBoard = useBoardStore((s) => s.importBoard)

  const [addOpen, setAddOpen] = useState(false)
  const [addTab, setAddTab] = useState<string>('search')
  const [tiersOpen, setTiersOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [newBoardOpen, setNewBoardOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [statsOpen, setStatsOpen] = useState(false)
  const [storageOpen, setStorageOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editItem, setEditItem] = useState<Item | null>(null)
  const [apiMode, setApiMode] = useState<ApiMode>(() => getApiMode())
  const [uiTheme, setUiTheme] = useState<UiTheme>(() => getUiTheme())
  const [prompt, setPrompt] = useState<{
    title: string
    label: string
    initial: string
    onSubmit: (value: string) => void
  } | null>(null)
  const [confirm, setConfirm] = useState<{
    title: string
    message: string
    confirmLabel?: string
    onConfirm: () => void
  } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void hydrate()
  }, [hydrate])

  useEffect(() => {
    applyUiTheme(uiTheme)
  }, [uiTheme])

  usePersistence()

  const board = boards.find((item) => item.id === activeBoardId)

  const localCoverStats = useMemo(() => {
    let count = 0
    let bytes = 0
    for (const itemBoard of boards) {
      for (const item of itemBoard.items) {
        if (item.cover?.startsWith('data:')) {
          count += 1
          const comma = item.cover.indexOf(',')
          const base64 = comma >= 0 ? item.cover.slice(comma + 1) : ''
          bytes += Math.floor(base64.length * 0.75)
        }
      }
    }
    return { count, bytes }
  }, [boards])

  const openAdd = (tab: string = 'search') => {
    setAddTab(tab)
    setAddOpen(true)
  }

  const shortcutOptions = useMemo(
    () => ({
      onSearch: () => {
        setAddTab('search')
        setAddOpen(true)
      },
    }),
    [],
  )
  useShortcuts(shortcutOptions)

  const selectedItem = selectedId ? board?.items.find((item) => item.id === selectedId) ?? null : null

  if (!hydrated || !board) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
        正在读取本地榜单…
      </div>
    )
  }

  const handleAdd = (items: NewItem[], options?: { silent?: boolean }) => {
    const count = addItems(items)
    if (count > 0 && !options?.silent) {
      if (items.length === 1) toast(`已加入「${items[0].title}」`)
      else toast(`已加入 ${count} ${board.kind === 'character' ? '位角色' : '部作品'}`)
    }
    return count
  }

  const handleRemove = (ids: string[]) => {
    const singleTitle =
      ids.length === 1 ? board.items.find((item) => item.id === ids[0])?.title : ''
    const count = removeItems(ids)
    if (count > 0) {
      toast(
        count === 1 && singleTitle
          ? `已从榜单移除「${singleTitle}」`
          : `已移除 ${count} ${board.kind === 'character' ? '位角色' : '部作品'}`,
        { actionLabel: '撤销', onAction: undo },
      )
    }
    return count
  }

  const moveSelected = (tierId: string | null) => {
    if (!selectedItem) return
    moveItem(selectedItem.id, tierId, null)
    const label = tierId
      ? board.tiers.find((tier) => tier.id === tierId)?.label ?? '档位'
      : '待排序'
    toast(`已移动到「${label}」`, { actionLabel: '撤销', onAction: undo })
  }

  const deleteSelected = () => {
    if (!selectedItem) return
    removeItem(selectedItem.id)
    setSelectedId(null)
    toast('已删除作品', { actionLabel: '撤销', onAction: undo })
  }

  const newBoard = () => {
    setNewBoardOpen(true)
  }

  const renameCurrentBoard = () => {
    setPrompt({
      title: '重命名榜单',
      label: '榜单名称',
      initial: board.title,
      onSubmit: (value) => {
        renameBoard(board.id, value)
        toast('已重命名')
      },
    })
  }

  const deleteCurrentBoard = () => {
    setConfirm({
      title: '删除榜单',
      message: `确定删除「${board.title}」吗？该榜单里的作品会一起移除，此操作可以用撤销恢复。`,
      confirmLabel: '删除',
      onConfirm: () => {
        const ok = deleteBoard(board.id)
        if (!ok) toast('至少保留一个榜单')
        else toast('已删除榜单', { actionLabel: '撤销', onAction: undo })
      },
    })
  }

  const clearCurrentBoard = () => {
    setConfirm({
      title: '清空当前榜单',
      message: `确定清空「${board.title}」里的所有作品吗？档位会保留，此操作可以用撤销恢复。`,
      confirmLabel: '清空',
      onConfirm: () => {
        const count = clearBoardItems(board.id)
        if (count > 0) {
          toast(`已清空 ${count} 部作品`, { actionLabel: '撤销', onAction: undo })
        }
      },
    })
  }

  const duplicateCurrent = () => {
    const id = duplicateBoard(board.id)
    if (id) toast('已复制当前榜单')
    else toast('复制失败')
  }

  const exportAll = async () => {
    const result = await downloadAllBoards(boards, activeBoardId)
    if (result.saved) toast(`已导出 ${boards.length} 个榜单`)
  }

  const exportJson = async () => {
    const result = await downloadBoardJson(board)
    if (result.saved) toast('JSON 已导出')
  }

  const clearOneCover = (boardId: string, itemId: string) => {
    const count = clearCover(boardId, itemId)
    if (count > 0) {
      toast('已清除本地封面', { actionLabel: '撤销', onAction: undo })
    }
    return count
  }

  const clearAllCovers = () => {
    const count = clearAllLocalCovers()
    if (count > 0) {
      toast(`已清除 ${count} 张本地封面`, { actionLabel: '撤销', onAction: undo })
    }
    return count
  }

  const importJson = () => fileRef.current?.click()

  const onFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    try {
      const list = parseImport(await file.text())
      let imported = 0
      for (const raw of list.slice(0, 20)) {
        if (importBoard(raw)) imported += 1
      }
      if (imported > 0) toast(`已导入 ${imported} 个榜单`)
      else toast('文件里没有可导入的榜单')
    } catch (error) {
      toast(`导入失败：${error instanceof Error ? error.message : '格式不正确'}`)
    }
  }

  const changeApiMode = (mode: ApiMode) => {
    setApiMode(mode)
    saveApiMode(mode)
    toast(`接口已切换：${apiModeLabel(mode)}`)
  }

  return (
    <div className="min-h-screen">
      <Header
        board={board}
        boards={boards}
        theme={uiTheme}
        onToggleTheme={() => setUiTheme((current) => (current === 'dark' ? 'light' : 'dark'))}
        canUndo={past.length > 0}
        canRedo={future.length > 0}
        onUndo={undo}
        onRedo={redo}
        onAdd={openAdd}
        onOpenTiers={() => setTiersOpen(true)}
        onOpenStats={() => setStatsOpen(true)}
        onOpenMenu={() => setMenuOpen(true)}
        onSelectBoard={setActiveBoard}
        onNewBoard={newBoard}
        onRenameBoard={(title) => renameBoard(board.id, title)}
      />

      <main className="print-area mx-auto max-w-6xl px-3 py-3 sm:px-5 sm:py-4">
        <h1 className="hidden print:block">{board.title}</h1>
        <BoardView
          key={board.id}
          board={board}
          onOpenItem={(item) => setSelectedId(item.id)}
          onAddClick={openAdd}
          onOpenTiers={() => setTiersOpen(true)}
        />
        <footer className="no-print mt-8 border-t border-white/5 py-4 text-center text-[10px] leading-relaxed text-slate-600">
          v1.0 · 数据自动保存在本机浏览器 · 数据来源 Bangumi
          <br />
          快捷键：/ 搜索，Ctrl+Z 撤销，Ctrl+Shift+Z 重做
        </footer>
      </main>

      <AddItemDialog
        open={addOpen}
        initialTab={addTab}
        board={board}
        apiMode={apiMode}
        onClose={() => setAddOpen(false)}
        onAdd={handleAdd}
        onRemove={handleRemove}
      />

      <TierSettingsDialog
        open={tiersOpen}
        tiers={board.tiers}
        onClose={() => setTiersOpen(false)}
        onSave={(tiers) => {
          setTiers(tiers)
          toast('档位已更新')
        }}
      />

      <AppMenu
        open={menuOpen}
        board={board}
        boardCount={boards.length}
        apiMode={apiMode}
        localCoverCount={localCoverStats.count}
        localCoverBytes={localCoverStats.bytes}
        onClose={() => setMenuOpen(false)}
        onNewBoard={newBoard}
        onRenameBoard={renameCurrentBoard}
        onDuplicateBoard={duplicateCurrent}
        onClearBoard={clearCurrentBoard}
        onDeleteBoard={deleteCurrentBoard}
        onOpenExport={() => setExportOpen(true)}
        onPrint={() => window.print()}
        onExportJson={exportJson}
        onExportAll={exportAll}
        onImportJson={importJson}
        onOpenStorage={() => setStorageOpen(true)}
        onApiModeChange={changeApiMode}
      />

      <ExportDialog
        open={exportOpen}
        board={board}
        onClose={() => setExportOpen(false)}
      />

      <NewBoardDialog
        open={newBoardOpen}
        initialName={`榜单 ${boards.length + 1}`}
        onClose={() => setNewBoardOpen(false)}
        onCreate={(title, kind) => {
          createBoard(title, kind)
          toast(kind === 'character' ? '已新建人物榜' : '已新建作品榜')
        }}
      />

      <StatsDialog
        open={statsOpen}
        board={board}
        onClose={() => setStatsOpen(false)}
      />

      <StorageDialog
        open={storageOpen}
        boards={boards}
        activeBoardId={activeBoardId}
        onClose={() => setStorageOpen(false)}
        onClearCover={clearOneCover}
        onClearAll={clearAllCovers}
      />

      <ItemSheet
        item={selectedItem}
        kind={board.kind}
        tiers={board.tiers}
        onClose={() => setSelectedId(null)}
        onMove={moveSelected}
        onEdit={() => {
          if (selectedItem) {
            setEditItem(selectedItem)
            setSelectedId(null)
          }
        }}
        onDelete={deleteSelected}
      />

      <Modal
        open={!!editItem}
        onClose={() => setEditItem(null)}
        title="编辑作品"
        subtitle="修改只影响本地快照"
        size="md"
      >
        {editItem ? (
          board.kind === 'character' ? (
            <CharacterManualPanel
              key={editItem.id}
              initial={editItem}
              submitLabel="保存修改"
              onCancel={() => setEditItem(null)}
              onSubmit={(item) => {
                updateItem(editItem.id, item)
                setEditItem(null)
                toast('已保存修改', { actionLabel: '撤销', onAction: undo })
              }}
            />
          ) : (
            <ManualPanel
              key={editItem.id}
              initial={editItem}
              submitLabel="保存修改"
              onCancel={() => setEditItem(null)}
              onSubmit={(item) => {
                updateItem(editItem.id, item)
                setEditItem(null)
                toast('已保存修改', { actionLabel: '撤销', onAction: undo })
              }}
            />
          )
        ) : null}
      </Modal>

      <PromptDialog
        open={!!prompt}
        title={prompt?.title ?? ''}
        label={prompt?.label}
        initial={prompt?.initial ?? ''}
        onClose={() => setPrompt(null)}
        onSubmit={(value) => prompt?.onSubmit(value)}
      />

      <ConfirmDialog
        open={!!confirm}
        title={confirm?.title ?? ''}
        message={confirm?.message ?? ''}
        confirmLabel={confirm?.confirmLabel ?? '删除'}
        danger
        onClose={() => setConfirm(null)}
        onConfirm={() => confirm?.onConfirm()}
      />

      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(event) => void onFileChange(event)}
      />

      <ToastHost />
    </div>
  )
}
