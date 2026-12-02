import type { ReactNode } from 'react'
import type { ApiMode, Board } from '../types'
import { apiModeLabel } from '../lib/bangumi'
import { formatBytes } from '../lib/utils'
import { Modal } from './Modal'

interface AppMenuProps {
  open: boolean
  board: Board
  boardCount: number
  apiMode: ApiMode
  localCoverCount: number
  localCoverBytes: number
  onClose: () => void
  onNewBoard: () => void
  onRenameBoard: () => void
  onDuplicateBoard: () => void
  onClearBoard: () => void
  onDeleteBoard: () => void
  onOpenExport: () => void
  onPrint: () => void
  onExportJson: () => void
  onExportAll: () => void
  onImportJson: () => void
  onOpenStorage: () => void
  onApiModeChange: (mode: ApiMode) => void
}

function Row({
  children,
  onClick,
  danger = false,
  disabled = false,
}: {
  children: ReactNode
  onClick: () => void
  danger?: boolean
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm transition-colors ${
        danger
          ? 'text-rose-300 hover:bg-rose-400/10'
          : 'text-slate-200 hover:bg-white/5'
      } disabled:cursor-not-allowed disabled:opacity-40`}
    >
      {children}
    </button>
  )
}

export function AppMenu({
  open,
  board,
  boardCount,
  apiMode,
  localCoverCount,
  localCoverBytes,
  onClose,
  onNewBoard,
  onRenameBoard,
  onDuplicateBoard,
  onClearBoard,
  onDeleteBoard,
  onOpenExport,
  onPrint,
  onExportJson,
  onExportAll,
  onImportJson,
  onOpenStorage,
  onApiModeChange,
}: AppMenuProps) {
  const run = (action: () => void) => () => {
    onClose()
    window.setTimeout(action, 0)
  }

  const modes: { key: ApiMode; label: string; desc: string }[] = [
    { key: 'auto', label: '自动', desc: '先镜像，失败再官方' },
    { key: 'mirror', label: '仅镜像', desc: 'api.bgm.lat' },
    { key: 'official', label: '仅官方', desc: 'api.bgm.tv' },
  ]

  return (
    <Modal open={open} onClose={onClose} title="菜单" size="sm">
      <div className="flex flex-col gap-1">
        <Row onClick={run(onNewBoard)}>
          <span>新建榜单</span>
          <span className="text-xs text-slate-600">+</span>
        </Row>
        <Row onClick={run(onRenameBoard)}>
          <span>重命名当前榜单</span>
          <span className="max-w-[150px] truncate text-xs text-slate-600">{board.title}</span>
        </Row>
        <Row onClick={run(onDuplicateBoard)}>
          <span>复制当前榜单</span>
          <span className="text-xs text-slate-600">新建副本</span>
        </Row>
        <Row onClick={run(onClearBoard)}>
          <span>清空当前榜单</span>
          <span className="text-xs text-slate-600">保留档位</span>
        </Row>
        <Row onClick={run(onDeleteBoard)} danger>
          <span>删除当前榜单</span>
          <span className="text-xs text-rose-400/60">不可恢复</span>
        </Row>
      </div>

      <div className="my-2 h-px bg-white/10" />

      <div className="flex flex-col gap-1">
        <Row onClick={run(onOpenExport)}>
          <span>导出图片 PNG</span>
          <span className="text-xs text-slate-600">模板 / 封面</span>
        </Row>
        <Row onClick={run(onPrint)}>
          <span>打印 / 导出 PDF</span>
          <span className="text-xs text-slate-600">A4 横向</span>
        </Row>
        <Row onClick={run(onExportJson)}>
          <span>导出当前榜单 JSON</span>
          <span className="text-xs text-slate-600">可再导入</span>
        </Row>
        <Row onClick={run(onExportAll)}>
          <span>导出全部榜单 JSON</span>
          <span className="text-xs text-slate-600">共 {boardCount} 个</span>
        </Row>
        <Row onClick={run(onImportJson)}>
          <span>导入 JSON</span>
          <span className="text-xs text-slate-600">新建榜单</span>
        </Row>
        <Row onClick={run(onOpenStorage)}>
          <span>存储明细 / 清理</span>
          <span className="text-xs text-slate-600">本地封面</span>
        </Row>
      </div>

      <div className="my-2 h-px bg-white/10" />

      <div className="rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
        <p className="text-xs font-semibold text-slate-300">本地封面占用</p>
        <p className={`mt-0.5 text-[11px] ${localCoverBytes > 4 * 1024 * 1024 ? 'text-amber-300' : 'text-slate-400'}`}>
          {localCoverCount} 张 · 约 {formatBytes(localCoverBytes)}
          {localCoverBytes > 4 * 1024 * 1024 ? ' · 接近浏览器存储上限' : ''}
        </p>
        <p className="mt-1 text-[10px] leading-relaxed text-slate-600">
          清理：打开作品 → 编辑信息 → 清除封面；或直接删除作品。清理后占用会减少。
        </p>
      </div>

      <div className="my-2 h-px bg-white/10" />

      <div className="rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
        <p className="text-xs font-semibold text-slate-300">Bangumi 接口</p>
        <p className="mt-0.5 text-[10px] text-slate-500">当前：{apiModeLabel(apiMode)}</p>
        <div className="mt-2 flex flex-col gap-1">
          {modes.map((mode) => (
            <label
              key={mode.key}
              className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1.5 hover:bg-white/5"
            >
              <input
                type="radio"
                name="api-mode"
                checked={apiMode === mode.key}
                onChange={() => onApiModeChange(mode.key)}
                className="accent-orange-500"
              />
              <span className="text-xs text-slate-200">{mode.label}</span>
              <span className="ml-auto text-[10px] text-slate-600">{mode.desc}</span>
            </label>
          ))}
        </div>
        <p className="mt-1.5 text-[10px] leading-relaxed text-slate-600">
          官方接口在国内常被拦截；镜像为第三方服务，仅用于搜索和封面。
        </p>
      </div>

      <p className="mt-3 text-center text-[10px] leading-relaxed text-slate-600">
        RankArt v1.1 · 数据保存在本机浏览器
        <br />
        数据来源 Bangumi
      </p>
    </Modal>
  )
}
