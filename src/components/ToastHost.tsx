import { useToastStore } from '../store/toast'

export function ToastHost() {
  const toasts = useToastStore((s) => s.toasts)
  const dismiss = useToastStore((s) => s.dismiss)

  return (
    <div className="no-print toast-host pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 px-4 pb-[calc(16px+env(safe-area-inset-bottom))]">
      {toasts.map((item) => (
        <div
          key={item.id}
          className="pointer-events-none flex max-w-md items-center gap-3 rounded-xl border border-white/10 bg-[#1d2129] px-3.5 py-2.5 text-sm text-slate-100 shadow-2xl shadow-black/40"
        >
          <span className="min-w-0 break-words">{item.message}</span>
          {item.actionLabel ? (
            <button
              type="button"
              className="pointer-events-auto shrink-0 rounded-lg bg-orange-500/15 px-2 py-1 text-xs font-bold text-orange-300 hover:bg-orange-500/25"
              onClick={() => {
                item.onAction?.()
                dismiss(item.id)
              }}
            >
              {item.actionLabel}
            </button>
          ) : null}
          <button
            type="button"
            aria-label="关闭提示"
            className="pointer-events-auto shrink-0 text-slate-500 hover:text-slate-200"
            onClick={() => dismiss(item.id)}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  )
}
