/*
 * A ribbon of halftone dots running off into the distance. Dots are large up
 * close and shrink with distance and toward the ribbon's edges. The ribbon
 * leans toward the cursor, and dots under it swell like under a lens.
 */
import { runArt, type ArtOptions } from './core'

export function create(canvas: HTMLCanvasElement, opts: ArtOptions) {
  const rows = opts.coarse ? 40 : 58
  const cols = opts.coarse ? 13 : 17
  let phase = 0

  return runArt(canvas, opts, ({ ctx, W, H, dt, pointer, reduced }) => {
    // the ribbon bends toward the cursor and settles back when it leaves
    const target = pointer.nx * 0.8
    phase = reduced ? target : phase + (target - phase) * (1 - Math.exp(-dt * 2.5))
    const lens = 120
    const hov = pointer.hover
    const span = Math.min(W * 0.17, 260)

    const paths: Path2D[] = [new Path2D(), new Path2D(), new Path2D()]
    const hot = new Path2D()
    for (let i = 0; i < rows; i++) {
      const u = i / (rows - 1) // 0 near (bottom), 1 far (top)
      const depth = 1 - Math.pow(1 - u, 1.9) // far rows bunch up
      const scale = 0.12 + 0.88 * Math.pow(1 - u, 1.15)
      const sy = H * 1.04 - H * 1.0 * depth
      const cxs = W * (0.14 + 0.72 * depth) + Math.sin(depth * 4 + phase - 1.2) * W * 0.11 * (1 - depth * 0.4)
      const pitch = (span * 2 * scale) / (cols - 1)
      for (let j = 0; j < cols; j++) {
        const v = (j / (cols - 1)) * 2 - 1
        const sx = cxs + v * span * scale
        if (sx < -30 || sx > W + 30) continue
        let r = pitch * 0.46 * (1 - Math.pow(Math.abs(v), 1.7)) * (0.55 + 0.45 * (1 - u))
        if (r < 0.4) continue
        let isHot = false
        if (hov > 0) {
          const dd = Math.hypot(sx - pointer.x, sy - pointer.y)
          if (dd < lens) {
            const k = 1 - dd / lens
            r *= 1 + k * k * 0.8 * hov
            isHot = k > 0.3
          }
        }
        const p = isHot ? hot : paths[u < 0.25 ? 2 : u < 0.55 ? 1 : 0]
        p.moveTo(sx + r, sy)
        p.arc(sx, sy, r, 0, Math.PI * 2)
      }
    }
    ;[0.08, 0.12, 0.16].forEach((a, i) => {
      ctx.fillStyle = `rgba(47,91,245,${a})`
      ctx.fill(paths[i])
    })
    ctx.fillStyle = `rgba(47,91,245,${0.16 + 0.3 * hov})`
    ctx.fill(hot)
    return false
  })
}
