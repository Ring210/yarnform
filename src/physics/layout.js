// Initial 3D placement estimated from stitch counts and heights. A good starting
// guess is what lets the solver settle into a sensible shape instead of a knot.
const TAU = Math.PI * 2

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

function cornerRuns(nodes, ids) {
  // Contiguous runs of chains, as [first, last] positions within the round.
  const runs = []
  for (let k = 0; k < ids.length; k++) {
    if (nodes[ids[k]].type !== 'ch') continue
    const prev = runs[runs.length - 1]
    if (prev && prev[1] === k - 1) prev[1] = k
    else runs.push([k, k])
  }
  return runs
}

export function detectShape(topo, pattern) {
  if (pattern.shape) return pattern.shape
  const closed = topo.rounds.filter((r) => r.closed)
  const square = closed.length > 0 && closed.every((r) => cornerRuns(topo.nodes, r.stitches).length === 4)
  return square ? 'square' : 'round'
}

// Places one worked piece around its own origin (ring at 0, growing up +y).
function placeRounds(pos, nodes, rounds, shape) {
  const set = (i, x, y, z) => { pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z }
  const flatRows = rounds.length > 0 && rounds.every((r) => !r.closed)

  let radius = 0 // radius of the last placed round
  let level = 0 // height (or depth, for rows) of the last placed round
  let half = 0 // half side of the last square

  for (const round of rounds) {
    const ids = round.stitches
    const ring = nodes[round.start]?.type === 'mr' ? round.start : -1
    if (ring >= 0) set(ring, 0, 0, 0)
    if (!ids.length) continue
    const n = ids.length
    const widths = ids.map((i) => nodes[i].width)
    const around = widths.reduce((a, b) => a + b, 0)
    const tall = Math.max(...ids.map((i) => nodes[i].height))
    const firstRound = ring >= 0 || radius === 0

    if (flatRows) {
      placeRow(pos, nodes, ids, level += (round === rounds[0] ? 0 : tall))
      radius = 1
      continue
    }

    if (shape === 'square') {
      const side = around / 4
      half = Math.max(side / 2, half + tall * 0.9)
      const runs = cornerRuns(nodes, ids)
      const centres = []
      let run = 0
      const t = widths.map((w) => { const mid = run + w / 2; run += w; return mid })
      for (const [a, b] of runs) centres.push((t[a] + t[b]) / 2)
      for (let k = 0; k < n; k++) {
        let c = centres.length - 1
        while (c > 0 && centres[c] > t[k]) c--
        if (t[k] < centres[0]) c = centres.length - 1
        const from = centres[c]
        const span = ((centres[(c + 1) % centres.length] - from) + around) % around || around
        const f = (((t[k] - from) + around) % around) / span
        const a0 = Math.PI / 4 + (c * Math.PI) / 2
        const a1 = a0 + Math.PI / 2
        const r = half * Math.SQRT2
        set(ids[k],
          r * (Math.cos(a0) * (1 - f) + Math.cos(a1) * f), 0,
          -r * (Math.sin(a0) * (1 - f) + Math.sin(a1) * f))
      }
      radius = half
      continue
    }

    const wanted = around / TAU
    let r
    let rise
    if (firstRound) {
      r = Math.max(wanted, 0.55)
      rise = 0
    } else {
      const dr = wanted - radius
      if (Math.abs(dr) <= tall * 0.96) {
        r = wanted
        rise = Math.sqrt(Math.max(tall * tall - dr * dr, 0.06))
      } else {
        r = radius + Math.sign(dr) * tall * 0.96
        rise = tall * 0.28
      }
    }
    level += rise

    // Spare circumference becomes a wave: the seed of hyperbolic ruffling.
    const excess = Math.max(0, wanted / r - 1)
    const waves = Math.min(10, Math.max(4, Math.round(n / 16)))
    const amp = excess > 0.02 ? Math.min((2 * r * Math.sqrt(excess)) / waves, tall * 2.2) : 0

    let run = 0
    const theta = widths.map((w) => { const a = (TAU * (run + w / 2)) / around; run += w; return a })
    // Rotate the round so stitches sit above their parents (no twist).
    let sx = 0
    let sy = 0
    for (let k = 0; k < n; k++) {
      for (const p of nodes[ids[k]].parents) {
        const px = pos[p * 3]
        const pz = pos[p * 3 + 2]
        if (Math.hypot(px, pz) < 1e-6) continue
        const d = wrap(Math.atan2(-pz, px) - theta[k])
        sx += Math.cos(d)
        sy += Math.sin(d)
      }
    }
    const turn = sx || sy ? Math.atan2(sy, sx) : 0
    for (let k = 0; k < n; k++) {
      const a = theta[k] + turn
      const wave = Math.sin(a * waves)
      const rr = r + amp * 0.25 * Math.cos(a * waves * 2)
      set(ids[k], rr * Math.cos(a), level + amp * wave, -rr * Math.sin(a))
    }
    radius = r
  }

  return flatRows || shape === 'square'
}

const meanOf = (pos, ids) => {
  const c = [0, 0, 0]
  for (const i of ids) for (let k = 0; k < 3; k++) c[k] += pos[i * 3 + k] / ids.length
  return c
}

// Rotation taking +y onto the unit vector t.
function alignY([x, y, z], t) {
  const ax = t[2]
  const az = -t[0]
  const s = Math.hypot(ax, az)
  const c = t[1]
  if (s < 1e-6) return c > 0 ? [x, y, z] : [x, -y, -z]
  const kx = ax / s
  const kz = az / s
  const dot = (kx * x + kz * z) * (1 - c)
  return [
    x * c + -kz * y * s + kx * dot,
    y * c + (kz * x - kx * z) * s,
    z * c + kx * y * s + kz * dot,
  ]
}

// The first part seen as a surface of revolution: distance along it -> radius and height.
function profileOf(pos, topo) {
  const main = topo.parts[0]
  const points = []
  let s = 0
  for (const round of topo.rounds.slice(main.firstRound, main.firstRound + main.roundCount)) {
    if (!round.stitches.length) continue
    const c = meanOf(pos, round.stitches)
    const r = round.stitches.reduce((sum, i) => sum + Math.hypot(pos[i * 3] - c[0], pos[i * 3 + 2] - c[2]), 0) / round.stitches.length
    const prev = points[points.length - 1]
    if (prev) s += Math.hypot(r - prev.r, c[1] - prev.y)
    points.push({ s, r, y: c[1], number: round.number })
  }
  const at = (d) => {
    let k = 1
    while (k < points.length - 1 && points[k].s < d) k++
    const a = points[k - 1]
    const b = points[k] || a
    const len = b.s - a.s || 1
    const f = Math.max(0, Math.min(1, (d - a.s) / len))
    const over = d < 0 ? d : Math.max(0, d - points[points.length - 1].s)
    return {
      r: Math.max(0.6, a.r + (b.r - a.r) * f - Math.abs(over)),
      y: a.y + (b.y - a.y) * f,
      dr: (b.r - a.r) / len,
      dy: (b.y - a.y) / len,
    }
  }
  return { points, at }
}

// Bend a band, flat panel or patch around the first part, just outside it.
function placeWrapped(pos, topo, part, layer) {
  const { attach } = part
  const profile = profileOf(pos, topo)
  const start = profile.points.find((p) => p.number === attach.rnd)
  if (!start) return false
  const rounds = topo.rounds.slice(part.firstRound, part.firstRound + part.roundCount)
  const ids = Array.from({ length: part.end - part.start }, (_, k) => part.start + k)
  // each garment sits a little further out than the one listed before it
  const off = [1.05, 1.4, 1.75, 2.25][Math.min(layer, 4) - 1]
  const dir = attach.upward ? 1 : -1
  const turn = (attach.angle * Math.PI) / 180
  const widest = rounds[rounds.length - 1].stitches
  const own = meanOf(pos, widest)
  const ownRadius = widest.reduce((s, i) => s + Math.hypot(pos[i * 3] - own[0], pos[i * 3 + 2] - own[2]), 0) / widest.length
  // a closed ring about as long as the body is a belt; anything else lies on the surface
  const band = !part.flat && ownRadius > start.r * 0.7

  const centre = meanOf(pos, ids)
  const firstZ = meanOf(pos, rounds[0].stitches)[2]
  // A band worked sideways (many short rows, e.g. a ribbed brim) wraps
  // the other way: row depth goes around, row width hangs down.
  let spanX = 0
  let spanZ = 0
  if (part.flat) {
    const xs = ids.map((i) => pos[i * 3])
    const zs = ids.map((i) => pos[i * 3 + 2])
    spanX = Math.max(...xs) - Math.min(...xs)
    spanZ = Math.max(...zs) - Math.min(...zs)
  }
  const sideways = part.flat && spanZ > spanX * 1.5
  const minX = sideways ? Math.min(...ids.map((i) => pos[i * 3])) : 0
  const local = ids.map((i) => {
    const x = pos[i * 3] - centre[0]
    const z = pos[i * 3 + 2] - centre[2]
    if (band) return { angle: Math.atan2(x, z), v: pos[i * 3 + 1] - pos[part.start * 3 + 1] }
    if (sideways) return { u: pos[i * 3 + 2] - firstZ, v: pos[i * 3] - minX }
    return { u: x, v: part.flat ? Math.abs(pos[i * 3 + 2] - firstZ) : z + ownRadius }
  })
  const deepest = Math.max(...local.map((l) => l.v))
  let reference = 0.6
  for (let d = 0; d <= deepest; d += 0.5) reference = Math.max(reference, profile.at(start.s + dir * d).r)

  ids.forEach((i, k) => {
    const l = local[k]
    const p = profile.at(start.s + dir * l.v)
    const r = p.r + off * p.dy
    const a = turn + (band ? l.angle : l.u / (reference + off))
    pos[i * 3] = r * Math.sin(a)
    pos[i * 3 + 1] = p.y - off * p.dr
    pos[i * 3 + 2] = r * Math.cos(a)
  })
  return true
}

// A hat: closed end up, open edge level with a round of the first part.
function placeWorn(pos, topo, part) {
  const profile = profileOf(pos, topo)
  const seat = profile.points.find((p) => p.number === part.attach.rnd)
  if (!seat) return false
  const rim = meanOf(pos, topo.rounds[part.firstRound + part.roundCount - 1].stitches)
  for (let i = part.start; i < part.end; i++) {
    pos[i * 3] -= rim[0]
    pos[i * 3 + 1] = seat.y + (rim[1] - pos[i * 3 + 1])
    pos[i * 3 + 2] -= rim[2]
  }
  return true
}

// Sew a part's open edge (its last round) onto a round of the first part.
function placeAttached(pos, topo, part) {
  const { attach } = part
  if (!attach) return false
  const base = topo.rounds[part.firstRound + part.roundCount - 1].stitches
  const main = topo.parts[0]
  const round = topo.rounds.slice(main.firstRound, main.firstRound + main.roundCount).find((r) => r.number === attach.rnd)
  if (!base.length || !round?.stitches.length) return false
  const centre = meanOf(pos, round.stitches)
  const radius = round.stitches.reduce((s, i) => s + Math.hypot(pos[i * 3] - centre[0], pos[i * 3 + 2] - centre[2]), 0) / round.stitches.length
  const a = (attach.angle * Math.PI) / 180
  const e = (attach.point * Math.PI) / 180
  const out = [Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)]
  const target = [centre[0] + radius * Math.sin(a), centre[1], centre[2] + radius * Math.cos(a)]
  const from = meanOf(pos, base)
  // local +y runs from tip to open edge, so it has to face back into the body
  const inward = out.map((v) => -v)
  for (let i = part.start; i < part.end; i++) {
    const local = [pos[i * 3] - from[0], pos[i * 3 + 1] - from[1], pos[i * 3 + 2] - from[2]]
    const turned = alignY(local, inward)
    for (let k = 0; k < 3; k++) pos[i * 3 + k] = target[k] + out[k] * 0.35 + turned[k]
  }
  return true
}

export function layoutNodes(topo, pattern) {
  const { nodes, rounds, parts } = topo
  const pos = new Float64Array(nodes.length * 3)
  const shape = detectShape(topo, pattern)
  let flat = false
  parts.forEach((part, k) => {
    const mine = rounds.slice(part.firstRound, part.firstRound + part.roundCount)
    part.flat = placeRounds(pos, nodes, mine, shape)
    if (k === 0) flat = part.flat
  })
  if (parts.length) orient(pos, 0, parts[0].end, pattern, { flat })
  let beside = 0
  let layer = 0
  parts.slice(1).forEach((part) => {
    const mode = part.attach?.mode
    const placed = mode === 'wrap' ? placeWrapped(pos, topo, part, ++layer)
      : mode === 'wear' ? placeWorn(pos, topo, part)
        : placeAttached(pos, topo, part)
    if (placed) return
    // nothing to sew it to: set it down next to the main piece
    beside += 9
    for (let i = part.start; i < part.end; i++) pos[i * 3] += beside
  })
  if (parts.length > 1) {
    let minY = Infinity
    for (let i = 0; i < nodes.length; i++) minY = Math.min(minY, pos[i * 3 + 1])
    for (let i = 0; i < nodes.length; i++) pos[i * 3 + 1] += 0.35 - minY
  }
  return { positions: pos, shape, flat }
}

// Flat rows lie on the floor: x along the row, z advancing row by row.
function placeRow(pos, nodes, ids, depth) {
  const xs = ids.map((i) => {
    const ps = nodes[i].parents
    if (!ps.length) return null
    const mean = ps.reduce((s, p) => s + pos[p * 3], 0) / ps.length
    return mean
  })
  if (xs.every((x) => x === null)) {
    let x = 0
    ids.forEach((i, k) => { xs[k] = x; x += nodes[i].width })
  } else {
    const first = xs.findIndex((x) => x !== null)
    let last = xs.length - 1
    while (xs[last] === null) last--
    const dir = xs[last] >= xs[first] ? 1 : -1
    for (let k = 0; k < xs.length; k++) if (xs[k] === null) xs[k] = k ? xs[k - 1] + dir * 0.9 : xs[first] - dir * 0.9 * first
    // Spread siblings and crowded neighbours while keeping the row centred.
    const mean0 = xs.reduce((a, b) => a + b, 0) / xs.length
    for (let k = 1; k < xs.length; k++) if ((xs[k] - xs[k - 1]) * dir < 0.85) xs[k] = xs[k - 1] + dir * 0.95
    const shift = mean0 - xs.reduce((a, b) => a + b, 0) / xs.length
    for (let k = 0; k < xs.length; k++) xs[k] += shift
  }
  ids.forEach((i, k) => {
    pos[i * 3] = xs[k]
    pos[i * 3 + 1] = 0.02 * Math.sin(k * 1.7 + depth)
    pos[i * 3 + 2] = -depth
  })
}

function orient(pos, from, n, pattern, { flat }) {
  if (!n) return
  if (!flat && pattern.orient === 'down') for (let i = 0; i < n; i++) pos[i * 3 + 1] *= -1
  let minY = Infinity
  let minX = Infinity
  let maxX = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  for (let i = 0; i < n; i++) {
    minX = Math.min(minX, pos[i * 3]); maxX = Math.max(maxX, pos[i * 3])
    minY = Math.min(minY, pos[i * 3 + 1])
    minZ = Math.min(minZ, pos[i * 3 + 2]); maxZ = Math.max(maxZ, pos[i * 3 + 2])
  }
  for (let i = 0; i < n; i++) {
    pos[i * 3] -= (minX + maxX) / 2
    pos[i * 3 + 1] += 0.35 - minY
    pos[i * 3 + 2] -= (minZ + maxZ) / 2
  }
}
