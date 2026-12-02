import { useEffect, useState } from 'react'
import { Modal } from './Modal'

interface PromptDialogProps {
  open: boolean
  title: string
  label?: string
  initial?: string
  placeholder?: string
  confirmLabel?: string
  onClose: () => void
  onSubmit: (value: string) => void
}

export function PromptDialog({
  open,
  title,
  label,
  initial = '',
  placeholder,
  confirmLabel = '确定',
  onClose,
  onSubmit,
}: PromptDialogProps) {
  const [value, setValue] = useState(initial)

  useEffect(() => {
    if (open) setValue(initial)
  }, [open, initial])

  const submit = () => {
    const next = value.trim()
    if (!next) return
    onSubmit(next)
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className="rounded-xl border border-white/10 px-3 py-2 text-sm text-slate-300 hover:bg-white/5"
            onClick={onClose}
          >
            取消
          </button>
          <button
            type="button"
            className="rounded-xl bg-orange-500 px-4 py-2 text-sm font-bold text-black hover:brightness-110 disabled:opacity-40"
            disabled={!value.trim()}
            onClick={submit}
          >
            {confirmLabel}
          </button>
        </div>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        {label ? <label className="mb-1.5 block text-xs text-slate-400">{label}</label> : null}
        <input
          autoFocus
          value={value}
          placeholder={placeholder}
          onChange={(event) => setValue(event.target.value)}
          className="w-full rounded-xl border border-white/10 bg-[#0f1218] px-3 py-2.5 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-orange-400/70"
        />
      </form>
    </Modal>
  )
}
