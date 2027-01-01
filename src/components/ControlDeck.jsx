import { WEIGHTS } from '../physics/solver.js'

const percent = (v) => `${Math.round(v * 100)}%`

const SLIDERS = [
  { key: 'tension', label: 'Yarn tension', max: 1, step: 0.01, read: (v) => `${percent(v)} ${v < 0.35 ? 'loose' : v > 0.65 ? 'tight' : 'even'}` },
  { key: 'weight', label: 'Yarn weight', max: 6, step: 1, read: (v) => `${v} · ${WEIGHTS[v]}` },
  { key: 'gravity', label: 'Gravity / drape', max: 1, step: 0.01, read: percent },
  { key: 'stuffing', label: 'Stuffing pressure', max: 1, step: 0.01, read: percent },
]

export default function ControlDeck({ physics, onChange, onSettle, onReset, onFrame }) {
  return (
    <div className="border-t border-line bg-panel px-4 py-3">
      <h2 className="mb-2 text-sm font-semibold">Physics</h2>
      <div className="flex flex-col gap-2">
        {SLIDERS.map((s) => (
          <label key={s.key} htmlFor={s.key} className="grid grid-cols-[7.5rem_1fr] items-center gap-x-3 text-xs">
            <span className="text-muted">{s.label}</span>
            <span className="text-right tabular-nums">{s.read(physics[s.key])}</span>
            <input
              id={s.key} type="range" min={0} max={s.max} step={s.step} value={physics[s.key]}
              onChange={(e) => onChange({ ...physics, [s.key]: Number(e.target.value) })}
              className="col-span-2"
            />
          </label>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary flex-1" onClick={onSettle}>Settle / Relax Physics</button>
        <button type="button" className="btn" onClick={onReset}>Reset shape</button>
        <button type="button" className="btn" onClick={onFrame}>Frame</button>
      </div>
    </div>
  )
}
