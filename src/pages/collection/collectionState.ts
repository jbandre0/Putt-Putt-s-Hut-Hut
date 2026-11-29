// Collection view state that survives leaving the page (open a disc, come
// back, filters are still set). View mode and sort are remembered per device.
import { useSyncExternalStore } from 'react'
import { DEFAULT_FILTERS, DEFAULT_SORT, type DiscFilters, type DiscSort } from '../../domain/filters'

export type ViewMode = 'grid' | 'list' | 'chart'

export interface CollectionState {
  filters: DiscFilters
  sort: DiscSort
  view: ViewMode
  activeViewId: string | null
}

const PREFS_KEY = 'pphh.collection.prefs'

function loadPrefs(): Pick<CollectionState, 'sort' | 'view'> {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<CollectionState>
    return { sort: raw.sort ?? DEFAULT_SORT, view: raw.view === 'list' || raw.view === 'chart' ? raw.view : 'grid' }
  } catch {
    return { sort: DEFAULT_SORT, view: 'grid' }
  }
}

let state: CollectionState = { filters: DEFAULT_FILTERS, activeViewId: null, ...loadPrefs() }
const listeners = new Set<() => void>()

export function setCollectionState(patch: Partial<CollectionState>): void {
  state = { ...state, ...patch }
  if (patch.sort || patch.view) {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ sort: state.sort, view: state.view }))
    } catch {
      // ignore
    }
  }
  for (const l of listeners) l()
}

export function useCollectionState(): CollectionState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}
