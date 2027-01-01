// Turns parsed rounds into a stitch graph. One node per stitch, in yarn order.
import { STITCHES } from './stitches.js'

export function buildTopology(pattern) {
  const nodes = []
  const rounds = []
  let pool = [] // node ids of the previous round
  let ringId = -1
  const parts = []

  pattern.rounds.forEach((round, ri) => {
    let part = parts[parts.length - 1]
    if (!part || part.index !== round.part) {
      part = { ...pattern.parts[round.part], index: round.part, start: nodes.length, end: nodes.length, firstRound: ri, roundCount: 0 }
      parts.push(part)
      pool = []
      ringId = -1
    }
    const first = part.roundCount === 0
    const start = nodes.length
    // Flat work is turned, so the row below is met in reverse order.
    const reversed = !first && (round.kind === 'row' || round.turnsAtStart || pattern.rounds[ri - 1].turnsAtEnd)
    const loops = reversed ? [...pool].reverse() : pool
    let cursor = 0
    const made = []

    for (const op of round.ops) {
      const def = STITCHES[op.type]
      let parents = []
      if (op.type === 'mr') {
        ringId = nodes.length
      } else if (def.consume > 0) {
        if (round.intoRing && ringId >= 0) parents = [ringId]
        else if (loops.length) {
          for (let k = 0; k < def.consume; k++) parents.push(loops[Math.min(cursor + k, loops.length - 1)])
          cursor += def.consume
          parents = [...new Set(parents)]
        }
      }
      const count = op.type === 'mr' ? 1 : def.produce
      for (let k = 0; k < count; k++) {
        const id = nodes.length
        nodes.push({
          id, type: op.type, round: ri, part: parts.length - 1, posInRound: id - start, line: round.line,
          color: op.color, yarn: op.yarn, parents: [...parents], children: [],
          height: def.height, width: def.width, relief: def.relief || 0, sibling: k,
        })
        for (const p of parents) nodes[p].children.push(id)
        if (op.type !== 'mr') made.push(id)
      }
    }

    const isRow = round.kind === 'row'
    const flatChain = first && !round.intoRing && round.ops.every((o) => o.type === 'ch') && isRow
    rounds.push({
      index: ri, number: round.number, kind: round.kind, line: round.line, start,
      count: nodes.length - start, stitches: made, reversed,
      closed: !isRow && !flatChain && made.length >= 3,
    })
    pool = made
    part.roundCount++
    part.end = nodes.length
  })

  // A foundation chain followed by rows is flat even if it was written without "Row".
  for (const p of parts) {
    if (p.roundCount > 1 && rounds[p.firstRound + 1].kind === 'row') rounds[p.firstRound].closed = false
  }

  return { nodes, rounds, parts }
}
