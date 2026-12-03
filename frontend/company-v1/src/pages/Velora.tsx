import { Icon } from '../components/Icon'
import { Link } from '../components/Link'
import { VeloraMark } from '../components/VeloraMark'
import { VELORA } from '../data/solutions'
import './Velora.css'

const forWho = [
  { title: 'Salons', text: 'Hair, nails and braids, with each stylist’s time kept separate.' },
  { title: 'Barbershops', text: 'Clients pick their barber and a time before they come in.' },
  { title: 'Spas', text: 'Longer treatments booked against the right therapist’s free time.' },
  { title: 'Beauty clinics', text: 'Appointments and each client’s past visits in one place.' },
]

const features = [
  {
    title: 'Your own booking page',
    text: 'Customers see your services and prices, pick a time that is actually free, and book without calling.',
  },
  {
    title: 'Today at a glance',
    text: 'Open Velora in the morning and see who is coming, when, for what, and with which member of staff.',
  },
  {
    title: 'Services and prices',
    text: 'List what you offer, how long each one takes and what it costs. Bookings follow those times.',
  },
  {
    title: 'Team and working hours',
    text: 'Add your staff and their hours. Customers can only book slots when someone is free to take them.',
  },
  {
    title: 'Clients and payments',
    text: 'Keep a list of your clients and their past bookings, and record payments in Kenya shillings.',
  },
  {
    title: 'How the business is doing',
    text: 'Bookings, returning clients and your most popular services, by week or month.',
  },
]

const schedule = [
  { time: '09:00', who: 'Achieng O.', what: 'Hair styling · 1h', staff: 'Mary', ok: true },
  { time: '10:00', who: 'Kevin M.', what: 'Haircut · 40 min', staff: 'David', ok: false },
  { time: '12:00', who: 'Wanjiru K.', what: 'Facial · 1h', staff: 'Sarah', ok: true },
  { time: '14:30', who: 'Faith N.', what: 'Manicure · 45 min', staff: 'Mary', ok: true },
]

export function Velora() {
  return (
    <div className="vl">
      <section className="wrap vl-hero">
        <div className="vl-hero-copy">
          <Link to="/products" className="vl-crumb">
            Products by Genmars
          </Link>
          <div className="vl-brand">
            <VeloraMark size={48} />
            <span>{VELORA.fullName}</span>
          </div>
          <h1 className="vl-title">
            Bookings and day-to-day running for <span className="serif">beauty businesses.</span>
          </h1>
          <p className="lead">
            Velora is booking software for salons, barbershops, spas and clinics. Customers book online, and you manage
            appointments, services, staff and clients from one place.
          </p>
          <div className="vl-cta">
            <a href={VELORA.url} target="_blank" rel="noopener" className="btn">
              Go to {VELORA.urlLabel} <Icon name="arrow" size={16} />
            </a>
            <Link to="/contact" className="btn btn--ghost">
              Ask us about it
            </Link>
          </div>
          <ul className="vl-facts">
            <li>Set up in minutes</li>
            <li>Prices in KES</li>
            <li>Built and run by Genmars</li>
          </ul>
        </div>

        <figure className="vl-shot" aria-label="Example of a day’s schedule in Velora">
          <div className="vl-shot-head">
            <span>Today’s schedule</span>
            <span className="vl-shot-date">Thu, 3 Dec</span>
          </div>
          <ol className="vl-sched">
            {schedule.map((r) => (
              <li key={r.time}>
                <span className="vl-time">{r.time}</span>
                <span className="vl-who">
                  <strong>{r.who}</strong>
                  <span>
                    {r.what} · {r.staff}
                  </span>
                </span>
                <span className={`vl-status${r.ok ? '' : ' vl-status--wait'}`}>{r.ok ? 'Confirmed' : 'Pending'}</span>
              </li>
            ))}
          </ol>
          <div className="vl-shot-foot">
            <span>
              <strong>4</strong> bookings today
            </span>
            <span>
              <strong>3</strong> staff working
            </span>
          </div>
        </figure>
      </section>

      <section className="wrap vl-section" aria-labelledby="vl-who">
        <div className="vl-head">
          <span className="eyebrow">Who it’s for</span>
          <h2 id="vl-who" className="h2">
            Made for businesses that run on appointments.
          </h2>
        </div>
        <ul className="vl-who-grid">
          {forWho.map((w) => (
            <li key={w.title} className="card">
              <h3>{w.title}</h3>
              <p className="muted">{w.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="wrap vl-section" aria-labelledby="vl-what">
        <div className="vl-head">
          <span className="eyebrow">What it does</span>
          <h2 id="vl-what" className="h2">
            Less time on the phone, fewer gaps in the diary.
          </h2>
        </div>
        <ol className="vl-features">
          {features.map((f, i) => (
            <li key={f.title}>
              <span className="vl-n">{String(i + 1).padStart(2, '0')}</span>
              <h3>{f.title}</h3>
              <p className="muted">{f.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="wrap vl-section">
        <div className="vl-parent">
          <div>
            <span className="eyebrow">From Genmars</span>
            <h2 className="h2">Our first product, from the team that builds your software.</h2>
          </div>
          <div className="vl-parent-body">
            <p>
              Velora is the first product Genmars has launched. We design, host and support it ourselves, the same way we
              look after the software we build for clients.
            </p>
            <p className="muted">
              Need something Velora doesn’t do, like bookings inside your own app or website? We can build that for you.
            </p>
            <Link to="/contact" className="text-link">
              Talk to us <Icon name="arrow" size={16} />
            </Link>
          </div>
        </div>
      </section>

      <section className="wrap vl-section vl-last">
        <div className="vl-band">
          <VeloraMark size={44} />
          <div>
            <h2>Try Velora for your business.</h2>
            <p>Create an account, add your services and share your booking page.</p>
          </div>
          <a href={VELORA.url} target="_blank" rel="noopener" className="btn">
            Get started on {VELORA.urlLabel} <Icon name="arrow" size={16} />
          </a>
        </div>
      </section>
    </div>
  )
}
