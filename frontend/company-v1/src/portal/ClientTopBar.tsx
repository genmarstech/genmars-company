import { useEffect, useRef, useState } from 'react'
import { Icon } from '../components/Icon'
import { Link } from '../components/Link'
import { MOD_KEY, openPalette } from '../team/paletteKeys'
import { PENDING_EVENT, useSummary } from './summaryStore'
import type { PendingItem } from './useApi'
import '../team/hub.css'

const KIND_ICON = { quote: 'cart', invoice: 'card', message: 'chat' } as const

/** The bell: things waiting on the client (quotes to review, invoices to pay, unread messages). */
export function PendingBell() {
  const { data } = useSummary()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const items: PendingItem[] = data?.pending ?? []
  const n = items.length

  useEffect(() => {
    const show = () => setOpen(true)
    window.addEventListener(PENDING_EVENT, show)
    return () => window.removeEventListener(PENDING_EVENT, show)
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
        aria-label={n ? `${n} thing${n === 1 ? '' : 's'} waiting on you` : 'Nothing waiting on you'}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <BellIcon />
        {n > 0 && <span className="tb-count">{n > 99 ? '99+' : n}</span>}
      </button>
      {open && (
        <div className="tb-pop" role="dialog" aria-label="Waiting on you">
          <header>Waiting on you</header>
          <div className="tb-pop-body">
            {!data ? (
              <p className="tb-pop-empty">Loading…</p>
            ) : n === 0 ? (
              <p className="tb-pop-empty">You’re all caught up.</p>
            ) : (
              <ul>
                {items.map((it, i) => (
                  <li key={i}>
                    <Link to={it.url} onClick={() => setOpen(false)}>
                      <span className={`hb-ficon hb-ficon--${it.kind === 'message' ? 'message' : it.kind === 'quote' ? 'order' : 'paid'}`} aria-hidden="true">
                        <Icon name={KIND_ICON[it.kind]} size={15} />
                      </span>
                      <span className="tb-pop-text">
                        <strong>{it.title}</strong>
                        {it.detail && <span>{it.detail}</span>}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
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

/** Desktop bar above every portal page: search, the bell and you. */
export function ClientTopBar({ initials, name }: { initials: string; name: string }) {
  return (
    <div className="tb">
      <button type="button" className="tb-search" onClick={openPalette}>
        <Icon name="search" size={17} />
        <span>Search your projects, orders and invoices…</span>
        <kbd>{MOD_KEY} K</kbd>
      </button>
      <div className="tb-right">
        <PendingBell />
        <Link to="/portal/settings" className="pt-avatar tb-avatar" title={`${name} · Settings`} aria-label="Your settings">
          {initials}
        </Link>
      </div>
    </div>
  )
}
