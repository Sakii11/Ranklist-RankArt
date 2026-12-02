import { get, set } from 'idb-keyval'
import type { ApiMode, PersistedState } from '../types'

const STATE_KEY = 'ranklist:state:v1'
const MODE_KEY = 'ranklist:api-mode:v1'

function lsGet(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function lsSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* ignore */
  }
}

export async function loadState(): Promise<PersistedState | null> {
  try {
    const fromIdb = (await get(STATE_KEY)) as PersistedState | undefined
    if (fromIdb && Array.isArray(fromIdb.boards) && fromIdb.boards.length > 0) {
      return fromIdb
    }
  } catch {
    /* ignore */
  }

  const raw = lsGet(STATE_KEY)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as PersistedState
    if (parsed && Array.isArray(parsed.boards) && parsed.boards.length > 0) return parsed
  } catch {
    /* ignore */
  }
  return null
}

export function saveStateSync(state: PersistedState): void {
  try {
    lsSet(STATE_KEY, JSON.stringify(state))
  } catch {
    /* ignore */
  }
}

export async function saveState(state: PersistedState): Promise<void> {
  saveStateSync(state)
  try {
    await set(STATE_KEY, state)
  } catch {
    /* ignore */
  }
}

export function getApiMode(): ApiMode {
  const raw = lsGet(MODE_KEY)
  return raw === 'mirror' || raw === 'official' || raw === 'auto' ? raw : 'auto'
}

export function saveApiMode(mode: ApiMode): void {
  lsSet(MODE_KEY, mode)
}
