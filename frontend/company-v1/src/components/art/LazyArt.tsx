import { useEffect, useRef } from 'react'
import type { ArtOptions, ArtScene } from './core'

type Loader = () => Promise<{ create: (canvas: HTMLCanvasElement, opts: ArtOptions) => ArtScene }>

const media = (q: string) => typeof window !== 'undefined' && !!window.matchMedia?.(q).matches

/**
 * A decorative canvas piece. Its code loads only when it is near the screen,
 * and it stops drawing when it scrolls away or the tab is hidden.
 */
export function LazyArt({ load, className, followSection }: { load: Loader; className?: string; followSection?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let scene: ArtScene | null = null
    let cancelled = false
    let visible = false
    const opts: ArtOptions = {
      reducedMotion: media('(prefers-reduced-motion: reduce)'),
      coarse: media('(pointer: coarse)'),
    }
    const sync = () => scene?.setActive(visible && !document.hidden)
    const near = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting || scene) return
        near.disconnect()
        load().then(({ create }) => {
          if (cancelled) return
          scene = create(canvas, opts)
          sync()
        })
      },
      { rootMargin: '400px 0px' },
    )
    const seen = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
      sync()
    })
    near.observe(canvas)
    seen.observe(canvas)
    document.addEventListener('visibilitychange', sync)
    return () => {
      cancelled = true
      near.disconnect()
      seen.disconnect()
      document.removeEventListener('visibilitychange', sync)
      scene?.destroy()
    }
  }, [load])

  return <canvas ref={canvasRef} className={className} data-pointer={followSection ? 'parent' : undefined} aria-hidden="true" />
}
