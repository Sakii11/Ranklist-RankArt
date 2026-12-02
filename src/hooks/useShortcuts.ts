import { useEffect } from 'react'
import { useBoardStore } from '../store/useBoardStore'

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

export function useShortcuts(options?: { onSearch?: () => void }): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()

      if (mod && key === 'z') {
        if (isEditable(event.target)) return
        event.preventDefault()
        if (event.shiftKey) useBoardStore.getState().redo()
        else useBoardStore.getState().undo()
        return
      }

      if (mod && key === 'y') {
        if (isEditable(event.target)) return
        event.preventDefault()
        useBoardStore.getState().redo()
        return
      }

      if (event.key === '/' && !mod && !event.altKey) {
        if (isEditable(event.target)) return
        if (document.querySelector('[role="dialog"]')) return
        event.preventDefault()
        options?.onSearch?.()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [options])
}
