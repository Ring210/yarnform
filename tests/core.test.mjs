import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePattern } from '../src/crochet/parser.js'
import { buildTopology } from '../src/crochet/topology.js'
import { PRESETS } from '../src/crochet/presets.js'
import { LESSONS } from '../src/crochet/tutorial.js'
import { layoutNodes } from '../src/physics/layout.js'
import { YarnSolver } from '../src/physics/solver.js'

const counts = (src) => parsePattern(src).rounds.map((r) => r.computed)
const errors = (src) => parsePattern(src).diagnostics.filter((d) => d.severity === 'error')
const build = (src) => {
  const pattern = parsePattern(src)
  const topo = buildTopology(pattern)
  return { pattern, topo, solver: new YarnSolver(topo, layoutNodes(topo, pattern)) }
}

test('every preset parses with no diagnostics at all', () => {
  for (const p of PRESETS) assert.deepEqual(parsePattern(p.source).diagnostics, [], p.name)
})

test('preset counts', () => {
  const by = Object.fromEntries(PRESETS.map((p) => [p.key, counts(p.source)]))
  assert.deepEqual(by.coral, [8, 16, 32, 48, 96, 144])
  assert.deepEqual(by.granny, [20, 36, 52, 68])
  assert.equal(by.sphere.reduce((a, b) => a + b), 416)
  assert.equal(by.beanie.reduce((a, b) => a + b), 500)
})

test('loop and multiplier syntaxes agree', () => {
  for (const line of ['[sc 2, inc] x 6', '(2 sc, inc) * 6', '[2sc, inc] × 6', '(sc 2, 2 sc in next st) 6 times', '[sc2, inc]x6']) {
    const src = `Rnd 1: mr, sc 6\nRnd 2: inc x 6\nRnd 3: [sc, inc] x 6\nRnd 4: ${line} (24)`
    assert.deepEqual(counts(src), [6, 12, 18, 24], line)
    assert.equal(errors(src).length, 0, line)
  }
})

test('other ways of writing round one', () => {
  assert.deepEqual(counts('mr, 6 sc (6)'), [6])
  assert.deepEqual(counts('6 sc in magic ring'), [6])
  assert.deepEqual(counts('mr 6'), [6])
  assert.deepEqual(counts('Rnd 1: mr\nRnd 2: sc 6, sl st to first st'), [0, 6])
})

test('flat rows with turning chains', () => {
  const src = 'Row 1: ch 10\nRow 2: sc 10, ch 1, turn (10)\nRow 3: ch 2, turn, hdc across (10)\nRow 4: dc 10'
  assert.deepEqual(counts(src), [10, 10, 10, 10])
  assert.deepEqual(parsePattern(src).diagnostics, [])
  const { nodes, rounds } = buildTopology(parsePattern(src))
  // first stitch of row 2 works into the last chain of row 1
  assert.equal(nodes[rounds[1].stitches[0]].parents[0], rounds[0].stitches[9])
})

test('linter flags mismatches', () => {
  assert.match(errors('Rnd 1: mr, sc 6 (6)\nRnd 2: inc x 6 (13)')[0].message, /says 13, stitches make 12/)
  assert.match(errors('mr, sc 6\nsc 8')[0].message, /only 6 are available/)
  assert.match(errors('mr, sc 6\n[sc, inc x 3')[0].message, /closing bracket/)
  assert.match(errors('mr, sc 6\npuff 6')[0].message, /Unknown/)
  assert.match(errors('sc 6')[0].message, /magic|mr/i)
  assert.match(errors('[Color: red]\nmr, sc 6')[0].message, /hex/)
  assert.equal(parsePattern('mr, sc 6\nsc 4').diagnostics[0].severity, 'warning')
})

test('hostile input is bounded', () => {
  const start = Date.now()
  parsePattern('mr, sc 6\nsc x 999999999')
  parsePattern('mr, [[[sc] x 9999] x 9999] x 9999')
  parsePattern('mr, sc 6\nRnds 2-99999: inc around')
  parsePattern(']]]]((( x x 3 = = : ,, mr mr mr')
  assert.ok(Date.now() - start < 3000)
})

test('dec has two parents, inc shares one', () => {
  const { nodes } = buildTopology(parsePattern('mr, sc 6\ninc x 6\ndec x 6'))
  assert.equal(nodes.filter((n) => n.type === 'dec' && n.parents.length === 2).length, 6)
  assert.equal(nodes.filter((n) => n.type === 'inc').length, 12)
})

function check(solver, label) {
  let max = 0
  for (let i = 0; i < solver.n * 3; i++) {
    assert.ok(Number.isFinite(solver.pos[i]), `${label}: NaN`)
    max = Math.max(max, Math.abs(solver.pos[i]))
  }
  assert.ok(max < 80, `${label}: exploded (${max})`)
}

test('solver stays finite at every slider extreme', () => {
  for (const preset of PRESETS) {
    const { solver } = build(preset.source)
    for (const tension of [0, 1]) for (const weight of [0, 6]) for (const gravity of [0, 1]) for (const stuffing of [0, 1]) {
      solver.setParams({ tension, weight, gravity, stuffing })
      for (let f = 0; f < 40; f++) solver.step()
      check(solver, preset.key)
    }
  }
})

test('report: settled shape and timing per preset', () => {
  for (const preset of PRESETS) {
    const { solver } = build(preset.source)
    solver.setParams(preset.physics)
    const t = performance.now()
    let frames = 0
    while (frames < 600 && !solver.asleep) { solver.step(); frames++ }
    const ms = (performance.now() - t) / frames
    const lo = [1e9, 1e9, 1e9]
    const hi = [-1e9, -1e9, -1e9]
    for (let i = 0; i < solver.n; i++) for (let c = 0; c < 3; c++) {
      lo[c] = Math.min(lo[c], solver.pos[i * 3 + c]); hi[c] = Math.max(hi[c], solver.pos[i * 3 + c])
    }
    const strain = [...solver.computeStrain()].sort((a, b) => a - b)
    console.log(preset.key, 'nodes', solver.n, 'constraints', solver.m, 'ms/frame', ms.toFixed(2),
      'frames', frames, 'motion', solver.motion.toFixed(5),
      'size', hi.map((v, c) => (v - lo[c]).toFixed(1)).join(' x '),
      'strain p50', strain[strain.length >> 1].toFixed(3), 'p95', strain[Math.floor(strain.length * 0.95)].toFixed(3))
    check(solver, preset.key)
  }
})

test('the stuffed sphere settles round', () => {
  const { solver } = build(PRESETS[0].source)
  solver.setParams(PRESETS[0].physics)
  for (let f = 0; f < 600 && !solver.asleep; f++) solver.step()
  const size = [0, 1, 2].map((c) => {
    const v = Array.from({ length: solver.n }, (_, i) => solver.pos[i * 3 + c])
    return Math.max(...v) - Math.min(...v)
  })
  console.log('sphere size', size.map((v) => v.toFixed(2)).join(' x '))
  assert.ok(size[1] / ((size[0] + size[2]) / 2) > 0.85, `squashed: ${size}`)
})

test('scrubbing activates stitches without blowing up', () => {
  const { solver } = build(PRESETS[0].source)
  solver.setParams(PRESETS[0].physics)
  solver.setActive(0)
  for (let k = 1; k <= solver.n; k += 3) { solver.setActive(k); solver.step(); solver.step() }
  solver.setActive(solver.n)
  for (let f = 0; f < 100; f++) solver.step()
  check(solver, 'scrub')
})

test('sewn-on, wrapped and worn pieces', () => {
  const grio = parsePattern(PRESETS.find((p) => p.key === 'grio').source)
  assert.deepEqual(grio.diagnostics, [])
  assert.equal(grio.parts.length, 10)
  const topo = buildTopology(grio)
  const solver = new YarnSolver(topo, layoutNodes(topo, grio))
  solver.setParams({ tension: 0.6, weight: 4, gravity: 0.15, stuffing: 0.4 })
  for (let i = 0; i < 300; i++) solver.step()
  assert.ok(solver.pos.every(Number.isFinite))
  for (let c = 0; c < solver.m; c++) {
    if (solver.ck[c] === 0) assert.equal(topo.nodes[solver.ca[c]].part, topo.nodes[solver.cb[c]].part)
  }
})

test('tutorial examples and the teddy bear parse and simulate cleanly', () => {
  const sources = [...LESSONS.filter((l) => l.example).map((l) => l.example), PRESETS.find((p) => p.key === 'teddy').source]
  for (const source of sources) {
    const pattern = parsePattern(source)
    assert.deepEqual(pattern.diagnostics, [], source.slice(0, 60))
    const topo = buildTopology(pattern)
    const solver = new YarnSolver(topo, layoutNodes(topo, pattern))
    for (let i = 0; i < 60; i++) solver.step()
    assert.ok(solver.pos.every(Number.isFinite))
  }
})
