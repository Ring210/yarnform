import { useEffect, useMemo, useRef } from 'react'
import { highlight } from './highlight.jsx'

export default function PatternEditor({ value, onChange, pattern, selectedLine, scrubLine }) {
  const scroller = useRef(null)
  const lines = value.split('\n')
  const problems = useMemo(() => {
    const map = {}
    for (const d of pattern.diagnostics) {
      if (!map[d.line] || d.severity === 'error') map[d.line] = d.severity
    }
    return map
  }, [pattern])

  const reveal = (line) => {
    const box = scroller.current
    const row = box?.querySelector(`[data-line="${line}"]`)
    if (!row) return
    const top = row.offsetTop
    if (top < box.scrollTop + 8 || top > box.scrollTop + box.clientHeight - 40) box.scrollTop = top - box.clientHeight / 2
  }
  useEffect(() => { if (selectedLine) reveal(selectedLine) }, [selectedLine])
  useEffect(() => { if (scrubLine) reveal(scrubLine) }, [scrubLine])

  const errors = pattern.diagnostics.filter((d) => d.severity === 'error').length
  const warnings = pattern.diagnostics.length - errors

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={scroller} className="code code-box relative min-h-0 flex-1 overflow-auto bg-well">
        <div className="relative w-full py-2" style={{ minWidth: 'max-content' }}>
          {lines.map((line, i) => {
            const n = i + 1
            const info = pattern.lines[n]
            const count = info?.counts[info.counts.length - 1]
            const bad = info && info.declared !== null && info.counts.some((c) => c !== info.declared)
            const state = selectedLine === n ? 'row-selected' : scrubLine === n ? 'row-scrub' : ''
            return (
              <div key={i} data-line={n} className={`code-row flex ${state}`}>
                <span className={`gutter-left ${problems[n] === 'error' ? 'text-bad' : problems[n] ? 'text-accent' : 'text-faint'}`}>
                  {problems[n] ? '● ' : ''}{n}
                </span>
                <pre className="code-text flex-1" aria-hidden="true">{highlight(line)}{'\u200b'}</pre>
                <span className={`gutter-right ${bad ? 'text-bad' : 'text-muted'}`} title={bad ? `Declared ${info.declared}` : 'Stitches in this round'}>
                  {info ? (bad ? `${count}≠${info.declared}` : count) : ''}
                  {info?.counts.length > 1 ? <span className="text-faint"> ×{info.counts.length}</span> : null}
                </span>
              </div>
            )
          })}
          <textarea
            id="pattern-source"
            aria-label="Crochet pattern"
            className="code-input"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onScroll={(e) => { e.target.scrollTop = 0; e.target.scrollLeft = 0 }}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            wrap="off"
          />
        </div>
      </div>
      <div className="border-t border-line px-4 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums text-muted">
          <span>{pattern.rounds.length} rounds</span>
          <span>{pattern.total} stitches</span>
          <span className={errors ? 'text-bad' : 'text-good'}>{errors ? `${errors} error${errors > 1 ? 's' : ''}` : 'Counts check out'}</span>
          {warnings > 0 && <span className="text-accent">{warnings} warning{warnings > 1 ? 's' : ''}</span>}
        </div>
        {pattern.diagnostics.length > 0 && (
          <ul className="mt-1 max-h-24 overflow-auto">
            {pattern.diagnostics.slice(0, 40).map((d, i) => (
              <li key={i}>
                <button type="button" onClick={() => reveal(d.line)} className="w-full py-0.5 text-left hover:underline">
                  <span className={d.severity === 'error' ? 'text-bad' : 'text-accent'}>Line {d.line}</span>
                  <span className="text-muted"> {d.message}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
