// Procedural 3-ply yarn maps drawn on offscreen canvases. No external assets.
import * as THREE from 'three'

const W = 512
const H = 128

function random(seed) {
  let s = seed
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
}

// Height field: three slanted plies plus thousands of fine surface fibres.
function heightField() {
  const rnd = random(7)
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const g = canvas.getContext('2d', { willReadFrequently: true })
  const img = g.createImageData(W, H)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      // integer coefficients keep the tile seamless in both directions
      const phase = ((3 * y) / H + (4 * x) / W) % 1
      const ply = Math.pow(Math.sin(Math.PI * phase), 0.55)
      const v = 40 + 170 * ply + (rnd() - 0.5) * 22
      const o = (y * W + x) * 4
      img.data[o] = img.data[o + 1] = img.data[o + 2] = v
      img.data[o + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  g.lineCap = 'round'
  const slope = -((4 / W) / (3 / H)) // direction of constant phase
  for (let f = 0; f < 1500; f++) {
    const x = rnd() * W
    const y = rnd() * H
    const len = 6 + rnd() * 18
    const tilt = slope * (0.6 + rnd() * 0.8)
    g.strokeStyle = rnd() > 0.45 ? `rgba(255,255,255,${0.08 + rnd() * 0.22})` : `rgba(0,0,0,${0.06 + rnd() * 0.18})`
    g.lineWidth = 0.6 + rnd() * 0.9
    for (const ox of [-W, 0, W]) {
      for (const oy of [-H, 0, H]) {
        g.beginPath()
        g.moveTo(x + ox, y + oy)
        g.lineTo(x + ox + len, y + oy + len * tilt)
        g.stroke()
      }
    }
  }
  const data = g.getImageData(0, 0, W, H).data
  const out = new Float32Array(W * H)
  for (let i = 0; i < out.length; i++) out[i] = data[i * 4] / 255
  return out
}

function toTexture(fill, srgb) {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const g = canvas.getContext('2d')
  const img = g.createImageData(W, H)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const [r, gr, b] = fill(x, y)
      const o = (y * W + x) * 4
      img.data[o] = r
      img.data[o + 1] = gr
      img.data[o + 2] = b
      img.data[o + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = 8
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function makeYarnTextures() {
  const h = heightField()
  const at = (x, y) => h[((y + H) % H) * W + ((x + W) % W)]

  const diffuse = toTexture((x, y) => {
    const v = Math.round(255 * Math.min(1, 0.7 + 0.34 * at(x, y)))
    return [v, v, v]
  }, true)

  const normal = toTexture((x, y) => {
    const dx = (at(x + 1, y) - at(x - 1, y)) * 2.2
    // canvas textures are flipped vertically, so +v points up the image
    const dy = (at(x, y - 1) - at(x, y + 1)) * 2.2
    const len = Math.hypot(dx, dy, 1)
    return [(-dx / len) * 127 + 128, (-dy / len) * 127 + 128, (1 / len) * 127 + 128]
  }, false)

  const roughness = toTexture((x, y) => {
    const v = Math.round(255 * (1 - 0.2 * at(x, y)))
    return [v, v, v]
  }, false)

  return { diffuse, normal, roughness }
}
