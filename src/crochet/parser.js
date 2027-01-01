// Deterministic parser + linter for written US crochet patterns.
//
//   line     := [label ':'] sequence [count]
//   label    := ('Rnd' | 'Round' | 'R' | 'Row') n ['-' m]
//   sequence := item (',' item)*
//   item     := group [times] | [n] stitch [n] ['around']
//   group    := '[' sequence ']' | '(' sequence ')'
//   times    := ('x' | '*' | '×') n | n 'times' | 'around'
//   count    := '(' n ['sts'] ')' | '[' n ']' | '=' n
import { STITCHES, DEFAULT_COLOR, MAX_STITCHES } from './stitches.js'

// Multi-word phrases are folded into single words before tokenising.
const PHRASES = [
  [/\bsl[\s-]*st\s+in\s+(the\s+)?tch\b/g, 'join'],
  [/\b(fptr|bptr)2tog\s+over\s+(the\s+)?next\s+2\s+sts?(\s+\d+\s+(rounds?|rows?)\s+below)?\b/g, '$1dec'],
  [/\b(fptr|bptr)\s+in\s+(the\s+)?next\s+(\d+)\s+sts?(\s+\d+\s+(rounds?|rows?)\s+below)?\b/g, '$1 $3'],
  [/\b(fptr|bptr)\s+in\s+(the\s+)?next\s+st(\s+\d+\s+(rounds?|rows?)\s+below)?\b/g, '$1'],
  [/\b(hdc|dc|sc)2tog\s+over\s+(the\s+)?next\s+2\s+sts?\b/g, '$1dec'], 
  [/\bmagic\s+(ring|circle)\b/g, 'mr'],
  [/\bsl[\s-]*st\s+(to\s+join|(in(to)?|to)\s+(the\s+)?(first|1st|top)(\s+(st|sc|dc|hdc|stitch|ch))?)\b/g, 'join'],
  [/\bslst\s+(to\s+join|(in(to)?|to)\s+(the\s+)?(first|1st|top)(\s+(st|sc|dc|hdc|stitch|ch))?)\b/g, 'join'],
  [/\b(sl[\s-]+st|slip\s+stitch)\b/g, 'slst'],
  [/\binv(isible)?[\s-]*dec\b/g, 'dec'],
  [/\b(sc2tog|sc[\s-]+dec|invdec)\b/g, 'dec'],
  [/\bsc[\s-]+inc\b/g, 'inc'],
  [/\b(hdc2tog|hdc[\s-]+dec)\b/g, 'hdcdec'],
  [/\b(dc2tog|dc[\s-]+dec)\b/g, 'dcdec'],
  [/\bhdc[\s-]+inc\b/g, 'hdcinc'],
  [/\bdc[\s-]+inc\b/g, 'dcinc'],
  [/\b2\s*sc\s+in\s+(the\s+)?next(\s+(st|stitch))?\b/g, 'inc'],
  [/\b2\s*hdc\s+in\s+(the\s+)?next(\s+(st|stitch))?\b/g, 'hdcinc'],
  [/\b2\s*dc\s+in\s+(the\s+)?next(\s+(st|stitch))?\b/g, 'dcinc'],
  [/\bin(to)?\s+(the\s+)?(mr|ring)\b/g, 'intoring'],
  [/\bin\s+each(\s+(st|stitch|sc|dc|hdc|ch))?(\s+(around|across))?\b/g, 'around'],
  [/\b(around|across)\b/g, 'around'],
  [/\bchain\b/g, 'ch'],
  [/\bskip\b/g, 'sk'],
]

const DIRECTIVE = /^\[\s*(color|colour|yarn|orient|shape|part|attach|wrap|wear|eye|nose|mouth)\s*:\s*([^\]]*)\]/i

// "rnd 22, angle -80, point 70" -> { rnd: 22, angle: -80, point: 70 }
function parsePlace(value, allowed, errors) {
  const out = {}
  for (const field of value.split(',')) {
    const m = field.trim().match(/^([a-z]+)\s*(-?\d+(?:\.\d+)?)$/i)
    if (!m || !allowed.includes(m[1].toLowerCase())) errors.push(`Expected ${allowed.map((a) => `"${a} N"`).join(', ')}; got "${field.trim()}"`)
    else out[m[1].toLowerCase()] = Number(m[2])
  }
  if (out.rnd === undefined) errors.push('Say which round of the first part to use, e.g. "rnd 12"')
  return out
}

function tokenize(text, errors) {
  const tokens = []
  let i = 0
  while (i < text.length) {
    const rest = text.slice(i)
    let m
    if ((m = rest.match(/^\s+/))) { i += m[0].length; continue }
    if ((m = rest.match(DIRECTIVE))) {
      tokens.push({ t: 'dir', key: m[1].toLowerCase().replace('colour', 'color'), value: m[2].trim() })
    } else if ((m = rest.match(/^[[(]/))) tokens.push({ t: 'open', v: m[0] })
    else if ((m = rest.match(/^[\])]/))) tokens.push({ t: 'close', v: m[0] })
    else if ((m = rest.match(/^(\*|×|x(?=\s*\d))/i))) tokens.push({ t: 'times' })
    else if ((m = rest.match(/^\d+/))) tokens.push({ t: 'num', v: parseInt(m[0], 10) })
    else if ((m = rest.match(/^[a-z]+(2tog)?/i))) tokens.push({ t: 'word', v: m[0].toLowerCase() })
    else if ((m = rest.match(/^=/))) tokens.push({ t: 'eq' })
    else if ((m = rest.match(/^[,;.:\-–—]/))) tokens.push({ t: 'sep', v: m[0] })
    else {
      errors.push(`Unexpected character "${rest[0]}"`)
      m = [rest[0]]
    }
    i += m[0].length
  }
  return tokens
}

// Pulls a trailing "(24)", "[24 sts]" or "= 24" off the token list.
function takeDeclaredCount(tokens) {
  let end = tokens.length
  while (end > 0 && (tokens[end - 1].t === 'dir' || (tokens[end - 1].t === 'sep'))) end--
  const at = (k) => tokens[end - k]
  const isSts = (tk) => tk && tk.t === 'word' && /^(st|sts|stitches)$/.test(tk.v)
  let n = 1
  if (at(n)?.t === 'close') {
    n++
    if (isSts(at(n))) n++
    const num = at(n)
    if (num?.t === 'num' && at(n + 1)?.t === 'open') {
      tokens.splice(end - n - 1, n + 1)
      return num.v
    }
    return null
  }
  if (isSts(at(n))) n++
  const num = at(n)
  if (num?.t === 'num' && at(n + 1)?.t === 'eq') {
    tokens.splice(end - n - 1, n + 1)
    return num.v
  }
  return null
}

const STITCH_WORDS = new Set(Object.keys(STITCHES))
const FILLER = new Set(['blo', 'flo', 'and', 'then', 'in', 'next', 'st', 'sts', 'stitch', 'stitches', 'the', 'times', 'rep', 'each'])

function parseSequence(tokens, state, errors, depth) {
  const items = []
  while (state.i < tokens.length) {
    const tk = tokens[state.i]
    if (tk.t === 'close') {
      if (depth === 0) { errors.push(`Unmatched "${tk.v}"`); state.i++; continue }
      return items
    }
    if (tk.t === 'sep' || tk.t === 'eq') { state.i++; continue }
    if (tk.t === 'dir') { items.push({ kind: 'dir', key: tk.key, value: tk.value }); state.i++; continue }
    if (tk.t === 'open') {
      state.i++
      const inner = parseSequence(tokens, state, errors, depth + 1)
      const closer = tokens[state.i]
      if (!closer || closer.t !== 'close') errors.push(`Missing closing bracket for "${tk.v}"`)
      else {
        if ((tk.v === '[') !== (closer.v === ']')) errors.push(`Bracket "${tk.v}" closed with "${closer.v}"`)
        state.i++
      }
      items.push({ kind: 'group', items: inner, ...parseMultiplier(tokens, state, errors) })
      continue
    }
    if (tk.t === 'num') {
      // "3 sc" form
      const next = tokens[state.i + 1]
      if (next?.t === 'word' && STITCH_WORDS.has(next.v)) {
        state.i += 2
        items.push({ kind: 'stitch', type: next.v, times: tk.v, ...parseSuffix(tokens, state) })
      } else if (next?.t === 'word' && next.v === 'times') {
        errors.push(`"${tk.v} times" has nothing to repeat`)
        state.i += 2
      } else {
        errors.push(`Stray number ${tk.v}`)
        state.i++
      }
      continue
    }
    if (tk.t === 'word') {
      const word = tk.v
      state.i++
      if (STITCH_WORDS.has(word)) {
        let times = 1
        if (tokens[state.i]?.t === 'num' && word !== 'mr') { times = tokens[state.i].v; state.i++ }
        const suffix = parseSuffix(tokens, state)
        if (!suffix.around && tokens[state.i]?.t === 'times') {
          const mult = parseMultiplier(tokens, state, errors)
          times *= mult.times
          suffix.around = mult.around
        }
        if (word === 'mr') {
          items.push({ kind: 'stitch', type: 'mr', times: 1 })
          // "mr 6" is shorthand for a ring with 6 sc
          if (tokens[state.i]?.t === 'num' && !(tokens[state.i + 1]?.t === 'word')) {
            items.push({ kind: 'stitch', type: 'sc', times: tokens[state.i].v })
            state.i++
          }
        } else items.push({ kind: 'stitch', type: word, times, ...suffix })
        continue
      }
      if (word === 'turn') { items.push({ kind: 'turn' }); continue }
      if (word === 'join') { items.push({ kind: 'join' }); continue }
      if (word === 'intoring') continue
      if (FILLER.has(word)) continue
      errors.push(`Unknown stitch or keyword "${word}"`)
      if (tokens[state.i]?.t === 'num') state.i++
      continue
    }
    if (tk.t === 'times') { errors.push('A multiplier needs a group or stitch before it'); state.i += 2; continue }
    state.i++
  }
  return items
}

function parseSuffix(tokens, state) {
  let around = false
  while (tokens[state.i]?.t === 'word' && ['around', 'intoring', 'st', 'sts'].includes(tokens[state.i].v)) {
    if (tokens[state.i].v === 'around') around = true
    state.i++
  }
  return { around }
}

function parseMultiplier(tokens, state, errors) {
  const tk = tokens[state.i]
  if (tk?.t === 'times') {
    const num = tokens[state.i + 1]
    if (num?.t !== 'num') { errors.push('Multiplier is missing its number'); state.i++; return { times: 1 } }
    state.i += 2
    if (tokens[state.i]?.t === 'word' && tokens[state.i].v === 'times') state.i++
    return { times: num.v }
  }
  if (tk?.t === 'num' && tokens[state.i + 1]?.t === 'word' && tokens[state.i + 1].v === 'times') {
    state.i += 2
    return { times: tk.v }
  }
  if (tk?.t === 'word' && tk.v === 'around') { state.i++; return { times: 1, around: true } }
  return { times: 1 }
}

// How many parent loops one pass through these items uses.
function consumption(items) {
  let total = 0
  for (const it of items) {
    if (it.kind === 'stitch') total += STITCHES[it.type].consume * it.times
    else if (it.kind === 'group') total += consumption(it.items) * it.times
  }
  return total
}

// Flattens groups and multipliers into a list of single stitches.
function expand(items, ctx) {
  for (const it of items) {
    if (ctx.ops.length > MAX_STITCHES) return
    if (it.kind === 'dir') applyDirective(it, ctx.style, ctx.pattern, ctx.line, ctx.errors)
    else if (it.kind === 'turn') ctx.ops.push({ type: 'turn' })
    else if (it.kind === 'join') continue
    else {
      let times = it.times
      if (it.around) {
        const per = it.kind === 'group' ? consumption(it.items) : STITCHES[it.type].consume
        const left = ctx.available - ctx.consumed
        if (ctx.ring) ctx.errors.push('"around" needs a previous round; give a number when working into a ring')
        else if (per <= 0) ctx.errors.push('"around" needs a stitch that works into the previous round')
        else {
          times = Math.max(0, Math.floor(left / per))
          if (left % per !== 0) ctx.warnings.push(`Repeat doesn't divide evenly: ${left % per} stitch(es) left over`)
        }
      }
      if (times > MAX_STITCHES) { ctx.errors.push(`Repeat count ${times} is too large`); times = MAX_STITCHES }
      for (let k = 0; k < times && ctx.ops.length <= MAX_STITCHES; k++) {
        if (it.kind === 'group') expand(it.items, ctx)
        else {
          ctx.ops.push({ type: it.type, color: ctx.style.color, yarn: ctx.style.yarn })
          ctx.consumed += STITCHES[it.type].consume
        }
      }
    }
  }
}

function applyDirective(dir, style, pattern, line, errors) {
  if (dir.key === 'color') {
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(dir.value)) style.color = dir.value.toLowerCase()
    else errors.push(`Color must be a hex value such as #E07A5F, got "${dir.value}"`)
  } else if (dir.key === 'yarn') style.yarn = dir.value || style.yarn
  else if (dir.key === 'orient') {
    const v = dir.value.toLowerCase()
    if (v === 'up' || v === 'down') pattern.orient = v
    else errors.push('Orient must be "up" or "down"')
  } else if (['part', 'attach', 'wrap', 'wear', 'eye', 'nose', 'mouth'].includes(dir.key)) {
    errors.push(`Put [${dir.key[0].toUpperCase()}${dir.key.slice(1)}: …] on its own line or before the round label`)
  } else if (dir.key === 'shape') {
    const v = dir.value.toLowerCase()
    if (v === 'square' || v === 'round') pattern.shape = v
    else errors.push('Shape must be "square" or "round"')
  }
}

const LABEL = /^\s*(rounds?|rnds?|rows?|r)\s*\.?\s*(\d+)(?:\s*[-–—]\s*(?:rounds?|rnds?|rows?|r)?\s*(\d+))?\s*[:.)]/i

// Each [Attach] makes one copy of its part ("make 2" = two attach lines).
function assembleParts(pattern, parts) {
  const worked = parts.map((p, k) => ({ ...p, source: k, rounds: pattern.rounds.slice(p.from, parts[k + 1]?.from ?? pattern.rounds.length) }))
    .filter((p) => p.rounds.length)
  const numbers = new Set(worked[0]?.rounds.map((r) => r.number))
  const report = (line, message) => pattern.diagnostics.push({ line, severity: 'error', message })
  const known = (place) => {
    if (place.rnd === undefined || numbers.has(place.rnd)) return true
    report(place.line, `The first part has no round ${place.rnd}`)
    return false
  }
  pattern.details = pattern.details.filter((d) => d.rnd !== undefined && known(d))

  const rounds = []
  let total = 0
  for (const [k, p] of worked.entries()) {
    const places = k ? p.attach.filter((a) => a.rnd !== undefined && known(a)) : []
    const size = p.rounds.reduce((s, r) => s + r.computed + (r.ops.some((o) => o.type === 'mr') ? 1 : 0), 0)
    for (let c = 0; c < Math.max(1, places.length); c++) {
      if (total + size > MAX_STITCHES) {
        report(p.rounds[0].line, `Pattern exceeds ${MAX_STITCHES} stitches; some parts are left out`)
        break
      }
      total += size
      const index = pattern.parts.length
      // a face detail disappears together with the part it was written in
      if (c === 0) for (const d of pattern.details) if (d.section === parts[p.source]) d.owner = index
      pattern.parts.push({
        name: places.length > 1 ? `${p.name} ${c + 1}` : p.name,
        stuffed: p.stuffed, attach: places[c] || null,
      })
      for (const r of p.rounds) rounds.push({ ...r, part: index })
    }
  }
  pattern.rounds = rounds
  pattern.total = total
}

export function parsePattern(source) {
  const pattern = { rounds: [], diagnostics: [], lines: {}, orient: null, shape: null, total: 0, parts: [], details: [] }
  // Pieces that are worked separately and sewn on. The first one is the base.
  let part = { name: 'Main', stuffed: true, attach: [], from: 0 }
  const parts = [part]
  const style = { color: DEFAULT_COLOR, yarn: 'Wool' }
  const lines = source.split('\n')
  let available = 0 // loops offered by the previous round
  let ringOpen = false // previous round was only a magic ring
  let lastNumber = 0
  let previousTurned = false
  let overflow = false

  for (let li = 0; li < lines.length && !overflow; li++) {
    const lineNo = li + 1
    let text = lines[li].replace(/\/\/.*$/, '')
    if (/^\s*#/.test(text) || !text.trim()) continue
    const errors = []
    const warnings = []
    const report = () => {
      for (const message of new Set(errors)) pattern.diagnostics.push({ line: lineNo, severity: 'error', message })
      for (const message of new Set(warnings)) pattern.diagnostics.push({ line: lineNo, severity: 'warning', message })
    }

    // Directives may sit before the label: "[Color: #fff] Rnd 2: ..."
    let m
    while ((m = text.trimStart().match(DIRECTIVE))) {
      const key = m[1].toLowerCase().replace('colour', 'color')
      const value = m[2].trim()
      if (key === 'part') {
        const [name, ...flags] = value.split(',').map((v) => v.trim())
        if (pattern.rounds.length > part.from) parts.push((part = { name: '', stuffed: true, attach: [], from: pattern.rounds.length }))
        part.name = name || `Part ${parts.length}`
        part.stuffed = !flags.some((f) => /^unstuffed$/i.test(f))
        available = 0
        ringOpen = false
        lastNumber = 0
        previousTurned = false
      } else if (key === 'attach' || key === 'wrap' || key === 'wear') {
        // attach: sew the open edge on; wrap: bend around the body; wear: sit on top
        const upward = /,\s*upward\b/i.test(value)
        const allowed = { attach: ['rnd', 'angle', 'point'], wrap: ['rnd', 'angle'], wear: ['rnd'] }[key]
        if (parts.length < 2) errors.push(`[${key}] belongs to a later [Part]; the first part is what things are sewn onto`)
        else part.attach.push({ mode: key, upward, angle: 0, point: 0, ...parsePlace(value.replace(/,\s*upward\b/i, ''), allowed, errors), line: lineNo })
      } else if (key === 'eye' || key === 'nose' || key === 'mouth') {
        pattern.details.push({ kind: key, angle: 0, out: 0, ...parsePlace(value, ['rnd', 'angle', 'out'], errors), line: lineNo, section: part })
      } else applyDirective({ key, value }, style, pattern, lineNo, errors)
      text = text.trimStart().slice(m[0].length)
    }
    if (!text.trim()) { report(); continue }

    let kind = null
    let from = null
    let to = null
    const label = text.match(LABEL)
    if (label) {
      kind = /^row/i.test(label[1]) ? 'row' : 'rnd'
      from = parseInt(label[2], 10)
      to = label[3] ? parseInt(label[3], 10) : from
      text = text.slice(label[0].length)
      if (from !== lastNumber + 1) warnings.push(`Expected ${kind === 'row' ? 'Row' : 'Rnd'} ${lastNumber + 1}, found ${from}`)
      if (to < from) { errors.push('Round range runs backwards'); to = from }
      if (to - from > 200) { errors.push('Round range is longer than 200'); to = from + 200 }
    }

    // Lower-case outside directives, then fold phrases.
    let normal = text.split(/(\[\s*(?:color|colour|yarn|orient|shape|part|attach|wrap|wear|eye|nose|mouth)\s*:[^\]]*\])/i)
      .map((part, k) => {
        if (k % 2 === 1) return part
        let out = part.toLowerCase()
        for (const [re, sub] of PHRASES) out = out.replace(re, sub)
        return out
      })
      .join('')
    const intoRing = /\bintoring\b/.test(normal)
    const tokens = tokenize(normal, errors)
    const declared = takeDeclaredCount(tokens)
    const state = { i: 0 }
    const items = parseSequence(tokens, state, errors, 0)

    const repeats = from === null ? 1 : to - from + 1
    for (let rep = 0; rep < repeats && !overflow; rep++) {
      const number = from === null ? lastNumber + 1 : from + rep
      const foundation = pattern.rounds.length === part.from
      const hasRing = items.some((it) => it.kind === 'stitch' && it.type === 'mr') || (foundation && intoRing)
      const ring = hasRing || ringOpen
      const ctx = {
        ops: [], consumed: 0, available, ring, style, pattern, line: lineNo, errors, warnings,
      }
      expand(items, ctx)
      let ops = ctx.ops
      if (!ops.length) continue // only directives on this line

      if (hasRing && !ops.some((o) => o.type === 'mr')) ops.unshift({ type: 'mr', color: style.color, yarn: style.yarn })

      const turnAt = ops.findIndex((o) => o.type === 'turn')
      const isRow = kind === 'row' || turnAt >= 0 || (kind === null && previousTurned)
      const firstReal = ops.findIndex((o) => o.type !== 'turn')
      const turnsAtStart = turnAt >= 0 && ops.slice(0, turnAt).every((o) => o.type === 'ch')
      const turnsAtEnd = turnAt >= 0 && !turnsAtStart
      ops = ops.filter((o) => o.type !== 'turn')
      if (firstReal < 0 || !ops.length) continue

      // In flat rows, chains at either edge are turning chains, not stitches.
      if (isRow && !foundation) {
        let a = 0
        let b = ops.length
        while (a < b && ops[a].type === 'ch') a++
        while (b > a && ops[b - 1].type === 'ch') b--
        if (a < b) ops = ops.slice(a, b)
      }

      const consumed = ops.reduce((s, o) => s + STITCHES[o.type].consume, 0)
      const computed = ops.reduce((s, o) => s + STITCHES[o.type].produce, 0)

      if (foundation && !hasRing && ops.some((o) => o.type !== 'ch')) {
        errors.push('Nothing to work into yet. Start the pattern with "mr" or a chain')
      } else if (!ring && !foundation) {
        if (consumed > available) errors.push(`${label ? (isRow ? 'Row' : 'Rnd') + ' ' + number + ' w' : 'W'}orks into ${consumed} stitches, but only ${available} are available`)
        else if (consumed < available) warnings.push(`${available - consumed} stitch(es) from the round below left unworked`)
      }
      if (declared !== null && declared !== computed) {
        errors.push(`Stitch count mismatch: line says ${declared}, stitches make ${computed}`)
      }

      pattern.total += computed + (ops.some((o) => o.type === 'mr') ? 1 : 0)
      if (pattern.total > MAX_STITCHES) {
        errors.push(`Pattern exceeds ${MAX_STITCHES} stitches; the rest is ignored`)
        overflow = true
        break
      }

      pattern.rounds.push({
        number, line: lineNo, kind: isRow ? 'row' : 'rnd', ops, declared, computed,
        intoRing: ring, turnsAtStart, turnsAtEnd,
      })
      const info = pattern.lines[lineNo] || { counts: [], declared }
      info.counts.push(computed)
      pattern.lines[lineNo] = info

      ringOpen = hasRing && computed === 0
      available = computed
      lastNumber = number
      previousTurned = turnsAtEnd
    }
    report()
  }
  assembleParts(pattern, parts)
  if (!pattern.rounds.length && !pattern.diagnostics.length) {
    pattern.diagnostics.push({ line: 1, severity: 'warning', message: 'No rounds yet. Try "Rnd 1: mr, sc 6 (6)"' })
  }
  return pattern
}
