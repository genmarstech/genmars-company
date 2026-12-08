/*
 * A sphere of blue tiles with an opening, so you see the inside through it.
 * Away from the opening the tiles loosen and drift off. The sphere turns to
 * follow the cursor, and tiles under the cursor lift out of the surface.
 */
import { clamp01, easeOut, rng, runArt, type ArtOptions } from './core'

interface Tile {
  th: number // angle from the opening's axis
  ph: number // angle around it
  dth: number
  dph: number
  lift: number // drifting away from the surface
  alpha: number
  delay: number
  pop: number
}

const DEEP = [24, 62, 196]
const LIGHT = [150, 190, 255]

export function create(canvas: HTMLCanvasElement, opts: ArtOptions) {
  const rand = rng(5)
  const tiles: Tile[] = []
  const step = opts.coarse ? 0.11 : 0.085
  // small tiles at the rim of the opening, larger ones further round
  for (let th = 1.0; th < 2.5; ) {
    const g = 0.5 + 0.95 * clamp01((th - 1.0) / 1.5)
    const st = step * g
    const loose = clamp01((th - 1.8) / 0.7) // past here the tiles break away
    const n = Math.max(8, Math.round((Math.PI * 2 * Math.sin(th)) / st))
    const off = rand() * Math.PI
    for (let k = 0; k < n; k++) {
      if (loose > 0 && rand() < loose * 0.75) continue
      tiles.push({
        th: th + (loose > 0 ? (rand() - 0.5) * st * loose : 0),
        ph: off + (k / n) * Math.PI * 2 + (loose > 0 ? (rand() - 0.5) * 0.1 : 0),
        dth: st * 0.4,
        dph: ((Math.PI * 2) / n) * 0.4,
        lift: loose > 0 ? loose * rand() * 0.4 : 0,
        alpha: 1 - loose * 0.6,
        delay: (th - 1.0) / 1.75,
        pop: 0,
      })
    }
    th += st
  }
  let built = opts.reducedMotion ? 1 : 0

  // turn the opening up and to the right, like the reference
  const baseYaw = 0.55
  const basePitch = -0.5

  return runArt(canvas, opts, ({ ctx, W, H, dt, pointer, reduced }) => {
    if (!reduced) built = Math.min(1, built + dt / 2)
    const yaw = baseYaw + pointer.nx * 0.5
    const pitch = basePitch + pointer.ny * 0.35
    const cy = Math.cos(yaw)
    const sy = Math.sin(yaw)
    const cp = Math.cos(pitch)
    const sp = Math.sin(pitch)
    const scale = Math.min(W, H) * 0.36
    const D = 4.2
    const cx = W / 2
    const cyy = H / 2
    const L = [-0.45, 0.55, 0.7]

    const rot = (x: number, y: number, z: number) => {
      // pitch about x, then yaw about y
      const y1 = y * cp - z * sp
      const z1 = y * sp + z * cp
      const x2 = x * cy + z1 * sy
      const z2 = -x * sy + z1 * cy
      return [x2, y1, z2]
    }
    const dir = (th: number, ph: number) => {
      const s = Math.sin(th)
      return [s * Math.cos(ph), s * Math.sin(ph), Math.cos(th)]
    }

    const quads: { z: number; pts: number[]; col: string }[] = []
    let popping = false
    for (const t of tiles) {
      const p = reduced ? 1 : easeOut(clamp01((built * 1.5 - t.delay * 0.5) / 0.7))
      if (p <= 0) continue
      const r = 1 + t.lift + (1 - p) * 0.9 + t.pop * 0.12
      const pts: number[] = []
      let zs = 0
      const corners = [
        [t.th - t.dth, t.ph - t.dph],
        [t.th - t.dth, t.ph + t.dph],
        [t.th + t.dth, t.ph + t.dph],
        [t.th + t.dth, t.ph - t.dph],
      ]
      for (const [a, b] of corners) {
        const d = dir(a, b)
        const [x, y, z] = rot(d[0] * r, d[1] * r, d[2] * r)
        const k = D / (D - z)
        pts.push(cx + x * scale * k, cyy - y * scale * k)
        zs += z
      }
      const c = dir(t.th, t.ph)
      const n = rot(c[0], c[1], c[2])
      const outside = n[2] > 0
      // the inside is seen through the opening, darker
      const lam = Math.max(0, (outside ? 1 : -1) * (n[0] * L[0] + n[1] * L[1] + n[2] * L[2]))
      let mix = outside ? 0.35 + 0.65 * lam : 0.1 + 0.35 * lam
      // tiles under the cursor lift out and catch the light
      if (pointer.hover > 0) {
        const mx = (pts[0] + pts[4]) / 2
        const my = (pts[1] + pts[5]) / 2
        const dd = Math.hypot(mx - pointer.x, my - pointer.y)
        const target = outside && dd < 70 ? (1 - dd / 70) * pointer.hover : 0
        t.pop = reduced ? target : t.pop + (target - t.pop) * Math.min(1, dt * 8)
      } else if (t.pop > 0) t.pop = reduced ? 0 : Math.max(0, t.pop - dt * 3)
      if (t.pop > 0.01) popping = true
      mix = Math.min(1, mix + t.pop * 0.4)
      const col = [0, 1, 2].map((i) => Math.round(DEEP[i] + (LIGHT[i] - DEEP[i]) * mix))
      quads.push({ z: zs / 4, pts, col: `rgba(${col.join(',')},${(t.alpha * (0.35 + 0.65 * p)).toFixed(3)})` })
    }
    quads.sort((a, b) => a.z - b.z)
    for (const q of quads) {
      ctx.fillStyle = q.col
      ctx.beginPath()
      ctx.moveTo(q.pts[0], q.pts[1])
      ctx.lineTo(q.pts[2], q.pts[3])
      ctx.lineTo(q.pts[4], q.pts[5])
      ctx.lineTo(q.pts[6], q.pts[7])
      ctx.closePath()
      ctx.fill()
    }
    return !reduced && (built < 1 || popping)
  })
}
