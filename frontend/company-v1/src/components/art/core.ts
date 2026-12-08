/* Shared plumbing for the canvas art pieces: sizing, pointer, and a frame loop
 * that only runs while the piece is on screen. */

export interface ArtOptions {
  reducedMotion: boolean
  coarse: boolean
}

export interface ArtScene {
  setActive(active: boolean): void
  destroy(): void
}

export interface Pointer {
  x: number
  y: number
  inside: boolean
  /** eases 0 → 1 while the pointer is over the piece */
  hover: number
  /** -1..1 from the centre, smoothed */
  nx: number
  ny: number
}

export interface Frame {
  ctx: CanvasRenderingContext2D
  W: number
  H: number
  t: number
  dt: number
  pointer: Pointer
  reduced: boolean
  coarse: boolean
}

/** Draw returns true while it still has motion to show. */
export type Draw = (f: Frame) => boolean

export function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)

export function runArt(canvas: HTMLCanvasElement, opts: ArtOptions, draw: Draw): ArtScene {
  const ctx = canvas.getContext('2d')!
  const pointer: Pointer = { x: -9999, y: -9999, inside: false, hover: 0, nx: 0, ny: 0 }
  let W = 0
  let H = 0
  let dpr = 1
  let raf = 0
  let last = 0
  let t = 0
  let active = false
  let destroyed = false
  let tnx = 0
  let tny = 0

  const render = (dt: number) => {
    if (!W || !H) return false
    const k = opts.reducedMotion ? 1 : 1 - Math.exp(-dt * 4)
    pointer.nx += (tnx - pointer.nx) * k
    pointer.ny += (tny - pointer.ny) * k
    const target = pointer.inside ? 1 : 0
    pointer.hover = opts.reducedMotion
      ? target
      : pointer.hover + Math.sign(target - pointer.hover) * Math.min(Math.abs(target - pointer.hover), dt / 0.35)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)
    const moving = draw({ ctx, W, H, t, dt, pointer, reduced: opts.reducedMotion, coarse: opts.coarse })
    const settling = Math.abs(tnx - pointer.nx) > 1e-3 || Math.abs(tny - pointer.ny) > 1e-3 || pointer.hover !== target
    return moving || settling
  }

  const frame = (now: number) => {
    raf = 0
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (!opts.reducedMotion) t += dt
    if (render(dt) && active && !destroyed) raf = requestAnimationFrame(frame)
  }
  const kick = () => {
    if (!raf && active && !destroyed) {
      last = performance.now()
      raf = requestAnimationFrame(frame)
    }
  }

  const resize = () => {
    const r = canvas.getBoundingClientRect()
    dpr = Math.min(window.devicePixelRatio || 1, opts.coarse ? 1.5 : 2)
    W = r.width
    H = r.height
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
    render(0)
    kick()
  }
  const onMove = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect()
    pointer.x = e.clientX - r.left
    pointer.y = e.clientY - r.top
    pointer.inside = true
    tnx = Math.max(-1, Math.min(1, (pointer.x / W) * 2 - 1))
    tny = Math.max(-1, Math.min(1, (pointer.y / H) * 2 - 1))
    kick()
  }
  const onLeave = () => {
    pointer.inside = false
    tnx = 0
    tny = 0
    kick()
  }
  // a background piece can follow the pointer over its whole section
  const target = canvas.dataset.pointer === 'parent' && canvas.parentElement ? canvas.parentElement : canvas
  target.addEventListener('pointermove', onMove)
  target.addEventListener('pointerdown', onMove)
  target.addEventListener('pointerleave', onLeave)
  target.addEventListener('pointercancel', onLeave)
  const ro = new ResizeObserver(resize)
  ro.observe(canvas)

  return {
    setActive(a) {
      active = a
      if (a) kick()
      else if (raf) {
        cancelAnimationFrame(raf)
        raf = 0
      }
    },
    destroy() {
      destroyed = true
      if (raf) cancelAnimationFrame(raf)
      ro.disconnect()
      target.removeEventListener('pointermove', onMove)
      target.removeEventListener('pointerdown', onMove)
      target.removeEventListener('pointerleave', onLeave)
      target.removeEventListener('pointercancel', onLeave)
    },
  }
}
