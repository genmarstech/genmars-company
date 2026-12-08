/*
 * A globe drawn as circuit traces: lines that run along latitude and longitude,
 * turn corners and end in small rings. The traces draw themselves in once,
 * the globe turns toward the cursor, traces near the cursor go blue, and now
 * and then a signal runs along one of them.
 */
import { clamp01, easeInOut, rng, runArt, type ArtOptions } from './core'

interface Trace {
  pts: Float32Array // xyz along the line
  delay: number
  endRing: boolean
  startDot: boolean
}

function toXYZ(lat: number, lon: number, r = 1): [number, number, number] {
  return [r * Math.cos(lat) * Math.sin(lon), r * Math.sin(lat), r * Math.cos(lat) * Math.cos(lon)]
}

function build(coarse: boolean): Trace[] {
  const rand = rng(11)
  const traces: Trace[] = []
  const stepA = 0.035
  const push = (path: [number, number][], delay: number, endRing: boolean, startDot: boolean, r = 1) => {
    const out: number[] = []
    for (let i = 0; i < path.length - 1; i++) {
      const [a0, b0] = path[i]
      const [a1, b1] = path[i + 1]
      const n = Math.max(1, Math.ceil(Math.hypot(a1 - a0, (b1 - b0) * Math.cos((a0 + a1) / 2)) / stepA))
      for (let k = 0; k < n; k++) out.push(...toXYZ(a0 + ((a1 - a0) * k) / n, b0 + ((b1 - b0) * k) / n, r))
    }
    const [la, lo] = path[path.length - 1]
    out.push(...toXYZ(la, lo, r))
    traces.push({ pts: new Float32Array(out), delay, endRing, startDot })
  }

  // a loose frame of meridians and parallels, never complete
  const meridians = 7
  for (let i = 0; i < meridians; i++) {
    const lon = -0.2 + i * 0.36 + rand() * 0.1
    const a = -1.3 + rand() * 0.5
    const b = 1.0 + rand() * 0.45
    push([[a, lon], [b, lon]], rand() * 0.3, rand() < 0.4, false)
  }
  const parallels = 6
  for (let i = 0; i < parallels; i++) {
    const lat = -0.95 + i * 0.36
    const a = -0.6 + rand() * 0.6
    const b = a + 1.6 + rand() * 1.4
    push([[lat, a], [lat, b]], 0.1 + rand() * 0.3, rand() < 0.3, rand() < 0.3)
  }

  // circuit traces: short runs that turn corners, mostly on the right side
  const count = coarse ? 20 : 34
  for (let i = 0; i < count; i++) {
    let lat = -1.0 + rand() * 2.0
    let lon = -0.2 + Math.pow(rand(), 0.7) * 2.2
    const path: [number, number][] = [[lat, lon]]
    const turns = 2 + Math.floor(rand() * 4)
    let alongLat = rand() < 0.5
    for (let t = 0; t < turns; t++) {
      const d = (0.08 + rand() * 0.28) * (rand() < 0.5 ? -1 : 1)
      if (alongLat) lon += d / Math.max(0.3, Math.cos(lat))
      else lat = Math.max(-1.35, Math.min(1.35, lat + d))
      path.push([lat, lon])
      alongLat = !alongLat
    }
    push(path, 0.3 + rand() * 0.6, rand() < 0.75, rand() < 0.5, 1.005)
  }

  // a few lines that leave the surface, like signals going out
  for (let i = 0; i < 4; i++) {
    const lat = -0.6 + rand() * 1.3
    const lon = 1.5 + rand() * 0.6
    const p0 = toXYZ(lat, lon)
    const p1 = toXYZ(lat + (rand() - 0.5) * 0.3, lon + 0.5, 1.35 + rand() * 0.2)
    const out: number[] = []
    for (let k = 0; k <= 20; k++) out.push(p0[0] + (p1[0] - p0[0]) * (k / 20), p0[1] + (p1[1] - p0[1]) * (k / 20), p0[2] + (p1[2] - p0[2]) * (k / 20))
    traces.push({ pts: new Float32Array(out), delay: 0.8 + rand() * 0.2, endRing: true, startDot: false })
  }
  return traces
}

export function create(canvas: HTMLCanvasElement, opts: ArtOptions) {
  const traces = build(opts.coarse)
  let drawn = opts.reducedMotion ? 1 : 0
  let pulse = -1
  let pulseTrace = 0
  let nextPulse = 2.5
  const pulseRand = rng(3)

  return runArt(canvas, opts, ({ ctx, W, H, dt, pointer, reduced }) => {
    if (!reduced) drawn = Math.min(1, drawn + dt / 2.8)
    const yaw = -0.55 + pointer.nx * 0.6
    const pitch = 0.18 + pointer.ny * 0.3
    const cy = Math.cos(yaw)
    const sy = Math.sin(yaw)
    const cp = Math.cos(pitch)
    const sp = Math.sin(pitch)
    const scale = Math.min(W, H) * 0.42
    const D = 4.5
    const cx = W / 2
    const cyy = H / 2
    const R = 80
    const hov = pointer.hover

    const proj = (x: number, y: number, z: number) => {
      const x1 = x * cy + z * sy
      const z1 = -x * sy + z * cy
      const y2 = y * cp - z1 * sp
      const z2 = y * sp + z1 * cp
      const k = D / (D - z2)
      return [cx + x1 * scale * k, cyy - y2 * scale * k, z2]
    }

    const back = new Path2D()
    const front = new Path2D()
    const hot = new Path2D()
    const rings: [number, number, number, boolean][] = []
    const dots: [number, number, boolean][] = []
    const screen: number[][] = []

    traces.forEach((tr, ti) => {
      const n = tr.pts.length / 3
      const p = reduced ? 1 : easeInOut(clamp01((drawn * 1.8 - tr.delay) / 0.8))
      const scr: number[] = []
      if (p <= 0) {
        screen[ti] = scr
        return
      }
      const upto = Math.max(1, Math.floor((n - 1) * p))
      let prev = proj(tr.pts[0], tr.pts[1], tr.pts[2])
      scr.push(prev[0], prev[1], prev[2])
      for (let i = 1; i <= upto; i++) {
        const q = proj(tr.pts[i * 3], tr.pts[i * 3 + 1], tr.pts[i * 3 + 2])
        const mz = (prev[2] + q[2]) / 2
        const near = hov > 0 && mz > 0 && Math.hypot(q[0] - pointer.x, q[1] - pointer.y) < R
        const path = near ? hot : mz > 0 ? front : back
        path.moveTo(prev[0], prev[1])
        path.lineTo(q[0], q[1])
        scr.push(q[0], q[1], q[2])
        prev = q
      }
      screen[ti] = scr
      if (p >= 1 && tr.endRing) rings.push([prev[0], prev[1], prev[2], Math.hypot(prev[0] - pointer.x, prev[1] - pointer.y) < R && hov > 0])
      if (tr.startDot) {
        const s = proj(tr.pts[0], tr.pts[1], tr.pts[2])
        dots.push([s[0], s[1], s[2] > 0])
      }
    })

    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 1
    ctx.strokeStyle = 'rgba(11,21,48,0.14)'
    ctx.stroke(back)
    ctx.lineWidth = 1
    ctx.strokeStyle = 'rgba(11,21,48,0.72)'
    ctx.stroke(front)
    ctx.strokeStyle = `rgba(47,91,245,${0.9 * hov})`
    ctx.lineWidth = 1.5
    ctx.stroke(hot)

    for (const [x, y, z, isHot] of rings) {
      const r = z > 0 ? 4 : 3
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fillStyle = isHot ? '#2f5bf5' : '#f5f8ff'
      ctx.fill()
      ctx.lineWidth = z > 0 ? 1.4 : 1
      ctx.strokeStyle = isHot ? '#2f5bf5' : z > 0 ? 'rgba(11,21,48,0.85)' : 'rgba(11,21,48,0.2)'
      ctx.stroke()
    }
    for (const [x, y, isFront] of dots) {
      ctx.beginPath()
      ctx.arc(x, y, 2.2, 0, Math.PI * 2)
      ctx.fillStyle = isFront ? 'rgba(11,21,48,0.85)' : 'rgba(11,21,48,0.2)'
      ctx.fill()
    }

    // now and then, a signal runs along one trace on the near side
    if (!reduced && drawn >= 1) {
      if (pulse < 0) {
        nextPulse -= dt
        if (nextPulse <= 0) {
          for (let tries = 0; tries < 12; tries++) {
            const i = Math.floor(pulseRand() * traces.length)
            const s = screen[i]
            if (s && s.length > 30 && s[Math.floor(s.length / 6) * 3 + 2] > 0.1) {
              pulseTrace = i
              pulse = 0
              break
            }
          }
          nextPulse = 2 + pulseRand() * 2
        }
      } else {
        pulse += dt / 1.2
        const s = screen[pulseTrace]
        const n = s.length / 3
        const head = Math.min(n - 1, Math.floor(pulse * (n - 1)))
        const tail = Math.max(0, head - 8)
        ctx.strokeStyle = 'rgba(47,91,245,0.95)'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(s[tail * 3], s[tail * 3 + 1])
        for (let i = tail + 1; i <= head; i++) ctx.lineTo(s[i * 3], s[i * 3 + 1])
        ctx.stroke()
        ctx.fillStyle = '#2f5bf5'
        ctx.beginPath()
        ctx.arc(s[head * 3], s[head * 3 + 1], 2.6, 0, Math.PI * 2)
        ctx.fill()
        if (pulse >= 1) pulse = -1
      }
    }
    return !reduced
  })
}
