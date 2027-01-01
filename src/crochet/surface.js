// Triangulates the fabric between rounds. The solver uses it to aim stuffing pressure
// and the renderer uses it to close the gaps between strands.
export function partSurface(topo, part) {
  const { nodes, rounds } = topo
  const triangles = []
  const mine = rounds.slice(part.firstRound, part.firstRound + part.roundCount)
  let flip = false
  let prev = null

  const add = (a, b, c) => {
    if (a === b || b === c || a === c) return
    if (flip) triangles.push(a, c, b)
    else triangles.push(a, b, c)
  }

  for (const round of mine) {
    const ids = round.stitches
    if (round.reversed) flip = !flip
    const ring = nodes[round.start]?.type === 'mr' ? round.start : -1
    if (ring >= 0) {
      for (let k = 0; k < ids.length; k++) add(ids[k], ids[(k + 1) % ids.length], ring)
    } else if (prev && ids.length) {
      const at = new Map(prev.stitches.map((id, k) => [id, k]))
      const m = prev.stitches.length
      const first = (id) => nodes[id].parents.find((p) => at.has(p))
      const last = (id) => [...nodes[id].parents].reverse().find((p) => at.has(p))
      const count = round.closed ? ids.length : ids.length - 1
      for (let k = 0; k < count; k++) {
        const a = ids[k]
        const b = ids[(k + 1) % ids.length]
        // chains are openings (armholes, granny corners), so leave them open
        if (nodes[a].type === 'ch' || nodes[b].type === 'ch') continue
        const pa = last(a) ?? first(a)
        const pb = first(b) ?? pa
        if (pa === undefined) continue
        add(a, b, pb)
        // walk the row below from a's loop to b's loop
        let i = at.get(pa)
        const end = at.get(pb)
        let step = round.reversed ? -1 : 1
        const ahead = (((end - i) * step) % m + m) % m
        if (!prev.closed) step = end >= i ? 1 : -1
        const span = prev.closed ? ahead : Math.abs(end - i)
        if (span > 4) continue
        for (let s = 0; s < span; s++) {
          const j = ((i + step) % m + m) % m
          add(a, prev.stitches[j], prev.stitches[i])
          i = j
        }
      }
    }
    prev = round
  }

  // pull the last few stitches closed, as when the yarn tail is woven through
  const end = mine[mine.length - 1]
  if (end?.closed && mine.length > 2 && end.stitches.length <= 6 && end.stitches.length > 2) {
    const ids = end.stitches
    for (let k = 1; k < ids.length - 1; k++) add(ids[0], ids[k], ids[k + 1])
  }
  return new Uint32Array(triangles)
}
