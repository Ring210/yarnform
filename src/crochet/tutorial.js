// Lessons shown in the in-app tutorial. Every example must parse cleanly (see tests).
const BALL = `[Color: #C68642]
Rnd 1: mr, sc 6 (6)
Rnd 2: inc x 6 (12)
Rnd 3: [sc 1, inc] x 6 (18)
Rnds 4-6: sc 18 (18)
Rnd 7: [sc 1, dec] x 6 (12)
Rnd 8: dec x 6 (6)
`

const EARS = `${BALL}
[Part: Ear, unstuffed]
[Attach: rnd 6, angle -60, point 55]
[Attach: rnd 6, angle 60, point 55]
[Color: #C68642]
Rnd 1: mr, sc 6 (6)
Rnd 2: [sc 1, inc] x 3 (9)
Rnd 3: sc 9 (9)
`

export const LESSONS = [
  {
    title: '1. Write one round per line',
    text: [
      'Start with the round label, then the stitches, then the stitch count in brackets.',
      'Begin a piece with "mr" (magic ring). Repeat with [ ... ] x 6. Use US terms: sc, inc, dec, hdc, dc, ch.',
      'Lines starting with # are notes and are ignored. A red message under the editor tells you which count is wrong.',
    ],
    example: BALL,
  },
  {
    title: '2. Colour and yarn',
    text: [
      '[Color: #C68642] sets the colour of every stitch after it. Use a six-digit hex code.',
      '[Yarn: Cotton] records the material. Yarn thickness is the "Yarn weight" slider.',
    ],
    example: `[Yarn: Cotton] [Color: #E07A5F]
Rnd 1: mr, sc 6 (6)
Rnd 2: inc x 6 (12)
[Color: #F2CC8F]
Rnd 3: [sc 1, inc] x 6 (18)
Rnd 4: [sc 2, inc] x 6 (24)
`,
  },
  {
    title: '3. Separate pieces: Part and Attach',
    text: [
      'The FIRST piece is the body. Every other piece starts with [Part: Name] and begins again at Rnd 1. Add ", unstuffed" if it has no stuffing.',
      '[Attach: rnd N, angle A, point E] sews the open end of the piece onto round N of the body.',
      'angle: 0 = front, 90 = right side as you look at it, -90 = left, 180 = back. point: which way the piece sticks out (90 = up, 0 = sideways, -45 = down).',
      '"Make 2" = write two [Attach] lines.',
    ],
    example: EARS,
  },
  {
    title: '4. Face: Eye, Nose, Mouth',
    text: [
      'Put these lines anywhere before the rounds. "rnd" is always a round of the body.',
      '[Eye: rnd 5, angle -30] places one eye. Write one line per eye.',
      'If the nose or mouth sits on a muzzle, write the line inside the muzzle part and add "out 1.6" to lift it forward.',
    ],
    example: `[Eye: rnd 5, angle -30]
[Eye: rnd 5, angle 30]
[Nose: rnd 4, angle 0]
[Mouth: rnd 3, angle 0]
${BALL}`,
  },
  {
    title: '5. Clothes and hats: Wrap and Wear',
    text: [
      '[Wrap: rnd N, angle A] bends a scarf, belt or flat panel around the body. The first row sits at round N and hangs down; add ", upward" to build up from N.',
      '[Wear: rnd N] puts a hat on top, with its open edge level with round N.',
      'Flat pieces use Row lines: "Row 1: ch 20", then "Row 2: sc 20, ch 1, turn".',
    ],
    example: `${BALL}
[Part: Belt, unstuffed]
[Wrap: rnd 4, angle 0]
[Color: #3C7A89]
Rnd 1: ch 18 (18)
Rnd 2: sc 18 (18)

[Part: Hat, unstuffed]
[Wear: rnd 7]
[Color: #C0392B]
Rnd 1: mr, sc 6 (6)
Rnd 2: inc x 6 (12)
Rnd 3: [sc 1, inc] x 6 (18)
Rnd 4: sc 18 (18)
Rnd 5: [sc 2, inc] x 6 (24)
`,
  },
  {
    title: '6. Converting a printed pattern',
    text: [
      '"sc around" becomes "sc 18" or "sc around". "(sc, inc) x 6" can stay as it is.',
      '"Sew at Rnd 11" becomes an [Attach] line. "Do not stuff" becomes ", unstuffed".',
      'Move assembly instructions and tips into # notes. BLO and FLO are accepted but do not change the 3D shape.',
      'Check that the counter on the right of each line matches your printed count.',
    ],
  },
]
