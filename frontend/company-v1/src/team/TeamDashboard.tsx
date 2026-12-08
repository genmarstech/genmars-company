import { useState } from 'react'
import { useSession } from '../auth/session'
import { Icon } from '../components/Icon'
import { Link } from '../components/Link'
import { Loading, TeamLayout } from '../portal/PortalLayout'
import { formatDate, timeAgo, useApi } from '../portal/useApi'
import { MEETINGS_URL, meetingUrl } from './meetingsLink'
import { hm, isoDate, useMutation } from './shared'
import { attentionCount, openAttention, refreshToday, useToday } from './todayStore'
import type { Hub, MeetingsOverview, UpcomingMeeting } from './types'

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export function TeamDashboard() {
  const { user } = useSession()
  const hub = useApi<Hub>('/api/v1/team/hub/')
  const meetings = useApi<MeetingsOverview>('/api/v1/meetings/overview/')
  const today = useToday()
  const needs = attentionCount(today)
  const first = user?.full_name.split(' ')[0] ?? ''
  const h = hub.data

  const todayKey = isoDate()
  const meetingsToday = meetings.data?.upcoming.filter((m) => isoDate(new Date(m.scheduled_start)) === todayKey) ?? []

  return (
    <TeamLayout title="Today" bare>
      <header className="hb-hero">
        <div>
          <span className="hb-tag">
            <Icon name="team" size={15} />
            Team hub
          </span>
          <h1>
            {greeting()}, <em>{first}</em>
          </h1>
          <p>
            {new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}.{' '}
            {!today ? null : needs ? (
              <button type="button" className="hb-needs" onClick={openAttention}>
                {plural(needs, 'thing')} need{needs === 1 ? 's' : ''} a look
              </button>
            ) : (
              'Nothing urgent today.'
            )}
          </p>
        </div>
        <Link to="/team/work?new=1" className="btn hb-new">
          New task <Icon name="arrow" size={16} />
        </Link>
      </header>

      {!h ? (
        <Loading error={hub.error} />
      ) : (
        <>
          <div className="hb-stats">
            <StatCard
              tone="blue"
              icon="check"
              label="Your tasks due"
              value={String(h.stats.tasks_due)}
              link={{ to: '/team/work', label: 'View tasks' }}
              trend={h.stats.tasks_done_trend}
              trendLabel="Tasks you finished each day, last 14 days"
            />
            <StatCard
              tone="violet"
              icon="video"
              label="Meetings today"
              value={meetings.data ? String(meetingsToday.length) : meetings.error ? '–' : '…'}
              link={{ href: MEETINGS_URL, label: 'Open meetings' }}
              trend={meetings.data?.trends.held}
              trendLabel="Meetings held each week, last 8 weeks"
            />
            <StatCard
              tone="green"
              icon="code"
              label="Active projects"
              value={String(h.stats.active_projects)}
              link={{ to: '/team/projects', label: 'View projects' }}
              trend={h.stats.milestones_trend}
              trendLabel="Milestones finished each day, last 14 days"
            />
            <StatCard
              tone="amber"
              icon="clock"
              label="Your hours this week"
              value={hm(h.stats.minutes_this_week)}
              note={<HoursChange now={h.stats.minutes_this_week} before={h.stats.minutes_last_week} />}
              trend={h.stats.minutes_trend}
              trendLabel="Minutes you logged each day, last 14 days"
            />
          </div>

          <div className="hb-grid">
            <MyTasks tasks={h.tasks} open={h.stats.tasks_open} onChange={() => (hub.reload(), refreshToday())} />
            <Meetings data={meetings.data} error={meetings.error} />
            <Projects projects={h.projects} scope={h.projects_scope} />
            <Activity rows={h.activity} />
          </div>
        </>
      )}
    </TeamLayout>
  )
}

// ---------------------------------------------------------------- stat cards

type Tone = 'blue' | 'violet' | 'green' | 'amber'

function StatCard({ tone, icon, label, value, link, note, trend, trendLabel }: {
  tone: Tone
  icon: 'check' | 'video' | 'code' | 'clock'
  label: string
  value: string
  link?: { to?: string; href?: string; label: string }
  note?: React.ReactNode
  trend?: number[]
  trendLabel: string
}) {
  return (
    <div className={`hb-stat hb-stat--${tone}`}>
      <span className="hb-stat-icon" aria-hidden="true">
        <Icon name={icon} size={22} />
      </span>
      <div className="hb-stat-text">
        <span className="hb-stat-label">{label}</span>
        <strong className="hb-stat-value">{value}</strong>
        {link &&
          (link.to ? (
            <Link to={link.to} className="hb-link">
              {link.label} <Icon name="arrow" size={14} />
            </Link>
          ) : (
            <a href={link.href} className="hb-link">
              {link.label} <Icon name="arrow" size={14} />
            </a>
          ))}
        {note}
      </div>
      {trend && <Spark values={trend} label={trendLabel} className="hb-stat-spark" />}
    </div>
  )
}

function HoursChange({ now, before }: { now: number; before: number }) {
  if (!before) return <span className="hb-note">{now ? 'Nothing logged by this day last week' : 'Nothing logged yet'}</span>
  const pct = Math.round(((now - before) / before) * 100)
  return (
    <span className={`hb-note ${pct >= 0 ? 'hb-up' : 'hb-down'}`}>
      {pct >= 0 ? '↑' : '↓'} {Math.abs(pct)}% on last week
    </span>
  )
}

/** A small hand-drawn trend line. One series, so no legend; the label carries the meaning. */
function Spark({ values, label, className = '' }: { values: number[]; label: string; className?: string }) {
  const W = 100
  const H = 40
  const max = Math.max(...values, 1)
  const step = values.length > 1 ? W / (values.length - 1) : W
  const pts = values.map((v, i) => [i * step, H - 3 - (v / max) * (H - 8)] as const)
  // smooth the line a little so it reads as a trend, not a jagged chart
  const line = pts.reduce((d, [x, y], i) => {
    if (i === 0) return `M${x} ${y}`
    const [px, py] = pts[i - 1]
    const mx = (px + x) / 2
    return `${d} C${mx} ${py} ${mx} ${y} ${x} ${y}`
  }, '')
  const total = values.reduce((a, b) => a + b, 0)
  return (
    <svg className={`hb-spark ${className}`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${label}: ${values.join(', ')}`}>
      <title>{`${label}. Total ${Math.round(total * 10) / 10}.`}</title>
      <path d={`${line} L${W} ${H} L0 ${H} Z`} className="hb-spark-fill" />
      <path d={line} className="hb-spark-line" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

// ---------------------------------------------------------------- my tasks

type Filter = 'all' | 'doing' | 'todo' | 'overdue'

function dueLabel(due: string | null) {
  if (!due) return ''
  const d = new Date(`${due}T00:00`)
  const t = new Date()
  t.setHours(0, 0, 0, 0)
  const days = Math.round((d.getTime() - t.getTime()) / 86_400_000)
  if (days === 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  if (days === -1) return 'Yesterday'
  return formatDate(due, false)
}

function MyTasks({ tasks, open, onChange }: { tasks: Hub['tasks']; open: number; onChange: () => void }) {
  const [filter, setFilter] = useState<Filter>('all')
  const [done, setDone] = useState<number[]>([])
  const { busy, run } = useMutation()
  const counts: Record<Filter, number> = {
    all: tasks.length,
    doing: tasks.filter((t) => t.status === 'doing').length,
    todo: tasks.filter((t) => t.status === 'todo').length,
    overdue: tasks.filter((t) => t.overdue).length,
  }
  const chips: [Filter, string][] = [
    ['all', 'All'],
    ['doing', 'In progress'],
    ['todo', 'To do'],
    ['overdue', 'Overdue'],
  ]
  const shown = tasks.filter((t) => filter === 'all' || (filter === 'overdue' ? t.overdue : t.status === filter)).slice(0, 6)

  const complete = async (id: number) => {
    setDone((d) => [...d, id])
    if (await run(`/api/v1/team/tasks/${id}/`, { status: 'done' }, 'PATCH')) onChange()
    else setDone((d) => d.filter((x) => x !== id))
  }

  return (
    <section className="hb-card">
      <CardHead icon="check" title="My tasks" link={{ to: '/team/work', label: open > tasks.length ? `All ${open}` : 'View all tasks' }} />
      <div className="hb-chips" role="group" aria-label="Show">
        {chips.map(([key, label]) =>
          key !== 'all' && counts[key] === 0 ? null : (
            <button key={key} type="button" className="hb-chip" aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {label} ({counts[key]})
            </button>
          ),
        )}
      </div>
      {shown.length === 0 ? (
        <p className="hb-empty">
          {tasks.length === 0 ? 'No open tasks. ' : 'Nothing here. '}
          <Link to="/team/work?new=1">Add a task</Link>
        </p>
      ) : (
        <ul className="hb-tasks">
          {shown.map((t) => {
            const isDone = done.includes(t.id)
            return (
              <li key={t.id} className={isDone ? 'is-done' : ''}>
                <button
                  type="button"
                  className="hb-tick"
                  aria-label={`Mark “${t.title}” done`}
                  aria-pressed={isDone}
                  disabled={busy || isDone}
                  onClick={() => complete(t.id)}
                >
                  <Icon name="check" size={14} strokeWidth={2.6} />
                </button>
                <Link to={t.project_id ? `/team/projects/${t.project_id}` : '/team/work'} className="hb-task">
                  <strong>{t.title}</strong>
                  <span>
                    {(t.project || t.client) && (
                      <>
                        <i className="hb-dot" aria-hidden="true" />
                        {t.project || t.client}
                      </>
                    )}
                    {t.status === 'doing' && <span className="hb-sep">In progress</span>}
                    {t.priority === 'high' && <span className="hb-sep hb-high">High priority</span>}
                  </span>
                </Link>
                {t.due_date && (
                  <span className={`hb-due${t.overdue ? ' hb-due--late' : dueLabel(t.due_date) === 'Today' ? ' hb-due--today' : ''}`}>
                    <CalendarIcon />
                    {dueLabel(t.due_date)}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

// ---------------------------------------------------------------- meetings

const CATEGORY_TONE: Record<string, string> = { client: 'violet', sales: 'amber', project: 'green', standup: 'blue', internal: 'blue', other: 'grey' }

function timeRange(m: UpcomingMeeting) {
  const opts: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' }
  const start = new Date(m.scheduled_start).toLocaleTimeString('en-GB', opts)
  return m.scheduled_end ? `${start} – ${new Date(m.scheduled_end).toLocaleTimeString('en-GB', opts)}` : start
}

function dayLabel(iso: string) {
  const d = isoDate(new Date(iso))
  const t = new Date()
  if (d === isoDate(t)) return 'Today'
  t.setDate(t.getDate() + 1)
  if (d === isoDate(t)) return 'Tomorrow'
  return new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}

function Meetings({ data, error }: { data: MeetingsOverview | null; error: string }) {
  const next = data?.upcoming.slice(0, 3) ?? []
  const first = next[0] ? new Date(next[0].scheduled_start) : new Date()
  return (
    <section className="hb-card">
      <CardHead icon="video" title="Upcoming meetings" link={{ href: MEETINGS_URL, label: 'All meetings' }} />
      {!data ? (
        <p className="hb-empty">{error ? 'Meetings aren’t reachable right now.' : 'Loading…'}</p>
      ) : next.length === 0 ? (
        <p className="hb-empty">
          Nothing booked. <a href={`${MEETINGS_URL}/?new=1`}>Schedule a meeting</a>
        </p>
      ) : (
        <div className="hb-meet">
          <div className="hb-date" aria-hidden="true">
            <span>{first.toLocaleDateString('en-GB', { month: 'short' })}</span>
            <strong>{String(first.getDate()).padStart(2, '0')}</strong>
            <span className="hb-date-day">{first.toLocaleDateString('en-GB', { weekday: 'short' })}</span>
          </div>
          <ul className="hb-meetings">
            {next.map((m) => (
              <li key={m.id}>
                <i className={`hb-mdot hb-mdot--${CATEGORY_TONE[m.category] ?? 'grey'}`} aria-hidden="true" />
                <a href={meetingUrl(m.id)} className="hb-meeting">
                  <strong>{m.title}</strong>
                  <span>
                    {dayLabel(m.scheduled_start)}, {timeRange(m)}
                    {m.status === 'live' && <span className="hb-live">Live now</span>}
                  </span>
                </a>
                {m.meet_uri ? (
                  <a href={m.meet_uri} target="_blank" rel="noreferrer" className="hb-pill">
                    <MeetIcon /> {m.status === 'live' ? 'Join' : 'Google Meet'}
                  </a>
                ) : (
                  <span className="hb-pill hb-pill--plain">{m.category_label}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

// ---------------------------------------------------------------- projects

const HEALTH_TONE: Record<string, string> = { on_track: 'good', at_risk: 'warn', off_track: 'bad' }

function Projects({ projects, scope }: { projects: Hub['projects']; scope: Hub['projects_scope'] }) {
  return (
    <section className="hb-card">
      <CardHead icon="code" title={scope === 'mine' ? 'Your projects' : 'Active projects'} link={{ to: '/team/projects', label: 'View all projects' }} />
      {projects.length === 0 ? (
        <p className="hb-empty">No active projects.</p>
      ) : (
        <ul className="hb-projects">
          {projects.map((p) => (
            <li key={p.id}>
              <span className="hb-pico" aria-hidden="true">
                <Icon name={p.kind === 'internal' ? 'rocket' : 'code'} size={19} />
              </span>
              <Link to={`/team/projects/${p.id}`} className="hb-project">
                <strong>{p.name}</strong>
                <span>
                  {p.kind === 'internal' ? 'Our product' : p.client} · {p.progress}% done
                  {p.due_date ? ` · due ${formatDate(p.due_date, false)}` : ''}
                </span>
              </Link>
              <span className={`hb-health hb-health--${HEALTH_TONE[p.health] ?? 'good'}`}>
                {p.health === 'on_track' && <Icon name="check" size={12} strokeWidth={2.6} />}
                {p.health_label}
              </span>
              <Spark values={p.hours_trend} label={`Hours logged on ${p.name} each week, last 8 weeks`} className="hb-pspark" />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

// ---------------------------------------------------------------- activity

const KIND_ICON = { task: 'check', milestone: 'flow', live: 'rocket', order: 'cart', paid: 'card', lead: 'mail', message: 'chat' } as const

function Activity({ rows }: { rows: Hub['activity'] }) {
  return (
    <section className="hb-card">
      <CardHead icon="chart" title="Team activity" />
      {rows.length === 0 ? (
        <p className="hb-empty">Nothing in the last 30 days yet.</p>
      ) : (
        <ol className="hb-feed">
          {rows.slice(0, 6).map((r, i) => (
            <li key={i}>
              <span className="hb-when">{timeAgo(r.at)}</span>
              <span className={`hb-ficon hb-ficon--${r.kind}`} aria-hidden="true">
                <Icon name={KIND_ICON[r.kind]} size={15} />
              </span>
              <Link to={r.url} className="hb-fitem">
                <strong>{r.title}</strong>
                <span>{r.detail}</span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

// ---------------------------------------------------------------- bits

function CardHead({ icon, title, link }: { icon: 'check' | 'video' | 'code' | 'chart'; title: string; link?: { to?: string; href?: string; label: string } }) {
  return (
    <div className="hb-head">
      <h2>
        <Icon name={icon} size={20} />
        {title}
      </h2>
      {link &&
        (link.to ? (
          <Link to={link.to} className="hb-link">
            {link.label} <Icon name="arrow" size={14} />
          </Link>
        ) : (
          <a href={link.href} className="hb-link">
            {link.label} <Icon name="arrow" size={14} />
          </a>
        ))}
    </div>
  )
}

function CalendarIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </svg>
  )
}

function MeetIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2" y="6" width="13" height="12" rx="2.5" fill="#2f5bf5" />
      <path d="M15 10.5l6-3.5v10l-6-3.5z" fill="#0f9d88" />
    </svg>
  )
}
