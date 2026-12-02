import { create } from 'zustand'
import { uid } from '../lib/utils'

export interface ToastItem {
  id: string
  message: string
  actionLabel?: string
  onAction?: () => void
}

interface ToastStore {
  toasts: ToastItem[]
  show: (message: string, options?: { actionLabel?: string; onAction?: () => void }) => void
  dismiss: (id: string) => void
}

const timers = new Map<string, number>()

export const useToastStore = create<ToastStore>()((set, get) => ({
  toasts: [],
  show: (message, options) => {
    const id = uid('toast')
    const item: ToastItem = {
      id,
      message,
      actionLabel: options?.actionLabel,
      onAction: options?.onAction,
    }
    const existing = options?.actionLabel
      ? get().toasts.filter((toastItem) => !toastItem.actionLabel)
      : get().toasts
    set({ toasts: [...existing.slice(-2), item] })
    const timer = window.setTimeout(() => {
      get().dismiss(id)
    }, options?.onAction ? 6000 : 2800)
    timers.set(id, timer)
  },
  dismiss: (id) => {
    const timer = timers.get(id)
    if (timer) {
      window.clearTimeout(timer)
      timers.delete(id)
    }
    set({ toasts: get().toasts.filter((t) => t.id !== id) })
  },
}))

export function toast(message: string, options?: { actionLabel?: string; onAction?: () => void }): void {
  useToastStore.getState().show(message, options)
}
