import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { convertPatternText } from '../crochet/import/convert.js'
import { pagesToText } from '../crochet/import/pdfText.js'

const MAX_BYTES = 25 * 1024 * 1024
const MAX_PAGES = 200

async function extractPdfText(file, onProgress) {
  const pdfjs = await import('pdfjs-dist')
  const { default: PdfWorker } = await import('pdfjs-dist/build/pdf.worker.min.mjs?worker&inline')
  pdfjs.GlobalWorkerOptions.workerPort = new PdfWorker()
  const data = new Uint8Array(await file.arrayBuffer())
  let doc
  try {
    doc = await pdfjs.getDocument({ data }).promise
  } catch (error) {
    if (error?.name === 'PasswordException') throw new Error('This PDF is password-protected. Remove the password, or paste the pattern text instead.')
    throw new Error('Could not read this PDF — it may be corrupt or not a PDF at all.')
  }
  if (doc.numPages > MAX_PAGES) throw new Error(`This PDF has ${doc.numPages} pages; the limit is ${MAX_PAGES}. Split it and import the pattern pages.`)
  const pages = []
  for (let n = 1; n <= doc.numPages; n++) {
    onProgress?.(`Reading page ${n} of ${doc.numPages}…`)
    const page = await doc.getPage(n)
    const viewport = page.getViewport({ scale: 1 })
    const content = await page.getTextContent()
    pages.push({
      width: viewport.width,
      height: viewport.height,
      items: content.items
        .filter((i) => typeof i.str === 'string')
        .map((i) => ({
          str: i.str,
          x: i.transform[4],
          y: viewport.height - i.transform[5],
          width: i.width,
          height: Math.abs(i.transform[3]) || 10,
        })),
    })
  }
  await doc.destroy()
  return pagesToText(pages)
}

export default function ImportPdf({ initialFile, onClose, onLoad }) {
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [original, setOriginal] = useState('')
  const [paste, setPaste] = useState('')
  const [uk, setUk] = useState(null) // null = converter decides from the text
  const fileRef = useRef(null)

  const handleFile = useCallback(async (file) => {
    if (!file) return
    setError('')
    if (file.size > MAX_BYTES) {
      setError(`That file is ${(file.size / 1048576).toFixed(1)} MB; the limit is 25 MB.`)
      return
    }
    setStatus('Reading PDF…')
    try {
      const text = await extractPdfText(file, setStatus)
      setStatus('')
      if (text.replace(/\s/g, '').length < 40) {
        setError('No text layer found — this looks like a scanned PDF. OCR is not supported; paste the pattern text below instead.')
        setOriginal('')
      } else {
        setOriginal(text)
      }
    } catch (e) {
      setStatus('')
      setError(String(e?.message || e))
    }
  }, [])

  useEffect(() => { if (initialFile) handleFile(initialFile) }, [initialFile, handleFile])

  const sourceText = original || paste
  const result = useMemo(
    () => (sourceText.trim() ? convertPatternText(sourceText, uk === null ? {} : { uk }) : null),
    [sourceText, uk],
  )
  const errors = result?.diagnostics.filter((d) => d.severity === 'error') || []
  const warns = result?.diagnostics.filter((d) => d.severity === 'warning') || []

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Import a PDF pattern">
      <div className="sheet import-sheet">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Import PDF pattern</h2>
          <button type="button" className="btn" onClick={onClose}>Close</button>
        </div>
        <p className="text-muted">
          The PDF is read locally in your browser and never uploaded. Conversion is rule-based;
          anything it cannot understand is kept as a <code># UNPARSED</code> comment, and guessed
          assembly values are marked <code># CHECK</code>.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-primary" onClick={() => fileRef.current?.click()}>
            Choose PDF…
          </button>
          <span className="text-muted">or drop a PDF anywhere on the page</span>
          <input
            ref={fileRef} type="file" accept="application/pdf,.pdf" className="hidden"
            aria-label="Choose a PDF file"
            onChange={(e) => { handleFile(e.target.files?.[0]); e.target.value = '' }}
          />
          <label className="ml-auto flex items-center gap-2 text-xs text-muted">
            <input
              type="checkbox"
              checked={uk ?? result?.uk ?? false}
              onChange={(e) => setUk(e.target.checked)}
            />
            UK terms (dc = US sc)
          </label>
        </div>
        {status && <p role="status">{status}</p>}
        {error && <p role="alert" className="text-bad">{error}</p>}

        {!original && (
          <label className="flex flex-col gap-1 text-xs text-muted">
            Or paste pattern text
            <textarea
              className="import-text" rows={6} value={paste}
              onChange={(e) => setPaste(e.target.value)}
              placeholder={'Body\nRnd 1: 6 sc in MR [6]\nRnd 2: inc x 6 [12]'}
            />
          </label>
        )}

        {result && (
          <>
            {(result.warnings.length > 0 || errors.length > 0 || warns.length > 0) && (
              <div className="import-warnings" role="status">
                {result.warnings.map((w, k) => <div key={`w${k}`}>⚠ {w}</div>)}
                {errors.slice(0, 8).map((d, k) => <div key={`e${k}`} className="text-bad">Line {d.line}: {d.message}</div>)}
                {warns.slice(0, 8).map((d, k) => <div key={`d${k}`}>Line {d.line}: {d.message}</div>)}
                {(errors.length > 8 || warns.length > 8) && <div>…and more in the editor linter after loading.</div>}
              </div>
            )}
            {Object.keys(result.colors).length > 0 && (
              <div className="flex flex-wrap gap-2 text-xs text-muted">
                {Object.entries(result.colors).map(([name, hex]) => (
                  <span key={name} className="flex items-center gap-1">
                    <span className="import-swatch" style={{ background: hex }} />{name} {hex}
                  </span>
                ))}
              </div>
            )}
            <div className="import-cols">
              <label className="flex min-w-0 flex-col gap-1 text-xs text-muted">
                Original text
                <textarea className="import-text" rows={14} readOnly value={sourceText} />
              </label>
              <label className="flex min-w-0 flex-col gap-1 text-xs text-muted">
                Converted (editable)
                <ConvertedText key={result.text} initial={result.text} onChangeRef={undefined} id="import-converted" />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button" className="btn btn-primary"
                onClick={() => onLoad(document.getElementById('import-converted').value, result.settings)}
              >
                Load into editor
              </button>
              <span className="text-xs text-muted">
                {result.total} stitches · {errors.length} linter errors · your current pattern is kept for undo
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function ConvertedText({ initial, id }) {
  const [value, setValue] = useState(initial)
  return (
    <textarea
      id={id} className="import-text" rows={14} value={value}
      onChange={(e) => setValue(e.target.value)} aria-label="Converted pattern text"
    />
  )
}
