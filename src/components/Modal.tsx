import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

const SIZES = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-lg',
  lg: 'sm:max-w-2xl',
  xl: 'sm:max-w-4xl',
  full: 'sm:max-w-5xl',
} as const

export interface ModalProps {
  open: boolean
  onClose: () => void
  title?: ReactNode
  subtitle?: ReactNode
  children: ReactNode
  footer?: ReactNode
  size?: keyof typeof SIZES
  bodyClassName?: string
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = 'md',
  bodyClassName = '',
}: ModalProps) {
  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-white/10 bg-[#141821] shadow-2xl sm:max-h-[88vh] sm:rounded-2xl ${SIZES[size]}`}
      >
        {title ? (
          <div className="flex items-start justify-between gap-3 border-b border-white/10 px-4 py-3">
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-slate-100">{title}</h2>
              {subtitle ? (
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{subtitle}</p>
              ) : null}
            </div>
            <button
              type="button"
              aria-label="关闭"
              onClick={onClose}
              className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-lg text-slate-400 hover:bg-white/5 hover:text-white"
            >
              ×
            </button>
          </div>
        ) : null}

        <div className={`min-h-0 flex-1 overflow-y-auto px-4 py-3 ${bodyClassName}`}>
          {children}
        </div>

        {footer ? (
          <div className="border-t border-white/10 px-4 py-3">{footer}</div>
        ) : null}
      </div>
    </div>,
    document.body,
  )
}
