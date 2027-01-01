import { STITCHES } from '../crochet/stitches.js'

function Links({ title, ids, nodes, onSelect, dot }) {
  return (
    <div>
      <div className="mb-1 flex items-center gap-1.5 text-muted">
        <span className="h-2 w-2 rounded-full" style={{ background: dot }} />{title}
      </div>
      {ids.length ? (
        <div className="flex flex-wrap gap-1">
          {ids.map((id) => (
            <button key={id} type="button" className="chip" onClick={() => onSelect(id)}>
              #{id + 1} {nodes[id].type}
            </button>
          ))}
        </div>
      ) : <span className="text-faint">none</span>}
    </div>
  )
}

export default function Inspector({ id, topo, reading, onSelect, onClose }) {
  const node = topo.nodes[id]
  if (!node) return null
  const round = topo.rounds[node.round]
  const signed = (v) => `${v >= 0 ? '+' : ''}${v.toFixed(3)}`
  return (
    <aside className="inspector" aria-label="Stitch inspector">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-sm font-semibold">Stitch #{id + 1}: {STITCHES[node.type].label}</div>
          <div className="text-muted">
            {topo.parts?.length > 1 && `${topo.parts[node.part].name} · `}
            {round.kind === 'row' ? 'Row' : 'Rnd'} {round.number}
            {node.type !== 'mr' && `, ${round.stitches.indexOf(id) + 1} of ${round.stitches.length}`}, line {node.line}
          </div>
        </div>
        <button type="button" className="chip" onClick={onClose} aria-label="Close inspector">✕</button>
      </div>
      <div className="flex items-center gap-2">
        <span className="h-3 w-3 rounded-sm" style={{ background: node.color }} />
        <span>{node.yarn}</span><span className="text-muted tabular-nums">{node.color}</span>
      </div>
      <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 tabular-nums">
        <dt className="text-muted">Strand tension</dt><dd>{reading ? signed(reading.yarn) : '…'}</dd>
        <dt className="text-muted">Loop tension</dt><dd>{reading ? signed(reading.height) : '…'}</dd>
        <dt className="text-muted">Mean strain</dt><dd>{reading ? `${signed(reading.strain * 100).slice(0, -1)}%` : '…'}</dd>
      </dl>
      <div className="text-faint">Relative force units. Positive means stretched.</div>
      <Links title="Worked into (parents)" ids={node.parents} nodes={topo.nodes} onSelect={onSelect} dot="#ff7ac8" />
      <Links title="Worked from it (children)" ids={node.children.slice(0, 12)} nodes={topo.nodes} onSelect={onSelect} dot="#59d6ff" />
    </aside>
  )
}
