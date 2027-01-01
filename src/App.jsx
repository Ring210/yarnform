import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { parsePattern } from './crochet/parser.js'
import { PRESETS } from './crochet/presets.js'
import { YarnEngine } from './render/engine.js'
import PatternEditor from './components/PatternEditor.jsx'
import ControlDeck from './components/ControlDeck.jsx'
import Inspector from './components/Inspector.jsx'
import Scrubber from './components/Scrubber.jsx'
import PartsPanel from './components/PartsPanel.jsx'
import Tutorial from './components/Tutorial.jsx'
import ImportPdf from './components/ImportPdf.jsx'

const VIEWS = [
  ['yarn', 'Realistic Yarn Mesh', 'Yarn'],
  ['heat', 'Stitch Tension Heatmap', 'Heatmap'],
  ['graph', 'Topological Graph', 'Graph'],
]

export default function App() {
  const [presetKey, setPresetKey] = useState(PRESETS[0].key)
  const [source, setSource] = useState(PRESETS[0].source)
  const [committed, setCommitted] = useState(PRESETS[0].source)
  const [physics, setPhysics] = useState(PRESETS[0].physics)
  const [view, setView] = useState('yarn')
  const [topo, setTopo] = useState({ nodes: [], rounds: [] })
  const [scrub, setScrub] = useState(null) // null = the whole piece
  const [playing, setPlaying] = useState(false)
  const [selected, setSelected] = useState(-1)
  const [stats, setStats] = useState(null)
  const [failure, setFailure] = useState('')
  const [helpOpen, setHelpOpen] = useState(false)
  const [hidden, setHidden] = useState(() => new Set())
  const [partsOpen, setPartsOpen] = useState(false)
  const [tutorial, setTutorial] = useState(false)
  const [importFile, setImportFile] = useState(undefined) // undefined=closed, null=open empty
  const [backup, setBackup] = useState(null) // the user's text, kept while an example is loaded
  const host = useRef(null)
  const engine = useRef(null)
  const fresh = useRef(true) // next rebuild comes from a preset, so reframe

  const pattern = useMemo(() => parsePattern(committed), [committed])

  useEffect(() => {
    const t = setTimeout(() => setCommitted(source), 280)
    return () => clearTimeout(t)
  }, [source])

  useEffect(() => {
    try {
      engine.current = new YarnEngine(host.current, { onPick: setSelected, onStats: setStats })
    } catch (error) {
      setFailure(String(error?.message || error))
    }
    fresh.current = true
    return () => { engine.current?.dispose(); engine.current = null }
  }, [])

  useEffect(() => {
    if (!engine.current) return
    const next = engine.current.setModel(pattern, physics, { carry: !fresh.current, reframe: fresh.current })
    fresh.current = false
    setTopo(next)
    setScrub(null)
    setSelected(-1)
    setPlaying(false)
    // physics changes are applied by their own effect
  }, [pattern])

  useEffect(() => { engine.current?.setParams(physics) }, [physics])
  useEffect(() => { engine.current?.setView(view) }, [view])
  useEffect(() => { engine.current?.setSelected(selected) }, [selected])
  useEffect(() => {
    const indices = (topo.parts || []).flatMap((p, k) => (hidden.has(p.name) ? [k] : []))
    engine.current?.setHidden(indices)
    setSelected((id) => (id >= 0 && indices.includes(topo.nodes[id]?.part) ? -1 : id))
  }, [hidden, topo])

  const total = topo.nodes.length
  const position = scrub === null ? total : Math.min(scrub, total)
  useEffect(() => { engine.current?.setActive(position) }, [position, topo])

  useEffect(() => {
    if (!playing) return
    const step = Math.max(1, Math.round(total / 240))
    const t = setInterval(() => setScrub((s) => Math.min(total, (s ?? total) + step)), 60)
    return () => clearInterval(t)
  }, [playing, total])
  useEffect(() => { if (playing && position >= total) setPlaying(false) }, [playing, position, total])

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { setSelected(-1); setTutorial(false); setImportFile(undefined) } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const choosePreset = useCallback((key) => {
    const preset = PRESETS.find((p) => p.key === key)
    if (!preset) return
    setPresetKey(key)
    setHidden(new Set())
    setPhysics(preset.physics)
    setSource(preset.source)
    fresh.current = true
    // A new string forces a rebuild even if the text is unchanged.
    setCommitted((old) => (old === preset.source ? `${preset.source}\n` : preset.source))
  }, [])

  const load = (text, key) => {
    setPresetKey(key)
    setHidden(new Set())
    setSource(text)
    fresh.current = true
    setCommitted((old) => (old === text ? `${text}\n` : text))
    setTutorial(false)
  }
  const tryExample = (text) => {
    if (presetKey !== 'example') setBackup({ text: source, key: presetKey, physics })
    setPhysics({ tension: 0.6, weight: 4, gravity: 0.15, stuffing: 0.45 })
    load(text, 'example')
  }
  const loadImported = (text, settings) => {
    if (presetKey !== 'imported') setBackup({ text: source, key: presetKey, physics })
    setPhysics((p) => ({
      ...p,
      ...(settings?.weight !== undefined ? { weight: settings.weight } : {}),
      ...(settings?.stuffing !== undefined ? { stuffing: settings.stuffing } : {}),
    }))
    load(text, 'imported')
    setImportFile(undefined)
  }
  const restore = () => {
    setPhysics(backup.physics)
    load(backup.text, backup.key)
    setBackup(null)
  }

  const togglePlay = () => {
    if (!playing && position >= total) setScrub(0)
    setPlaying((p) => !p)
  }

  const selectedLine = selected >= 0 ? topo.nodes[selected]?.line : null
  const scrubLine = scrub !== null && position > 0 ? topo.nodes[position - 1]?.line : null

  return (
    <div className="flex flex-col lg:h-full"
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault() }}
      onDrop={(e) => {
        const file = [...e.dataTransfer.files].find((f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'))
        if (file) { e.preventDefault(); setImportFile(file) }
      }}>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-panel px-4 py-2">
        <h1 className="mr-auto text-base font-semibold tracking-tight">
          Yarnform <span className="font-normal text-muted">crochet physics studio</span>
        </h1>
        <label htmlFor="preset" className="flex min-w-0 items-center gap-2 text-xs text-muted">
          <span className="hidden sm:inline">Preset</span>
          <select aria-label="Preset" id="preset" value={presetKey} onChange={(e) => choosePreset(e.target.value)} className="select min-w-0">
            {PRESETS.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
            {presetKey === 'example' && <option value="example">Tutorial example</option>}
            {presetKey === 'imported' && <option value="imported">Imported pattern</option>}
          </select>
        </label>
        <button type="button" className="btn" onClick={() => choosePreset(presetKey)}>Reload<span className="hidden sm:inline"> preset</span></button>
        <button type="button" className="btn" onClick={() => setImportFile(null)}>Import PDF</button>
        {backup && <button type="button" className="btn" onClick={restore}>Undo load</button>}
        <button type="button" className="btn btn-primary" onClick={() => setTutorial(true)}>Tutorial</button>
      </header>

      <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <section className="order-2 flex min-h-0 flex-col border-line bg-panel lg:order-1 lg:w-[27rem] lg:shrink-0 lg:border-r" aria-label="Pattern IDE">
          <div className="flex items-center justify-between px-4 py-2">
            <h2 className="text-sm font-semibold">Pattern</h2>
            <button type="button" className="chip" aria-expanded={helpOpen} onClick={() => setHelpOpen((v) => !v)}>Notation</button>
          </div>
          {helpOpen && (
            <div className="code border-t border-line px-4 py-2 text-muted">
              <div>mr, ch, sc, inc, dec, hdc, dc, slst</div>
              <div>extras: hdc inc, dc inc, fpdc, bpdc, fptr, bptr, pc, sk</div>
              <div>[sc 2, inc] x 6 &nbsp; (2 sc, inc) * 6 &nbsp; inc around</div>
              <div>Rnd 1: … (6) &nbsp; Rnds 7-9: … &nbsp; Row 2: turn, sc 16</div>
              <div>[Color: #E07A5F] [Yarn: Merino] [Orient: down]</div>
              <div>Pieces: [Part: Arm, unstuffed]</div>
              <div>[Attach: rnd 11, angle 80, point -45]</div>
              <div>[Wrap: rnd 4, angle 0, upward] [Wear: rnd 16]</div>
              <div>[Eye: rnd 11, angle 35] [Mouth: rnd 9, out 1.5]</div>
            </div>
          )}
          <div className="flex h-[22rem] min-h-0 flex-col border-t border-line lg:h-auto lg:flex-1">
            <PatternEditor value={source} onChange={setSource} pattern={pattern} selectedLine={selectedLine} scrubLine={scrubLine} />
          </div>
          <ControlDeck
            physics={physics} onChange={setPhysics}
            onSettle={() => engine.current?.settle()}
            onReset={() => engine.current?.reset()}
            onFrame={() => engine.current?.frame()}
          />
        </section>

        <section className="relative order-1 flex min-h-0 min-w-0 flex-1 flex-col lg:order-2" aria-label="3D physics viewport">
          <div className="relative h-[62vh] min-h-[20rem] lg:h-auto lg:flex-1">
            <div ref={host} className="absolute inset-0 overflow-hidden" />
            {failure && (
              <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm">
                <p>The 3D view needs WebGL, which this browser could not start. The pattern linter still works.<br /><span className="text-muted">{failure}</span></p>
              </div>
            )}
            <div className="segmented absolute left-4 top-3" role="group" aria-label="View mode">
              {VIEWS.map(([key, full, short]) => (
                <button key={key} type="button" title={full} aria-label={full} aria-pressed={view === key} onClick={() => setView(key)}>
                  <span className="hidden xl:inline">{full}</span><span className="xl:hidden">{short}</span>
                </button>
              ))}
            </div>
            {topo.parts?.length > 1 && (
              <>
                <button type="button" className="btn parts-button" aria-expanded={partsOpen} onClick={() => setPartsOpen((v) => !v)}>
                  Parts {hidden.size ? `(${topo.parts.filter((p) => !hidden.has(p.name)).length}/${topo.parts.length})` : ''}
                </button>
                {partsOpen && <PartsPanel parts={topo.parts} hidden={hidden} onChange={setHidden} />}
              </>
            )}
            {stats && (
              <div className="pointer-events-none absolute right-4 top-3 hidden text-right text-[11px] leading-4 tabular-nums text-faint sm:block">
                <div>{stats.nodes} particles · {stats.constraints} constraints</div>
                <div>{stats.asleep ? 'Settled' : `Simulating ${stats.cost.toFixed(1)} ms`}</div>
              </div>
            )}
            {view === 'heat' && (
              <div className="absolute bottom-3 left-4 w-44 text-[11px] tabular-nums text-muted">
                <div>Stitch tension (stretch)</div>
                <div className="my-1 h-2 rounded-sm" style={{ background: 'linear-gradient(90deg,#2b5cff,#21c7d9,#4bd66a,#f4d23c,#ff3b30)' }} />
                <div className="flex justify-between"><span>0%</span><span>{((stats?.heatMax || 0.03) * 100).toFixed(1)}%+</span></div>
                {stats?.fill?.length > 0 && (
                  <ul className="mt-1">
                    {stats.fill.slice(0, 7).map((f, k) => (
                      <li key={k} className="flex justify-between gap-2">
                        <span className="truncate">{f.name}</span><span>{(f.stretch * 100).toFixed(1)}%</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            {view === 'graph' && (
              <ul className="absolute bottom-3 left-4 text-[11px] leading-4 text-muted">
                <li><span className="key" style={{ background: '#ffc857' }} />working yarn</li>
                <li><span className="key" style={{ background: '#59d6ff' }} />parent loop</li>
                <li><span className="key" style={{ background: '#7d8ba3' }} />shear and bend (faint)</li>
                <li><span className="key" style={{ background: '#ff7ac8' }} />sewn join</li>
              </ul>
            )}
            {selected >= 0 && (
              <Inspector id={selected} topo={topo} reading={stats?.inspect} onSelect={setSelected} onClose={() => setSelected(-1)} />
            )}
          </div>
          <Scrubber topo={topo} value={position} playing={playing} onPlay={togglePlay}
            onChange={(k) => { setPlaying(false); setScrub(k) }} />
        </section>
      </main>
      {importFile !== undefined && <ImportPdf initialFile={importFile} onClose={() => setImportFile(undefined)} onLoad={loadImported} />}
      {tutorial && <Tutorial onClose={() => setTutorial(false)} onTry={tryExample} onRestore={backup ? restore : null} />}
    </div>
  )
}
