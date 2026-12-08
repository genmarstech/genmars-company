import { useCallback, useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'
import { Link } from './Link'
import type { HandScene, Stage } from './buildHandScene'
import './HowWeBuild.css'

const steps = [
  {
    title: 'We talk',
    text: 'A free call or meeting to understand your business and what you need. No jargon, no obligation.',
  },
  {
    title: 'You get a fixed quote',
    text: 'A written scope, timeline and one price. Nothing starts until you are happy with it.',
  },
  {
    title: 'We build, you see progress',
    text: 'A short update and a working preview every week, so there are no surprises at the end.',
  },
  {
    title: 'Launch and support',
    text: 'We go live, train your team and stay on call. Support continues on a monthly plan if you want it.',
  },
]

const captions = [
  'Ideas on the table. Nothing joined up yet.',
  'Every piece has its place before we start.',
  'Built piece by piece, from the ground up.',
  'Live. Move your cursor across it.',
]

const media = (q: string) => typeof window !== 'undefined' && window.matchMedia?.(q).matches

/** "How we work", told by a hand that gets built as you go through the steps. */
export function HowWeBuild() {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sceneRef = useRef<HandScene | null>(null)
  const timers = useRef<number[]>([])
  const [reduced] = useState(() => !!media('(prefers-reduced-motion: reduce)'))
  const [coarse] = useState(() => !!media('(pointer: coarse)'))
  const [picked, setPicked] = useState<Stage>(reduced ? 3 : 0)
  const [preview, setPreview] = useState<Stage | null>(null)
  const [played, setPlayed] = useState(reduced)
  const stage = preview ?? picked

  const stopPlay = useCallback(() => {
    timers.current.forEach(clearTimeout)
    timers.current = []
  }, [])

  const play = useCallback(() => {
    stopPlay()
    setPreview(null)
    setPicked(0)
    const at = [
      [450, 1],
      [1700, 2],
      [3600, 3],
    ] as const
    for (const [ms, s] of at) timers.current.push(window.setTimeout(() => setPicked(s), ms))
  }, [stopPlay])

  // Load the drawing code only when the section is close, and pause it off screen.
  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    if (!wrap || !canvas) return
    let cancelled = false
    let visible = false
    const load = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting || sceneRef.current) return
        load.disconnect()
        import('./buildHandScene').then(({ createHandScene }) => {
          if (cancelled) return
          sceneRef.current = createHandScene(canvas, { reducedMotion: reduced, coarse })
          sceneRef.current.setStage(reduced ? 3 : 0)
          sceneRef.current.setActive(visible && !document.hidden)
        })
      },
      { rootMargin: '400px 0px' },
    )
    load.observe(wrap)
    const seen = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
      sceneRef.current?.setActive(visible && !document.hidden)
    })
    seen.observe(wrap)
    const onVis = () => sceneRef.current?.setActive(visible && !document.hidden)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      cancelled = true
      load.disconnect()
      seen.disconnect()
      document.removeEventListener('visibilitychange', onVis)
      sceneRef.current?.destroy()
      sceneRef.current = null
      stopPlay()
    }
  }, [reduced, coarse, stopPlay])

  // Build it once, the first time most of it is on screen.
  useEffect(() => {
    if (played) return
    const wrap = wrapRef.current
    if (!wrap) return
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return
        io.disconnect()
        setPlayed(true)
        play()
      },
      { threshold: 0.45 },
    )
    io.observe(wrap)
    return () => io.disconnect()
  }, [played, play])

  useEffect(() => {
    sceneRef.current?.setStage(stage)
  }, [stage])

  const pick = (i: Stage) => {
    stopPlay()
    setPlayed(true)
    setPicked(i)
  }

  return (
    <section id="process" className="wrap hm-section hwb">
      <div className="hwb-grid">
        <div className="hwb-copy">
          <div className="hwb-head">
            <span className="eyebrow">How we work</span>
            <h2 className="h2">Clear steps, from first call to launch.</h2>
            <p className="muted">
              Every project goes through the same four steps. Pick one to see where your project would be.
            </p>
          </div>
          <ol className="hwb-steps" onMouseLeave={() => setPreview(null)}>
            {steps.map((s, i) => (
              <li key={s.title}>
                <button
                  type="button"
                  className="hwb-step"
                  aria-pressed={stage === i}
                  onClick={() => pick(i as Stage)}
                  onMouseEnter={() => !coarse && played && setPreview(i as Stage)}
                >
                  <span className="hwb-step-n">Step {i + 1}</span>
                  <span className="hwb-step-title">{s.title}</span>
                  <span className="hwb-step-text">{s.text}</span>
                </button>
              </li>
            ))}
          </ol>
          <Link to="/how-we-work" className="text-link">
            See the full process <Icon name="arrow" size={16} />
          </Link>
        </div>

        <div className="hwb-stage" ref={wrapRef}>
          <canvas ref={canvasRef} className="hwb-canvas" aria-hidden="true" />
          <div className="hwb-caption">
            <span className="hwb-caption-n">0{stage + 1}</span>
            <span>{stage === 3 && coarse ? 'Live. Touch it to look around.' : captions[stage]}</span>
            {stage === 3 && !reduced && (
              <button type="button" className="hwb-replay" onClick={play}>
                Build it again
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
