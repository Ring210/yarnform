// One continuous strand: stitch-shaped control points -> CatmullRomCurve3 ->
// a 3-ply twisted tube whose buffers are rewritten while the physics runs.
import * as THREE from 'three'

// Control points per stitch: [along row, along height (0 = head, -1 = parent), out of fabric, parent leg]
const TOP = [[0.07, -0.07, 0.21], [-0.21, 0.1, -0.05], [0.13, 0.13, -0.12], [0.4, 0.03, 0.03]]
const PATHS = {
  sc: [[-0.46, 0.02, -0.02], [-0.25, -0.4, 0.18], [-0.07, -0.93, 0.06], [0.08, -0.96, -0.18], [0.24, -0.5, 0.16], ...TOP],
  hdc: [[-0.46, 0.02, -0.02], [-0.24, -0.22, 0.17], [0.17, -0.4, 0.22], [-0.15, -0.62, 0.17], [-0.06, -0.95, 0.04], [0.08, -0.96, -0.18], [0.24, -0.52, 0.15], ...TOP],
  dc: [[-0.46, 0.01, -0.02], [-0.32, -0.14, 0.15], [0.28, -0.27, 0.22], [-0.04, -0.38, -0.14], [-0.34, -0.5, 0.14], [0.3, -0.63, 0.2], [-0.18, -0.76, 0.12], [-0.08, -0.97, 0.03], [0.1, -0.97, -0.18], [0.32, -0.6, 0.12], [0.14, -0.22, 0.2], ...TOP],
  ch: [[-0.45, 0, 0], [-0.1, 0.22, 0.1], [0.2, 0.15, 0.04], [0.24, -0.06, -0.05], [0, -0.22, -0.08], [-0.18, -0.04, 0.12], [0.42, 0.02, 0.02]],
  slst: [[-0.45, 0, 0], [-0.16, -0.6, 0.16], [0.04, -0.95, -0.08], [0.2, -0.4, 0.18], [-0.14, 0.06, -0.04], [0.42, 0.04, 0.02]],
  dec: [[-0.48, 0.02, -0.02], [-0.3, -0.45, 0.18, 0], [-0.1, -0.93, 0.04, 0], [0, -0.92, -0.16, 0], [0.04, -0.5, 0.1, 0], [-0.02, -0.45, 0.16, 1], [0.08, -0.93, 0.06, 1], [0.18, -0.9, -0.16, 1], [0.26, -0.45, 0.17, 1], ...TOP],
  mr: Array.from({ length: 10 }, (_, k) => [Math.cos((k / 8) * Math.PI * 2), 0, Math.sin((k / 8) * Math.PI * 2)]),
}
const pathFor = (node) => {
  if (node.type === 'mr') return PATHS.mr
  if (node.type === 'dec' || node.type === 'hdcdec' || node.type === 'dcdec') return PATHS.dec
  if (node.type === 'ch') return PATHS.ch
  if (node.type === 'slst') return PATHS.slst
  if (node.height > 1.6) return PATHS.dc
  if (node.height > 1.2) return PATHS.hdc
  return PATHS.sc
}

const colorCache = new Map()
const linear = (hex) => {
  let c = colorCache.get(hex)
  if (!c) colorCache.set(hex, (c = new THREE.Color(hex)))
  return c
}

const HEAT = ['#2b5cff', '#21c7d9', '#4bd66a', '#f4d23c', '#ff3b30'].map((h) => new THREE.Color(h))
export function heatColor(value, target = new THREE.Color()) {
  const x = Math.max(0, Math.min(1, value)) * (HEAT.length - 1)
  const i = Math.min(HEAT.length - 2, Math.floor(x))
  return target.copy(HEAT[i]).lerp(HEAT[i + 1], x - i)
}

export const baseColors = (topo) => topo.nodes.map((n) => linear(n.color))

// Mesh detail is chosen from the size of the whole model.
export function detailFor(topo) {
  const total = topo.nodes.reduce((s, n) => s + pathFor(n).length, 0)
  return { samples: total > 4500 ? 2 : 3, radial: total > 16000 ? 5 : total > 7000 ? 6 : 9 }
}

// One strand per worked part, covering its range of stitches.
export class YarnStrand {
  constructor(topo, part, detail) {
    this.topo = topo
    this.from = part.start
    this.to = part.end
    this.flat = part.flat
    const { nodes } = topo
    this.paths = nodes.map(pathFor)
    this.end = new Int32Array(nodes.length + 1)
    nodes.forEach((n, i) => { this.end[i + 1] = this.end[i] + (i >= this.from && i < this.to ? this.paths[i].length : 0) })
    const total = Math.max(2, this.end[nodes.length])
    this.samples = detail.samples
    this.radial = detail.radial

    this.points = Array.from({ length: total }, () => new THREE.Vector3())
    this.stitchOf = new Int32Array(total)
    this.shade = new Float32Array(total)
    nodes.forEach((n, i) => this.stitchOf.fill(i, this.end[i], this.end[i + 1]))
    this.curve = new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)], false, 'centripetal')

    // Index of each node within its round, for neighbour lookups.
    this.order = new Int32Array(nodes.length)
    for (const r of topo.rounds) r.stitches.forEach((id, k) => { this.order[id] = k })

    const M = (total - 1) * this.samples + 1
    const ring = this.radial + 1
    this.centres = new Float32Array(M * 3)
    const g = new THREE.BufferGeometry()
    const attr = (size) => new THREE.BufferAttribute(new Float32Array(M * ring * size), size).setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('position', attr(3))
    g.setAttribute('normal', attr(3))
    g.setAttribute('uv', attr(2))
    const color = attr(3)
    g.setAttribute('color', color)
    g.setAttribute('tint', color)
    const index = new Uint32Array((M - 1) * this.radial * 6)
    let o = 0
    for (let k = 0; k < M - 1; k++) {
      for (let j = 0; j < this.radial; j++) {
        const a = k * ring + j
        const b = a + ring
        index.set([a, a + 1, b, b, a + 1, b + 1], o)
        o += 6
      }
    }
    g.setIndex(new THREE.BufferAttribute(index, 1))
    this.geometry = g
    this.cos = Array.from({ length: ring }, (_, j) => Math.cos((j / this.radial) * Math.PI * 2))
    this.sin = Array.from({ length: ring }, (_, j) => Math.sin((j / this.radial) * Math.PI * 2))
    // three ply lobes around the circumference
    this.cos3 = Array.from({ length: ring }, (_, j) => Math.cos((3 * j / this.radial) * Math.PI * 2))
    this.sin3 = Array.from({ length: ring }, (_, j) => Math.sin((3 * j / this.radial) * Math.PI * 2))
  }

  // Lay the stitch paths over the current particle positions.
  updatePoints(pos, all) {
    const { nodes, rounds } = this.topo
    const from = this.from
    const active = Math.max(from, Math.min(all, this.to))
    const P = new THREE.Vector3()
    const Q0 = new THREE.Vector3()
    const Q1 = new THREE.Vector3()
    const u = new THREE.Vector3()
    const t = new THREE.Vector3()
    const n = new THREE.Vector3()
    const tmp = new THREE.Vector3()
    const at = (v, i) => v.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])

    const centre = new THREE.Vector3()
    for (let i = from; i < active; i++) centre.add(at(tmp, i))
    centre.divideScalar(Math.max(1, active - from))

    const frames = new Float32Array(active * 9)
    const outward = new Float32Array(rounds.length)
    for (let i = from; i < active; i++) {
      const node = nodes[i]
      if (node.type === 'mr') continue
      at(P, i)
      const round = rounds[node.round]
      const ids = round.stitches
      const k = this.order[i]
      let before = k > 0 ? ids[k - 1] : round.closed ? ids[ids.length - 1] : i
      let after = k < ids.length - 1 ? ids[k + 1] : round.closed ? ids[0] : i
      if (before >= active) before = i
      if (after >= active) after = i
      at(t, after).sub(at(tmp, before))

      if (node.parents.length) {
        u.set(0, 0, 0)
        for (const p of node.parents) u.add(at(tmp, p))
        u.divideScalar(node.parents.length).subVectors(P, u)
      } else {
        const child = node.children.find((c) => c < active)
        if (child !== undefined) at(u, child).sub(P)
        else u.set(0, this.flat ? 0 : 1, this.flat ? -1 : 0)
      }
      if (u.lengthSq() < 1e-6) u.set(0, 1, 0)
      u.normalize()
      t.addScaledVector(u, -t.dot(u))
      if (t.lengthSq() < 1e-6) t.set(1, 0, 0).addScaledVector(u, -u.x)
      t.normalize()
      n.crossVectors(t, u).normalize()
      outward[node.round] += this.flat ? n.y : n.dot(tmp.subVectors(P, centre))
      frames.set([t.x, t.y, t.z, u.x, u.y, u.z, n.x, n.y, n.z], i * 9)
    }

    // Turned rows flip the side normal, so vote once per part and apply each row's turning.
    const parity = new Int8Array(rounds.length)
    let turned = 1
    let vote = 0
    for (let r = 0; r < rounds.length; r++) {
      if (rounds[r].reversed) turned = -turned
      parity[r] = turned
      vote += turned * outward[r]
    }

    for (let i = from; i < active; i++) {
      const node = nodes[i]
      const path = this.paths[i]
      let o = this.end[i]
      at(P, i)
      if (node.type === 'mr') {
        for (const [a, , c] of path) {
          this.shade[o] = 0.8
          this.points[o++].set(P.x + a * 0.3, P.y, P.z + c * 0.3)
        }
        continue
      }
      const f = i * 9
      const sign = parity[node.round] * (vote < 0 ? -1 : 1)
      t.fromArray(frames, f)
      u.fromArray(frames, f + 3)
      n.fromArray(frames, f + 6).multiplyScalar(sign)
      const parents = node.parents
      if (parents.length) {
        at(Q0, parents[0])
        at(Q1, parents[parents.length - 1])
      } else {
        Q0.copy(P).addScaledVector(u, -0.7)
        Q1.copy(Q0)
      }
      const single = path !== PATHS.dec && parents.length > 1
      if (single) Q0.add(Q1).multiplyScalar(0.5)
      const chain = node.type === 'ch'
      for (const [a, b, c, leg] of path) {
        const Q = leg === 1 ? Q1 : leg === 0 || path !== PATHS.dec ? Q0 : tmp.addVectors(Q0, Q1).multiplyScalar(0.5)
        const relief = node.relief && b < -0.1 && b > -0.9 ? node.relief * 0.46 : 0
        const p = this.points[o]
        if (chain) p.copy(P).addScaledVector(u, b)
        else p.copy(P).lerp(Q, -b)
        p.addScaledVector(t, a * node.width).addScaledVector(n, c + relief)
        this.shade[o] = Math.max(0.55, Math.min(1.06, 0.8 + c * 1.1 + (b + 0.5) * 0.22 + relief * 0.3))
        o++
      }
    }
  }

  // Sweep the twisted cross-section along the spline.
  updateTube(all, radius, stitchColors) {
    const count = this.end[Math.max(this.from, Math.min(all, this.to))]
    const g = this.geometry
    if (count < 2) { g.setDrawRange(0, 0); return }
    const S = this.samples
    const M = (count - 1) * S + 1
    this.curve.points = count === this.points.length ? this.points : this.points.slice(0, count)
    const C = this.centres
    const v = new THREE.Vector3()
    for (let k = 0; k < M; k++) {
      this.curve.getPoint(k / (M - 1), v)
      C[k * 3] = v.x
      C[k * 3 + 1] = v.y
      C[k * 3 + 2] = v.z
    }

    const position = g.attributes.position.array
    const normal = g.attributes.normal.array
    const uv = g.attributes.uv.array
    const color = g.attributes.color.array
    const ring = this.radial + 1
    const twist = 1.45 / radius
    let nx = 0
    let ny = 1
    let nz = 0
    let length = 0
    for (let k = 0; k < M; k++) {
      const a = Math.max(0, k - 1) * 3
      const b = Math.min(M - 1, k + 1) * 3
      let tx = C[b] - C[a]
      let ty = C[b + 1] - C[a + 1]
      let tz = C[b + 2] - C[a + 2]
      const tl = Math.hypot(tx, ty, tz) || 1
      tx /= tl; ty /= tl; tz /= tl
      // parallel transport keeps the ply from snapping between samples
      const d = nx * tx + ny * ty + nz * tz
      nx -= tx * d; ny -= ty * d; nz -= tz * d
      let nl = Math.hypot(nx, ny, nz)
      if (nl < 1e-4) {
        if (Math.abs(tx) < 0.9) { nx = 1 - tx * tx; ny = -tx * ty; nz = -tx * tz } else { nx = -ty * tx; ny = 1 - ty * ty; nz = -ty * tz }
        nl = Math.hypot(nx, ny, nz)
      }
      nx /= nl; ny /= nl; nz /= nl
      const bx = ty * nz - tz * ny
      const by = tz * nx - tx * nz
      const bz = tx * ny - ty * nx
      const cx = C[k * 3]
      const cy = C[k * 3 + 1]
      const cz = C[k * 3 + 2]
      if (k) length += Math.hypot(cx - C[k * 3 - 3], cy - C[k * 3 - 2], cz - C[k * 3 - 1])

      const i = Math.min(count - 2, Math.floor(k / S))
      const f = k / S - i
      const c0 = stitchColors[this.stitchOf[i]]
      const c1 = stitchColors[this.stitchOf[i + 1]]
      const shade = this.shade[i] * (1 - f) + this.shade[i + 1] * f
      const mix = f < 0.5 ? 0 : 1
      const base = mix ? c1 : c0
      // taper the two yarn ends
      const taper = Math.min(1, 0.35 + Math.min(k, M - 1 - k) * 0.22)
      const twistCos = Math.cos(length * twist)
      const twistSin = Math.sin(length * twist)

      for (let j = 0; j < ring; j++) {
        const cos = this.cos[j]
        const sin = this.sin[j]
        const lobe = this.cos3[j] * twistCos - this.sin3[j] * twistSin
        const m = 0.9 + 0.13 * lobe
        const slope = (0.39 * (this.sin3[j] * twistCos + this.cos3[j] * twistSin)) / m
        const rx = nx * cos + bx * sin
        const ry = ny * cos + by * sin
        const rz = nz * cos + bz * sin
        const sx = bx * cos - nx * sin
        const sy = by * cos - ny * sin
        const sz = bz * cos - nz * sin
        const r = radius * m * taper
        const q = (k * ring + j) * 3
        position[q] = cx + rx * r
        position[q + 1] = cy + ry * r
        position[q + 2] = cz + rz * r
        normal[q] = rx + sx * slope
        normal[q + 1] = ry + sy * slope
        normal[q + 2] = rz + sz * slope
        const ao = shade * (0.86 + 0.14 * lobe)
        color[q] = base.r * ao
        color[q + 1] = base.g * ao
        color[q + 2] = base.b * ao
        const w = (k * ring + j) * 2
        uv[w] = length / (radius * 8)
        uv[w + 1] = j / this.radial
      }
    }
    for (const name of ['position', 'normal', 'uv', 'color']) g.attributes[name].needsUpdate = true
    g.setDrawRange(0, (M - 1) * this.radial * 6)
    g.boundingSphere = null
    g.boundingBox = null
  }

  stitchAtFace(faceIndex) {
    const seg = Math.floor(faceIndex / (this.radial * 2))
    const i = Math.floor(seg / this.samples)
    const f = (seg % this.samples) / this.samples
    return this.stitchOf[Math.min(this.points.length - 1, i + (f >= 0.5 ? 1 : 0))]
  }

  dispose() {
    this.geometry.dispose()
  }
}
