# Prompt for Grok AI: continue "Yarnform", a crochet physics studio

You are a senior graphics, physics-simulation and front-end engineer. I am attaching the source code (`yarnform-source.zip`). Read `README.md`, `src/` and `tests/` before changing anything. Keep everything that works today, then build the PDF import feature in section 6.

## 1. Stack and commands
- React 19, Tailwind v4, Three.js 0.188, Vite 8, vite-plugin-singlefile, Node 22
- `npm install` · `npm test` (14 tests) · `npm run dev` · `npm run build:page` (writes a single-file `artifact.html`)
- The shipped page is ONE self-contained HTML file: no external asset URLs, no server, no API calls.

## 2. File map
| File | Role |
|---|---|
| `src/crochet/stitches.js` | Stitch table (consume, produce, height, width), `MAX_STITCHES = 2400` |
| `src/crochet/parser.js` | Deterministic US-pattern parser and linter, part assembly |
| `src/crochet/topology.js` | One node per stitch, parents/children, rounds, parts |
| `src/crochet/surface.js` | Triangulates fabric between rounds (pressure and backing) |
| `src/crochet/presets.js`, `tutorial.js` | Presets and tutorial lessons |
| `src/physics/layout.js` | Initial 3D placement, attach / wrap / wear |
| `src/physics/solver.js` | PBD/Verlet, sewing, stuffing, self-collision, strain |
| `src/render/` | `engine.js`, `yarnStrand.js`, `fabric.js`, `details.js`, yarn textures and materials |
| `src/components/`, `src/App.jsx` | Editor, control deck, inspector, scrubber, parts panel, tutorial |

## 3. Pattern language
```
Rnd 1: mr, sc 6 (6)
Rnd 2: inc x 6 (12)
Rnd 3: [sc 1, inc] x 6 (18)        # also (sc, inc) * 6
Rnds 4-6: sc 18 (18)
Row 2: sc 20, ch 1, turn (20)
```
Stitches: mr, ch, sc, inc, dec, hdc, dc, slst, "hdc inc", "dc inc", hdc/dc dec, fpdc, bpdc, sk. BLO/FLO are accepted and ignored. Lines starting with `#` are comments.

Directives:
- `[Color: #E07A5F]` `[Yarn: Cotton]` `[Orient: down]` `[Shape: square]`
- `[Part: Name]` or `[Part: Name, unstuffed]`: new piece, numbering restarts at Rnd 1. The FIRST part is the body.
- `[Attach: rnd N, angle A, point E]`: sews the piece's open end onto body round N. One line per copy ("make 2" = two lines).
- `[Wrap: rnd N, angle A]` (optionally `, upward`): bends a band or flat panel around the body.
- `[Wear: rnd N]`: hat, open edge level with body round N.
- `[Eye: rnd N, angle A]` `[Nose: ...]` `[Mouth: ...]`, optional `out D` to sit on a muzzle.
- angle: 0 = front, 90 = viewer's right, 180 = back. point: 90 = up, 0 = sideways, negative = down. `rnd` always means a body round.
- Part, Attach, Wrap, Wear, Eye, Nose, Mouth go on their own line or before the round label.

## 4. Features that already exist (do not regress)
- Dark CAD split screen, syntax-highlighted editor, per-round stitch counter, linter for count mismatches
- Sliders: yarn tension, yarn weight (Lace to Super Bulky), gravity, stuffing pressure; Settle, Reset, Frame
- Views: realistic twisted 3-ply yarn, stitch tension heatmap, topology graph
- Click a stitch to inspect it; stitch scrubber and playback
- Multi-piece dolls: sewing, wrapped clothes, hats, safety eyes, nose, mouth
- **Parts panel**: show/hide each piece or view "Only" one; hidden pieces stay in the physics
- **Tutorial**: 6 lessons with "Try it" and "Put my pattern back"
- **Stuffing tension**: pressure along the fabric normal, area weighted, per part; links in stuffed parts also grow up to 9% x slider. Heatmap shows positive stretch on a fixed 0-12% scale with a per-part average
- **Dense fabric**: strand radius x1.15 plus a darker backing mesh; chain openings (armholes, granny corners) stay open
- Presets: Sphere, Coral Ruffle, Ribbed Beanie, Granny Swatch, Grio (10 pieces), Teddy Bear (rounded head)

## 5. Lessons learned (keep these)
- Roundness comes from stitch counts: increase fast, then slowly, then mirror (head: 18,24,30,34,38,40,42,42,42,40,38,34,30,24,18,12,6). Long straight runs make cylinders.
- Pressure alone barely stretches stiff PBD links; that is why fill also scales rest length. The numbers compare settings and are not real yarn measurements.
- Damping ramps up over time, otherwise ruffles jitter forever.
- Never create yarn links between different parts; parts connect only by sew constraints.
- Keep the shape while editing only if at least 80% of shared stitches match; otherwise rebuild.
- Raycasting ignores `visible`, so filter hidden meshes before picking.

## 6. NEW FEATURE: import a PDF pattern and convert it to Yarnform language

### Flow
1. "Import PDF" button plus drag-and-drop.
2. Extract text in the browser with `pdfjs-dist`. Bundle it, worker included (inline blob worker or main-thread worker), so the single-file build still works offline. The PDF is never uploaded.
3. Convert with a deterministic rule-based converter in `src/crochet/import/` (pure functions, no AI or network calls).
4. Show a review screen: original text and converted text side by side, with warnings. "Load into editor" happens only on confirmation and must be undoable.

### Converter rules
- Rebuild lines from text positions; handle two-column pages, wrapped lines, hyphenation, headers, footers and page numbers.
- Detect section headings ("Arms (make 2)") and turn them into `[Part: ...]`. Order the body first.
- Normalize: "Round/R/Rnd" to `Rnd`, "6 sc in MR" to `mr, sc 6`, "(sc, inc) x 6" and "*...; rep from * around" to `[...] x N` (compute N from the previous count), "sc around" and "Rnds 7-14", counts in [n] or (n) or "n sts", sc2tog/invdec to `dec`.
- Convert UK terms only if the pattern states it is UK, or ask the user. Never guess silently.
- "Make 2" gives two `[Attach]` lines; "do not stuff" gives `, unstuffed`; map colour names to hex and list the mapping for editing.
- Yarn weight and stuffing notes set the sliders and are also kept as comments.
- Assembly text ("sew arms at Rnd 11", "eyes between Rnds 10-11, 7 sts apart") may suggest Attach/Wrap/Wear/Eye lines. Mark every guessed value with `# CHECK:`.
- Anything not understood is kept as `# UNPARSED: <original line>`. Nothing is dropped.
- Run `parsePattern` on the result and show its diagnostics in the review screen. Do not alter counts to hide a mismatch.
- A scanned PDF with no text layer: say so clearly and offer a paste-text box (same converter). OCR is out of scope.
- Respect copyright: convert only the user's own file, locally. Do not bundle or share third-party patterns.

## 7. Acceptance criteria
- All 14 tests still pass; `npm run build:page` works; no external requests at runtime.
- New unit tests for each conversion rule, using short original fixtures you write yourself, including: magic ring, ranges, both repeat styles, make 2, a flat worked piece, UK-term detection, an unparsed line.
- A text PDF created for testing imports with zero linter errors after review.
- Corrupt, encrypted, image-only and very large PDFs show a clear message and never freeze the page.
- Usable at 390 px width, keyboard accessible, and parts over the 2400-stitch limit are reported.

## 8. How to work
First reply with a short plan and any questions. Then implement in small steps, run the tests after each, and list what you could not verify. Do not rewrite working modules without a reason.
