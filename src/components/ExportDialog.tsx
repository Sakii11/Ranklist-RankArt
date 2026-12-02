import { useState } from 'react'
import type { Board } from '../types'
import { exportBoardPng, type ExportTheme } from '../lib/exportImage'
import { toast } from '../store/toast'
import { Modal } from './Modal'

function initialTheme(): ExportTheme {
  try {
    return localStorage.getItem('ranklist:export-theme') === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

export function ExportDialog({
  open,
  board,
  onClose,
}: {
  open: boolean
  board: Board
  onClose: () => void
}) {
  const [theme, setTheme] = useState<ExportTheme>(() => initialTheme())
  const [includeCovers, setIncludeCovers] = useState(true)
  const [includePool, setIncludePool] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [error, setError] = useState('')

  const chooseTheme = (value: ExportTheme) => {
    setTheme(value)
    try {
      localStorage.setItem('ranklist:export-theme', value)
    } catch {
      /* ignore */
    }
  }

  const runExport = async () => {
    setExporting(true)
    setError('')
    setProgress(null)
    try {
      const result = await exportBoardPng(board, {
        theme,
        includeCovers,
        includePool,
        onProgress: (done, total) => setProgress({ done, total }),
      })
      if (!result.saved) {
        setExporting(false)
        return
      }
      toast(result.shared ? '已打开分享' : result.path ? `已保存到 ${result.path}` : 'PNG 已导出')
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : '导出失败')
    } finally {
      setExporting(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="导出图片"
      subtitle="选择模板和内容，导出的 PNG 可以直接发群"
      size="md"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onClose()
              window.setTimeout(() => window.print(), 100)
            }}
            className="rounded-xl border border-white/10 px-3 py-2 text-sm text-slate-300 hover:bg-white/5"
          >
            打印 / PDF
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
              data-testid="export-confirm"
              onClick={() => void runExport()}
              disabled={exporting}
              className="rounded-xl bg-orange-500 px-4 py-2 text-sm font-black text-black hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {exporting ? '生成中…' : '导出 PNG'}
            </button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <div>
          <p className="mb-1.5 text-xs text-slate-400">模板</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="export-theme-dark"
              onClick={() => chooseTheme('dark')}
              className={`rounded-xl border p-1.5 text-left transition-colors ${
                theme === 'dark'
                  ? 'border-orange-400/80 ring-1 ring-orange-400/50'
                  : 'border-white/10 hover:border-white/25'
              }`}
            >
              <div
                className="flex h-20 flex-col gap-1 rounded-lg p-2"
                style={{ backgroundColor: '#0f1115' }}
              >
                <div className="h-2 w-12 rounded" style={{ backgroundColor: '#ef4444' }} />
                <div className="flex flex-1 gap-1">
                  <div className="w-6 rounded" style={{ backgroundColor: '#ef4444' }} />
                  <div className="flex-1 rounded" style={{ backgroundColor: '#171b24' }} />
                </div>
              </div>
              <div className="mt-1.5 flex items-center justify-between px-0.5">
                <span className="text-xs font-semibold text-slate-200">深色模板</span>
                <span className="text-[10px] text-slate-500">默认</span>
              </div>
            </button>

            <button
              type="button"
              data-testid="export-theme-light"
              onClick={() => chooseTheme('light')}
              className={`rounded-xl border p-1.5 text-left transition-colors ${
                theme === 'light'
                  ? 'border-orange-400/80 ring-1 ring-orange-400/50'
                  : 'border-white/10 hover:border-white/25'
              }`}
            >
              <div
                className="flex h-20 flex-col gap-1 rounded-lg p-2"
                style={{ backgroundColor: '#ffffff' }}
              >
                <div className="h-2 w-12 rounded" style={{ backgroundColor: '#ef4444' }} />
                <div className="flex flex-1 gap-1">
                  <div className="w-6 rounded" style={{ backgroundColor: '#ef4444' }} />
                  <div className="flex-1 rounded" style={{ backgroundColor: '#f5f6f8' }} />
                </div>
              </div>
              <div className="mt-1.5 flex items-center justify-between px-0.5">
                <span className="text-xs font-semibold text-slate-200">浅色模板</span>
                <span className="text-[10px] text-slate-500">打印友好</span>
              </div>
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={includeCovers}
              onChange={(event) => setIncludeCovers(event.target.checked)}
              className="accent-orange-500"
            />
            包含封面
            <span className="ml-auto text-[10px] text-slate-600">关闭后导出更快</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={includePool}
              onChange={(event) => setIncludePool(event.target.checked)}
              className="accent-orange-500"
            />
            包含待排序作品
          </label>
        </div>

        {progress && progress.total > 0 ? (
          <div>
            <div className="mb-1 flex justify-between text-[10px] text-slate-500">
              <span>加载封面</span>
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

        {exporting && !progress ? (
          <p className="text-center text-[11px] text-slate-500">正在准备图片…</p>
        ) : null}

        {error ? (
          <div className="rounded-xl border border-rose-400/20 bg-rose-400/[0.06] px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        ) : null}
      </div>
    </Modal>
  )
}
