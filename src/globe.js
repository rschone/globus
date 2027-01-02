import {
  BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, PerspectiveCamera,
  Raycaster, SRGBColorSpace, Scene, SphereGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { Line2 } from 'three/examples/jsm/lines/Line2.js'
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js'
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { outline, triangulate } from './areas.js'
import { Detail } from './detail.js'
import { baseWidth, compact } from './device.js'
import { EARTH_RADIUS, fromXYZ, normLon, toXYZ } from './geo.js'

const FOV = 38
/** The bare sphere, before a map is on it. */
const BARE = '#9fd0ec'
/** The closest the camera gets: about 320 km up, where Czechia is wider than the view. */
const MIN = 1.05
const TAN = Math.tan((FOV * Math.PI) / 360)
/** Largest radius of a marker dot on screen, in CSS pixels. */
const DOT_PX = 13
/** Longest arrow head on screen. */
const HEAD_PX = 28
const vec = (lat, lon, r) => new Vector3(...toXYZ(lat, lon, r))

export class Globe {
  constructor(stage) {
    this.stage = stage
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.canvas = this.renderer.domElement
    this.canvas.tabIndex = 0
    this.canvas.setAttribute('role', 'application')
    this.canvas.setAttribute('aria-label', 'Glóbus. Otáčej šipkami, přibližuj klávesami plus a minus.')
    stage.prepend(this.canvas)

    this.scene = new Scene()
    this.camera = new PerspectiveCamera(FOV, 1, 0.01, 20)
    this.sphere = new Mesh(new SphereGeometry(1, 256, 128), new MeshBasicMaterial({ color: BARE }))
    this.sphere.renderOrder = -2
    this.scene.add(this.sphere)
    this.overlays = new Map()
    this.listeners = { move: [], click: [], hover: [] }

    this.controls = new OrbitControls(this.camera, this.canvas)
    // Zooming is our own: it works on the height above ground, not the distance from the centre.
    Object.assign(this.controls, { enablePan: false, enableZoom: false, enableDamping: true, dampingFactor: 0.12, minDistance: MIN })
    this.controls.addEventListener('start', () => { this.flight = this.zooming = null })
    this.baseWidth = baseWidth(this.renderer.capabilities.maxTextureSize, compact())
    this.detail = new Detail(this)
    // Registered after the renderer's own listener, which has to set up the new context first.
    this.canvas.addEventListener('webglcontextrestored', () => this.restore())

    this.home = 4
    this.lookAt(25, 15, 4)
    new ResizeObserver(() => this.resize()).observe(stage)
    this.resize()
    this.lookAt(30, 15, this.home)
    this.bindPointer()
    this.bindKeys()
    this.dirty = true
    this.renderer.setAnimationLoop((t) => this.tick(t))
  }

  /**
   * Hands the canvas and the renderer to another scene, `{scene, camera, tick(t), resize(w, h)}`, which listens to the
   * canvas itself; null gives the globe back as it was left.
   */
  setView(view) {
    this.view = view
    this.controls.enabled = !view
    this.flight = this.zooming = null
    this.stage.classList.toggle('in-view', !!view)
    this.canvas.setAttribute('aria-label', view ? 'Pohled do vesmíru. Otáčej šipkami, přibližuj klávesami plus a minus.' : 'Glóbus. Otáčej šipkami, přibližuj klávesami plus a minus.')
    view?.resize(this.stage.clientWidth, this.stage.clientHeight)
    this.dirty = true
  }

  on(event, fn) { this.listeners[event].push(fn) }
  emit(event, arg) { for (const fn of this.listeners[event]) fn(arg) }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.stage
    if (!w || !h) return
    const zoom = this.altitude
    this.renderer.setSize(w, h)
    this.camera.aspect = w / h
    // On a wide stage the globe moves left, out from under the legend in the corner.
    const shift = w > 800 ? Math.max(0, Math.min(90, (w - h * 0.86) / 2)) : 0
    this.camera.setViewOffset(w, h, shift, 0, w, h)
    const half = Math.atan(Math.tan((FOV * Math.PI) / 360) * Math.min(1, w / h))
    this.home = 1.09 / Math.sin(half)
    this.controls.maxDistance = this.home * 1.25
    if (this.sized) this.camera.position.setLength(1 + zoom * (this.home - 1))
    this.sized = true
    this.view?.resize(w, h)
    this.dirty = true
  }

  /** 1 is the whole globe, close to 0 is right above the surface. */
  get altitude() { return (this.camera.position.length() - 1) / (this.home - 1) }
  get minAltitude() { return (MIN - 1) / (this.home - 1) }
  get center() { return fromXYZ(this.camera.position.toArray()) }
  /** Height above the ground in Earth radii. */
  get height() { return this.camera.position.length() - 1 }
  /** Kilometres under one CSS pixel in the middle of the view. */
  get kmPerPixel() { return (2 * TAN * this.height * EARTH_RADIUS) / this.stage.clientHeight }

  lookAt(lat, lon, dist = this.camera.position.length()) {
    this.camera.position.copy(vec(Math.max(-89.5, Math.min(89.5, lat)), lon, dist))
    this.controls.update()
    this.camera.updateMatrixWorld()
    this.dirty = true
  }

  flyTo(lat, lon, altitude = this.altitude) {
    altitude = Math.max(this.minAltitude, altitude)
    this.zooming = null
    const from = { ...this.center, alt: this.altitude }
    const dLon = normLon(lon - from.lon)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return this.lookAt(lat, lon, 1 + altitude * (this.home - 1))
    const travel = Math.hypot(lat - from.lat, dLon)
    this.flight = { from, lat, dLon, altitude, start: performance.now(), ms: 500 + Math.min(900, travel * 8) }
  }

  zoomBy(f) {
    const c = this.center
    this.flyTo(c.lat, c.lon, Math.min(1.2, (this.flight?.altitude ?? this.altitude) * f))
  }

  /** Eases towards a new height, keeping the place under `anchor` (a pointer position) where it is. */
  zoomAt(factor, anchor) {
    this.flight = null
    const from = this.zooming?.height ?? this.height
    const height = Math.max(MIN - 1, Math.min(this.controls.maxDistance - 1, from * factor))
    // While the pointer rests, one wheel turn after another keeps the same place, or small errors add up.
    const last = this.anchored
    const same = anchor && last && performance.now() - last.time < 600 && Math.hypot(anchor.clientX - last.clientX, anchor.clientY - last.clientY) < 4
    const point = same ? last.point : anchor && this.pick(anchor)
    this.anchored = anchor && { ...anchor, point, time: performance.now() }
    this.zooming = { height, anchor, point }
  }

  stepZoom() {
    const { height, anchor, point } = this.zooming
    let next = this.height * (height / this.height) ** 0.3
    if (Math.abs(Math.log(next / height)) < 0.005) { next = height; this.zooming = null }
    const c = this.center
    this.lookAt(c.lat, c.lon, 1 + next)
    // Repeated, because each turn only gets closer on a curved surface.
    for (let i = 0; point && i < 4; i++) {
      const under = this.pick(anchor)
      if (!under) return
      const { lat, lon } = this.center
      const [dLat, dLon] = [point.lat - under.lat, normLon(point.lon - under.lon)]
      // Near the limb or a pole the pointer can see something far away; leave the globe alone then.
      if (Math.abs(dLat) > 25 || Math.abs(dLon) > 45) return
      this.lookAt(lat + dLat, lon + dLon)
    }
  }

  tick(now) {
    if (this.view) {
      // `dirty` is set by a lost and restored context, and then the other scene has to be drawn again too.
      if (this.view.tick(now) || this.dirty) this.renderer.render(this.view.scene, this.view.camera)
      this.dirty = false
      return
    }
    if (this.flight) {
      const { from, lat, dLon, altitude, start, ms } = this.flight
      const t = Math.max(0, Math.min(1, (now - start) / ms))
      const e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
      // Heights change by ratio. Going down, the turn runs ahead of the descent; going up, behind it.
      const turn = from.alt > altitude * 1.5 ? 1 - (1 - e) ** 3 : altitude > from.alt * 1.5 ? e ** 2 : e
      const alt = from.alt * (altitude / from.alt) ** e
      this.lookAt(from.lat + (lat - from.lat) * turn, from.lon + dLon * turn, 1 + alt * (this.home - 1))
      if (t === 1) this.flight = null
    }
    if (this.zooming) this.stepZoom()
    const h = this.height
    // Near the ground the surface follows the pointer; far away the globe spins faster than that.
    this.controls.rotateSpeed = Math.min(0.9, h * 0.11 * (1 + 2.4 * Math.min(1, h)))
    if (this.controls.update()) this.dirty = true
    if (!this.dirty) return
    this.dirty = false
    const near = Math.max(0.005, Math.min(0.1, this.height * 0.3))
    if (Math.abs(near - this.camera.near) > this.camera.near * 0.2) {
      this.camera.near = near
      this.camera.updateProjectionMatrix()
    }
    this.camera.updateMatrixWorld()
    this.fitOverlays()
    this.emit('move')
    this.detail.moved()
    this.renderer.render(this.scene, this.camera)
  }

  /** Markers stop growing on screen, and dashes keep their length, however near the camera comes. */
  fitOverlays() {
    const h = this.height
    const px = this.stage.clientHeight / (2 * TAN * h)
    for (const group of this.overlays.values())
      group.traverse((o) => {
        const d = o.userData.dot
        if (d) {
          const scale = Math.min(1, DOT_PX / (d.size * 1.45 * px))
          o.scale.setScalar(scale)
          o.position.copy(d.at).setLength(d.base + d.lift * scale)
        }
        if (o.userData.head) o.scale.setScalar(Math.min(1, HEAD_PX / (o.userData.head * px)))
        // At most 6 px thick, or it covers the whole polar region from close up.
        if (o.userData.axis) o.scale.x = o.scale.z = Math.min(1, 6 / (0.016 * px))
        // A layer that sizes its own dashes to the zoom marks them `userData.fitted`.
        if (o.material?.dashed && !o.material.userData.fitted) o.material.dashScale = Math.max(1, 0.8 / h)
      })
  }

  pick(e) {
    const r = this.canvas.getBoundingClientRect()
    this.ray ??= new Raycaster()
    this.ray.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.camera)
    const hit = this.ray.ray.intersectSphere({ center: new Vector3(), radius: 1 }, new Vector3())
    return hit && fromXYZ(hit.toArray())
  }

  bindPointer() {
    let down = null
    const c = this.canvas
    const fingers = new Map()
    const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) }
    c.addEventListener('wheel', (e) => {
      if (this.view) return
      e.preventDefault()
      // A trackpad pinch arrives as a wheel with ctrlKey and much smaller steps.
      const delta = e.deltaY * (e.deltaMode === 1 ? 40 : 1) * (e.ctrlKey ? 6 : 1)
      this.zoomAt(Math.exp(Math.max(-240, Math.min(240, delta)) * 0.0022), { clientX: e.clientX, clientY: e.clientY })
    }, { passive: false })
    c.addEventListener('pointercancel', (e) => fingers.delete(e.pointerId))
    c.addEventListener('pointerdown', (e) => {
      if (this.view) return
      down = e.isPrimary ? [e.clientX, e.clientY] : null
      if (e.isPrimary) fingers.clear()
      if (e.pointerType === 'touch') fingers.set(e.pointerId, e)
    })
    c.addEventListener('pointermove', (e) => {
      if (!fingers.has(e.pointerId)) return
      const before = fingers.size === 2 && spread()
      fingers.set(e.pointerId, e)
      if (before) this.zoomAt(before / spread())
    })
    c.addEventListener('pointerup', (e) => {
      fingers.delete(e.pointerId)
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) { const p = this.pick(e); if (p) this.emit('click', p) }
      down = null
    })
    c.addEventListener('pointermove', (e) => { if (!this.view) this.emit('hover', this.pick(e)) })
    c.addEventListener('pointerleave', () => this.emit('hover', null))
  }

  bindKeys() {
    this.canvas.addEventListener('keydown', (e) => {
      if (this.view) return
      const step = Math.min(20, 9 * this.height)
      const { lat, lon } = this.center
      const move = { ArrowUp: [step, 0], ArrowDown: [-step, 0], ArrowLeft: [0, -step], ArrowRight: [0, step] }[e.key]
      // Meridians converge, so the same stretch of ground is more degrees of longitude further north.
      const wide = Math.max(0.2, Math.cos((lat * Math.PI) / 180))
      if (move) { this.flight = this.zooming = null; this.lookAt(lat + move[0], lon + move[1] / wide) }
      else if (e.key === '+' || e.key === '=') this.zoomBy(0.7)
      else if (e.key === '-') this.zoomBy(1.4)
      else return
      e.preventDefault()
    })
  }

  /** Textures do not outlive a lost context and their canvases are already freed, so both are drawn again. */
  restore() {
    this.detail.drop()
    const m = this.sphere.material
    m.map?.dispose()
    m.map = null
    m.color.set(BARE)
    m.needsUpdate = true
    this.dirty = true
    // A map still being drawn is the one asked for, and wins over the one shown.
    const again = this.asked ?? this.shown
    if (again) this.setMap(...again).catch((e) => console.error(e))
  }

  async setMap(map, data) {
    this.asked = [map, data]
    try {
      await this.paint(map, data)
    } catch (e) {
      if (this.asked?.[0] === map) this.asked = null
      throw e
    }
  }

  async paint(map, data) {
    const token = (this.mapToken = Symbol())
    // The sharp patch of the new map is drawn first, so both appear in the same frame.
    const patch = await this.detail.prepare(map, data).catch((e) => console.error(e))
    if (token !== this.mapToken) return
    const W = this.baseWidth
    const canvas = Object.assign(document.createElement('canvas'), { width: W, height: W / 2 })
    const ctx = canvas.getContext('2d')
    if (map.image) {
      const img = new Image()
      img.src = `${import.meta.env.BASE_URL}textures/${map.image}`
      await img.decode()
      if (token !== this.mapToken) return
      ctx.drawImage(img, 0, 0, W, W / 2)
    }
    map.draw?.(ctx, W, W / 2, data)
    const tex = new CanvasTexture(canvas)
    tex.colorSpace = SRGBColorSpace
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy()
    const m = this.sphere.material
    m.map?.dispose()
    m.map = tex
    m.color = new Color('#fff')
    m.needsUpdate = true
    this.renderer.initTexture(tex)
    canvas.width = canvas.height = 0
    this.detail.use(map, data, patch)
    this.shown = [map, data]
    this.asked = null
    this.dirty = true
  }

  setOverlay(id, objects = []) {
    const old = this.overlays.get(id)
    if (old) {
      this.scene.remove(old)
      old.traverse((o) => { o.geometry?.dispose(); o.material?.dispose() })
      this.overlays.delete(id)
    }
    if (objects.length) {
      const g = new Group()
      g.add(...objects.flat())
      this.scene.add(g)
      this.overlays.set(id, g)
    }
    this.dirty = true
  }
}

/** A line over the surface; `casing` adds a white edge so it reads on every map. */
export function line(points, color, width = 3, { casing = true, opacity = 1, r = 1.001, dashed = false } = {}) {
  const flat = points.flatMap(([lat, lon]) => toXYZ(lat, lon, r))
  const make = (c, w, order, dash) => {
    const l = new Line2(
      new LineGeometry().setPositions(flat),
      new LineMaterial({ color: c, linewidth: w, transparent: true, opacity, depthWrite: false, dashed: dash, dashSize: 0.025, gapSize: 0.018 }),
    )
    if (dash) l.computeLineDistances()
    l.renderOrder = order
    return l
  }
  return [...(casing ? [make('#ffffff', width + 3, 2, false)] : []), make(color, width, 3, dashed)]
}

/** Many separate pieces of line, as pairs of [lat, lon], in one object and without a texture. */
export function pieces(pairs, color, width = 1.5, { opacity = 1, r = 1.0007 } = {}) {
  const l = new LineSegments2(
    new LineSegmentsGeometry().setPositions(pairs.flatMap(([lat, lon]) => toXYZ(lat, lon, r))),
    new LineMaterial({ color, linewidth: width, transparent: true, opacity, depthWrite: false }),
  )
  l.renderOrder = 1
  return l
}

export const parallel = (lat, from = -180, to = 180) => {
  const n = Math.max(2, Math.ceil(Math.abs(to - from) / 1.5))
  return Array.from({ length: n + 1 }, (_, i) => [lat, from + ((to - from) * i) / n])
}
export const meridian = (lon, from = -90, to = 90) => {
  const n = Math.max(2, Math.ceil(Math.abs(to - from) / 1.5))
  return Array.from({ length: n + 1 }, (_, i) => [from + ((to - from) * i) / n, lon])
}

export function arrowHead(from, tip, color, size) {
  const a = vec(...from, 1.001)
  const b = vec(...tip, 1.001)
  const dir = b.clone().sub(a).normalize()
  const cone = (c, s, order) => {
    const m = new Mesh(new ConeGeometry(s * 0.42, s, 24), new MeshBasicMaterial({ color: c }))
    m.position.copy(b)
    m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir)
    m.renderOrder = order
    m.userData.head = size
    return m
  }
  return [cone(color, size, 4)]
}

export function dot(lat, lon, color, size) {
  const ball = (c, s, lift) => {
    const m = new Mesh(new SphereGeometry(s, 24, 16), new MeshBasicMaterial({ color: c }))
    m.position.copy(vec(lat, lon, 1.0008 + lift))
    m.userData.dot = { size, base: 1.0008, lift, at: m.position.clone() }
    m.renderOrder = 5
    return m
  }
  return [ball('#ffffff', size * 1.45, 0), ball(color, size, size * 0.75)]
}

export function axis(color) {
  return [1, -1].map((s) => {
    const m = new Mesh(new CylinderGeometry(0.008, 0.008, 0.16, 12), new MeshBasicMaterial({ color }))
    m.position.set(0, s * 1.08, 0)
    m.userData.axis = true
    return m
  })
}

/** A see-through fill with an outline over whole polygons ([lon, lat]), under lines, dots and labels. */
export function areaFill(polys, { color = '#d6006e', opacity = 0.18 } = {}) {
  const at = (lon, lat, r) => toXYZ(lat, lon, r)
  const lonLat = triangulate(polys)
  const corners = []
  for (let i = 0; i < lonLat.length; i += 2) corners.push(...at(lonLat[i], lonLat[i + 1], 1.0004))
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(corners, 3))
  // Transparent things are drawn after the dots, so the fill must stay depth-tested below them.
  const fill = new Mesh(geometry, new MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false }))
  fill.renderOrder = -0.5
  const ends = outline(polys).flatMap(([a, b]) => [...at(...a, 1.0006), ...at(...b, 1.0006)])
  const border = (c, linewidth, order) => {
    const l = new LineSegments2(
      new LineSegmentsGeometry().setPositions(ends),
      new LineMaterial({ color: c, linewidth, transparent: true, depthWrite: false }),
    )
    l.renderOrder = order
    return l
  }
  return [fill, border('#ffffff', 4.5, 0.5), border(color, 2, 1)]
}
