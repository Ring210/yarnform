import test from 'node:test'
import assert from 'node:assert/strict'
import { convertPatternText } from '../src/crochet/import/convert.js'
import { pagesToText } from '../src/crochet/import/pdfText.js'
import { parsePattern } from '../src/crochet/parser.js'

const errors = (r) => r.diagnostics.filter((d) => d.severity === 'error')

test('magic ring and basic rounds convert with zero linter errors', () => {
  const r = convertPatternText(`Body
Round 1: 6 sc in MR [6]
Round 2: inc in each st around [12]
R3: (sc, inc) x 6 [18]
Rounds 4-6: sc in each st around [18]
R7: (sc, dec) x 6 [12]
R8: dec x 6 [6]`)
  assert.match(r.text, /Rnd 1: mr, sc 6 \(6\)/)
  assert.match(r.text, /Rnds 4-6: sc around \(18\)/)
  assert.deepEqual(errors(r), [])
})

test('repeat-from-star computes its count from the previous round', () => {
  const r = convertPatternText(`Body
Rnd 1: 6 sc in magic ring (6)
Rnd 2: inc x 6 (12)
Rnd 3: *sc, inc; rep from * around (18)
Rnd 4: *2 sc, inc; repeat from * around (24)`)
  assert.match(r.text, /\[sc 1, inc\] x 6/)
  assert.match(r.text, /\[sc 2, inc\] x 6/)
  assert.deepEqual(errors(r), [])
})

test('make 2, flat piece, colour and unstuffed', () => {
  const r = convertPatternText(`Materials: cream yarn, red yarn. Worsted yarn.
Body
With cream yarn
Rnd 1: 6 sc in MR [6]
Rnd 2: inc x 6 [12]
Rnds 3-5: sc around [12]
Arms (make 2)
Rnd 1: 6 sc in MR [6]
Rnd 2: (sc, inc) x 3 [9]
Bandana (red)
Row 1: ch 21
Row 2: sc 20, ch 1, turn [20]
Row 3: dec, sc 16, dec, ch 1, turn [18]
Do not stuff.`)
  assert.match(r.text, /\[Part: Body\]/)
  assert.match(r.text, /\[Color: #F1E6CE\]/)
  assert.match(r.text, /\[Part: Arm\]/)
  assert.equal((r.text.match(/# CHECK: \[Attach/g) || []).length, 2)
  assert.match(r.text, /\[Part: Bandana, unstuffed\]/)
  assert.match(r.text, /\[Color: #C0392B\]/)
  assert.equal(r.settings.weight, 4)
  assert.deepEqual(errors(r), [])
})

test('UK terms convert only when stated or confirmed', () => {
  const stated = convertPatternText(`This pattern uses UK terms.
Body
Rnd 1: 6 dc in MR [6]
Rnd 2: 2 dc in each st around [12]`)
  assert.match(stated.text, /mr, sc 6/)
  assert.ok(stated.warnings.some((w) => /UK terms/.test(w)))

  const unstated = convertPatternText(`Body
Rnd 1: 6 htr in MR [6]`)
  assert.ok(unstated.warnings.some((w) => /UK terms/.test(w)))
  assert.doesNotMatch(unstated.text, /hdc 6/)

  const confirmed = convertPatternText(`Body
Rnd 1: 6 htr in MR [6]`, { uk: true })
  assert.match(confirmed.text, /hdc 6/)
})

test('unparsed lines and assembly guesses are kept and marked', () => {
  const r = convertPatternText(`Body
Rnd 1: 6 sc in MR [6]
Rnd 2: inc x 6 [12]
Dance a little jig while the yarn rests.
Assembly
Insert safety eyes between Rnds 1-2, 4 sts apart.
Sew the arms at Rnd 2.`)
  assert.match(r.text, /# UNPARSED: Dance a little jig/)
  assert.match(r.text, /# CHECK: eyes between Rnds 1-2, 4 sts apart/)
  assert.match(r.text, /\[Eye: rnd 2, angle -35\]/)
  assert.match(r.text, /# CHECK: from assembly/)
})

test('wrapped and hyphenated lines rejoin', () => {
  const r = convertPatternText(`Body
Rnd 1: 6 sc in MR [6]
Rnd 2: inc x 6
[12]
Rnd 3: (sc, inc) x
6 [18]`)
  assert.deepEqual(errors(r), [])
})

test('body section is ordered first', () => {
  const r = convertPatternText(`Hat
Rnd 1: 6 sc in MR [6]
Body
Rnd 1: 6 sc in MR [6]
Rnd 2: inc x 6 [12]`)
  assert.ok(r.text.indexOf('[Part: Body]') < r.text.indexOf('[Part: Hat'))
})

test('pdf pages: two columns, headers and page numbers', () => {
  const item = (str, x, y) => ({ str, x, y, width: str.length * 5, height: 10 })
  const page = (n) => ({
    width: 600, height: 800,
    items: [
      item('My Pattern', 40, 30),
      item('Body', 40, 100), item('Rnd 1: 6 sc in MR [6]', 40, 120),
      item('Rnd 2: inc x 6 [12]', 40, 140), item('Rnd 3: sc around [12]', 40, 160),
      item('Rnd 4: sc around [12]', 40, 180), item('Rnd 5: sc around [12]', 40, 200),
      item('Rnd 6: sc around [12]', 40, 220), item('Rnd 7: sc around [12]', 40, 240),
      item('Rnd 8: sc around [12]', 40, 260), item('Rnd 9: sc around [12]', 40, 280),
      item('Arms (make 2)', 340, 100), item('Rnd 1: 6 sc in MR [6]', 340, 120),
      item('Rnd 2: inc x 6 [12]', 340, 140), item('Rnd 3: sc around [12]', 340, 160),
      item('Rnd 4: sc around [12]', 340, 180), item('Rnd 5: sc around [12]', 340, 200),
      item('Rnd 6: sc around [12]', 340, 220), item('Rnd 7: sc around [12]', 340, 240),
      item('Rnd 8: sc around [12]', 340, 260), item('Rnd 9: sc around [12]', 340, 280),
      item(String(n), 290, 770),
    ],
  })
  const text = pagesToText([page(1), page(2), page(3)])
  assert.doesNotMatch(text, /My Pattern/)
  assert.ok(text.indexOf('Body') < text.indexOf('Arms'))
  const r = convertPatternText(text)
  assert.match(r.text, /\[Part: Arm\]/)
})

test('converted output parses through the real parser', () => {
  const r = convertPatternText(`Head
R1: 6 sc in MR (6 sts)
R2: 2 sc in each st around (12 sts)
R3: *sc, inc* rep around (18 sts)`)
  const parsed = parsePattern(r.text)
  assert.equal(parsed.total, 1 + 6 + 12 + 18) // +1 magic-ring node
})

test('post stitches, popcorn and tch joins parse', () => {
  const p = parsePattern(`Rnd 1: ch 10 (10)
Rnd 2: hdc 2, pc 1, hdc 7, sl st in tch, turn (10)
Rnd 3: ch 2, hdc 2, fptr in next 2 sts 2 rounds below, hdc 6, turn (10)
Rnd 4: hdc 2, fptr2tog over next 2 sts 2 rounds below, hdc 6 (9)`)
  assert.deepEqual(p.diagnostics.filter((d) => d.severity === 'error'), [])
})
