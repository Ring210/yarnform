// Stitch table shared by the parser, topology builder, solver and renderer.
// Units: 1.0 = width and height of one single crochet.
//   consume: loops taken from the previous round
//   produce: new stitches made
//   height : rest distance to the parent stitch
//   relief : render-only push out of the fabric (+) or into it (-)
export const STITCHES = {
  mr:     { label: 'Magic ring',        consume: 0, produce: 0, height: 0,    width: 1,    base: 'mr' },
  ch:     { label: 'Chain',             consume: 0, produce: 1, height: 0.6,  width: 0.9,  base: 'ch' },
  sc:     { label: 'Single crochet',    consume: 1, produce: 1, height: 1.0,  width: 1,    base: 'sc' },
  inc:    { label: 'sc increase',       consume: 1, produce: 2, height: 1.0,  width: 1,    base: 'sc' },
  dec:    { label: 'Invisible decrease',consume: 2, produce: 1, height: 1.0,  width: 1,    base: 'sc' },
  hdc:    { label: 'Half double',       consume: 1, produce: 1, height: 1.4,  width: 1,    base: 'hdc' },
  hdcinc: { label: 'hdc increase',      consume: 1, produce: 2, height: 1.4,  width: 1,    base: 'hdc' },
  hdcdec: { label: 'hdc decrease',      consume: 2, produce: 1, height: 1.4,  width: 1,    base: 'hdc' },
  dc:     { label: 'Double crochet',    consume: 1, produce: 1, height: 1.8,  width: 1,    base: 'dc' },
  dcinc:  { label: 'dc increase',       consume: 1, produce: 2, height: 1.8,  width: 1,    base: 'dc' },
  dcdec:  { label: 'dc decrease',       consume: 2, produce: 1, height: 1.8,  width: 1,    base: 'dc' },
  fpdc:   { label: 'Front post dc',     consume: 1, produce: 1, height: 1.8,  width: 1,    base: 'dc', relief: 1 },
  bpdc:   { label: 'Back post dc',      consume: 1, produce: 1, height: 1.8,  width: 1,    base: 'dc', relief: -1 },
  fptr:   { label: 'Front post treble', consume: 1, produce: 1, height: 2.4, width: 1,    base: 'dc', relief: 1 },
  bptr:   { label: 'Back post treble',  consume: 1, produce: 1, height: 2.4, width: 1,    base: 'dc', relief: -1 },
  fptr2tog:{ label: 'fptr decrease',    consume: 2, produce: 1, height: 2.4, width: 1,    base: 'dc', relief: 1 },
  fptrdec:{ label: 'fptr decrease',    consume: 2, produce: 1, height: 2.4, width: 1,    base: 'dc', relief: 1 },
  pc:     { label: 'Popcorn',           consume: 1, produce: 1, height: 1.4, width: 1,    base: 'hdc', relief: 1.6 },
  slst:   { label: 'Slip stitch',       consume: 1, produce: 1, height: 0.45, width: 0.9,  base: 'slst' },
  sk:     { label: 'Skip',              consume: 1, produce: 0, height: 0,    width: 0,    base: 'sk' },
}

export const DEFAULT_COLOR = '#d8cbb5'
export const MAX_STITCHES = 2400
