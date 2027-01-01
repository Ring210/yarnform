export const PRESETS = [
  {
    key: 'sphere',
    name: 'Amigurumi Sphere (Stuffed)',
    physics: { tension: 0.55, weight: 4, gravity: 0.3, stuffing: 0.6 },
    source: `# A true sphere: rounds n = 36 sin(a)
[Yarn: Cotton]
[Color: #E07A5F]
Rnd 1: mr, sc 6 (6)
Rnd 2: inc x 6 (12)
Rnd 3: [sc 1, inc] x 6 (18)
Rnd 4: [sc 2, inc] x 6 (24)
[Color: #F2CC8F]
Rnd 5: [sc 5, inc] x 4 (28)
Rnd 6: [sc 6, inc] x 4 (32)
Rnd 7: [sc 15, inc] x 2 (34)
Rnd 8: [sc 16, inc] x 2 (36)
[Color: #81B29A]
Rnds 9-10: sc around (36)
[Color: #F2CC8F]
Rnd 11: [sc 16, dec] x 2 (34)
Rnd 12: [sc 15, dec] x 2 (32)
Rnd 13: [sc 6, dec] x 4 (28)
[Color: #E07A5F]
Rnd 14: [sc 5, dec] x 4 (24)
Rnd 15: [sc 2, dec] x 6 (18)
Rnd 16: [sc 1, dec] x 6 (12)
Rnd 17: dec x 6 (6)
`,
  },
  {
    key: 'coral',
    name: 'Hyperbolic Coral Ruffle',
    physics: { tension: 0.5, weight: 4, gravity: 0.1, stuffing: 0 },
    source: `# Too many increases to lie flat
[Yarn: Merino]
[Color: #B5446E]
Rnd 1: mr, sc 8 (8)
Rnd 2: inc around (16)
[Color: #E56B6F]
Rnd 3: inc around (32)
Rnd 4: [sc 1, inc] x 16 (48)
[Color: #EAAC8B]
Rnd 5: inc x 48 (96)
[Color: #F6D7B0]
Rnd 6: (dc 1, dc inc) * 48 (144)
`,
  },
  {
    key: 'beanie',
    name: 'Ribbed Beanie',
    physics: { tension: 0.6, weight: 4, gravity: 0.15, stuffing: 0.4 },
    source: `# Top-down, ribbed with post dc
[Yarn: Wool]
[Orient: down]
[Color: #4A6FA5]
Rnd 1: mr, dc 10 (10)
Rnd 2: dc inc x 10 (20)
Rnd 3: [dc 1, dc inc] x 10 (30)
Rnd 4: [dc 2, dc inc] x 10 (40)
Rnd 5: [dc 3, dc inc] x 10 (50)
Rnds 6-8: [fpdc, bpdc] x 25 (50)
[Color: #DCEBF2]
Rnd 9: [fpdc, bpdc] x 25 (50)
[Color: #4A6FA5]
Rnd 10: [fpdc, bpdc] x 25 (50)
[Color: #EE6C4D]
Rnds 11-12: sc 50 (50)
`,
  },
  {
    key: 'granny',
    name: 'Granny-Style Flat Swatch',
    physics: { tension: 0.5, weight: 4, gravity: 0.5, stuffing: 0 },
    source: `# Solid granny square, ch 2 = corner
[Yarn: Acrylic]
[Color: #F4D35E]
Rnd 1: mr, [dc 3, ch 2] x 4 (20)
[Color: #EE964B]
Rnd 2: [dc 3, dc inc, ch 2, dc inc] x 4 (36)
[Color: #3C7A89]
Rnd 3: [dc 5, dc inc, ch 2, dc inc, dc 2] x 4 (52)
[Color: #F3E9D2]
Rnd 4: [dc 7, dc inc, ch 2, dc inc, dc 4] x 4 (68)
`,
  },
  {
    key: 'grio',
    name: 'Grio Amigurumi',
    physics: { tension: 0.6, weight: 4, gravity: 0.15, stuffing: 0.4 },
    source: `# GRIO AMIGURUMI - Yarnform Studio notation (US terms)
# Size about 15 cm / 6 in. Hook 3.5 mm (E-4) or one size below label.
# Yarn weight: worsted (#4). Studio slider: Yarn Weight = Worsted.
# Material: anti-pilling acrylic (brushes fluffy) or cotton blend.
# Colors: cream #F1E6CE, brown #8B5A2B, dk brown #4A2C17,
#         red #C0392B, gold #D4A72C, black (eyes, mouth)
# Stuffing: polyester fiberfill. Body firm, arms light, boots filled.
#           Hat, bandana, vest, belt, buckle: no stuffing.
# Eyes: 8 mm safety eyes (embroider instead for a child under 3).

# ---- BODY (cream), stuff firmly before Rnd 18
[Part: Body]
[Eye: rnd 11, angle -35]
[Eye: rnd 11, angle 35]
[Mouth: rnd 9]
[Yarn: Acrylic] [Color: #F1E6CE]
Rnd 1: mr, sc 6 (6)
Rnd 2: inc x 6 (12)
Rnd 3: [sc 1, inc] x 6 (18)
Rnd 4: [sc 2, inc] x 6 (24)
Rnd 5: [sc 3, inc] x 6 (30)
Rnd 6: [sc 4, inc] x 6 (36)
Rnds 7-14: sc 36 (36)
Rnd 15: [sc 4, dec] x 6 (30)
Rnd 16: [sc 3, dec] x 6 (24)
Rnd 17: [sc 2, dec] x 6 (18)
Rnd 18: [sc 1, dec] x 6 (12)
Rnd 19: dec x 6 (6)

# ---- ARMS (cream, make 2), lightly stuffed
[Part: Arm]
[Attach: rnd 11, angle -80, point -45]
[Attach: rnd 11, angle 80, point -45]
Rnd 1: mr, sc 6 (6)
Rnd 2: [sc 1, inc] x 3 (9)
Rnds 3-5: sc 9 (9)
Rnd 6: [sc 1, dec] x 3 (6)

# ---- BOOTS (brown, make 2), stuffed
[Part: Boot]
[Attach: rnd 3, angle -30, point -10]
[Attach: rnd 3, angle 30, point -10]
[Color: #8B5A2B]
Rnd 1: mr, sc 6 (6)
Rnd 2: inc x 6 (12)
Rnd 3: BLO sc 12 (12)
Rnds 4-5: sc 12 (12)
# dk brown last round stands in for the optional cuff
[Color: #4A2C17]
Rnd 6: [sc 2, dec] x 3 (9)

# ---- VEST (brown, worked flat), opening at front
[Part: Vest, unstuffed]
[Wrap: rnd 1, angle 180, upward]
[Color: #8B5A2B]
Row 1: ch 30 (30)
Rows 2-6: sc 30, ch 1, turn (30)
# armholes
Row 7: sc 7, ch 6, sk 6, sc 4, ch 6, sk 6, sc 7, ch 1, turn (30)
Rows 8-9: sc 30, ch 1, turn (30)
Row 10: [sc 4, dec] x 5 (25)

# ---- BANDANA (red, worked flat), point down at front
[Part: Bandana, unstuffed]
[Wrap: rnd 8, angle 0]
[Color: #C0392B]
Row 1: ch 20 (20)
Row 2: sc 20, ch 1, turn (20)
Row 3: dec, sc 16, dec, ch 1, turn (18)
Row 4: dec, sc 14, dec, ch 1, turn (16)
Row 5: dec, sc 12, dec, ch 1, turn (14)
Row 6: dec, sc 10, dec, ch 1, turn (12)
Row 7: dec, sc 8, dec, ch 1, turn (10)
Row 8: dec, sc 6, dec, ch 1, turn (8)
Row 9: dec, sc 4, dec, ch 1, turn (6)
Row 10: dec, sc 2, dec, ch 1, turn (4)
Row 11: dec x 2, ch 1, turn (2)
Row 12: dec (1)

# ---- BELT (dk brown), ring around the body
[Part: Belt, unstuffed]
[Wrap: rnd 6, angle 0]
[Color: #4A2C17]
Rnd 1: ch 36 (36)
Rnd 2: sc 36 (36)

# ---- BUCKLE (gold), sewn flat on the belt
[Part: Buckle, unstuffed]
[Wrap: rnd 6, angle 0]
[Color: #D4A72C]
Rnd 1: ch 7 (7)
Rnd 2: [inc, sc 1] x 3, inc (11)

# ---- HAT (brown), crown then brim
[Part: Hat, unstuffed]
[Wear: rnd 15]
[Color: #8B5A2B]
Rnd 1: mr, sc 6 (6)
Rnd 2: inc x 6 (12)
Rnd 3: [sc 1, inc] x 6 (18)
Rnd 4: [sc 2, inc] x 6 (24)
Rnd 5: BLO sc 24 (24)
Rnds 6-8: sc 24 (24)
# dk brown round = hat band
[Color: #4A2C17]
Rnd 9: sc 24 (24)
[Color: #8B5A2B]
Rnd 10: FLO [sc 3, inc] x 6 (30)
Rnd 11: [sc 4, inc] x 6 (36)
Rnd 12: [sc 5, inc] x 6 (42)
Rnd 13: sc 42 (42)
`,
  },
  {
    key: 'teddy',
    name: 'Teddy Bear',
    physics: { tension: 0.6, weight: 4, gravity: 0.12, stuffing: 0.45 },
    source: `# Original teddy bear. Worsted yarn, 3.5 mm hook.
# Stuff body, head, arms, legs. Ears stay flat.

[Part: Body and head]
[Eye: rnd 22, angle -26]
[Eye: rnd 22, angle 26]
[Yarn: Acrylic] [Color: #A9683A]
Rnd 1: mr, sc 6 (6)
Rnd 2: inc x 6 (12)
Rnd 3: [sc 1, inc] x 6 (18)
Rnd 4: [sc 2, inc] x 6 (24)
Rnd 5: [sc 3, inc] x 6 (30)
Rnds 6-9: sc 30 (30)
Rnd 10: [sc 3, dec] x 6 (24)
Rnd 11: sc 24 (24)
Rnd 12: [sc 2, dec] x 6 (18)
# neck
Rnd 13: sc 18 (18)
# head: fast increases, slow ones, then the same in reverse
Rnd 14: [sc 2, inc] x 6 (24)
Rnd 15: [sc 3, inc] x 6 (30)
Rnd 16: [sc 6, inc] x 4, sc 2 (34)
Rnd 17: [sc 7, inc] x 4, sc 2 (38)
Rnd 18: [sc 18, inc] x 2 (40)
Rnd 19: [sc 19, inc] x 2 (42)
Rnds 20-21: sc 42 (42)
Rnd 22: [sc 19, dec] x 2 (40)
Rnd 23: [sc 18, dec] x 2 (38)
Rnd 24: [sc 7, dec] x 4, sc 2 (34)
Rnd 25: [sc 6, dec] x 4, sc 2 (30)
Rnd 26: [sc 3, dec] x 6 (24)
Rnd 27: [sc 2, dec] x 6 (18)
Rnd 28: [sc 1, dec] x 6 (12)
Rnd 29: dec x 6 (6)

[Part: Muzzle]
[Attach: rnd 19, angle 0, point 0]
[Nose: rnd 20, angle 0, out 1.7]
[Mouth: rnd 18, angle 0, out 1.7]
[Color: #EBD7B5]
Rnd 1: mr, sc 6 (6)
Rnd 2: inc x 6 (12)
Rnd 3: sc 12 (12)

[Part: Ear, unstuffed]
[Attach: rnd 26, angle -70, point 50]
[Attach: rnd 26, angle 70, point 50]
[Color: #A9683A]
Rnd 1: mr, sc 6 (6)
Rnd 2: inc x 6 (12)
Rnds 3-4: sc 12 (12)

[Part: Arm]
[Attach: rnd 11, angle -85, point -50]
[Attach: rnd 11, angle 85, point -50]
Rnd 1: mr, sc 6 (6)
Rnd 2: [sc 1, inc] x 3 (9)
Rnds 3-8: sc 9 (9)

[Part: Leg]
[Attach: rnd 4, angle -35, point -5]
[Attach: rnd 4, angle 35, point -5]
Rnd 1: mr, sc 6 (6)
Rnd 2: inc x 6 (12)
Rnds 3-7: sc 12 (12)

[Part: Tail]
[Attach: rnd 6, angle 180, point 0]
Rnd 1: mr, sc 6 (6)
Rnd 2: inc x 6 (12)
Rnd 3: dec x 6 (6)
`,
  },
  {
    key: 'drexel',
    name: 'Drexel Beanie (Brim + Body)',
    physics: { tension: 0.6, weight: 5, gravity: 0.15, stuffing: 0 },
    source: "# Drexel Beanie - Yarnform notation (US terms)\n# Source: https://tlycblog.com/drexel-beanie-free-crochet-pattern/\n# Structure: Brim = 61 rows of 8 sc (BLO ribbing, worked\n# sideways, ends joined). Body = 22 rounds worked into\n# the row ends of the brim. Crown decreases close the top.\n# Materials: bulky (#5) yarn x2, 5mm hook (brim),\n# 6mm hook (body), tapestry needle, pom pom optional.\n# Finished size: 10 in wide x 9 in tall laid flat,\n# head circumference 20-23 in.\n# Starting ch 2 does NOT count as a stitch.\n# pc = popcorn (5 dc in one st). fptr2tog = front post\n# treble 2 together.\n# Modelling: joined/turned rounds are spiral rounds here,\n# so \"ch 2 / sl st in tch / turn\" is omitted. The brim is\n# a separate wrapped part below Body Round 1.\n# Set Yarn Weight = Bulky, stuffing = 0, gravity low.\n[Orient: down]\n\n[Part: Body, unstuffed]\n[Yarn: Wool]\n[Color: #8A6D4B]\n# Rnd 1 is the foundation the 61 hdc of original\n# Round 1 stand on; Rnds 2-23 = original Rounds 1-22.\nRnd 1: ch 61 (61)\nRnd 2: hdc 61 (61)\nRnd 3: hdc around (61)\nRnd 4: hdc 2, [fptr 2, hdc 1, pc 1, hdc 1] x 11, fptr 2, hdc 2 (61)\nRnd 5: hdc around (61)\nRnd 6: hdc 2, [fptr 2, hdc 3] x 11, fptr 2, hdc 2 (61)\nRnd 7: hdc around (61)\nRnd 8: hdc 2, [fptr 2, hdc 1, pc 1, hdc 1] x 11, fptr 2, hdc 2 (61)\nRnd 9: hdc around (61)\nRnd 10: hdc 2, [fptr 2, hdc 3] x 11, fptr 2, hdc 2 (61)\nRnd 11: hdc around (61)\nRnd 12: hdc 2, [fptr 2, hdc 1, pc 1, hdc 1] x 11, fptr 2, hdc 2 (61)\nRnd 13: hdc around (61)\nRnd 14: hdc 2, [fptr 2, hdc 3] x 11, fptr 2, hdc 2 (61)\nRnd 15: hdc around (61)\nRnd 16: hdc 2, [fptr 2, hdc 1, pc 1, hdc 1] x 11, fptr 2, hdc 2 (61)\nRnd 17: hdc around (61)\nRnd 18: hdc 2, [fptr 2, hdc 3] x 11, fptr 2, hdc 2 (61)\nRnd 19: hdc around (61)\n# Crown decreases (original Rounds 19-22)\nRnd 20: hdc 2, [fptr2tog, hdc 1, pc 1, hdc 1] x 11, fptr2tog, hdc 2 (49)\nRnd 21: hdc 3, hdcdec, [hdc 2, hdcdec] x 10, hdc 4 (38)\nRnd 22: hdc 2, [fptr 1, hdcdec] x 11, fptr 1, hdc 2 (27)\nRnd 23: hdcdec x 13, hdc 1 (14)\n# Fasten off, weave tail through last round, pull closed.\n\n[Part: Brim, unstuffed]\n[Wrap: rnd 2, angle 0, upward]\n[Color: #8A6D4B]\nRow 1: ch 8 (8)\nRows 2-61: BLO sc 8, turn (8)\n# Join first and last rows, then Body Round 1 is\n# worked into the 61 row ends.\n",
  },
]
