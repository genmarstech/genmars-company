import { useEffect, useState, type FormEvent } from 'react'
import { apiFetch } from '../api'
import { Icon } from '../components/Icon'
import { Link } from '../components/Link'
import { VeloraMark } from '../components/VeloraMark'
import { VELORA, solutionPath } from '../data/solutions'
import './Products.css'

const products = [
  {
    name: 'Genmars Commerce',
    tagline: 'Online shops with M-Pesa checkout built in.',
    text: 'A ready-made store for merchants: catalogue, stock, orders, delivery tracking and payments in one place.',
    points: ['M-Pesa, card and bank payments', 'Stock and order tracking', 'Your own domain'],
  },
  {
    name: 'Genmars KYC',
    tagline: 'Identity checks for fintechs and SACCOs.',
    text: 'Secure onboarding that verifies customers’ documents and details, with an audit trail your compliance team can trust.',
    points: ['Document and selfie checks', 'Risk flags and review queue', 'Data Protection Act aware'],
  },
]

type Live = { id: number; name: string; summary: string; url: string }

/** Products the team has moved to production, from the team dashboard. */
function useLiveProducts() {
  const [live, setLive] = useState<Live[]>([])
  useEffect(() => {
    let off = false
    apiFetch('/api/v1/products/')
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: Live[]) => !off && setLive(Array.isArray(rows) ? rows : []))
      .catch(() => {})
    return () => {
      off = true
    }
  }, [])
  return live
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const isVelora = (name: string) => name.trim().toLowerCase().startsWith('velora')

export function Products() {
  const live = useLiveProducts()
  const extra = live.filter((l) => !isVelora(l.name) && !products.some((p) => same(p.name, l.name)))

  return (
    <>
      <section className="wrap pr-hero">
        <span className="eyebrow eyebrow--line">Products by Genmars</span>
        <h1 className="pr-title">Software we build and run ourselves.</h1>
        <p className="lead pr-lead">
          Alongside client work, we build our own products for problems we see again and again. Velora is live now. The
          others are still in development, and you can join the early-access list for them.
        </p>
      </section>

      <section className="wrap pr-grid" aria-label="Products">
        <article className="card pr-card pr-card--live">
          <div className="pr-card-top">
            <span className="pr-name">
              <VeloraMark size={36} />
              <h2>{VELORA.fullName}</h2>
            </span>
            <span className="pr-tag pr-tag--live">Live</span>
          </div>
          <p className="pr-tagline">{VELORA.line}</p>
          <p className="muted">
            Customers book online, and you manage appointments, services, staff and clients from one place.
          </p>
          <ul className="tick">
            <li>Your own online booking page</li>
            <li>Daily schedule for you and your staff</li>
            <li>Clients, payments and simple reports</li>
          </ul>
          <div className="pr-actions">
            <Link to={solutionPath(VELORA)} className="btn btn--sm">
              Learn more <Icon name="arrow" size={16} />
            </Link>
            <a href={VELORA.url} target="_blank" rel="noopener" className="text-link">
              {VELORA.urlLabel}
            </a>
          </div>
        </article>
        {extra.map((l) => (
          <article key={`live-${l.id}`} className="card pr-card">
            <div className="pr-card-top">
              <h2>{l.name}</h2>
              <span className="pr-tag pr-tag--live">Live</span>
            </div>
            {l.summary && <p className="pr-tagline">{l.summary}</p>}
            <OpenProduct url={l.url} name={l.name} />
          </article>
        ))}
        {products.map((p) => {
          const on = live.find((l) => same(l.name, p.name))
          return (
            <article key={p.name} className="card pr-card">
              <div className="pr-card-top">
                <h2>{p.name}</h2>
                <span className={`pr-tag${on ? ' pr-tag--live' : ''}`}>{on ? 'Live' : 'In development'}</span>
              </div>
              <p className="pr-tagline">{p.tagline}</p>
              <p className="muted">{p.text}</p>
              <ul className="tick">
                {p.points.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
              {on ? <OpenProduct url={on.url} name={p.name} /> : <EarlyAccess product={p.name} />}
            </article>
          )
        })}
      </section>
    </>
  )
}

function OpenProduct({ url, name }: { url: string; name: string }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="btn btn--sm pr-open">
      Open {name} <Icon name="arrow" size={16} />
    </a>
  )
}

function EarlyAccess({ product }: { product: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle')

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const email = String(new FormData(e.currentTarget).get('email') ?? '').trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setState('error')
    setState('busy')
    try {
      const res = await apiFetch('/api/v1/enquiries/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: email.split('@')[0],
          email,
          service: 'other',
          budget: 'unsure',
          source: 'early_access',
          message: `Early access request for ${product}.`,
        }),
      })
      setState(res.ok ? 'done' : 'error')
    } catch {
      setState('error')
    }
  }

  if (state === 'done') {
    return (
      <p className="pr-done" role="status">
        <Icon name="check" size={16} strokeWidth={2.4} /> You’re on the list. We’ll email you when {product} opens.
      </p>
    )
  }
  return (
    <form className="pr-form" onSubmit={submit} noValidate>
      <label className="sr-only" htmlFor={`ea-${product}`}>
        Email for {product} early access
      </label>
      <input id={`ea-${product}`} name="email" type="email" autoComplete="email" placeholder="you@company.com" aria-invalid={state === 'error'} />
      <button type="submit" className="btn btn--sm" disabled={state === 'busy'}>
        {state === 'busy' ? 'Joining…' : 'Get early access'}
      </button>
      {state === 'error' && <span className="field-error">Enter a valid email, or try again in a moment.</span>}
    </form>
  )
}
