import { useEffect, useRef, useState } from 'react'
import { authFetch } from '../auth/session'
import { Icon } from '../components/Icon'
import { Link } from '../components/Link'
import { kes, timeAgo } from '../portal/useApi'
import { MEETINGS_URL } from './meetingsLink'
import { MOD_KEY, openPalette } from './paletteKeys'
import { TimerChip } from './Timer'
import { ATTENTION_EVENT, attentionCount, useToday } from './todayStore'
import type { Today } from './types'
import './hub.css'

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

function AttentionList({ t, onPick }: { t: Today; onPick: () => void }) {
  const groups = [
    {
      title: 'Orders waiting on us',
      rows: t.orders_waiting.map((o) => ({
        key: `o${o.id}`,
        to: `/team/orders/${o.id}`,
        main: o.client,
        sub: `${o.service} · ${o.status === 'accepted' ? 'quote accepted, start the project' : 'needs a quote'}`,
        side: o.days === 0 ? 'Today' : `${plural(o.days, 'day')}`,
        bad: o.days >= 1,
      })),
    },
    {
      title: 'Overdue invoices',
      rows: t.overdue_invoices.map((i) => ({
        key: `i${i.id}`,
        to: `/team/clients/${i.client_id}`,
        main: i.client,
        sub: `${i.number} · ${i.days === null ? 'marked overdue' : `${plural(i.days, 'day')} late`}`,
        side: kes(i.amount),
        bad: true,
      })),
    },
    {
      title: 'Projects at risk',
      rows: t.at_risk_projects.map((p) => ({
        key: `p${p.id}`,
        to: `/team/projects/${p.id}`,
        main: p.name,
        sub: p.reasons.join(' · '),
        side: `${p.progress}%`,
        bad: p.health === 'off_track',
      })),
    },
    {
      title: 'Leads going cold',
      rows: t.stalled_leads.map((l) => ({
        key: `l${l.id}`,
        to: `/team/leads#lead-${l.id}`,
        main: l.name,
        sub: `${l.service} · ${l.status_label}`,
        side: `${plural(l.days, 'day')} quiet`,
        bad: false,
      })),
    },
    {
      title: 'Waiting for a reply',
      rows: t.waiting_replies.map((m) => ({
        key: `m${m.client}`,
        to: `/team/messages?client=${m.client}`,
        main: m.client_name,
        sub: m.last_message,
        side: timeAgo(m.last_at),
        bad: false,
      })),
    },
  ].filter((g) => g.rows.length > 0)

  if (groups.length === 0) return <p className="tb-pop-empty">Nothing needs you right now.</p>
  return (
    <>
      {groups.map((g) => (
        <section key={g.title}>
          <h3>
            {g.title} <span>{g.rows.length}</span>
          </h3>
          <ul>
            {g.rows.slice(0, 5).map((r) => (
              <li key={r.key}>
                <Link to={r.to} onClick={onPick}>
                  <span className="tb-pop-text">
                    <strong>{r.main}</strong>
                    <span>{r.sub}</span>
                  </span>
                  <span className={`tb-pop-side${r.bad ? ' tm-bad' : ''}`}>{r.side}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}

/** The bell: everything that is waiting on the team, grouped. */
export function AttentionBell() {
  const t = useToday()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const n = attentionCount(t)

  useEffect(() => {
    const show = () => setOpen(true)
    window.addEventListener(ATTENTION_EVENT, show)
    return () => window.removeEventListener(ATTENTION_EVENT, show)
  }, [])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    const onDown = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [open])

  return (
    <div className="tb-bell" ref={box}>
      <button
        type="button"
        className="pt-icon-btn tb-bell-btn"
        aria-label={n ? `${plural(n, 'thing')} need attention` : 'Nothing needs attention'}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <BellIcon />
        {n > 0 && <span className="tb-count">{n > 99 ? '99+' : n}</span>}
      </button>
      {open && (
        <div className="tb-pop" role="dialog" aria-label="Needs attention">
          <header>Needs attention</header>
          <div className="tb-pop-body">{t ? <AttentionList t={t} onPick={() => setOpen(false)} /> : <p className="tb-pop-empty">Loading…</p>}</div>
        </div>
      )}
    </div>
  )
}

function BellIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 9a6 6 0 1 1 12 0c0 5 2 6.5 2 6.5H4S6 14 6 9z" />
      <path d="M10 19a2 2 0 0 0 4 0" />
    </svg>
  )
}

// ---- Google Meet status from the Meetings service

type GoogleStatus = { connected: boolean; status: string; status_label: string }

function useGoogleStatus() {
  const [s, setS] = useState<GoogleStatus | null>(null)
  useEffect(() => {
    let off = false
    authFetch('/api/v1/integrations/google/status/')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => !off && json && setS(json))
      .catch(() => {})
    return () => {
      off = true
    }
  }, [])
  return s
}

export function MeetStatus() {
  const s = useGoogleStatus()
  if (!s) return null
  return (
    <a className={`tb-meet tb-meet--${s.connected ? 'on' : 'off'}`} href={MEETINGS_URL} title={s.connected ? 'Meet links are created automatically' : 'Reconnect Google in Meetings'}>
      <span aria-hidden="true" />
      {s.connected ? 'Google Meet connected' : `Google Meet: ${s.status_label.toLowerCase()}`}
    </a>
  )
}

/** Desktop bar above every team page: search, Meet status, the bell and you. */
export function TeamTopBar({ initials, name }: { initials: string; name: string }) {
  return (
    <div className="tb">
      <button type="button" className="tb-search" onClick={openPalette}>
        <Icon name="search" size={17} />
        <span>Search clients, projects, invoices…</span>
        <kbd>{MOD_KEY} K</kbd>
      </button>
      <div className="tb-right">
        <TimerChip />
        <MeetStatus />
        <AttentionBell />
        <span className="pt-avatar tb-avatar" title={name}>
          {initials}
        </span>
      </div>
    </div>
  )
}
