import { useEffect, useState } from 'react'
import { apiFetch } from '../api'
import { Icon } from '../components/Icon'
import { Link } from '../components/Link'
import { VeloraMark } from '../components/VeloraMark'
import { VELORA, solutionPath } from '../data/solutions'
import { LazyArt } from '../components/art/LazyArt'
import './Products.css'

const loadSphere = () => import('../components/art/tileSphere')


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

const isVelora = (name: string) => name.trim().toLowerCase().startsWith('velora')

export function Products() {
  const live = useLiveProducts()
  // anything else the team has moved to production shows up here automatically
  const extra = live.filter((l) => !isVelora(l.name))

  return (
    <>
      <section className="wrap pr-hero">
        <div className="pr-hero-copy">
          <span className="eyebrow eyebrow--line">Products by Genmars</span>
          <h1 className="pr-title">Software we build and run ourselves.</h1>
          <p className="lead pr-lead">
            Alongside client work, we build our own products for problems we see again and again. Velora Bookings is the
            first one, and it’s live now.
          </p>
        </div>
        <LazyArt load={loadSphere} className="pr-hero-art" />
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
