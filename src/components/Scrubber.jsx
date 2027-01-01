export default function Scrubber({ topo, value, playing, onChange, onPlay }) {
  const total = topo.nodes.length
  const node = value > 0 ? topo.nodes[value - 1] : null
  const round = node ? topo.rounds[node.round] : null
  return (
    <div className="scrubber">
      <button type="button" className="btn w-[4.5rem] shrink-0" onClick={onPlay} disabled={!total}>
        {playing ? 'Pause' : 'Play'}
      </button>
      <div className="min-w-0 flex-1">
        <input
          id="scrub" type="range" aria-label="Stitch scrubber" min={0} max={total} value={value}
          onChange={(e) => onChange(Number(e.target.value))} className="w-full"
        />
        <div className="flex justify-between gap-2 text-xs tabular-nums text-muted">
          <span>Stitch {value} of {total}</span>
          <span className="truncate">{node ? `${topo.parts?.length > 1 ? `${topo.parts[node.part].name} · ` : ''}${round.kind === 'row' ? 'Row' : 'Rnd'} ${round.number} · ${node.type}` : 'empty hook'}</span>
        </div>
      </div>
    </div>
  )
}
