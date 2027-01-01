// A woven backing just under the strands, so nothing shows through between stitches.
import * as THREE from 'three'

export class Fabric {
  constructor(part, triangles) {
    this.from = part.start
    this.to = part.end
    this.triangles = triangles
    const g = new THREE.BufferGeometry()
    const size = this.to - this.from
    const attr = () => new THREE.BufferAttribute(new Float32Array(size * 3), 3).setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('position', attr())
    g.setAttribute('color', attr())
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(triangles.length), 1))
    this.geometry = g
  }

  update(pos, active, colors) {
    const { from, to, triangles, geometry } = this
    const position = geometry.attributes.position.array
    const color = geometry.attributes.color.array
    for (let i = from; i < to; i++) {
      const k = (i - from) * 3
      position[k] = pos[i * 3]
      position[k + 1] = pos[i * 3 + 1]
      position[k + 2] = pos[i * 3 + 2]
      color[k] = colors[i].r * 0.72
      color[k + 1] = colors[i].g * 0.72
      color[k + 2] = colors[i].b * 0.72
    }
    const index = geometry.index.array
    let o = 0
    for (let t = 0; t < triangles.length; t += 3) {
      const a = triangles[t]
      const b = triangles[t + 1]
      const c = triangles[t + 2]
      if (a >= active || b >= active || c >= active) continue
      index[o++] = a - from
      index[o++] = b - from
      index[o++] = c - from
    }
    geometry.setDrawRange(0, o)
    geometry.index.needsUpdate = true
    geometry.attributes.position.needsUpdate = true
    geometry.attributes.color.needsUpdate = true
    geometry.computeVertexNormals()
    geometry.boundingSphere = null
  }

  dispose() {
    this.geometry.dispose()
  }
}
