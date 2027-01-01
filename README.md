# Yarnform: crochet physics studio

Parses written US crochet patterns and simulates the finished piece as yarn in 3D.

## Run

    npm install
    npm run dev      # development server
    npm test         # parser, physics and PDF-import tests
    npm run build    # single self-contained dist/index.html

## Layout

    src/crochet/     stitch table, parser and linter, stitch graph, presets
    src/physics/     initial layout, PBD / Verlet solver
    src/render/      Three.js scene, yarn strand mesh, procedural textures
    src/components/  editor, control deck, inspector, scrubber

## Notes

- Extensions beyond the basic stitch list: fpdc, bpdc, fptr, bptr, fptr2tog, pc (popcorn), sk, hdc/dc increases and decreases.
- Post-stitch ribbing is a rendering offset; it does not change the physics.
- Tension readings are in relative units, not calibrated forces.
- The initial shape is estimated from stitch counts, then relaxed by the solver.

## Multi-piece patterns
- `[Part: Arm]` / `[Part: Hat, unstuffed]` starts a separately worked piece (first part = base).
- `[Attach: rnd N, angle A, point E]` sews a part's open edge on; one line per copy.
- `[Wrap: rnd N, angle A]` (add `, upward`) bends a band or flat panel around the base.
- `[Wear: rnd N]` sits a hat on top. `[Eye|Nose|Mouth: rnd N, angle A, out D]` adds face details.
- Rounds refer to the base part. Angle 0 is the front.

## PDF import
- "Import PDF" button or drag-and-drop. Text is extracted locally with
  pdf.js (bundled, worker inlined); the PDF is never uploaded.
- Conversion is deterministic (`src/crochet/import/`): headings become
  `[Part: ...]`, repeats/counts/colours are normalised, UK terms convert
  only when the pattern states them or you tick the box, and anything
  unrecognised is kept as `# UNPARSED:` with assembly guesses marked
  `# CHECK:`. Review side by side, edit, then load (undoable).
- Scanned PDFs have no text layer: paste the text instead. No OCR.
