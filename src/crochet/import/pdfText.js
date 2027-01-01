// Rebuild reading-order lines from pdf.js text items.
// Pure: input is [{ width, height, items: [{ str, x, y, width }] }] per page
// (y measured from the top). Handles two-column pages, and drops repeated
// headers/footers and bare page numbers.

function linesFromItems(items) {
  const sorted = [...items].filter((i) => i.str && i.str.trim())
    .sort((a, b) => (a.y - b.y) || (a.x - b.x))
  const lines = []
  for (const item of sorted) {
    const last = lines[lines.length - 1]
    if (last && Math.abs(item.y - last.y) <= Math.max(2, item.height * 0.5)) {
      last.items.push(item)
    } else {
      lines.push({ y: item.y, items: [item] })
    }
  }
  return lines.map((line) => {
    const parts = line.items.sort((a, b) => a.x - b.x)
    let text = ''
    let prevEnd = null
    for (const p of parts) {
      if (prevEnd !== null && p.x - prevEnd > 1.5 && !text.endsWith(' ') && !p.str.startsWith(' ')) text += ' '
      text += p.str
      prevEnd = p.x + (p.width || 0)
    }
    return { y: line.y, x: parts[0].x, text: text.replace(/\s+/g, ' ').trim() }
  }).filter((l) => l.text)
}

function pageLines(page) {
  const { width, items } = page
  // Two columns? Look for a vertical gutter near the middle that few
  // items cross, with substantial text on both sides.
  const mid = width / 2
  const left = items.filter((i) => i.x + (i.width || 0) <= mid + width * 0.04)
  const right = items.filter((i) => i.x >= mid - width * 0.04)
  const crossing = items.length - new Set([...left, ...right]).size
  if (left.length > 8 && right.length > 8 && crossing <= items.length * 0.15) {
    return [...linesFromItems(left), ...linesFromItems(right)]
  }
  return linesFromItems(items)
}

export function pagesToText(pages) {
  const perPage = pages.map(pageLines)
  // Headers/footers: same line at a similar y on at least half the pages.
  const counts = new Map()
  for (const lines of perPage) {
    for (const key of new Set(lines.map((l) => l.text))) {
      counts.set(key, (counts.get(key) || 0) + 1)
    }
  }
  const repeated = new Set([...counts].filter(([, n]) => pages.length > 2 && n >= Math.ceil(pages.length / 2)).map(([k]) => k))
  const out = []
  perPage.forEach((lines, pageIdx) => {
    for (const line of lines) {
      if (/^(page\s*)?\d{1,3}(\s*\/\s*\d{1,3})?$/i.test(line.text)) continue
      const nearEdge = line.y < pages[pageIdx].height * 0.08 || line.y > pages[pageIdx].height * 0.92
      if (nearEdge && repeated.has(line.text)) continue
      out.push(line.text)
    }
    out.push('')
  })
  return out.join('\n').trim()
}
