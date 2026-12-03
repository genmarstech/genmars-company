import { useEffect, useRef, useState } from 'react'
import { usePathname } from '../router'
import { Link } from './Link'
import { useSession } from '../auth/session'
import { caseStudies } from '../data/site'
import { Icon, LogoMark } from './Icon'
import { VeloraMark } from './VeloraMark'
import { solutionPath, solutions } from '../data/solutions'
import './SiteHeader.css'

const before = [
  { to: '/', label: 'Home' },
  { to: '/services', label: 'Services' },
]

const after = [
  ...(caseStudies.length ? [{ to: '/#work', label: 'Our work' }] : []),
  { to: '/how-we-work', label: 'How we work' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
]

export function SiteHeader() {
  const path = usePathname()
  const { user } = useSession()
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header className={`sh${scrolled ? ' sh--scrolled' : ''}${open ? ' sh--open' : ''}`}>
      <nav aria-label="Main" className="wrap sh-nav">
        <Link to="/" className="sh-brand">
          <LogoMark label="Genmars Tech home" />
          <span className="sh-word">
            <span className="sh-name">GENMARS</span>
            <span className="sh-tech">TECH</span>
          </span>
        </Link>

        <div className="sh-links" id="site-menu">
          {before.map((l) => (
            <NavLink key={l.to} to={l.to} label={l.label} path={path} onGo={() => setOpen(false)} />
          ))}
          <SolutionsMenu path={path} onGo={() => setOpen(false)} />
          {after.map((l) => (
            <NavLink key={l.to} to={l.to} label={l.label} path={path} onGo={() => setOpen(false)} />
          ))}
        </div>

        <div className="sh-actions">
          <Link to={user ? (user.is_staff ? '/team' : '/portal') : '/login'} className="sh-login">
            {user ? (user.is_staff ? 'Team dashboard' : 'My portal') : 'Client login'}
          </Link>
          <Link to="/contact" className="btn btn--sm">
            Get a quote
            <Icon name="arrow" size={16} />
          </Link>
          <button
            type="button"
            className="sh-toggle"
            aria-expanded={open}
            aria-controls="site-menu"
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen((o) => !o)}
          >
            <Icon name={open ? 'close' : 'menu'} size={20} />
          </button>
        </div>
      </nav>
    </header>
  )
}

function NavLink({ to, label, path, onGo }: { to: string; label: string; path: string; onGo: () => void }) {
  return (
    <Link to={to} aria-current={to === path ? 'page' : undefined} onClick={onGo}>
      {label}
    </Link>
  )
}

/**
 * "Solutions": the products we build and run ourselves.
 * Desktop opens on hover or click; on phones it expands inside the menu.
 */
function SolutionsMenu({ path, onGo }: { path: string; onGo: () => void }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const active = path.startsWith('/solutions')

  // close on outside click and Escape
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        root.current?.querySelector('button')?.focus()
      }
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  // hover only where there is a real pointer; touch uses the button
  const canHover = () => window.matchMedia('(hover: hover) and (min-width: 981px)').matches
  const enter = () => {
    if (!canHover()) return
    window.clearTimeout(timer.current)
    setOpen(true)
  }
  const leave = () => {
    if (!canHover()) return
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setOpen(false), 140)
  }

  const go = () => {
    setOpen(false)
    onGo()
  }

  return (
    <div
      ref={root}
      className={`sh-sol${open ? ' sh-sol--open' : ''}`}
      onPointerEnter={enter}
      onPointerLeave={leave}
    >
      <button
        type="button"
        className={`sh-sol-btn${active ? ' is-active' : ''}`}
        aria-expanded={open}
        aria-controls="solutions-menu"
        onClick={() => setOpen((o) => !o)}
      >
        Solutions
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      <div className="sh-sol-panel" id="solutions-menu">
        <span className="sh-sol-label">Products by Genmars</span>
        {solutions.map((s) => (
          <Link key={s.slug} to={solutionPath(s)} className="sh-sol-item" onClick={go}>
            <VeloraMark size={40} />
            <span className="sh-sol-text">
              <span className="sh-sol-name">{s.fullName}</span>
              <span className="sh-sol-line">{s.line}</span>
            </span>
          </Link>
        ))}
        <Link to="/products" className="sh-sol-all" onClick={go}>
          All products <Icon name="arrow" size={14} />
        </Link>
      </div>
    </div>
  )
}
