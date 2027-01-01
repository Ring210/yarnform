import { useEffect, useRef } from 'react'
import { LESSONS } from '../crochet/tutorial.js'

export default function Tutorial({ onClose, onTry, onRestore }) {
  const close = useRef(null)
  useEffect(() => { close.current?.focus() }, [])
  return (
    <div className="overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="tutorial-title">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="tutorial-title" className="text-base font-semibold">How to write a pattern</h2>
            <p className="text-muted">"Try it" replaces the editor text with the example.</p>
          </div>
          <button ref={close} type="button" className="btn" onClick={onClose}>Close</button>
        </div>
        {onRestore && <button type="button" className="btn self-start" onClick={onRestore}>Put my pattern back</button>}
        {LESSONS.map((lesson) => (
          <section key={lesson.title} className="flex flex-col gap-2 border-t border-line pt-3">
            <h3 className="text-sm font-semibold">{lesson.title}</h3>
            {lesson.text.map((line) => <p key={line}>{line}</p>)}
            {lesson.example && (
              <>
                <pre className="code overflow-x-auto rounded-sm bg-well p-3 text-muted">{lesson.example.trim()}</pre>
                <button type="button" className="btn btn-primary self-start" onClick={() => onTry(lesson.example)}>Try it</button>
              </>
            )}
          </section>
        ))}
      </div>
    </div>
  )
}
