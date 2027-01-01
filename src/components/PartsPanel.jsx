// Show or hide pieces in the viewport. Hidden pieces still take part in the physics.
export default function PartsPanel({ parts, hidden, onChange }) {
  const names = parts.map((p) => p.name)
  const toggle = (name) => {
    const next = new Set(hidden)
    if (!next.delete(name)) next.add(name)
    onChange(next)
  }
  return (
    <div className="parts-panel">
      <button type="button" className="chip self-start" onClick={() => onChange(new Set())}>Show all</button>
      {names.map((name, k) => (
        <div key={`${name}-${k}`} className="flex items-center justify-between gap-3">
          <label className="flex min-w-0 items-center gap-2">
            <input type="checkbox" checked={!hidden.has(name)} onChange={() => toggle(name)} />
            <span className="truncate">{name}</span>
          </label>
          <button type="button" className="chip" aria-label={`Show only ${name}`} onClick={() => onChange(new Set(names.filter((n) => n !== name)))}>Only</button>
        </div>
      ))}
    </div>
  )
}
