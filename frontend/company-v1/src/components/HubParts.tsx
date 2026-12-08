import type { ComponentProps, ReactNode } from 'react'
import { Icon } from './Icon'
import { Link } from './Link'

// Pieces shared by the team hub and the client portal dashboard, so the two read as one product.

type IconName = ComponentProps<typeof Icon>['name']
type Target = { to?: string; href?: string; label: string; onClick?: () => void }

function TargetLink({ link }: { link: Target }) {
  const body = (
    <>
      {link.label} <Icon name="arrow" size={14} />
    </>
  )
  if (link.onClick)
    return (
      <button type="button" className="hb-link hb-link--btn" onClick={link.onClick}>
        {body}
      </button>
    )
  return link.to ? (
    <Link to={link.to} className="hb-link">
      {body}
    </Link>
  ) : (
    <a href={link.href} className="hb-link">
      {body}
    </a>
  )
}

export type Tone = 'blue' | 'violet' | 'green' | 'amber'

export function StatCard({ tone, icon, label, value, link, note, trend, trendLabel = '' }: {
  tone: Tone
  icon: IconName
  label: string
  value: string
  link?: Target
  note?: ReactNode
  trend?: number[]
  trendLabel?: string
}) {
  return (
    <div className={`hb-stat hb-stat--${tone}`}>
      <span className="hb-stat-icon" aria-hidden="true">
        <Icon name={icon} size={22} />
      </span>
      <div className="hb-stat-text">
        <span className="hb-stat-label">{label}</span>
        <strong className="hb-stat-value">{value}</strong>
        {link && <TargetLink link={link} />}
        {note}
      </div>
      {trend && <Spark values={trend} label={trendLabel} className="hb-stat-spark" />}
    </div>
  )
}

/** A small hand-drawn trend line. One series, so no legend; the label carries the meaning. */
export function Spark({ values, label, className = '' }: { values: number[]; label: string; className?: string }) {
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

export function CardHead({ icon, title, link }: { icon: IconName; title: string; link?: Target }) {
  return (
    <div className="hb-head">
      <h2>
        <Icon name={icon} size={20} />
        {title}
      </h2>
      {link && <TargetLink link={link} />}
    </div>
  )
}

export function CalendarIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </svg>
  )
}

export function MeetIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2" y="6" width="13" height="12" rx="2.5" fill="#2f5bf5" />
      <path d="M15 10.5l6-3.5v10l-6-3.5z" fill="#0f9d88" />
    </svg>
  )
}
