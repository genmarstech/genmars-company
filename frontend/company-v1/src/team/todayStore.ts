import { useEffect, useSyncExternalStore } from 'react'
import { authFetch } from '../auth/session'
import type { Today } from './types'

// ---- "Needs attention": the Today numbers, shared by the bell and the dashboard greeting

let today: Today | null = null
let loadedAt = 0
const listeners = new Set<() => void>()

export function refreshToday() {
  loadedAt = Date.now()
  authFetch('/api/v1/team/today/')
    .then((r) => (r.ok ? r.json() : null))
    .then((json: Today | null) => {
      if (!json) return
      today = json
      listeners.forEach((l) => l())
    })
    .catch(() => {})
}

export function useToday() {
  const data = useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => today,
  )
  useEffect(() => {
    // one fetch per page visit is plenty; the store is shared between widgets
    if (Date.now() - loadedAt > 5_000) refreshToday()
  }, [])
  return data
}

export function attentionCount(t: Today | null) {
  if (!t) return 0
  return t.orders_waiting.length + t.overdue_invoices.length + t.at_risk_projects.length + t.stalled_leads.length + t.waiting_replies_count
}

export const ATTENTION_EVENT = 'genmars:attention'
export const openAttention = () => window.dispatchEvent(new Event(ATTENTION_EVENT))

