// Owns the Three.js scene, the physics loop and picking. React only sends intent.
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { buildTopology } from '../crochet/topology.js'
import { layoutNodes } from '../physics/layout.js'
import { YarnSolver, BEND, SEW, SHEAR, VERTICAL, YARN } from '../physics/solver.js'
import { YarnStrand, baseColors, detailFor, heatColor } from './yarnStrand.js'
import { makeDetails } from './details.js'
import { Fabric } from './fabric.js'
import { makeYarnTextures } from './yarnTextures.js'
import { makeFuzzMaterial, makeYarnMaterial } from './yarnMaterial.js'

const BG = 0x11151c
const SELECT = new THREE.Color('#ffd36b')
const SHADOW_SPAN = 56

function radialTexture(stops, size = 256) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  for (const [at, color] of stops) grad.addColorStop(at, color)
  g.fillStyle = grad
  g.fillRect(0, 0, size, size)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export class YarnEngine {
  constructor(container, { onPick, onStats }) {
    this.container = container
    this.onPick = onPick
    this.onStats = onStats
    this.view = 'yarn'
    this.selected = -1
    this.hidden = new Set()
    this.solver = null
    this.dirty = true
    this.frameNo = 0

    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    this.renderer = renderer
    container.appendChild(renderer.domElement)
    renderer.domElement.style.display = 'block'
    renderer.domElement.style.touchAction = 'none'

    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(BG)
    this.scene.fog = new THREE.Fog(BG, 70, 170)
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 500)
    this.camera.position.set(14, 16, 26)
    this.controls = new OrbitControls(this.camera, renderer.domElement)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.09
    this.controls.maxPolarAngle = Math.PI * 0.495
    this.controls.minDistance = 4
    this.controls.maxDistance = 140
    this.controls.addEventListener('change', () => { this.needsRender = true })

    this.buildLights()
    this.buildFloor()

    this.textures = makeYarnTextures()
    this.yarnMaterial = makeYarnMaterial(this.textures)
    this.fuzzMaterial = makeFuzzMaterial()
    this.fabricMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide })

    this.marker = new THREE.Group()
    this.scene.add(this.marker)

    this.raycaster = new THREE.Raycaster()
    const el = renderer.domElement
    this.onDown = (e) => { this.down = { x: e.clientX, y: e.clientY } }
    this.onUp = (e) => {
      if (!this.down || Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 6) return
      this.pick(e)
    }
    el.addEventListener('pointerdown', this.onDown)
    el.addEventListener('pointerup', this.onUp)

    this.resizer = new ResizeObserver(() => this.resize())
    this.resizer.observe(container)
    this.resize()

    this.last = performance.now()
    this.statClock = this.last
    this.statFrames = 0
    this.cost = 0
    this.loop = this.loop.bind(this)
    this.raf = requestAnimationFrame(this.loop)
  }

  buildLights() {
    this.scene.add(new THREE.HemisphereLight(0xdde6ff, 0x2a211c, 1.0))
    const key = new THREE.DirectionalLight(0xfff0dd, 2.4)
    key.position.set(14, 26, 16)
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    const s = key.shadow.camera
    s.left = s.bottom = -24
    s.right = s.top = 24
    s.near = 1
    s.far = 80
    key.shadow.bias = -0.0008
    key.shadow.normalBias = 0.05
    key.shadow.radius = 4
    const fill = new THREE.DirectionalLight(0xbcd2ff, 0.8)
    fill.position.set(-20, 10, 8)
    const rim = new THREE.DirectionalLight(0xffffff, 1.5)
    rim.position.set(-6, 14, -22)
    this.scene.add(key, fill, rim)
  }

  buildFloor() {
    const flat = (mesh, y) => {
      mesh.rotation.x = -Math.PI / 2
      mesh.position.y = y
      this.scene.add(mesh)
      return mesh
    }
    const sweep = radialTexture([[0, '#2b3342'], [0.45, '#1d2430'], [1, '#11151c']])
    flat(new THREE.Mesh(new THREE.CircleGeometry(60, 72), new THREE.MeshBasicMaterial({ map: sweep, toneMapped: false })), -0.06)
    const grid = new THREE.GridHelper(60, 30, 0x5a6b85, 0x3a465a)
    grid.material.transparent = true
    grid.material.opacity = 0.22
    grid.position.y = -0.04
    this.scene.add(grid)
    const catcher = flat(new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.28 })), -0.02)
    catcher.receiveShadow = true

    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 512
    this.contact = { canvas, ctx: canvas.getContext('2d'), texture: new THREE.CanvasTexture(canvas) }
    const sprite = document.createElement('canvas')
    sprite.width = sprite.height = 64
    const g = sprite.getContext('2d')
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    grad.addColorStop(0, 'rgba(0,0,0,1)')
    grad.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, 64, 64)
    this.contact.sprite = sprite
    flat(new THREE.Mesh(
      new THREE.PlaneGeometry(SHADOW_SPAN, SHADOW_SPAN),
      new THREE.MeshBasicMaterial({ map: this.contact.texture, transparent: true, depthWrite: false }),
    ), -0.01)
  }

  updateContactShadow() {
    const { ctx, sprite, canvas, texture } = this.contact
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const { pos, active } = this.solver
    const k = canvas.width / SHADOW_SPAN
    for (let i = 0; i < active; i++) {
      if (this.hidden.has(this.topo.nodes[i].part)) continue
      const y = pos[i * 3 + 1]
      const alpha = 0.22 * Math.exp(-y / 1.4)
      if (alpha < 0.008) continue
      const size = (1.8 + y * 0.7) * k
      ctx.globalAlpha = alpha
      ctx.drawImage(sprite, canvas.width / 2 + pos[i * 3] * k - size / 2, canvas.height / 2 + pos[i * 3 + 2] * k - size / 2, size, size)
    }
    ctx.globalAlpha = 1
    texture.needsUpdate = true
  }

  // carry: keep the current shape for unchanged stitches while the pattern is edited.
  setModel(pattern, params, { carry = false, reframe = true } = {}) {
    const topo = buildTopology(pattern)
    const old = this.solver
    this.disposeModel()
    if (!topo.nodes.length) {
      this.solver = null
      this.needsRender = true
      return topo
    }
    const layout = layoutNodes(topo, pattern)
    const solver = new YarnSolver(topo, layout)
    solver.setParams(params)
    const matches = (i) => {
      const a = topo.nodes[i]
      const b = old.topo.nodes[i]
      return !!b && b.type === a.type && b.parents.join() === a.parents.join()
    }
    // Only an edit of the same piece keeps its shape; a rewrite starts fresh.
    let kept = 0
    if (carry && old) {
      const shared = Math.min(solver.n, old.topo.nodes.length)
      for (let i = 0; i < shared; i++) if (matches(i)) kept++
      if (kept < shared * 0.8) { carry = false; reframe = true }
    } else if (carry) reframe = true
    if (carry && old) {
      for (let i = 0; i < solver.n; i++) {
        const a = topo.nodes[i]
        const p = a.parents[0] ?? i - 1
        for (let c = 0; c < 3; c++) {
          const v = matches(i) ? old.pos[i * 3 + c]
            : p >= 0 ? solver.pos[p * 3 + c] + solver.rest0[i * 3 + c] - solver.rest0[p * 3 + c]
              : solver.rest0[i * 3 + c]
          solver.pos[i * 3 + c] = solver.prev[i * 3 + c] = v
        }
      }
    }
    this.topo = topo
    this.solver = solver
    const detail = detailFor(topo)
    this.pieces = topo.parts.map((part, index) => {
      const strand = new YarnStrand(topo, part, detail)
      const mesh = new THREE.Mesh(strand.geometry, this.yarnMaterial)
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.frustumCulled = false
      mesh.userData.strand = strand
      const fuzz = new THREE.Mesh(strand.geometry, this.fuzzMaterial)
      fuzz.frustumCulled = false
      fuzz.raycast = () => {}
      const fabric = new Fabric(part, solver.surfaces[index])
      const backing = new THREE.Mesh(fabric.geometry, this.fabricMaterial)
      backing.castShadow = true
      backing.receiveShadow = true
      backing.frustumCulled = false
      this.scene.add(mesh, fuzz, backing)
      return { strand, mesh, fuzz, fabric, backing }
    })
    this.base = baseColors(topo)
    this.colors = this.base.map((c) => c.clone())
    this.details = makeDetails(topo, pattern, solver.rest0)
    this.scene.add(this.details.group)
    this.buildGraph()
    this.selected = -1
    this.applyView()
    if (reframe) this.frame(layout.flat)
    this.flat = layout.flat
    this.dirty = true
    return topo
  }

  buildGraph() {
    const { solver, topo } = this
    const group = new THREE.Group()
    const nodes = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.17, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), solver.n)
    nodes.frustumCulled = false
    topo.nodes.forEach((n, i) => nodes.setColorAt(i, new THREE.Color(n.color)))
    group.add(nodes)
    const styles = { [YARN]: ['#ffc857', 0.95], [VERTICAL]: ['#59d6ff', 0.85], [SHEAR]: ['#7d8ba3', 0.22], [BEND]: ['#b48cff', 0.14], [SEW]: ['#ff7ac8', 0.9] }
    this.edges = []
    for (const kind of [YARN, VERTICAL, SHEAR, BEND, SEW]) {
      const list = []
      for (let c = 0; c < solver.m; c++) if (solver.ck[c] === kind) list.push(c)
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(list.length * 6), 3).setUsage(THREE.DynamicDrawUsage))
      const [color, opacity] = styles[kind]
      const lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color, transparent: true, opacity, toneMapped: false }))
      lines.frustumCulled = false
      group.add(lines)
      this.edges.push({ list, geometry })
    }
    this.graphNodes = nodes
    this.graph = group
    this.scene.add(group)
  }

  updateGraph() {
    const { pos, ca, cb, active } = this.solver
    const m = new THREE.Matrix4()
    for (let i = 0; i < active; i++) {
      const s = this.hidden.has(this.topo.nodes[i].part) ? 0 : i === this.selected ? 1.8 : 1
      m.makeScale(s, s, s).setPosition(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])
      this.graphNodes.setMatrixAt(i, m)
    }
    this.graphNodes.count = active
    this.graphNodes.instanceMatrix.needsUpdate = true
    this.graphNodes.boundingSphere = null
    for (const { list, geometry } of this.edges) {
      const out = geometry.attributes.position.array
      let o = 0
      for (const c of list) {
        const a = ca[c]
        const b = cb[c]
        if (a >= active || b >= active) continue
        if (this.hidden.has(this.topo.nodes[a].part) || this.hidden.has(this.topo.nodes[b].part)) continue
        for (const i of [a, b]) {
          out[o++] = pos[i * 3]
          out[o++] = pos[i * 3 + 1]
          out[o++] = pos[i * 3 + 2]
        }
      }
      geometry.setDrawRange(0, o / 3)
      geometry.attributes.position.needsUpdate = true
    }
  }

  updateColors() {
    const { solver, topo } = this
    if (this.view === 'heat') {
      const strain = solver.computeStrain()
      // Stuffed models use a fixed scale, so moving the stuffing slider visibly changes colour.
      if (topo.parts.some((p) => p.stuffed)) this.heatMax = 0.12
      else {
        const sorted = Array.from(strain.subarray(0, solver.active)).sort((a, b) => a - b)
        const target = Math.max(0.03, sorted[Math.floor(sorted.length * 0.96)] || 0)
        this.heatMax = this.heatMax ? this.heatMax + (target - this.heatMax) * 0.25 : target
      }
      for (let i = 0; i < solver.n; i++) heatColor(strain[i] / this.heatMax, this.colors[i])
    } else {
      for (let i = 0; i < topo.nodes.length; i++) this.colors[i].copy(this.base[i])
    }
    if (this.selected >= 0 && this.colors[this.selected]) this.colors[this.selected].lerp(SELECT, 0.75)
  }

  updateMarker() {
    const { solver, selected } = this
    for (const child of [...this.marker.children]) {
      child.geometry.dispose()
      child.material.dispose()
      this.marker.remove(child)
    }
    if (!solver || selected < 0 || selected >= solver.active) return
    const at = (i) => new THREE.Vector3(solver.pos[i * 3], solver.pos[i * 3 + 1], solver.pos[i * 3 + 2])
    const overlay = { depthTest: false, transparent: true, toneMapped: false }
    const halo = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 1),
      new THREE.MeshBasicMaterial({ color: '#ffd36b', wireframe: true, opacity: 0.9, ...overlay }))
    halo.position.copy(at(selected))
    halo.renderOrder = 10
    this.marker.add(halo)
    const node = this.topo.nodes[selected]
    const links = (ids, color) => {
      const pts = ids.filter((i) => i < solver.active).flatMap((i) => [at(selected), at(i)])
      if (!pts.length) return
      const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color, ...overlay }))
      lines.renderOrder = 11
      this.marker.add(lines)
      for (const i of ids.filter((i) => i < solver.active)) {
        const dot = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 1), new THREE.MeshBasicMaterial({ color, ...overlay }))
        dot.position.copy(at(i))
        dot.renderOrder = 12
        this.marker.add(dot)
      }
    }
    links(node.parents, '#ff7ac8')
    links(node.children, '#59d6ff')
  }

  applyView() {
    if (!this.solver) return
    const graph = this.view === 'graph'
    this.graph.visible = graph
    this.pieces.forEach(({ mesh, fuzz, backing }, k) => {
      backing.visible = !graph && !this.hidden.has(k)
      mesh.visible = !graph && !this.hidden.has(k)
      fuzz.visible = this.view === 'yarn' && !this.hidden.has(k)
    })
    this.details.group.visible = !graph
    const heat = this.view === 'heat'
    const map = heat ? null : this.textures.diffuse
    if (this.yarnMaterial.map !== map) {
      this.yarnMaterial.map = map
      this.yarnMaterial.needsUpdate = true
    }
    this.yarnMaterial.userData.rim.value = heat ? 0.15 : 0.55
    this.heatMax = 0
    this.dirty = true
  }

  setView(view) {
    this.view = view
    this.applyView()
  }

  // Indices of pieces to leave out of the picture.
  setHidden(indices) {
    this.hidden = new Set(indices)
    this.applyView()
  }

  setParams(params) {
    if (!this.solver) return
    this.solver.setParams(params)
    this.dirty = true
  }

  setActive(k) {
    if (!this.solver || k === this.solver.active) return
    this.solver.setActive(k)
    this.dirty = true
  }

  setSelected(id) {
    if (this.selected === id) return
    this.selected = id
    this.dirty = true
  }

  settle() { this.solver?.settle() }

  reset() {
    this.solver?.reset()
    this.dirty = true
  }

  frame(flat = this.flat) {
    if (!this.solver) return
    const box = new THREE.Box3()
    const v = new THREE.Vector3()
    const { pos, n } = this.solver
    for (let i = 0; i < n; i++) box.expandByPoint(v.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]))
    const sphere = box.getBoundingSphere(new THREE.Sphere())
    const half = THREE.MathUtils.degToRad(this.camera.fov / 2)
    const fit = Math.min(half, Math.atan(Math.tan(half) * this.camera.aspect))
    const distance = Math.max(8, ((sphere.radius + 0.8) / Math.sin(fit)) * (flat ? 0.9 : 0.98))
    const dir = flat ? new THREE.Vector3(0.12, 1, 0.72) : new THREE.Vector3(0.45, 0.55, 1)
    this.controls.target.copy(sphere.center)
    this.camera.position.copy(sphere.center).addScaledVector(dir.normalize(), distance)
    this.controls.update()
    this.needsRender = true
  }

  pick(e) {
    if (!this.solver) return
    const rect = this.renderer.domElement.getBoundingClientRect()
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
    this.raycaster.setFromCamera(ndc, this.camera)
    let id = -1
    if (this.view === 'graph') {
      const hit = this.raycaster.intersectObject(this.graphNodes)[0]
      if (hit) id = hit.instanceId
    } else {
      const hit = this.raycaster.intersectObjects(this.pieces.map((p) => p.mesh).filter((m) => m.visible))[0]
      if (hit) id = hit.object.userData.strand.stitchAtFace(hit.faceIndex)
    }
    this.onPick(id)
  }

  resize() {
    const w = this.container.clientWidth || 1
    const h = this.container.clientHeight || 1
    this.renderer.setSize(w, h)
    const before = this.camera.aspect
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    if (Math.abs(before - this.camera.aspect) > 0.25) this.frame()
    this.needsRender = true
  }

  loop(now) {
    this.raf = requestAnimationFrame(this.loop)
    this.controls.update()
    const solver = this.solver
    if (solver) {
      const t0 = performance.now()
      const moved = solver.step()
      // Big pieces rebuild their mesh every other frame so orbiting stays smooth.
      this.tick = (this.tick || 0) + 1
      const skip = !this.dirty && this.cost > 11 && this.tick % 2 === 0 && !solver.asleep
      if ((moved || this.dirty) && !skip) {
        this.frameNo++
        const { active } = solver
        if (this.view === 'graph') this.updateGraph()
        else {
          if (this.dirty || this.view === 'yarn' || this.frameNo % 4 === 0) this.updateColors()
          for (const { strand, fabric } of this.pieces) {
            strand.updatePoints(solver.pos, active)
            // strands are drawn a little plump so neighbouring stitches touch
            strand.updateTube(active, solver.radius * 1.15, this.colors)
            fabric.update(solver.pos, active, this.colors)
          }
          this.details.update(solver.pos, active, solver.radius, this.hidden)
          this.fuzzMaterial.uniforms.lift.value = solver.radius * 0.28
        }
        if (this.dirty || this.frameNo % 3 === 0 || solver.asleep) this.updateContactShadow()
        this.updateMarker()
        this.dirty = false
        this.needsRender = true
        this.cost += (performance.now() - t0 - this.cost) * 0.1
      }
    }
    if (this.needsRender) {
      this.renderer.render(this.scene, this.camera)
      this.needsRender = false
    }
    this.statFrames++
    if (now - this.statClock > 500) {
      this.onStats({
        fps: Math.round((this.statFrames * 1000) / (now - this.statClock)),
        nodes: solver?.active ?? 0,
        constraints: solver ? solver.upTo[solver.active] : 0,
        asleep: solver?.asleep ?? true,
        cost: this.cost,
        heatMax: this.heatMax || 0,
        fill: solver && this.view === 'heat' ? solver.fill() : [],
        inspect: solver && this.selected >= 0 && this.selected < solver.active ? solver.inspect(this.selected) : null,
      })
      this.statClock = now
      this.statFrames = 0
    }
  }

  disposeModel() {
    if (!this.pieces) return
    this.scene.remove(this.graph, this.details.group)
    for (const { mesh, fuzz, backing, strand, fabric } of this.pieces) {
      this.scene.remove(mesh, fuzz, backing)
      strand.dispose()
      fabric.dispose()
    }
    this.details.dispose()
    this.graph.traverse((o) => { o.geometry?.dispose(); o.material?.dispose() })
    this.pieces = null
    this.selected = -1
    this.updateMarkerClear()
  }

  updateMarkerClear() {
    for (const child of [...this.marker.children]) {
      child.geometry.dispose()
      child.material.dispose()
      this.marker.remove(child)
    }
  }

  dispose() {
    cancelAnimationFrame(this.raf)
    this.resizer.disconnect()
    const el = this.renderer.domElement
    el.removeEventListener('pointerdown', this.onDown)
    el.removeEventListener('pointerup', this.onUp)
    this.disposeModel()
    this.controls.dispose()
    this.renderer.dispose()
    el.remove()
  }
}
