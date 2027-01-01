// Safety eyes, noses and embroidered mouths that ride on the surface of the first part.
import * as THREE from 'three'

const TAU = Math.PI * 2
const wrap = (a) => ((a % TAU) + TAU) % TAU

export function makeDetails(topo, pattern, rest) {
  const group = new THREE.Group()
  const main = topo.parts[0]
  const rounds = topo.rounds.slice(main.firstRound, main.firstRound + main.roundCount)
  const black = new THREE.MeshStandardMaterial({ color: '#0b0b0d', roughness: 0.12, metalness: 0.1 })
  const dark = new THREE.MeshStandardMaterial({ color: '#3b1f1a', roughness: 0.45 })
  const ball = new THREE.SphereGeometry(1, 24, 16)

  // The two stitches that bracket an azimuth (0 = front), so eyes land symmetrically.
  const anchor = (round, angle) => {
    const ids = round.stitches
    const centre = [0, 2].map((k) => ids.reduce((s, i) => s + rest[i * 3 + k], 0) / ids.length)
    const want = wrap((angle * Math.PI) / 180)
    let a = ids[0]
    let b = ids[0]
    let below = Infinity
    let above = Infinity
    for (const i of ids) {
      const at = Math.atan2(rest[i * 3] - centre[0], rest[i * 3 + 2] - centre[1])
      if (wrap(want - at) < below) { below = wrap(want - at); a = i }
      if (wrap(at - want) < above) { above = wrap(at - want); b = i }
    }
    return { a, b, f: below + above ? below / (below + above) : 0, ids }
  }

  const items = []
  for (const d of pattern.details) {
    const round = rounds.find((r) => r.number === d.rnd)
    if (!round?.stitches.length) continue
    // a mouth on a muzzle is further out, so it needs a narrower angle
    const spread = d.out ? 8 : 15
    const offsets = d.kind === 'mouth' ? [-3, -2, -1, 0, 1, 2, 3].map((k) => (k * spread) / 3) : [0]
    const anchors = offsets.map((o) => anchor(round, d.angle + o))
    const mesh = new THREE.Mesh(d.kind === 'mouth' ? new THREE.BufferGeometry() : ball, d.kind === 'nose' ? dark : black)
    mesh.frustumCulled = false
    mesh.castShadow = true
    group.add(mesh)
    items.push({ kind: d.kind, mesh, anchors, offsets, out: d.out, owner: d.owner || 0 })
  }

  const surface = (pos, { a, b, f, ids }, lift, target) => {
    let cx = 0
    let cy = 0
    let cz = 0
    for (const i of ids) { cx += pos[i * 3]; cy += pos[i * 3 + 1]; cz += pos[i * 3 + 2] }
    cx /= ids.length; cy /= ids.length; cz /= ids.length
    target.set(
      pos[a * 3] * (1 - f) + pos[b * 3] * f,
      pos[a * 3 + 1] * (1 - f) + pos[b * 3 + 1] * f,
      pos[a * 3 + 2] * (1 - f) + pos[b * 3 + 2] * f,
    )
    const out = new THREE.Vector3(target.x - cx, target.y - cy, target.z - cz).normalize()
    return { point: target.addScaledVector(out, lift), out }
  }

  return {
    group,
    update(pos, active, radius, hidden) {
      for (const { kind, mesh, anchors, offsets, out: forward, owner } of items) {
        mesh.visible = !hidden.has(0) && !hidden.has(owner) && anchors.every((x) => x.a < active && x.b < active)
        if (!mesh.visible) continue
        if (kind === 'mouth') {
          // corners sit a little higher than the middle
          const points = anchors.map((x, k) => {
            const p = surface(pos, x, radius + 0.2 + forward, new THREE.Vector3()).point
            p.y += ((k - 3) / 3) ** 2 * 0.55 - 0.3
            return p
          })
          mesh.geometry.dispose()
          mesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 24, 0.11, 6)
        } else {
          const size = kind === 'eye' ? 0.5 : 0.55
          const { out } = surface(pos, anchors[0], radius + 0.12 + forward, mesh.position)
          mesh.scale.set(size, kind === 'eye' ? size : size * 0.65, size * 0.75)
          mesh.lookAt(mesh.position.clone().add(out))
        }
      }
    },
    dispose() {
      for (const { mesh } of items) if (mesh.geometry !== ball) mesh.geometry.dispose()
      ball.dispose()
      black.dispose()
      dark.dispose()
    },
  }
}
