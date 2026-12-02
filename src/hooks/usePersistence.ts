import { useEffect } from 'react'
import { useBoardStore } from '../store/useBoardStore'
import { saveState, saveStateSync } from '../lib/storage'
import type { PersistedState } from '../types'

function currentState(): PersistedState {
  const state = useBoardStore.getState()
  return { version: 1, boards: state.boards, activeBoardId: state.activeBoardId }
}

export function usePersistence(): void {
  const hydrated = useBoardStore((s) => s.hydrated)

  useEffect(() => {
    if (!hydrated) return

    let timer: number | undefined
    let lastSaved = ''

    const flush = () => {
      const state = currentState()
      const json = JSON.stringify(state)
      if (json === lastSaved) return
      lastSaved = json
      void saveState(state)
    }

    const unsubscribe = useBoardStore.subscribe((state, prev) => {
      if (state.boards === prev.boards && state.activeBoardId === prev.activeBoardId) return
      window.clearTimeout(timer)
      timer = window.setTimeout(flush, 250)
    })

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        window.clearTimeout(timer)
        saveStateSync(currentState())
      }
    }

    const onPageHide = () => {
      window.clearTimeout(timer)
      saveStateSync(currentState())
    }

    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onPageHide)

    return () => {
      unsubscribe()
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', onPageHide)
    }
  }, [hydrated])
}
