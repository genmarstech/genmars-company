/*
 * A skyline made of square "pixels" in three depth layers. It builds up from
 * the loose pixels at the bottom, the layers shift with the cursor, and the
 * windows under the cursor light up and fade out again after it passes.
 */
import { clamp01, easeOut, rng, runArt, type ArtOptions } from './core'

interface Cell {
  x: number // world units
  y: number
  s: number
  layer: number
  delay: number
  fall: number // how far below it starts
  drift: number
  glow: number
}

const LAYERS = [
  { color: [200, 208, 222], cell: 1.55, depth: 0.25 },
  { color: [138, 150, 173], cell: 1.95, depth: 0.55 },
  { color: [11, 21, 48], cell: 2.4, depth: 1 },
] as const
const COBALT = [47, 91, 245]

function build(): { cells: Cell[]; worldH: number } {
  const rand = rng(21)
  const cells: Cell[] = []
  const base = 90 // ground line, in world units from the top
  const worldH = 124
  const plans: [number, number, number, number][][] = [
    // [x, cols, rows, layer]
    [
      [6, 5, 20, 0], [20, 6, 30, 0], [34, 5, 40, 0], [50, 6, 26, 0], [66, 5, 33, 0], [82, 6, 22, 0],
    ],
    [
      [0, 4, 14, 1], [12, 5, 22, 1], [27, 4, 16, 1], [40, 5, 30, 1], [57, 5, 19, 1], [72, 4, 25, 1], [87, 5, 13, 1],
    ],
    [
      [4, 3, 10, 2], [16, 4, 16, 2], [33, 3, 9, 2], [45, 5, 21, 2], [65, 3, 12, 2], [79, 4, 15, 2],
    ],
  ]
  for (const layer of plans)
    for (const [bx, cols, rows, li] of layer) {
      const L = LAYERS[li]
      const pitch = L.cell * 1.32
      const extra = 7 + Math.floor(rand() * 6) // rows below the ground that break apart
      for (let r = -extra; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const below = r < 0 ? -r / extra : 0
          if (r >= 0 && rand() < 0.06) continue // a dark window here and there
          if (below > 0 && rand() < below * 0.85) continue
          const x = bx + c * pitch + (below > 0 ? (rand() - 0.5) * below * 2.5 : 0)
          const y = base - r * pitch + (below > 0 ? below * below * 9 * rand() : 0)
          const s = L.cell * (below > 0 ? 1 - below * 0.45 * rand() : 1)
          cells.push({
            x,
            y,
            s,
            layer: li,
            delay: clamp01((r + extra) / 50) * 0.75 + rand() * 0.08 + (2 - li) * 0.05,
            fall: 10 + rand() * 18,
            drift: (rand() - 0.5) * 6,
            glow: 0,
          })
        }
    }
  return { cells, worldH }
}

export function create(canvas: HTMLCanvasElement, opts: ArtOptions) {
  const { cells, worldH } = build()
  let built = opts.reducedMotion ? 1 : 0
  const hasRound = typeof CanvasRenderingContext2D.prototype.roundRect === 'function'

  return runArt(canvas, opts, ({ ctx, W, H, dt, pointer, reduced }) => {
    if (!reduced) built = Math.min(1, built + dt / 2.4)
    const s = Math.min(W / 100, H / worldH)
    const ox = (W - 100 * s) / 2
    const oy = (H - worldH * s) / 2
    const R = 70
    const hov = pointer.hover
    let glowing = false

    const paths = LAYERS.map(() => new Path2D())
    const lit: [number, number, number, number, number][] = []
    for (const c of cells) {
      const L = LAYERS[c.layer]
      const p = reduced ? 1 : easeOut(clamp01((built * 1.6 - c.delay) / 0.6))
      if (p <= 0) continue
      const px = ox + (c.x + c.drift * (1 - p) - pointer.nx * 5 * L.depth) * s
      const py = oy + (c.y + c.fall * (1 - p) - pointer.ny * 2 * L.depth) * s
      const size = c.s * s * (0.4 + 0.6 * p)
      // windows near the cursor switch on, then fade once it moves on
      if (c.layer === 2 && hov > 0) {
        const d = Math.hypot(px + size / 2 - pointer.x, py + size / 2 - pointer.y)
        if (d < R) c.glow = Math.max(c.glow, (1 - d / R) * hov)
      }
      if (c.glow > 0) {
        c.glow = reduced ? (pointer.inside ? c.glow : 0) : Math.max(0, c.glow - dt / 1.4)
        if (c.glow > 0) {
          glowing = true
          lit.push([px, py, size, c.glow, L.depth])
          continue
        }
      }
      const r = size * 0.22
      if (hasRound) paths[c.layer].roundRect(px, py, size, size, r)
      else paths[c.layer].rect(px, py, size, size)
    }
    LAYERS.forEach((L, i) => {
      ctx.fillStyle = `rgb(${L.color.join(',')})`
      ctx.fill(paths[i])
    })
    for (const [px, py, size, g] of lit) {
      // mix the window colour from ink to cobalt
      const m = Math.min(1, g * 1.4)
      const col = [0, 1, 2].map((k) => Math.round(LAYERS[2].color[k] + (COBALT[k] - LAYERS[2].color[k]) * m))
      ctx.fillStyle = `rgb(${col.join(',')})`
      ctx.beginPath()
      if (hasRound) ctx.roundRect(px, py, size, size, size * 0.22)
      else ctx.rect(px, py, size, size)
      ctx.fill()
    }
    return !reduced && (built < 1 || glowing)
  })
}
