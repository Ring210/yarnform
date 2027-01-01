// Position-based dynamics (Verlet integration + Gauss-Seidel constraint projection).
import { partSurface } from '../crochet/surface.js'

export const YARN = 0      // along the working strand
export const VERTICAL = 1  // stitch height, to the parent loop(s)
export const SHEAR = 2     // diagonal, stops rounds rotating past each other
export const BEND = 3      // two-hop springs, give the fabric body
export const SEW = 4       // a part's open edge stitched onto the first part

export const WEIGHTS = ['Lace', 'Super Fine', 'Fine', 'Light (DK)', 'Medium (Worsted)', 'Bulky', 'Super Bulky']
export const RADII = [0.1, 0.13, 0.16, 0.19, 0.23, 0.28, 0.33]

const STIFFNESS = [0.9, 0.75, 0.22, 0.12, 0.6]
// how much a fully stuffed stitch is stretched by the polyfill inside
const FILL_STRETCH = 0.09
const DT = 1 / 240
const MAX_STEP = 0.12 // largest distance a node may travel in one sub-step

export class YarnSolver {
  constructor(topo, layout) {
    this.topo = topo
    this.n = topo.nodes.length
    this.rest0 = layout.positions
    this.pos = Float64Array.from(layout.positions)
    this.prev = Float64Array.from(layout.positions)
    this.pressureDir = new Float64Array(this.n * 3)
    this.strain = new Float32Array(this.n)
    this.active = this.n
    this.params = { tension: 0.5, weight: 4, gravity: 0.3, stuffing: 0 }
    this.surfaces = topo.parts.map((part) => partSurface(topo, part))
    this.buildConstraints()
    // 1 for links inside a stuffed piece
    this.grow = new Uint8Array(this.m)
    for (let c = 0; c < this.m; c++) {
      const a = topo.parts[topo.nodes[this.ca[c]].part]
      if (this.ck[c] !== SEW && a.stuffed && topo.nodes[this.ca[c]].part === topo.nodes[this.cb[c]].part) this.grow[c] = 1
    }
    const size = 1 << Math.max(8, Math.ceil(Math.log2(this.n * 4 + 1)))
    this.head = new Int32Array(size)
    this.next = new Int32Array(this.n)
    this.parity = 0
    this.motion = 1
    this.quiet = 0
    this.relax = 0
    this.age = 0
  }

  buildConstraints() {
    const { nodes, rounds } = this.topo
    const P = this.rest0
    const dist = (a, b) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2])
    const list = []
    const seen = new Set()
    const add = (a, b, rest, kind) => {
      if (a === b || a === undefined || b === undefined) return
      const key = a < b ? a * 100000 + b : b * 100000 + a
      if (seen.has(key)) return
      seen.add(key)
      list.push({ a, b, rest: Math.max(rest, 0.2), kind })
    }
    const pair = (a, b) => (nodes[a].width + nodes[b].width) / 2

    // Ring radius for stitches worked into the magic ring.
    const ringRadius = new Map()
    for (const node of nodes) {
      for (const p of node.parents) {
        if (nodes[p].type === 'mr' && !ringRadius.has(p)) {
          const circ = nodes[p].children.length
          ringRadius.set(p, Math.max(circ / (2 * Math.PI), 0.55))
        }
      }
    }

    // 1. vertical: stitch height to every parent
    for (const node of nodes) {
      for (const p of node.parents) {
        let rest
        if (nodes[p].type === 'mr') {
          const first = rounds[node.round].stitches
          const circ = first.reduce((s, i) => s + nodes[i].width, 0)
          rest = Math.max(circ / (2 * Math.PI), 0.55)
        } else if (node.parents.length > 1) rest = Math.hypot(node.height, 0.5)
        else if (nodes[p].children.length > 1) rest = Math.hypot(node.height, 0.42)
        else rest = node.height
        add(node.id, p, rest, VERTICAL)
      }
    }

    // 2. working yarn
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1]
      const b = nodes[i]
      if (a.type === 'mr' || a.part !== b.part) continue
      let rest = pair(i - 1, i)
      if (a.round !== b.round) {
        // stepping up a round (spiral) or turning a row
        rest = rounds[b.round].closed ? Math.hypot(rest, b.height) * 0.95 : Math.max(b.height, 0.6)
        if (b.parents.length === 0) rest = Math.max(dist(i - 1, i), 0.6)
      }
      add(i - 1, i, rest, YARN)
    }

    for (const round of rounds) {
      const ids = round.stitches
      const n = ids.length
      if (round.closed) add(ids[n - 1], ids[0], pair(ids[n - 1], ids[0]), YARN)

      // 4a. bending within the round
      const hops = round.closed ? (n >= 5 ? n : 0) : Math.max(n - 2, 0)
      for (let k = 0; k < hops; k++) {
        const a = ids[k]
        const m = ids[(k + 1) % n]
        const b = ids[(k + 2) % n]
        const straight = (nodes[a].width + nodes[b].width) / 2 + nodes[m].width
        add(a, b, Math.min(Math.max(dist(a, b), straight * 0.6), straight), BEND)
      }
    }

    for (const node of nodes) {
      for (const p of node.parents) {
        const parent = nodes[p]
        if (parent.type === 'mr') continue
        // 3. shear: child to the parent's neighbours
        const row = rounds[parent.round]
        const k = row.stitches.indexOf(p)
        const n = row.stitches.length
        for (const d of [-1, 1]) {
          let j = k + d
          if (row.closed) j = (j + n) % n
          if (j < 0 || j >= n) continue
          const q = row.stitches[j]
          const ideal = Math.hypot(node.height, pair(p, q))
          add(node.id, q, Math.min(Math.max(dist(node.id, q), ideal * 0.8), ideal * 1.15), SHEAR)
        }
        // 4b. bending across rounds: child to grandparent
        const g = parent.parents[0]
        if (g !== undefined) {
          const flat = nodes[g].type === 'mr'
            ? (ringRadius.get(g) || 1) + node.height
            : node.height + parent.height
          add(node.id, g, Math.min(Math.max(dist(node.id, g), flat * 0.75), flat), BEND)
        }
      }
    }

    // 5. sewing: the open edge of each part to the nearest stitches of the first
    const { parts } = this.topo
    for (const part of parts.slice(1)) {
      if (!part.attach) continue
      if (part.attach.mode !== 'attach') {
        // clothes are tacked to whatever is underneath them, all over
        const first = rounds[part.firstRound]
        const last = rounds[part.firstRound + part.roundCount - 1]
        const edge = new Set([...first.stitches, ...last.stitches])
        for (let i = part.start; i < part.end; i++) {
          let j = 0
          for (let k = 1; k < part.start; k++) if (dist(i, k) < dist(i, j)) j = k
          add(i, j, Math.max(dist(i, j), 0.9), edge.has(i) && dist(i, j) < 2 ? SEW : BEND)
        }
        continue
      }
      const mine = rounds.slice(part.firstRound, part.firstRound + part.roundCount)
      const nearest = (i) => {
        let best = 0
        for (let j = 1; j < parts[0].end; j++) if (dist(i, j) < dist(i, best)) best = j
        return best
      }
      for (const i of mine[mine.length - 1].stitches) {
        const j = nearest(i)
        add(i, j, Math.min(Math.max(dist(i, j), 0.35), 0.8), SEW)
      }
      // a soft brace one round up holds the angle it was sewn at
      for (const i of mine[mine.length - 2]?.stitches || []) {
        const j = nearest(i)
        add(i, j, dist(i, j), BEND)
      }
    }

    // Sorted by newest node, so "the first k stitches" is simply a prefix.
    list.sort((x, y) => Math.max(x.a, x.b) - Math.max(y.a, y.b))
    const m = list.length
    this.m = m
    this.ca = new Int32Array(m)
    this.cb = new Int32Array(m)
    this.cr = new Float64Array(m)
    this.ck = new Uint8Array(m)
    this.upTo = new Int32Array(this.n + 1)
    this.linked = seen
    for (let c = 0; c < m; c++) {
      this.ca[c] = list[c].a
      this.cb[c] = list[c].b
      this.cr[c] = list[c].rest
      this.ck[c] = list[c].kind
      this.upTo[Math.max(list[c].a, list[c].b) + 1] = c + 1
    }
    for (let i = 1; i <= this.n; i++) this.upTo[i] = Math.max(this.upTo[i], this.upTo[i - 1])
  }

  get restScale() {
    return 1.15 - 0.3 * this.params.tension
  }

  get radius() {
    return RADII[this.params.weight]
  }

  setParams(p) {
    Object.assign(this.params, p)
    this.wake()
  }

  wake() {
    this.quiet = 0
    this.motion = 1
    this.age = 0
  }

  get asleep() {
    return this.quiet > 40 && this.relax === 0
  }

  // Scrubbing: newly added stitches appear next to where their parent is now.
  setActive(k) {
    const next = Math.max(0, Math.min(this.n, k))
    const P = this.pos
    const R = this.rest0
    for (let i = this.active; i < next; i++) {
      const node = this.topo.nodes[i]
      const p = node.parents[0]
      const start = this.topo.parts[node.part].start
      const anchor = p !== undefined && p < i ? p : i > start ? i - 1 : -1
      for (let c = 0; c < 3; c++) {
        const v = anchor >= 0 ? P[anchor * 3 + c] + (R[i * 3 + c] - R[anchor * 3 + c]) : R[i * 3 + c]
        P[i * 3 + c] = this.prev[i * 3 + c] = c === 1 ? Math.max(v, this.radius) : v
      }
    }
    this.active = next
    this.wake()
  }

  reset() {
    this.pos.set(this.rest0)
    this.prev.set(this.rest0)
    this.wake()
  }

  settle() {
    this.relax = 90
    this.wake()
  }

  // Advance one rendered frame. Returns true if anything moved.
  step() {
    if (this.asleep || this.active === 0) return false
    const relaxing = this.relax > 0
    const substeps = relaxing ? 10 : 4
    // Over-constrained fabric (hyperbolic ruffles) can jitter forever, so damping
    // tightens a few seconds after the last disturbance.
    const damping = relaxing ? 0.9 : 0.965 - 0.12 * Math.min(1, Math.max(0, this.age++ - 240) / 240)
    let motion = 0
    for (let s = 0; s < substeps; s++) motion = this.substep(damping)
    this.motion = motion
    if (relaxing && --this.relax === 0) this.prev.set(this.pos)
    this.quiet = motion < 0.0006 ? this.quiet + 1 : 0
    return true
  }

  substep(damping) {
    const { pos, prev, active } = this
    const { gravity, stuffing, weight, tension } = this.params
    const radius = this.radius
    const g = gravity * 36 * (0.8 + weight * 0.06) * DT * DT

    if (stuffing > 0) this.computePressure()
    const push = stuffing * 900 * DT * DT
    const dir = this.pressureDir

    for (let i = 0; i < active; i++) {
      const j = i * 3
      let vx = (pos[j] - prev[j]) * damping
      let vy = (pos[j + 1] - prev[j + 1]) * damping
      let vz = (pos[j + 2] - prev[j + 2]) * damping
      const speed = Math.hypot(vx, vy, vz)
      if (speed > MAX_STEP) {
        const f = MAX_STEP / speed
        vx *= f; vy *= f; vz *= f
      }
      prev[j] = pos[j]
      prev[j + 1] = pos[j + 1]
      prev[j + 2] = pos[j + 2]
      pos[j] += vx
      pos[j + 1] += vy - g
      pos[j + 2] += vz
      if (stuffing > 0) {
        pos[j] += dir[j] * push
        pos[j + 1] += dir[j + 1] * push
        pos[j + 2] += dir[j + 2] * push
      }
    }

    for (let it = 0; it < 4; it++) this.project(tension, weight)
    this.collide(Math.max(0.62, radius * 2.7))

    let motion = 0
    for (let i = 0; i < active; i++) {
      const j = i * 3
      // floor, with friction
      if (pos[j + 1] < radius) {
        pos[j + 1] = radius
        prev[j] += (pos[j] - prev[j]) * 0.5
        prev[j + 2] += (pos[j + 2] - prev[j + 2]) * 0.5
        prev[j + 1] = radius
      }
      let dx = pos[j] - prev[j]
      let dy = pos[j + 1] - prev[j + 1]
      let dz = pos[j + 2] - prev[j + 2]
      let d = Math.hypot(dx, dy, dz)
      if (!Number.isFinite(d)) {
        // last-resort guard: put the node back where it started
        for (let c = 0; c < 3; c++) pos[j + c] = prev[j + c] = this.rest0[j + c]
        continue
      }
      if (d > MAX_STEP) {
        const f = MAX_STEP / d
        pos[j] = prev[j] + dx * f
        pos[j + 1] = prev[j + 1] + dy * f
        pos[j + 2] = prev[j + 2] + dz * f
        d = MAX_STEP
      }
      if (d > motion) motion = d
    }
    // While scrubbing, a part that isn't finished yet is held where it will be sewn.
    for (const part of this.topo.parts.slice(1)) {
      if (active <= part.start || active >= part.end) continue
      for (let j = part.start * 3; j < active * 3; j++) pos[j] = prev[j] = this.rest0[j]
    }
    return motion
  }

  // Polyfill presses on the inside of the fabric, at right angles to it, in proportion
  // to the area each stitch covers. Each piece is filled separately.
  computePressure() {
    const { pos, active, pressureDir: dir } = this
    this.topo.parts.forEach((part, index) => {
      const from = part.start
      const to = Math.min(part.end, active)
      const count = to - from
      if (count <= 0) return
      dir.fill(0, from * 3, to * 3)
      if (!part.stuffed) return
      let cx = 0
      let cy = 0
      let cz = 0
      for (let i = from; i < to; i++) { cx += pos[i * 3]; cy += pos[i * 3 + 1]; cz += pos[i * 3 + 2] }
      cx /= count; cy /= count; cz /= count

      const tri = this.surfaces[index]
      let volume = 0
      for (let t = 0; t < tri.length; t += 3) {
        const a = tri[t] * 3
        const b = tri[t + 1] * 3
        const c = tri[t + 2] * 3
        if (tri[t] >= active || tri[t + 1] >= active || tri[t + 2] >= active) continue
        const ux = pos[b] - pos[a]
        const uy = pos[b + 1] - pos[a + 1]
        const uz = pos[b + 2] - pos[a + 2]
        const vx = pos[c] - pos[a]
        const vy = pos[c + 1] - pos[a + 1]
        const vz = pos[c + 2] - pos[a + 2]
        const nx = (uy * vz - uz * vy) / 6
        const ny = (uz * vx - ux * vz) / 6
        const nz = (ux * vy - uy * vx) / 6
        volume += (pos[a] - cx) * nx + (pos[a + 1] - cy) * ny + (pos[a + 2] - cz) * nz
        for (const j of [a, b, c]) { dir[j] += nx; dir[j + 1] += ny; dir[j + 2] += nz }
      }
      const sign = volume < 0 ? -1 : 1
      let mx = 0
      let my = 0
      let mz = 0
      for (let i = from; i < to; i++) {
        const j = i * 3
        const length = Math.hypot(dir[j], dir[j + 1], dir[j + 2])
        const k = sign * (length > 1.4 ? 1.4 / length : 1)
        mx += (dir[j] *= k)
        my += (dir[j + 1] *= k)
        mz += (dir[j + 2] *= k)
      }
      // Zero the net force so stuffing can't make the piece drift.
      mx /= count; my /= count; mz /= count
      for (let i = from; i < to; i++) { dir[i * 3] -= mx; dir[i * 3 + 1] -= my; dir[i * 3 + 2] -= mz }
    })
  }

  // Average stretch of the stitches in each stuffed piece.
  fill() {
    const strain = this.computeStrain()
    return this.topo.parts.filter((p) => p.stuffed).map((p) => {
      let sum = 0
      const to = Math.min(p.end, this.active)
      for (let i = p.start; i < to; i++) sum += strain[i]
      return { name: p.name, stretch: to > p.start ? sum / (to - p.start) : 0 }
    })
  }

  project(tension, weight) {
    const { pos, ca, cb, cr, ck } = this
    const count = this.upTo[this.active]
    const fill = this.params.stuffing * FILL_STRETCH
    const scale = this.restScale
    const body = (0.6 + 0.8 * tension) * (0.55 + weight * 0.11)
    const k = [STIFFNESS[0], STIFFNESS[1], STIFFNESS[2] * Math.min(body, 1.5), STIFFNESS[3] * body, STIFFNESS[4]]
    // Alternate the sweep direction to avoid a directional bias.
    const forward = (this.parity ^= 1) === 1
    for (let t = 0; t < count; t++) {
      const c = forward ? t : count - 1 - t
      const a = ca[c] * 3
      const b = cb[c] * 3
      const dx = pos[b] - pos[a]
      const dy = pos[b + 1] - pos[a + 1]
      const dz = pos[b + 2] - pos[a + 2]
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz)
      if (d < 1e-9) continue
      const f = ((d - cr[c] * scale * (1 + this.grow[c] * fill)) / d) * 0.5 * k[ck[c]]
      pos[a] += dx * f
      pos[a + 1] += dy * f
      pos[a + 2] += dz * f
      pos[b] -= dx * f
      pos[b + 1] -= dy * f
      pos[b + 2] -= dz * f
    }
  }

  // Spatial-hash repulsion between stitches that aren't directly linked.
  collide(min) {
    const { pos, head, next, active, linked } = this
    const mask = head.length - 1
    const hash = (x, y, z) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) & mask
    head.fill(-1)
    const min2 = min * min
    for (let i = 0; i < active; i++) {
      const j = i * 3
      const cx = Math.floor(pos[j] / min)
      const cy = Math.floor(pos[j + 1] / min)
      const cz = Math.floor(pos[j + 2] / min)
      for (let x = cx - 1; x <= cx + 1; x++) {
        for (let y = cy - 1; y <= cy + 1; y++) {
          for (let z = cz - 1; z <= cz + 1; z++) {
            for (let o = head[hash(x, y, z)]; o >= 0; o = next[o]) {
              const q = o * 3
              const dx = pos[j] - pos[q]
              const dy = pos[j + 1] - pos[q + 1]
              const dz = pos[j + 2] - pos[q + 2]
              const d2 = dx * dx + dy * dy + dz * dz
              if (d2 >= min2 || d2 < 1e-12 || linked.has(o * 100000 + i)) continue
              const d = Math.sqrt(d2)
              const f = ((min - d) / d) * 0.2
              pos[j] += dx * f
              pos[j + 1] += dy * f
              pos[j + 2] += dz * f
              pos[q] -= dx * f
              pos[q + 1] -= dy * f
              pos[q + 2] -= dz * f
            }
          }
        }
      }
      const h = hash(cx, cy, cz)
      next[i] = head[h]
      head[h] = i
    }
  }

  // Per-stitch strain = mean |length - rest| / rest over yarn and height links.
  computeStrain() {
    const { pos, ca, cb, cr, ck, strain } = this
    const count = this.upTo[this.active]
    const scale = this.restScale
    const hits = new Uint16Array(this.n)
    strain.fill(0)
    for (let c = 0; c < count; c++) {
      if (ck[c] > VERTICAL) continue
      const a = ca[c]
      const b = cb[c]
      const d = Math.hypot(pos[b * 3] - pos[a * 3], pos[b * 3 + 1] - pos[a * 3 + 1], pos[b * 3 + 2] - pos[a * 3 + 2])
      // stretch beyond the unstuffed length; a slack link counts as no tension
      const e = Math.max(0, d / (cr[c] * scale) - 1)
      strain[a] += e; strain[b] += e
      hits[a]++; hits[b]++
    }
    for (let i = 0; i < this.n; i++) if (hits[i]) strain[i] /= hits[i]
    return strain
  }

  // Forces on one stitch, in relative units (stiffness x extension).
  inspect(id) {
    const { pos, ca, cb, cr, ck } = this
    const count = this.upTo[this.active]
    const scale = this.restScale
    const out = { yarn: 0, height: 0, strain: 0 }
    let hits = 0
    for (let c = 0; c < count; c++) {
      if (ck[c] > VERTICAL || (ca[c] !== id && cb[c] !== id)) continue
      const a = ca[c] * 3
      const b = cb[c] * 3
      const d = Math.hypot(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2])
      const rest = cr[c] * scale
      const force = STIFFNESS[ck[c]] * (d - rest)
      if (ck[c] === YARN) out.yarn += force
      else out.height += force
      out.strain += d / rest - 1
      hits++
    }
    if (hits) out.strain /= hits
    return out
  }
}
