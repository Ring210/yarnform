// Deterministic converter: written crochet pattern text -> Yarnform notation.
// Pure functions, no network, no AI. Anything not understood is kept as
// "# UNPARSED: ..." and every guessed assembly value is marked "# CHECK:".
import { parsePattern } from '../parser.js'
import { MAX_STITCHES } from '../stitches.js'

export const COLOR_HEX = {
  cream: '#F1E6CE', ivory: '#FFFFF0', white: '#FFFFFF', black: '#222222',
  brown: '#8B5A2B', 'dark brown': '#4A2C17', 'dk brown': '#4A2C17', tan: '#D2B48C',
  beige: '#E8DCC3', red: '#C0392B', pink: '#F2A7BB', 'hot pink': '#E75480',
  orange: '#EE964B', yellow: '#F4D35E', gold: '#D4A72C', green: '#81B29A',
  'dark green': '#2E6B4F', mint: '#B8E3C5', teal: '#3C7A89', blue: '#4A6FA5',
  'light blue': '#A8C8E8', navy: '#24365E', purple: '#7D5BA6', lavender: '#C3B2E0',
  grey: '#9AA3AD', gray: '#9AA3AD', 'light grey': '#D3D8DE', 'light gray': '#D3D8DE',
  peach: '#F6C6A5', coral: '#E07A5F', burgundy: '#7B2D3B', mustard: '#D9A441',
}
const COLOR_NAMES = Object.keys(COLOR_HEX).sort((a, b) => b.length - a.length)

const PART_WORDS = /^(body|head|torso|arm|arms|leg|legs|ear|ears|tail|hat|cap|muzzle|snout|nose|wing|wings|foot|feet|boot|boots|shoe|shoes|vest|dress|skirt|bandana|scarf|belt|buckle|bow|flower|leaf|horn|horns|fin|fins|beak|cheek|cheeks|hair|base|panel|square|sleeve|sleeves|pocket|strap|handle|lid|bottom|top)\b/i
const SKIP_SECTIONS = /^(materials?|supplies|abbreviations?|notes?|gauge|tension|size|finished size|hook|yarn|stuffing|eyes?|you will need|tools?|pattern notes?|before you begin|copyright)\b/i
const ASSEMBLY = /^(assembly|finishing|sewing|putting (it )?together|making up)\b/i

const LABEL = /^(?:rnd|round|r|row)s?\s*(\d+)\s*(?:[-–—~]\s*(\d+))?\s*[:.)]\s*/i
const isRowLabel = (s) => /^rows?\b/i.test(s)

function titleCase(s) {
  return s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).trim()
}

// Join hyphenated and wrapped lines back together.
export function joinWrappedLines(rawLines) {
  const out = []
  for (const raw of rawLines) {
    const line = raw.replace(/\s+/g, ' ').trim()
    if (!line) { out.push(''); continue }
    const prev = out[out.length - 1]
    if (prev && /[a-z]-$/i.test(prev) && /^[a-z]/i.test(line)) {
      out[out.length - 1] = prev.slice(0, -1) + line
      continue
    }
    // Continuation of a round line: previous line is a labelled round with
    // no closing count yet, and this line starts with stitch words.
    const prevIsRound = prev && LABEL.test(prev)
    const prevClosed = prev && /[(\[]\s*\d+\s*(sts?|stitches)?\s*[)\]]\s*\.?$/.test(prev)
    const startsStitch = /^(\*|\(|\[)?\s*(sc|inc|dec|hdc|dc|ch|sl|sk|fpdc|bpdc|rep|repeat|turn|blo|flo)\b/i.test(line) || /^[\[(]?\d+\s*(sts?)?[\])]?\s*$/.test(line) || /^\d+\s*[(\[]\d+/.test(line)
    if (prevIsRound && !prevClosed && startsStitch && !LABEL.test(line)) {
      out[out.length - 1] = `${prev} ${line}`
      continue
    }
    out.push(line)
  }
  return out
}

function detectHeading(line) {
  // "Arms (make 2)", "ARM (make 2):", "Head:", "Body - cream"
  let s = line.replace(/[:：]\s*$/, '').trim()
  let make = 1
  const mm = s.match(/\(?\bmake\s+(\d+)\b\)?/i)
  if (mm) { make = parseInt(mm[1], 10); s = s.replace(mm[0], '').trim() }
  s = s.replace(/\(\s*\)/g, '').replace(/[-–—:,]\s*$/, '').trim()
  if (!s || s.length > 40 || /\d+\s*(sc|dc|hdc|ch)\b/i.test(s)) return null
  const bare = s.replace(/\s*\([^)]*\)\s*$/, '').trim()
  const words = bare.split(/\s+/)
  if (words.length > 4) return null
  if (PART_WORDS.test(bare) || (words.length <= 3 && /^[A-Z][A-Za-z' -]*$/.test(bare) && /:$/.test(line.trim()))) {
    // colour hint in parentheses, e.g. "Hat (brown)"
    const colour = (s.match(/\(([^)]*)\)/) || [])[1] || ''
    const name = titleCase(bare.replace(/\s+(make|in|with)$/i, ''))
    return { name: name.replace(/s$/i, (m) => (make > 1 ? '' : m)) || name, make, colour: colour.toLowerCase() }
  }
  return null
}

// Estimate stitches consumed by a repeat group, to compute "rep around" counts.
function groupConsume(group) {
  let total = 0
  for (const part of group.split(',')) {
    const p = part.trim().toLowerCase()
    let m
    if ((m = p.match(/^(\d+)\s*(sc|hdc|dc|ch|slst|sk)$/)) || (m = p.match(/^(sc|hdc|dc|ch|slst|sk)\s+(\d+)$/))) {
      const n = parseInt(m[1], 10) || parseInt(m[2], 10)
      const kind = m[2].match(/^\d+$/) ? m[1] : m[2]
      total += kind === 'ch' ? 0 : n
    } else if (/^(inc|hdc inc|dc inc)$/.test(p)) total += 1
    else if (/^(dec|sc2tog|invdec|hdc dec|dc dec)$/.test(p)) total += 2
    else if (/^(sc|hdc|dc|fpdc|bpdc|sk)$/.test(p)) total += 1
    else if (/^ch$/.test(p)) total += 0
    else return null
  }
  return total
}

function normalizeBody(body, prevCount, warnings, uk) {
  let checkRepeat = false
  let s = ` ${body.trim()} `
  // counts: [24], (24 sts), = 24 sts -> (24)
  let count = null
  s = s.replace(/[(\[]\s*(\d+)\s*(?:sts?|stitches)?\s*[)\]]\s*\.?\s*$/, (m, n) => { count = parseInt(n, 10); return ' ' })
  s = s.replace(/=\s*(\d+)\s*(?:sts?|stitches)?\s*\.?\s*$/, (m, n) => { count = parseInt(n, 10); return ' ' })

  s = s.toLowerCase()
  s = s
    .replace(/\bsc2tog\b/g, 'dec').replace(/\binv(?:isible)?[\s-]*dec\b/g, 'dec')
    .replace(/\bhdc2tog\b/g, 'hdc dec').replace(/\bdc2tog\b/g, 'dc dec')
    .replace(/\bsl(?:ip)?[\s-]*st(?:itch)?\b/g, 'slst')
    .replace(/\bmagic (?:ring|circle)\b/g, 'mr')
    .replace(/\bchain\b/g, 'ch')
    .replace(/(\d+)\s*(sc|hdc|dc)\s+in\s+(?:the\s+)?(?:mr|magic ring|ring)\b/g, 'mr, $2 $1')
    .replace(/\b2\s+(sc|hdc|dc)\s+in\s+each\s+(?:st|stitch)?\s*(?:around|across)?\b/g, (m, k) => (k === 'sc' ? 'inc' : `${k} inc`) + ' around')
    .replace(/\b(sc|hdc|dc|inc|dec)\s+in\s+each\s+(?:st|stitch|sc|dc|hdc)?\s*(?:around|across)?\b/g, '$1 around')
    .replace(/\bin\s+each\s+(?:st|stitch)\s+(?:around|across)\b/g, 'around')
    .replace(/\bjoin(?:\s+with\s+(?:a\s+)?slst)?(?:\s+to\s+(?:the\s+)?(?:first|1st|top)[^,.]*)?/g, 'slst')
    .replace(/\bfast(?:en)?\s+off\b/g, 'FO_MARKER')
    .replace(/\bdo not turn\b/g, '')
    .replace(/\bturn(?:ing)?\b/g, 'turn')

  // "*sc, inc; rep from * around" / "repeat from * around"
  const rep = s.match(/\*\s*([^*;]+?)\s*(?:\*|[;,])?\s*(?:rep(?:eat)?\s+(?:from\s+)?\*?\s*(?:around|across|to\s+end)|around)\b/)
  if (rep) {
    const group = rep[1].trim().replace(/,\s*$/, '')
    const consume = groupConsume(group)
    let n = null
    if (consume && prevCount && prevCount % consume === 0) n = prevCount / consume
    else if (consume && count) {
      // solve from produced count if possible: produce = prev + (inc-dec) per group
      const incs = (group.match(/\binc\b/g) || []).length
      const decs = (group.match(/\bdec\b/g) || []).length
      if (incs !== decs) n = Math.round((count - (prevCount || 0)) / (incs - decs)) || null
    }
    if (n && n > 0) s = s.replace(rep[0], `[${group}] x ${n}`)
    else {
      warnings.push(`Could not compute repeat count for "*${group}; rep around" — left as a comment to check.`)
      s = s.replace(rep[0], `[${group}] x 1`)
      checkRepeat = true
    }
  }
  // "(sc, inc) x 6" / "(sc, inc) 6 times" -> "[sc 1, inc] x 6"
  s = s.replace(/\(([^()]*)\)\s*(?:x|×|\*)\s*(\d+)/g, (m, g, n) => `[${g.trim()}] x ${n}`)
  s = s.replace(/\(([^()]*)\)\s+(\d+)\s+times/g, (m, g, n) => `[${g.trim()}] x ${n}`)
  s = s.replace(/\[([^\]]*)\]\s+(\d+)\s+times/g, (m, g, n) => `[${g.trim()}] x ${n}`)
  // "2 sc" -> "sc 2", bare stitch in a group -> "sc 1"
  s = s.replace(/\b(\d+)\s+(sc|hdc|dc|ch|slst|sk|fpdc|bpdc)\b/g, '$2 $1')
  s = s.replace(/([[,]\s*)(sc|hdc|dc)(?=\s*(?:,|\]))/g, '$1$2 1')
  s = s.replace(/\s+/g, ' ').replace(/\s*,\s*/g, ', ').replace(/,\s*$/, '').trim()
  s = s.replace(/FO_MARKER/g, '').replace(/,\s*,/g, ',').replace(/^,\s*|\s*,$/g, '').trim()
  if (count !== null) s += ` (${count})`
  return { body: s, count, checkRepeat }
}

function ukConvert(body) {
  // placeholder-safe UK -> US
  return body
    .replace(/\bhtr\b/gi, '\u0001').replace(/\bdtr\b/gi, '\u0002')
    .replace(/\btr\b/gi, '\u0003').replace(/\bdc\b/gi, '\u0004')
    .replace(/\u0001/g, 'hdc').replace(/\u0002/g, 'dc')
    .replace(/\u0003/g, 'dc').replace(/\u0004/g, 'sc')
    .replace(/\bss\b/gi, 'slst')
}

export function convertPatternText(rawText, options = {}) {
  const warnings = []
  const colors = {}
  const settings = {}
  const text = String(rawText || '').replace(/\r\n?/g, '\n')
  const ukStated = /\b(uk|british)\s+(terms|terminology|crochet terms)\b/i.test(text)
  const usStated = /\b(us|american)\s+(terms|terminology|crochet terms)\b/i.test(text)
  let uk = options.uk
  if (uk === undefined) {
    uk = ukStated
    if (ukStated) warnings.push('Pattern states UK terms — converted dc→sc, htr→hdc, tr→dc. Untick "UK terms" in review if that is wrong.')
    else if (!usStated && /\b(htr|dtr)\b/i.test(text)) {
      warnings.push('Found htr/dtr, which usually means UK terms, but the pattern does not say so. Not converted — tick "UK terms" in review if needed.')
    }
  }

  // yarn weight / stuffing notes -> slider suggestions + comments
  const weightMap = { lace: 0, fingering: 1, sock: 1, sport: 2, dk: 3, 'double knit': 3, worsted: 4, aran: 4, bulky: 5, chunky: 5, 'super bulky': 6 }
  const wm = text.match(/\b(super bulky|worsted|fingering|sport|bulky|chunky|aran|lace|dk)\b[^.\n]{0,20}\byarn\b|\byarn\b[^.\n]{0,20}\b(super bulky|worsted|fingering|sport|bulky|chunky|aran|lace|dk)\b/i)
  if (wm) settings.weight = weightMap[(wm[1] || wm[2]).toLowerCase()]
  if (/stuff\s+(firmly|tightly|well)/i.test(text)) settings.stuffing = 0.7
  else if (/lightly\s+stuff|stuff\s+lightly/i.test(text)) settings.stuffing = 0.3

  const lines = joinWrappedLines(text.split('\n'))
  const sections = []
  let section = { name: null, make: 1, colour: '', lines: [], unstuffed: false, assembly: [] }
  sections.push(section)
  let mode = 'pattern' // pattern | skip | assembly
  const headerComments = []

  const noteColor = (name) => {
    const key = name.toLowerCase()
    if (COLOR_HEX[key] && !colors[key]) colors[key] = COLOR_HEX[key]
    return COLOR_HEX[key]
  }

  for (const line of lines) {
    if (!line) continue
    if (/^\s*(page\s*)?\d{1,3}\s*$/i.test(line)) continue // page number
    if (SKIP_SECTIONS.test(line) && !LABEL.test(line)) {
      mode = 'skip'
      headerComments.push(`# ${line}`)
      // colour definitions in materials: "Cream yarn", "Color A: red"
      for (const name of COLOR_NAMES) if (new RegExp(`\\b${name}\\b`, 'i').test(line)) noteColor(name)
      continue
    }
    if (ASSEMBLY.test(line) && !LABEL.test(line)) { mode = 'assembly'; continue }
    const heading = !LABEL.test(line) ? detectHeading(line) : null
    if (heading) {
      mode = 'pattern'
      section = { ...heading, lines: [], unstuffed: false, assembly: [] }
      sections.push(section)
      continue
    }
    if (mode === 'skip') {
      headerComments.push(`# ${line}`)
      for (const name of COLOR_NAMES) if (new RegExp(`\\b${name}\\b`, 'i').test(line)) noteColor(name)
      continue
    }
    if (mode === 'assembly') { section.assembly.push(line); continue }
    section.lines.push(line)
  }

  // Assembly lines anywhere (also inside sections) are pulled out.
  const assemblyLines = []
  for (const sec of sections) {
    assemblyLines.push(...sec.assembly)
    sec.lines = sec.lines.filter((line) => {
      if (/\b(sew|attach|embroider|insert|place|pin)\b/i.test(line) && !LABEL.test(line)) {
        assemblyLines.push(line)
        return false
      }
      return true
    })
  }

  // Order: body-like section first, then the rest in original order.
  const named = sections.filter((s) => s.name || s.lines.length)
  const bodyIdx = named.findIndex((s) => /^(body|torso|head and body|main)$/i.test(s.name || ''))
  if (bodyIdx > 0) named.unshift(named.splice(bodyIdx, 1)[0])

  const out = []
  if (headerComments.length) out.push(...headerComments.slice(0, 30), '')
  if (settings.weight !== undefined) out.push(`# Yarn weight note: slider suggestion ${settings.weight}`)
  if (settings.stuffing !== undefined) out.push(`# Stuffing note: slider suggestion ${settings.stuffing}`)

  const partNames = []
  named.forEach((sec, secIdx) => {
    const isFirst = secIdx === 0
    const name = sec.name || (isFirst ? 'Body' : `Part ${secIdx + 1}`)
    partNames.push(name)
    const unstuffed = sec.lines.some((l) => /do not stuff|don'?t stuff|no stuffing|unstuffed/i.test(l))
      || /hat|bandana|vest|belt|scarf|dress|skirt/i.test(name)
    if (named.length > 1 || sec.name) out.push(`[Part: ${name}${unstuffed && !isFirst ? ', unstuffed' : ''}]`)
    if (sec.colour) {
      const hex = noteColor(sec.colour)
      if (hex) out.push(`[Color: ${hex}]`)
    }
    let prevCount = null
    for (const line of sec.lines) {
      if (/^(stuff|fill)\b/i.test(line) || /do not stuff|don'?t stuff|fasten off|fo\b|weave in|leave a (long )?tail/i.test(line) && !LABEL.test(line)) {
        out.push(`# ${line}`)
        continue
      }
      const colourLine = line.match(/^(?:with|using|change to|switch to|join)\s+(?:the\s+)?([a-z ]+?)(?:\s+yarn)?\s*[:.]?$/i)
      if (colourLine && COLOR_HEX[colourLine[1].trim().toLowerCase()]) {
        const cname = colourLine[1].trim().toLowerCase()
        out.push(`[Color: ${noteColor(cname)}]`)
        continue
      }
      const label = line.match(LABEL)
      if (!label) {
        // a stitch line with no label, e.g. "sc in each st around (24)"
        if (/\b(sc|inc|dec|hdc|dc|mr|ch)\b/i.test(line) && line.length < 120) {
          const { body, count } = normalizeBody(uk ? ukConvert(line) : line, prevCount, warnings, false)
          out.push(body)
          if (count) prevCount = count
        } else {
          out.push(`# UNPARSED: ${line}`)
        }
        continue
      }
      const row = isRowLabel(line)
      const from = parseInt(label[1], 10)
      const to = label[2] ? parseInt(label[2], 10) : null
      const rest = line.slice(label[0].length)
      // colour change inside a round line: keep the round, note the colour
      const { body, count, checkRepeat } = normalizeBody(uk ? ukConvert(rest) : rest, prevCount, warnings, false)
      const labelOut = to && to !== from
        ? `${row ? 'Rows' : 'Rnds'} ${from}-${to}:`
        : `${row ? 'Row' : 'Rnd'} ${from}:`
      out.push(`${labelOut} ${body}`)
      if (checkRepeat) out.push('# CHECK: repeat count above could not be computed')
      if (count) prevCount = count
    }
    if (sec.make > 1 && !isFirst) {
      for (let k = 0; k < sec.make; k++) {
        out.push(`# CHECK: [Attach: rnd ?, angle ?]  (copy ${k + 1} of ${sec.make} — set where it sews on)`)
      }
      warnings.push(`"${name}" is make ${sec.make}: add one [Attach] line per copy (placeholders are commented at the end of the part).`)
    }
    out.push('')
  })

  // Assembly suggestions, inserted as CHECK comments (never silently applied
  // with invented numbers, except eyes where the pattern gives the round).
  const suggestions = []
  for (const line of assemblyLines) {
    let m
    if ((m = line.match(/eyes?\b.*?(?:between\s+)?(?:rnds?|rounds?)\s*(\d+)(?:\s*[-–]\s*(\d+))?(?:.*?(\d+)\s*sts?\s+apart)?/i))) {
      const rnd = m[2] ? parseInt(m[2], 10) : parseInt(m[1], 10)
      suggestions.push(`# CHECK: eyes between Rnds ${m[1]}${m[2] ? `-${m[2]}` : ''}${m[3] ? `, ${m[3]} sts apart` : ''} — suggested, verify angles:`)
      suggestions.push(`[Eye: rnd ${rnd}, angle -35]`)
      suggestions.push(`[Eye: rnd ${rnd}, angle 35]`)
    } else if ((m = line.match(/\b(?:sew|attach|pin)\b[^.]*?\b(arms?|legs?|ears?|tail|muzzle|nose|wings?|feet|boots?|hat)\b[^.]*?(?:at|on|to)\s+(?:rnd|round)\s*(\d+)/i))) {
      suggestions.push(`# CHECK: from assembly "${line}" — suggested:`)
      suggestions.push(`# [Attach: rnd ${m[2]}, angle ?]  (in the ${m[1]} part)`)
    } else if (/\bhat\b/i.test(line) && (m = line.match(/(?:rnd|round)\s*(\d+)/i))) {
      suggestions.push(`# CHECK: from assembly "${line}" — suggested [Wear: rnd ${m[1]}] in the hat part`)
    } else {
      suggestions.push(`# UNPARSED (assembly): ${line}`)
    }
  }
  if (suggestions.length) {
    warnings.push('Assembly text was turned into # CHECK suggestions at the end — move/verify them before relying on the shape.')
    out.push('# ---- assembly suggestions ----', ...suggestions)
  }

  const converted = out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'
  const parsed = parsePattern(converted)
  const diagnostics = parsed.diagnostics
  if (parsed.total > MAX_STITCHES) {
    warnings.push(`Converted pattern is ${parsed.total} stitches, over the ${MAX_STITCHES} limit — some parts will be left out.`)
  }
  return { text: converted, warnings, colors, settings, diagnostics, total: parsed.total, uk }
}
