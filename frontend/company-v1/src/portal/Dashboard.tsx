import { useSession } from '../auth/session'
import { CalendarIcon, CardHead, MeetIcon, StatCard } from '../components/HubParts'
import { Icon } from '../components/Icon'
import { Link } from '../components/Link'
import { Loading, PortalLayout } from './PortalLayout'
import { ProgressBar } from './Projects'
import { openPending, useSummary } from './summaryStore'
import { formatDate, kes, useApi, type ActivityKind, type ClientMeeting, type Summary } from './useApi'
import './dashboard.css'

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
/** Short enough to sit beside a trend line: KES 141.5K, KES 2.3M. Full figures are on the Invoices page. */
const money = (v: string | number) => {
  const n = Number(v)
  return n < 100_000 ? kes(n) : `KES ${new Intl.NumberFormat('en-KE', { notation: 'compact', maximumFractionDigits: 1 }).format(n)}`
}
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`

export function Dashboard() {
  const { user } = useSession()
  const { data, error } = useSummary()
  // meetings live in their own service; if it can't be reached the card just shows milestones
  const meetings = useApi<{ upcoming: ClientMeeting[] }>('/api/v1/meetings/mine/')
  const first = user?.full_name.split(' ')[0] ?? ''

  return (
    <PortalLayout title="Dashboard" bare>
      <header className="cd-hero">
        <div className="cd-hero-text">
          <span className="hb-tag">
            <Icon name="team" size={15} />
            Client portal
          </span>
          <h1>
            Welcome back, <em>{first}</em>
          </h1>
          <p>Here’s where your projects, orders and invoices stand.</p>
        </div>
        <HeroArt />
      </header>

      {!data ? (
        <Loading error={error} />
      ) : (
        <Body data={data} meetings={meetings.data?.upcoming ?? []} />
      )}
    </PortalLayout>
  )
}

function Body({ data, meetings }: { data: Summary; meetings: ClientMeeting[] }) {
  const coming = comingUp(data, meetings)
  const spentNow = data.spent_this_month
  const pending = data.pending.length

  return (
    <>
      {data.quotes_waiting.map((q) => (
        <Link key={q.id} to={`/portal/orders/${q.id}`} className="pt-panel od-callout">
          <span>
            <strong>Your quote for {q.service.toLowerCase()} is ready</strong>
            <span className="pt-muted pt-small">
              {kes(q.price)}
              {q.valid_until && ` · valid until ${formatDate(q.valid_until)}`}
            </span>
          </span>
          <span className="pt-more">
            Review <Icon name="arrow" size={14} />
          </span>
        </Link>
      ))}

      <div className="hb-stats cd-stats">
        <StatCard
          tone="blue"
          icon="clock"
          label="Coming up"
          value={String(coming.length)}
          note={<span className="hb-note">{comingNote(coming)}</span>}
        />
        <StatCard
          tone="green"
          icon="check"
          label={data.completed_projects === 1 ? 'Completed project' : 'Completed projects'}
          value={String(data.completed_projects)}
          note={
            data.milestones_done_this_month ? (
              <span className="hb-note hb-up">↑ {plural(data.milestones_done_this_month, 'milestone')} in {new Date().toLocaleDateString('en-GB', { month: 'short' })}</span>
            ) : (
              <span className="hb-note">{plural(data.active_projects, 'project')} in progress</span>
            )
          }
          trend={data.milestones_trend}
          trendLabel="Milestones finished each week, last 8 weeks"
        />
        <StatCard
          tone="violet"
          icon="card"
          label="Total spent"
          value={money(data.total_spent)}
          note={
            spentNow ? (
              <span className="hb-note hb-up">↑ {money(spentNow)} in {new Date().toLocaleDateString('en-GB', { month: 'short' })}</span>
            ) : Number(data.unpaid_total) ? (
              <span className="hb-note">{kes(data.unpaid_total)} due</span>
            ) : (
              <span className="hb-note">Nothing due</span>
            )
          }
          trend={data.spent_trend}
          trendLabel="Paid each month, last 6 months"
        />
        <StatCard
          tone="amber"
          icon="pen"
          label="Waiting on you"
          value={String(pending)}
          link={pending ? { label: 'View details', onClick: openPending } : undefined}
          note={pending ? undefined : <span className="hb-note">You’re all caught up</span>}
        />
      </div>

      <div className="cd-grid">
        <div className="cd-col">
          <ComingUp items={coming} />
          <Activity rows={data.activity} />
        </div>
        <div className="cd-col">
          <Projects projects={data.projects} />
          {data.products.length > 0 && <Apps products={data.products} />}
          <OrderPromo />
        </div>
      </div>
    </>
  )
}

// ---------------------------------------------------------------- coming up

type Item =
  | { kind: 'meeting'; at: Date; m: ClientMeeting }
  | { kind: 'milestone'; at: Date; ms: Summary['due_milestones'][number] }

function comingUp(data: Summary, meetings: ClientMeeting[]): Item[] {
  const items: Item[] = [
    ...meetings.map((m): Item => ({ kind: 'meeting', at: new Date(m.scheduled_start), m })),
    ...data.due_milestones.map((ms): Item => ({ kind: 'milestone', at: new Date(`${ms.due_date}T00:00`), ms })),
  ]
  return items.sort((a, b) => a.at.getTime() - b.at.getTime())
}

function comingNote(items: Item[]) {
  if (!items.length) return 'Nothing booked yet'
  const calls = items.filter((i) => i.kind === 'meeting').length
  const due = items.length - calls
  return [calls && plural(calls, 'call'), due && plural(due, 'milestone')].filter(Boolean).join(' · ')
}

function dayLabel(d: Date) {
  const t = new Date()
  if (dayKey(d) === dayKey(t)) return 'Today'
  t.setDate(t.getDate() + 1)
  if (dayKey(d) === dayKey(t)) return 'Tomorrow'
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}

function timeRange(m: ClientMeeting) {
  const opts: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' }
  const start = new Date(m.scheduled_start).toLocaleTimeString('en-GB', opts)
  return m.scheduled_end ? `${start} – ${new Date(m.scheduled_end).toLocaleTimeString('en-GB', opts)}` : start
}

function ComingUp({ items }: { items: Item[] }) {
  const shown = items.slice(0, 4)
  const first = shown[0]?.at ?? new Date()
  return (
    <section className="hb-card cd-coming">
      <CardHead icon="clock" title="Coming up" link={{ to: '/portal/projects', label: 'View projects' }} />
      {shown.length === 0 ? (
        <p className="hb-empty">
          No calls or deadlines in the next few weeks. When we book a call with you or a milestone gets close, it shows here.
        </p>
      ) : (
        <div className="hb-meet">
          <div className="hb-date" aria-hidden="true">
            <span>{first.toLocaleDateString('en-GB', { month: 'short' })}</span>
            <strong>{String(first.getDate()).padStart(2, '0')}</strong>
            <span className="hb-date-day">{first.toLocaleDateString('en-GB', { weekday: 'short' })}</span>
          </div>
          <ul className="hb-meetings">
            {shown.map((it) => (it.kind === 'meeting' ? <MeetingRow key={`m${it.m.id}`} m={it.m} /> : <MilestoneRow key={`s${it.ms.id}`} ms={it.ms} />))}
          </ul>
        </div>
      )}
    </section>
  )
}

function MeetingRow({ m }: { m: ClientMeeting }) {
  const confirmed = m.response === 'accepted'
  return (
    <li>
      <i className="hb-mdot hb-mdot--violet" aria-hidden="true" />
      <div className="hb-meeting">
        <strong>{m.title}</strong>
        <span>
          {dayLabel(new Date(m.scheduled_start))}, {timeRange(m)}
          {m.status === 'live' ? (
            <span className="hb-live">Live now</span>
          ) : (
            <span className={`cd-rsvp${confirmed ? ' cd-rsvp--yes' : ''}`}>
              {confirmed && <Icon name="check" size={12} strokeWidth={2.6} />}
              {confirmed ? 'Confirmed' : m.response === 'tentative' ? 'Maybe' : 'Not answered'}
            </span>
          )}
        </span>
        {(m.host || m.project) && <span>{[m.host && `With ${m.host}`, m.project].filter(Boolean).join(' · ')}</span>}
      </div>
      {m.meet_uri ? (
        <a href={m.meet_uri} target="_blank" rel="noreferrer" className="hb-pill">
          <MeetIcon /> {m.status === 'live' ? 'Join' : 'Google Meet'}
        </a>
      ) : m.calendar_link ? (
        <a href={m.calendar_link} target="_blank" rel="noreferrer" className="hb-pill">
          <CalendarIcon /> Calendar
        </a>
      ) : (
        <span className="hb-pill hb-pill--plain">Call</span>
      )}
    </li>
  )
}

function MilestoneRow({ ms }: { ms: Summary['due_milestones'][number] }) {
  const due = new Date(`${ms.due_date}T00:00`)
  return (
    <li>
      <i className={`hb-mdot hb-mdot--${ms.overdue ? 'amber' : 'green'}`} aria-hidden="true" />
      <Link to={`/portal/projects/${ms.project_id}`} className="hb-meeting">
        <strong>{ms.title}</strong>
        <span>
          {ms.overdue ? <span className="cd-late">Was due {formatDate(ms.due_date, false)}</span> : `Due ${dayLabel(due)}`}
          <span className="hb-sep">{ms.project}</span>
        </span>
      </Link>
      <span className="hb-pill hb-pill--plain">Milestone</span>
    </li>
  )
}

// ---------------------------------------------------------------- projects

const HEALTH_TONE: Record<string, string> = { on_track: 'good', at_risk: 'warn', off_track: 'bad' }

function Projects({ projects }: { projects: Summary['projects'] }) {
  return (
    <section className="hb-card">
      <CardHead icon="code" title="Your projects" link={{ to: '/portal/projects', label: 'View all' }} />
      {projects.length === 0 ? (
        <p className="hb-empty">
          No projects running. Once you accept a quote, your project and its progress show here.{' '}
          <Link to="/portal/orders/new">Order a service</Link>
        </p>
      ) : (
        <ul className="cd-projects">
          {projects.map((p) => (
            <li key={p.id}>
              <Link to={`/portal/projects/${p.id}`} className="cd-project">
                <span className="hb-pico" aria-hidden="true">
                  <Icon name="code" size={19} />
                </span>
                <span className="cd-project-main">
                  <span className="cd-project-top">
                    <strong>{p.name}</strong>
                    <span className={`hb-health hb-health--${p.status === 'on_hold' ? 'warn' : HEALTH_TONE[p.health] ?? 'good'}`}>
                      {p.status === 'on_hold' ? 'On hold' : p.health_label}
                    </span>
                  </span>
                  <span className="cd-project-sub">{p.summary || p.status_label}</span>
                  <span className="cd-project-bar">
                    <ProgressBar value={p.progress} />
                    <span>{p.progress}%</span>
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Apps({ products }: { products: Summary['products'] }) {
  return (
    <section className="hb-card">
      <CardHead icon="rocket" title="Apps from Genmars" />
      <ul className="hb-projects">
        {products.map((p) => (
          <li key={p.id}>
            <span className="hb-pico" aria-hidden="true">
              <Icon name="rocket" size={19} />
            </span>
            <a href={p.url} target="_blank" rel="noopener noreferrer" className="hb-project">
              <strong>{p.name}</strong>
              {p.summary && <span>{p.summary}</span>}
            </a>
            <a href={p.url} target="_blank" rel="noopener noreferrer" className="hb-pill" aria-label={`Open ${p.name}`}>
              Open <Icon name="arrow" size={14} />
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}

// ---------------------------------------------------------------- activity

const KIND: Record<ActivityKind, string> = { milestone: 'Milestone', message: 'Message', paid: 'Payment', invoice: 'Invoice', order: 'Order' }

function when(iso: string) {
  const d = new Date(iso)
  const date = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  // invoices only carry a date, which the API puts at noon
  const time = d.getHours() === 12 && d.getMinutes() === 0 ? '' : ` · ${d.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' })}`
  return date + time
}

function Activity({ rows }: { rows: Summary['activity'] }) {
  return (
    <section className="hb-card">
      <CardHead icon="flow" title="Recent activity" />
      {rows.length === 0 ? (
        <p className="hb-empty">Updates on your projects, orders and invoices show here.</p>
      ) : (
        <ol className="cd-feed">
          {rows.slice(0, 6).map((r, i) => (
            <li key={i}>
              <span className="cd-when">{when(r.at)}</span>
              <Link to={r.url} className="cd-what">
                <strong>{r.text}</strong>
                {r.project && <span>{r.project}</span>}
              </Link>
              <span className={`cd-kind cd-kind--${r.kind}`}>{KIND[r.kind]}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

// ---------------------------------------------------------------- order promo

function OrderPromo() {
  return (
    <section className="cd-promo">
      <div>
        <h2>Need something else?</h2>
        <p>Pick a service, tell us what you need and we’ll send you a quote.</p>
        <Link to="/portal/orders/new" className="btn btn--sm">
          Browse services <Icon name="arrow" size={14} />
        </Link>
      </div>
      <PromoArt />
    </section>
  )
}

/** A calendar page with a tick, drawn by hand for the promo card. */
function PromoArt() {
  return (
    <svg className="cd-promo-art" viewBox="0 0 120 110" aria-hidden="true">
      <rect x="18" y="22" width="78" height="72" rx="14" fill="#ffffff" stroke="#c9d6fb" />
      <path d="M18 36a14 14 0 0 1 14-14h50a14 14 0 0 1 14 14v8H18z" fill="#2f5bf5" />
      <rect x="36" y="14" width="6" height="18" rx="3" fill="#1d3fc4" />
      <rect x="72" y="14" width="6" height="18" rx="3" fill="#1d3fc4" />
      <circle cx="57" cy="68" r="15" fill="#eef3ff" />
      <path d="M50 68.5l5 5 9-10" fill="none" stroke="#7c3aed" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="104" cy="30" r="3" fill="none" stroke="#9fb4f5" />
      <circle cx="10" cy="78" r="2" fill="#9fb4f5" />
    </svg>
  )
}

/** Stacked blue blocks for the welcome banner. Static: no motion. */
function HeroArt() {
  return (
    <svg className="cd-hero-art" viewBox="0 0 260 150" aria-hidden="true">
      <defs>
        <linearGradient id="cd-top" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6d8dff" />
          <stop offset="1" stopColor="#2f5bf5" />
        </linearGradient>
        <linearGradient id="cd-left" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2f5bf5" />
          <stop offset="1" stopColor="#1d3fc4" />
        </linearGradient>
        <linearGradient id="cd-right" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1d3fc4" />
          <stop offset="1" stopColor="#142d93" />
        </linearGradient>
      </defs>
      {/* back slab, pale */}
      <path d="M40 104l70-38 90 44-70 38z" fill="#dfe7ff" />
      <path d="M40 104v10l90 44v-10z" fill="#c9d6fb" />
      <path d="M130 148v10l70-38v-10z" fill="#b6c7f8" />
      {/* the block */}
      <path d="M108 52l62-34 62 32-62 34z" fill="url(#cd-top)" />
      <path d="M108 52v52l62 32V84z" fill="url(#cd-left)" />
      <path d="M170 84v52l62-34V50z" fill="url(#cd-right)" />
      <path d="M108 52l62-34 62 32" fill="none" stroke="#a9bdff" strokeWidth="1" />
    </svg>
  )
}
