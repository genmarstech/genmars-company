import { useEffect, useSyncExternalStore } from 'react'
import { authFetch, useSession } from '../auth/session'
import type { Summary } from './useApi'

// The portal summary, shared by the dashboard, the sidebar's message count and the bell.

let summary: Summary | null = null
let failed = false
let loadedAt = 0
let owner: number | undefined
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function refreshSummary() {
  loadedAt = Date.now()
  authFetch('/api/v1/portal/summary/')
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((json: Summary) => {
      summary = json
      failed = false
      emit()
    })
    .catch(() => {
      failed = true
      emit()
    })
}

const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

export function useSummary() {
  const { user } = useSession()
  const uid = user?.id
  // only ever show the signed-in person's numbers, even if someone else used this tab before
  const data = useSyncExternalStore(subscribe, () => (owner === uid ? summary : null))
  const error = useSyncExternalStore(subscribe, () => owner === uid && failed)
  useEffect(() => {
    if (owner !== uid) {
      owner = uid
      summary = null
      failed = false
      loadedAt = 0
    }
    // one fetch per page visit; the widgets share it
    if (Date.now() - loadedAt > 5_000) refreshSummary()
  }, [uid])
  return { data, error: error && !data ? 'Couldn’t load your dashboard right now.' : '' }
}

export const PENDING_EVENT = 'genmars:pending'
export const openPending = () => window.dispatchEvent(new Event(PENDING_EVENT))
