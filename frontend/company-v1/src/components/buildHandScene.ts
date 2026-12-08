/*
 * A hand drawn as a network of points and lines, in 3D, on a plain 2D canvas.
 * No WebGL or 3D library: about 700 points and a small perspective projection
 * are cheap enough to draw every frame, and the page stays light.
 *
 * Stages follow the four steps of how we work:
 *   0 We talk          loose points, nothing joined yet
 *   1 Fixed quote      every point in place, like a plan
 *   2 We build         the lines get built, wrist to fingertips
 *   3 Launch           finished and live: data runs to the fingertips
 */

export type Stage = 0 | 1 | 2 | 3

export interface HandScene {
  setStage(stage: Stage): void
  setActive(active: boolean): void
  destroy(): void
}

interface Options {
  reducedMotion: boolean
  coarse: boolean
}

type V3 = [number, number, number]

const INK = [11, 21, 48] as const
const COBALT = [47, 91, 245] as const

// ---------- small helpers ----------

function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
const norm = (a: V3): V3 => mul(a, 1 / (len(a) || 1))
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const rgba = (c: readonly number[], a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})`

// ---------- hand shape ----------

interface Prim {
  sdf(p: V3): number
  sample(r: () => number): V3
  weight: number
  kind: 'palm' | 'finger' | 'arm' | 'tip'
}

/** Tapered capsule with an optionally flattened cross-section. */
function capsule(a: V3, b: V3, ra: number, rb: number, flat = 1, kind: Prim['kind'] = 'finger'): Prim {
  const axis = sub(b, a)
  const L = len(axis)
  const d = norm(axis)
  let u = cross(d, [0, 0, 1])
  if (len(u) < 1e-4) u = [1, 0, 0]
  u = norm(u)
  const v = norm(cross(u, d))
  return {
    kind,
    weight: L * (ra + rb) * (1 + flat) * 0.5,
    sdf(p) {
      const ap = sub(p, a)
      const t = clamp01(dot(ap, d) / L)
      const q = sub(ap, mul(d, t * L))
      const r = ra + (rb - ra) * t
      return Math.hypot(dot(q, u), dot(q, v) / flat, dot(q, d)) - r
    },
    sample(rand) {
      const t = rand()
      const th = rand() * Math.PI * 2
      const r = ra + (rb - ra) * t
      return add(add(a, mul(d, t * L)), add(mul(u, Math.cos(th) * r), mul(v, Math.sin(th) * r * flat)))
    },
  }
}

function sphere(c: V3, r: number): Prim {
  return {
    kind: 'tip',
    weight: r * r * 3,
    sdf: (p) => len(sub(p, c)) - r,
    sample(rand) {
      const z = rand() * 2 - 1
      const th = rand() * Math.PI * 2
      const s = Math.sqrt(1 - z * z)
      return add(c, mul([s * Math.cos(th), z, s * Math.sin(th)], r))
    },
  }
}

function ellipsoid(c: V3, rx: number, ry: number, rz: number): Prim {
  const m = Math.min(rx, ry, rz)
  return {
    kind: 'palm',
    weight: (rx * ry + ry * rz + rx * rz) * 1.4,
    sdf(p) {
      const q: V3 = [(p[0] - c[0]) / rx, (p[1] - c[1]) / ry, (p[2] - c[2]) / rz]
      return (len(q) - 1) * m
    },
    sample(rand) {
      const z = rand() * 2 - 1
      const th = rand() * Math.PI * 2
      const s = Math.sqrt(1 - z * z)
      return [c[0] + s * Math.cos(th) * rx, c[1] + z * ry, c[2] + s * Math.sin(th) * rz]
    },
  }
}

interface FingerSpec {
  base: V3
  lean: number // radians, positive leans left
  lens: number[]
  r0: number
  r1: number
  curl: number[] // bend away from the viewer per segment
}

function finger(f: FingerSpec, prims: Prim[], tips: V3[]) {
  let p = f.base
  let phi = 0
  const total = f.lens.reduce((s, l) => s + l, 0)
  let done = 0
  f.lens.forEach((l, i) => {
    phi += f.curl[i]
    const dir: V3 = [-Math.sin(f.lean) * Math.cos(phi), Math.cos(f.lean) * Math.cos(phi), -Math.sin(phi)]
    const q = add(p, mul(dir, l))
    const ra = f.r0 + (f.r1 - f.r0) * (done / total)
    done += l
    const rb = f.r0 + (f.r1 - f.r0) * (done / total)
    prims.push(capsule(p, q, ra, rb, 0.82))
    p = q
  })
  prims.push(sphere(p, f.r1 * 0.95))
  tips.push(p)
}

interface Geometry {
  pts: Float32Array // target positions
  scatter: Float32Array // loose positions for stage 0
  size: Float32Array
  delay: Float32Array
  lit: Uint8Array
  free: Uint8Array
  edges: Uint16Array // pairs
  edgeDelay: Float32Array
  paths: number[][] // wrist to each fingertip
  n: number
}

export function buildHand(coarse: boolean): Geometry {
  const rand = rng(7)
  const prims: Prim[] = []
  const tips: V3[] = []

  prims.push(ellipsoid([0, 0.02, 0], 0.47, 0.52, 0.15))
  finger({ base: [-0.31, 0.3, 0], lean: 0.13, lens: [0.42, 0.26, 0.2], r0: 0.095, r1: 0.064, curl: [0.12, 0.16, 0.12] }, prims, tips)
  finger({ base: [-0.1, 0.36, 0], lean: 0.04, lens: [0.47, 0.29, 0.21], r0: 0.1, r1: 0.067, curl: [0.08, 0.14, 0.12] }, prims, tips)
  finger({ base: [0.12, 0.34, 0], lean: -0.05, lens: [0.44, 0.27, 0.2], r0: 0.095, r1: 0.064, curl: [0.12, 0.18, 0.14] }, prims, tips)
  finger({ base: [0.32, 0.25, 0], lean: -0.14, lens: [0.33, 0.21, 0.17], r0: 0.082, r1: 0.056, curl: [0.2, 0.22, 0.16] }, prims, tips)
  finger({ base: [-0.36, -0.2, 0.04], lean: 0.95, lens: [0.32, 0.26, 0.22], r0: 0.115, r1: 0.075, curl: [-0.15, 0.1, 0.12] }, prims, tips)
  const arm = capsule([0.0, -0.1, 0], [0.18, -1.75, 0], 0.29, 0.25, 0.55, 'arm')
  prims.push(arm)

  // Candidates spread by surface area, then thinned to an even spacing.
  const minD = coarse ? 0.062 : 0.047
  const totalW = prims.reduce((s, p) => s + p.weight, 0)
  const cands: V3[] = []
  const CN = coarse ? 12000 : 22000
  prims.forEach((pr) => {
    const n = Math.round((pr.weight / totalW) * CN)
    for (let i = 0; i < n; i++) {
      let p = pr.sample(rand)
      if (prims.some((o) => o !== pr && o.sdf(p) < -0.012)) continue
      if (pr.kind === 'arm') {
        // the forearm thins out and breaks apart into loose points
        const t = clamp01((-p[1] - 0.6) / 1.1)
        if (t > 0.3) p = add(p, mul([rand() - 0.5, rand() - 0.5, rand() - 0.5], (t - 0.3) * 0.5))
      }
      cands.push(p)
    }
  })
  for (let i = cands.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[cands[i], cands[j]] = [cands[j], cands[i]]
  }

  const cell = minD
  const grid = new Map<string, number[]>()
  const key = (x: number, y: number, z: number) => `${x},${y},${z}`
  const kept: V3[] = []
  const near = (p: V3, r: number, list: V3[], g: Map<string, number[]>, c: number) => {
    const out: number[] = []
    const gx = Math.floor(p[0] / c)
    const gy = Math.floor(p[1] / c)
    const gz = Math.floor(p[2] / c)
    const s = Math.ceil(r / c)
    for (let x = gx - s; x <= gx + s; x++)
      for (let y = gy - s; y <= gy + s; y++)
        for (let z = gz - s; z <= gz + s; z++) {
          const b = g.get(key(x, y, z))
          if (b) for (const i of b) if (len(sub(list[i], p)) < r) out.push(i)
        }
    return out
  }
  // points spread further apart down the forearm, so it thins out into the network
  const spacing = (p: V3) => 1 + clamp01((-p[1] - 0.6) / 1.1) * 1.7
  const reach = minD * 2.7
  for (const p of cands) {
    const sp = spacing(p)
    if (near(p, minD * sp, kept, grid, cell).length) continue
    const k = key(Math.floor(p[0] / cell), Math.floor(p[1] / cell), Math.floor(p[2] / cell))
    const b = grid.get(k)
    if (b) b.push(kept.length)
    else grid.set(k, [kept.length])
    kept.push(p)
  }
  const meshCount = kept.length

  // A few loose points drifting off the hand, like dust from the build.
  const looseN = coarse ? 16 : 28
  for (let i = 0; i < looseN; i++) {
    const a = rand() * Math.PI * 2
    const r = 0.75 + rand() * 0.75
    kept.push([Math.cos(a) * r * 0.9, 0.2 + Math.sin(a) * r * 1.15, (rand() - 0.5) * 0.8])
  }

  const n = kept.length
  const pts = new Float32Array(n * 3)
  const scatter = new Float32Array(n * 3)
  const size = new Float32Array(n)
  const delay = new Float32Array(n)
  const lit = new Uint8Array(n)
  const free = new Uint8Array(n)
  let ymin = Infinity
  let ymax = -Infinity
  kept.forEach((p) => {
    ymin = Math.min(ymin, p[1])
    ymax = Math.max(ymax, p[1])
  })
  kept.forEach((p, i) => {
    pts.set(p, i * 3)
    const a = rand() * Math.PI * 2
    const z = rand() * 2 - 1
    const r = 1.3 + Math.pow(rand(), 0.6) * 1.6
    const s = Math.sqrt(1 - z * z)
    scatter.set([Math.cos(a) * s * r * 1.15, 0.1 + z * r * 0.95, Math.sin(a) * s * r * 0.7], i * 3)
    const k = rand()
    size[i] = k < 0.06 ? 2.5 + rand() * 0.8 : k < 0.32 ? 1.6 + rand() * 0.6 : 0.9 + rand() * 0.5
    delay[i] = (p[1] - ymin) / (ymax - ymin)
    lit[i] = rand() < 0.03 ? 1 : 0
    free[i] = i >= meshCount ? 1 : 0
  })

  // Join each point to its nearest neighbours: this gives the triangulated look.
  const edgeSet = new Set<number>()
  const edgeList: number[] = []
  const deg = new Uint8Array(n)
  const adj: number[][] = Array.from({ length: n }, () => [])
  const maxD = minD * 1.9
  for (let i = 0; i < meshCount; i++) {
    const ns = near(kept[i], Math.min(reach * 1.9, maxD * spacing(kept[i])), kept, grid, cell)
      .filter((j) => j !== i)
      .sort((a, b) => len(sub(kept[a], kept[i])) - len(sub(kept[b], kept[i])))
      .slice(0, 4)
    for (const j of ns) {
      const a = Math.min(i, j)
      const b = Math.max(i, j)
      const id = a * 65536 + b
      if (edgeSet.has(id) || deg[a] > 6 || deg[b] > 6) continue
      edgeSet.add(id)
      edgeList.push(a, b)
      deg[a]++
      deg[b]++
      adj[a].push(b)
      adj[b].push(a)
    }
  }
  const edges = new Uint16Array(edgeList)
  const edgeDelay = new Float32Array(edges.length / 2)
  for (let e = 0; e < edgeDelay.length; e++) edgeDelay[e] = Math.min(delay[edges[e * 2]], delay[edges[e * 2 + 1]])
  // draw each edge from its lower end so lines grow up the hand
  for (let e = 0; e < edgeDelay.length; e++) {
    const a = edges[e * 2]
    const b = edges[e * 2 + 1]
    if (kept[a][1] > kept[b][1]) {
      edges[e * 2] = b
      edges[e * 2 + 1] = a
    }
  }

  // Paths from the wrist to each fingertip, for the data that runs when it's live.
  const wristTarget: V3 = [0.06, -0.62, 0.17]
  let root = 0
  let best = Infinity
  for (let i = 0; i < meshCount; i++) {
    const d = len(sub(kept[i], wristTarget))
    if (d < best && adj[i].length) {
      best = d
      root = i
    }
  }
  const prev = new Int32Array(n).fill(-1)
  const seen = new Uint8Array(n)
  const queue = [root]
  seen[root] = 1
  while (queue.length) {
    const c = queue.shift()!
    for (const j of adj[c]) if (!seen[j]) {
      seen[j] = 1
      prev[j] = c
      queue.push(j)
    }
  }
  const paths: number[][] = []
  for (const t of tips) {
    let tip = -1
    let bd = Infinity
    for (let i = 0; i < meshCount; i++) {
      const d = len(sub(kept[i], add(t, [0, 0, 0.06])))
      if (d < bd && seen[i]) {
        bd = d
        tip = i
      }
    }
    if (tip < 0) continue
    const path: number[] = []
    for (let c = tip; c !== -1; c = prev[c]) path.push(c)
    paths.push(path.reverse())
  }

  return { pts, scatter, size, delay, lit, free, edges, edgeDelay, paths, n }
}

// ---------- the larger, out-of-focus nodes around the hand ----------

interface Bokeh {
  p: V3
  r: number
}
const BOKEH: Bokeh[] = [
  { p: [-1.65, 1.45, 2.0], r: 0.2 },
  { p: [-1.2, 2.0, 0.3], r: 0.07 },
  { p: [-1.55, 0.3, 0.6], r: 0.08 },
  { p: [-1.75, -0.9, 2.5], r: 0.24 },
  { p: [-1.1, -1.5, 0.0], r: 0.05 },
  { p: [-0.6, 2.4, -1.6], r: 0.06 },
  { p: [1.15, 1.75, -1.3], r: 0.06 },
  { p: [1.5, 0.75, 0.1], r: 0.055 },
  { p: [0.95, -1.1, 0.25], r: 0.06 },
  { p: [1.45, -1.55, 1.6], r: 0.16 },
  { p: [0.65, -2.0, 0.7], r: 0.09 },
  { p: [1.85, -0.25, 2.4], r: 0.22 },
  { p: [0.1, -2.3, -0.5], r: 0.05 },
  { p: [1.7, 2.1, 1.6], r: 0.1 },
]
const BOKEH_LINKS: [number, number][] = [
  [0, 1], [0, 2], [2, 3], [2, 4], [1, 5], [3, 4],
  [6, 7], [7, 8], [8, 9], [9, 10], [10, 12], [9, 11], [7, 11], [6, 13], [11, 13], [8, 10],
]
// lines from the broken-up forearm into the wider network
const ARM_LINK_TARGETS: [number, V3][] = [
  [8, [0.32, -1.3, 0.1]],
  [10, [0.24, -1.7, 0.05]],
  [4, [-0.2, -1.2, 0.1]],
  [12, [0.15, -1.9, -0.1]],
]

/** Soft round sprite with a light spot, defocused by blur (0 = sharp). */
function bokehSprite(blur: number) {
  const R = 64
  const pad = Math.ceil(R * blur * 1.1) + 2
  const S = (R + pad) * 2
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')!
  const m = S / 2
  const shade = g.createRadialGradient(m - R * 0.35, m - R * 0.4, R * 0.05, m, m, R)
  shade.addColorStop(0, '#59627c')
  shade.addColorStop(0.55, '#1c2540')
  shade.addColorStop(1, '#0b1530')
  g.fillStyle = shade
  g.beginPath()
  g.arc(m, m, R, 0, Math.PI * 2)
  g.fill()
  if (blur > 0.02) {
    // fake depth of field: spread the edge into a soft falloff
    const soft = document.createElement('canvas')
    soft.width = soft.height = S
    const sg = soft.getContext('2d')!
    const inner = R * Math.max(0, 1 - blur)
    const outer = R * (1 + blur)
    const mask = sg.createRadialGradient(m, m, inner, m, m, outer)
    mask.addColorStop(0, 'rgba(0,0,0,1)')
    mask.addColorStop(0.5, 'rgba(0,0,0,0.5)')
    mask.addColorStop(1, 'rgba(0,0,0,0)')
    sg.fillStyle = '#1a2340'
    sg.beginPath()
    sg.arc(m, m, outer, 0, Math.PI * 2)
    sg.fill()
    sg.drawImage(c, 0, 0)
    sg.globalCompositeOperation = 'destination-in'
    sg.fillStyle = mask
    sg.fillRect(0, 0, S, S)
    return { img: soft, R, S }
  }
  return { img: c, R, S }
}

// ---------- the scene ----------

export function createHandScene(canvas: HTMLCanvasElement, opts: Options): HandScene {
  const ctx = canvas.getContext('2d')!
  const geo = buildHand(opts.coarse)
  const { n } = geo
  const sprites = [0, 0.15, 0.3, 0.45, 0.6, 0.8].map(bokehSprite)

  // screen-space buffers
  const sx = new Float32Array(n)
  const sy = new Float32Array(n)
  const sz = new Float32Array(n)
  const sk = new Float32Array(n)
  const ox = new Float32Array(n) // smoothed cursor push
  const oy = new Float32Array(n)

  let W = 0
  let H = 0
  let dpr = 1
  const state = {
    stage: (opts.reducedMotion ? 3 : 0) as Stage,
    asm: opts.reducedMotion ? 1 : 0,
    wire: opts.reducedMotion ? 1 : 0,
    live: opts.reducedMotion ? 1 : 0,
    yaw: -0.18,
    pitch: 0.04,
    tYaw: -0.18,
    tPitch: 0.04,
    px: -9999,
    py: -9999,
    hover: 0,
    pointerIn: false,
    t: 0,
    packetT: -1,
    packetPath: 0,
    nextPacket: 1.2,
  }
  let raf = 0
  let last = 0
  let active = false
  let destroyed = false

  const resize = () => {
    const r = canvas.getBoundingClientRect()
    dpr = Math.min(window.devicePixelRatio || 1, opts.coarse ? 1.5 : 2)
    W = r.width
    H = r.height
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
    draw()
  }

  const onMove = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect()
    state.px = e.clientX - r.left
    state.py = e.clientY - r.top
    state.pointerIn = true
    state.tYaw = -0.18 + ((state.px / W) * 2 - 1) * 0.55
    state.tPitch = 0.04 + ((state.py / H) * 2 - 1) * 0.3
    kick()
  }
  const onLeave = () => {
    state.pointerIn = false
    state.tYaw = -0.18
    state.tPitch = 0.04
    kick()
  }
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerdown', onMove)
  canvas.addEventListener('pointerleave', onLeave)
  canvas.addEventListener('pointercancel', onLeave)
  const ro = new ResizeObserver(resize)
  ro.observe(canvas)

  function kick() {
    if (!raf && active && !destroyed) {
      last = performance.now()
      raf = requestAnimationFrame(frame)
    }
  }

  function approach(v: number, target: number, dt: number, seconds: number) {
    if (opts.reducedMotion) return target
    const step = dt / seconds
    return v < target ? Math.min(target, v + step) : Math.max(target, v - step)
  }

  function frame(now: number) {
    raf = 0
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    state.t += dt
    const s = state.stage
    state.asm = approach(state.asm, s >= 1 ? 1 : 0, dt, 1.5)
    state.wire = approach(state.wire, s >= 2 ? 1 : 0, dt, 1.7)
    state.live = approach(state.live, s >= 3 ? 1 : 0, dt, 0.8)
    state.hover = approach(state.hover, state.pointerIn ? 1 : 0, dt, 0.35)

    const k = opts.reducedMotion ? 1 : 1 - Math.exp(-dt * 4)
    let tYaw = state.tYaw
    if (!state.pointerIn && !opts.reducedMotion) tYaw += Math.sin(state.t * 0.22) * 0.1
    state.yaw += (tYaw - state.yaw) * k
    state.pitch += (state.tPitch - state.pitch) * k

    // data running along a finger once it's live
    if (state.live > 0.9 && !opts.reducedMotion && geo.paths.length) {
      if (state.packetT < 0) {
        state.nextPacket -= dt
        if (state.nextPacket <= 0) {
          state.packetT = 0
          state.packetPath = (state.packetPath + 1 + Math.floor(Math.random() * (geo.paths.length - 1))) % geo.paths.length
        }
      } else {
        state.packetT += dt / 1.3
        if (state.packetT > 1.25) {
          state.packetT = -1
          state.nextPacket = 2.2 + Math.random() * 1.5
        }
      }
    } else state.packetT = -1

    draw()

    // keep a slow sway going while on screen; with reduced motion, draw only on demand
    if (active && !opts.reducedMotion) raf = requestAnimationFrame(frame)
  }

  function project() {
    const cy = Math.cos(state.yaw)
    const syw = Math.sin(state.yaw)
    const cp = Math.cos(state.pitch)
    const sp = Math.sin(state.pitch)
    const scale = Math.min(H / 4.0, W / 3.4)
    const D = 6
    const cx = W / 2
    const cyy = H / 2
    const yOff = -0.12
    const tilt = 0.24 // whole hand leans like it is reaching up and left
    const ct = Math.cos(tilt)
    const st = Math.sin(tilt)
    const { pts, scatter, delay } = geo
    const R = 95
    const hov = state.hover
    for (let i = 0; i < n; i++) {
      const local = opts.reducedMotion ? state.asm : ease(clamp01(state.asm * 1.7 - delay[i] * 0.7))
      let x = scatter[i * 3] + (pts[i * 3] - scatter[i * 3]) * local
      let y = scatter[i * 3 + 1] + (pts[i * 3 + 1] - scatter[i * 3 + 1]) * local
      const z = scatter[i * 3 + 2] + (pts[i * 3 + 2] - scatter[i * 3 + 2]) * local
      // tilt in-plane
      const tx = x * ct - y * st
      const ty = x * st + y * ct
      x = tx
      y = ty - yOff
      // yaw then pitch
      const x1 = x * cy + z * syw
      const z1 = -x * syw + z * cy
      const y1 = y * cp - z1 * sp
      const z2 = y * sp + z1 * cp
      const kk = D / (D - z2)
      let px = cx + x1 * scale * kk
      let py = cyy - y1 * scale * kk
      // the cursor gently pushes points aside
      let tx2 = 0
      let ty2 = 0
      if (hov > 0) {
        const dx = px - state.px
        const dy = py - state.py
        const d = Math.hypot(dx, dy)
        if (d < R && d > 0.01) {
          const f = (1 - d / R) ** 2 * 22 * hov
          tx2 = (dx / d) * f
          ty2 = (dy / d) * f
        }
      }
      const kf = opts.reducedMotion ? 1 : 0.2
      ox[i] += (tx2 - ox[i]) * kf
      oy[i] += (ty2 - oy[i]) * kf
      px += ox[i]
      py += oy[i]
      sx[i] = px
      sy[i] = py
      sz[i] = z2
      sk[i] = kk
    }
    return { scale, D, cx, cyy, cy, syw, cp, sp, ct, st, yOff }
  }

  function toScreen(p: V3, v: ReturnType<typeof project>) {
    let x = p[0] * v.ct - p[1] * v.st
    let y = p[0] * v.st + p[1] * v.ct - v.yOff
    const z = p[2]
    const x1 = x * v.cy + z * v.syw
    const z1 = -x * v.syw + z * v.cy
    const y1 = y * v.cp - z1 * v.sp
    const z2 = y * v.sp + z1 * v.cp
    const kk = v.D / (v.D - z2)
    x = v.cx + x1 * v.scale * kk
    y = v.cyy - y1 * v.scale * kk
    return { x, y, z: z2, k: kk }
  }

  function drawBokeh(list: { x: number; y: number; z: number; k: number; r: number }[], v: ReturnType<typeof project>) {
    for (const b of list) {
      const blur = Math.min(0.8, Math.abs(b.z) * 0.36)
      const si = Math.min(sprites.length - 1, Math.round(blur / 0.15))
      const sp = sprites[si]
      const rad = b.r * v.scale * b.k
      const s = (rad / sp.R) * sp.S
      ctx.globalAlpha = Math.max(0.35, 1 - blur * 0.55)
      ctx.drawImage(sp.img, b.x - s / 2, b.y - s / 2, s, s)
    }
    ctx.globalAlpha = 1
  }

  function draw() {
    if (!W || !H) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)
    const v = project()
    const { edges, edgeDelay, size, lit, free, delay } = geo
    const wire = state.wire
    const live = state.live
    const hov = state.hover
    const R = 95

    // wider network: lines first, then far nodes
    const bk = BOKEH.map((b) => ({ ...toScreen(b.p, v), r: b.r }))
    const netAlpha = 0.55 + 0.45 * state.asm
    ctx.lineCap = 'round'
    for (const [a, b] of BOKEH_LINKS) {
      const A = bk[a]
      const B = bk[b]
      const blur = Math.min(0.8, (Math.abs(A.z) + Math.abs(B.z)) * 0.16)
      ctx.strokeStyle = rgba(INK, (0.36 - blur * 0.25) * netAlpha)
      ctx.lineWidth = 1 + blur * 2.4
      ctx.beginPath()
      ctx.moveTo(A.x, A.y)
      ctx.lineTo(B.x, B.y)
      ctx.stroke()
    }
    for (const [bi, p] of ARM_LINK_TARGETS) {
      const A = bk[bi]
      const B = toScreen(p, v)
      const blur = Math.min(0.8, Math.abs(A.z) * 0.16)
      ctx.strokeStyle = rgba(INK, (0.32 - blur * 0.2) * wire)
      ctx.lineWidth = 1 + blur * 2
      ctx.beginPath()
      ctx.moveTo(A.x, A.y)
      ctx.lineTo(B.x, B.y)
      ctx.stroke()
    }
    const sorted = bk.slice().sort((a, b) => a.z - b.z)
    drawBokeh(
      sorted.filter((b) => b.z < 0.6),
      v,
    )

    // hand lines, in depth bands, with the ones near the cursor in cobalt
    if (wire > 0) {
      const bands = [new Path2D(), new Path2D(), new Path2D()]
      const hot = new Path2D()
      for (let e = 0; e < edgeDelay.length; e++) {
        const p = opts.reducedMotion ? wire : clamp01((wire * 1.6 - edgeDelay[e] * 0.6) / 0.6)
        if (p <= 0) continue
        const a = edges[e * 2]
        const b = edges[e * 2 + 1]
        const x2 = sx[a] + (sx[b] - sx[a]) * p
        const y2 = sy[a] + (sy[b] - sy[a]) * p
        let path: Path2D
        if (hov > 0.05 && (Math.hypot(sx[a] - state.px, sy[a] - state.py) < R * 0.8 || Math.hypot(x2 - state.px, y2 - state.py) < R * 0.8))
          path = hot
        else {
          const z = (sz[a] + sz[b]) / 2
          path = bands[z < -0.12 ? 0 : z < 0.12 ? 1 : 2]
        }
        path.moveTo(sx[a], sy[a])
        path.lineTo(x2, y2)
      }
      ctx.lineWidth = 0.7
      ;[0.22, 0.36, 0.5].forEach((al, i) => {
        ctx.strokeStyle = rgba(INK, al)
        ctx.stroke(bands[i])
      })
      ctx.strokeStyle = rgba(COBALT, 0.75 * hov)
      ctx.lineWidth = 0.9
      ctx.stroke(hot)
    }

    // hand points
    const solid = 0.55 + 0.45 * wire
    const dots = [new Path2D(), new Path2D(), new Path2D()]
    const blue = new Path2D()
    for (let i = 0; i < n; i++) {
      const local = clamp01(state.asm * 1.7 - delay[i] * 0.7)
      let r = size[i] * Math.min(1.4, sk[i]) * (0.5 + 0.5 * Math.max(local, 0.35))
      if (!free[i]) r *= solid
      const near = hov > 0 && Math.hypot(sx[i] - state.px, sy[i] - state.py) < R * 0.8
      const z = sz[i]
      const path = near || (lit[i] && live > 0.5) ? blue : dots[z < -0.12 ? 0 : z < 0.12 ? 1 : 2]
      path.moveTo(sx[i] + r, sy[i])
      path.arc(sx[i], sy[i], r, 0, Math.PI * 2)
    }
    ;[0.45, 0.68, 0.92].forEach((al, i) => {
      ctx.fillStyle = rgba(INK, al * (0.6 + 0.4 * state.asm))
      ctx.fill(dots[i])
    })
    ctx.fillStyle = rgba(COBALT, 0.95)
    ctx.fill(blue)

    // the cursor joins the network: link it to the nearest few points
    if (hov > 0.02 && wire > 0.5) {
      const best: [number, number][] = []
      for (let i = 0; i < n; i++) {
        if (free[i]) continue
        const d = Math.hypot(sx[i] - state.px, sy[i] - state.py)
        if (d > 150) continue
        best.push([d, i])
      }
      best.sort((a, b) => a[0] - b[0])
      ctx.strokeStyle = rgba(COBALT, 0.5 * hov)
      ctx.lineWidth = 0.8
      ctx.beginPath()
      for (const [, i] of best.slice(0, 3)) {
        ctx.moveTo(state.px, state.py)
        ctx.lineTo(sx[i], sy[i])
      }
      ctx.stroke()
      if (best.length) {
        ctx.fillStyle = rgba(COBALT, hov)
        ctx.beginPath()
        ctx.arc(state.px, state.py, 3, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // data running from the wrist to a fingertip
    if (state.packetT >= 0) {
      const path = geo.paths[state.packetPath]
      const pos = Math.min(1, state.packetT) * (path.length - 1)
      const head = Math.floor(pos)
      const fade = state.packetT > 1 ? 1 - (state.packetT - 1) / 0.25 : 1
      ctx.lineWidth = 1.4
      for (let j = Math.max(0, head - 5); j < head && j + 1 < path.length; j++) {
        const a = path[j]
        const b = path[j + 1]
        ctx.strokeStyle = rgba(COBALT, (1 - (head - j) / 6) * 0.9 * fade)
        ctx.beginPath()
        ctx.moveTo(sx[a], sy[a])
        ctx.lineTo(sx[b], sy[b])
        ctx.stroke()
      }
      const a = path[head]
      const b = path[Math.min(path.length - 1, head + 1)]
      const f = pos - head
      ctx.fillStyle = rgba(COBALT, fade)
      ctx.beginPath()
      ctx.arc(sx[a] + (sx[b] - sx[a]) * f, sy[a] + (sy[b] - sy[a]) * f, 2.6, 0, Math.PI * 2)
      ctx.fill()
    }

    // near nodes sit in front of the hand, out of focus
    drawBokeh(
      sorted.filter((b) => b.z >= 0.6),
      v,
    )
  }

  return {
    setStage(stage) {
      state.stage = stage
      if (opts.reducedMotion) {
        state.asm = stage >= 1 ? 1 : 0
        state.wire = stage >= 2 ? 1 : 0
        state.live = stage >= 3 ? 1 : 0
        draw()
      }
      kick()
    },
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
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerdown', onMove)
      canvas.removeEventListener('pointerleave', onLeave)
      canvas.removeEventListener('pointercancel', onLeave)
    },
  }
}
