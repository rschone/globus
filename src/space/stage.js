// A space scene drawn by the globe's own renderer: camera, names, picking. One WebGL context for the whole app.
import { Color, PerspectiveCamera, Scene, SRGBColorSpace, TextureLoader, Vector3 } from 'three'
import { h } from '../dom.js'
import './space.css'

const FOV = 38
const TAN = Math.tan((FOV * Math.PI) / 360)
/** A finger needs this much room around a small body, in CSS pixels. */
const REACH = 22

export function createStage(globe, { distance = 8, min = 1.5, max = 60, azimuth = 0, elevation = 20, background = '#070d1c' } = {}) {
  const { canvas, stage: box } = globe
  const scene = new Scene()
  scene.background = new Color(background)
  const camera = new PerspectiveCamera(FOV, box.clientWidth / Math.max(1, box.clientHeight), 0.05, 4000)
  const layer = h('div', { className: 'sp-labels', 'aria-hidden': 'true' })
  box.append(layer)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const labels = new Set()
  const pickers = []
  const framers = []
  const runners = new Set()
  const textures = []
  let home = { distance, azimuth, elevation }
  const at = { ...home }
  const target = new Vector3()
  let follow = null
  let flight = null
  let swing = null
  const edges = []
  const extras = []
  let dirty = true
  let last = null
  let dead = false

  const invalidate = () => { dirty = true }
  /** On a tall stage the camera backs off, so that what is wide still fits. */
  const backOff = () => 1 / Math.min(1, camera.aspect)
  const limit = (d) => Math.max(min, Math.min(max, d))

  function place() {
    const [a, e] = [(at.azimuth * Math.PI) / 180, (at.elevation * Math.PI) / 180]
    // With `fill` a unit sphere takes that share of the height, or 82 % of the width if the picture is narrow.
    const d = at.distance * (home.fill ? 1 / Math.min(1, (camera.aspect * 0.82) / home.fill) : backOff())
    camera.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(d).add(target)
    camera.near = Math.max(0.01, d / 200)
    camera.updateProjectionMatrix()
    camera.lookAt(target)
    camera.updateMatrixWorld()
  }

  const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true }

  /** Where a thing is on the screen, how big, and how far; null behind the camera. */
  function project(object) {
    const world = object.isVector3 ? object.clone() : object.getWorldPosition(new Vector3())
    const far = world.distanceTo(camera.position)
    const v = world.clone().project(camera)
    if (v.z > 1 || v.z < -1) return null
    const radius = object.userData?.radius ?? 0
    return { world, far, radius, x: ((v.x + 1) / 2) * box.clientWidth, y: ((1 - v.y) / 2) * box.clientHeight, r: (radius / (far * TAN)) * (box.clientHeight / 2) }
  }

  /** Whether a body stands between the camera and the point. */
  function covered(p, object) {
    const ray = p.world.clone().sub(camera.position).normalize()
    const far = p.far - (p.radius || 0.02)
    let hidden = false
    scene.traverseVisible((o) => {
      const r = o.userData.radius
      if (hidden || !r || o === object || o.userData.ghost) return
      const c = o.getWorldPosition(new Vector3()).sub(camera.position)
      const along = c.dot(ray)
      const inside = r * r - (c.lengthSq() - along * along)
      if (inside <= 0) return
      const first = along - Math.sqrt(inside)
      hidden = first > 0 && first < far - 0.02 * r
    })
    return hidden
  }

  function layout() {
    const taken = []
    for (const l of [...labels].sort((a, b) => b.priority - a.priority)) {
      // A body that has an arrow at the border needs no name of its own.
      const p = !l.object.userData?.away && (l.object.isVector3 || shown(l.object)) && project(l.object)
      let fits = p && !covered(p, l.object)
      if (fits) {
        const [w, hgt] = [l.el.offsetWidth || 60, l.el.offsetHeight || 20]
        const x = Math.max(2, Math.min(box.clientWidth - w - 2, p.x - w / 2))
        const y = p.y - Math.min(p.r, box.clientHeight / 3) - hgt - 3
        const rect = [x, y, x + w, y + hgt]
        fits = p.x > -20 && p.x < box.clientWidth + 20 && y > 0 && y < box.clientHeight - hgt
          && !taken.some((t) => rect[0] < t[2] && rect[2] > t[0] && rect[1] < t[3] && rect[3] > t[1])
        if (fits) {
          taken.push(rect)
          l.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`
        }
      }
      l.el.style.visibility = fits ? '' : 'hidden'
    }
  }

  /** An arrow at the border for what has left the picture. */
  function borders() {
    const [w, hgt] = [box.clientWidth, box.clientHeight]
    for (const { el, arrow, object } of edges) {
      const world = object.getWorldPosition(new Vector3())
      const ndc = world.clone().project(camera)
      const v = world.applyMatrix4(camera.matrixWorldInverse)
      const out = v.z > 0 || Math.abs(ndc.x) > 0.98 || Math.abs(ndc.y) > 0.98
      el.hidden = !out
      object.userData.away = out
      if (!out) continue
      const [x, y] = Math.hypot(v.x, v.y) > 1e-6 ? [v.x, -v.y] : [1, 0]
      const [rx, ry] = [w / 2 - el.offsetWidth / 2 - 6, hgt / 2 - el.offsetHeight / 2 - 6]
      const k = Math.min(rx / (Math.abs(x) || 1e-9), ry / (Math.abs(y) || 1e-9))
      el.style.transform = `translate(${(w / 2 + x * k - el.offsetWidth / 2).toFixed(1)}px,${(hgt / 2 + y * k - el.offsetHeight / 2).toFixed(1)}px)`
      arrow.style.transform = `rotate(${Math.atan2(y, x)}rad)`
    }
  }

  function pick(e) {
    const b = canvas.getBoundingClientRect()
    const [x, y] = [e.clientX - b.left, e.clientY - b.top]
    let best = null
    scene.traverseVisible((o) => {
      if (!o.userData.pick) return
      const p = project(o)
      if (!p || Math.hypot(p.x - x, p.y - y) > Math.max(p.r, REACH)) return
      if (!best || p.far < best.p.far) best = { o, p }
    })
    let point = null
    if (best?.p.radius) {
      const ray = new Vector3((x / b.width) * 2 - 1, 1 - (y / b.height) * 2, 0.5).unproject(camera).sub(camera.position).normalize()
      const c = best.p.world.clone().sub(camera.position)
      const along = c.dot(ray)
      const miss = c.lengthSq() - along * along
      if (miss <= best.p.radius ** 2) point = ray.multiplyScalar(along - Math.sqrt(best.p.radius ** 2 - miss)).add(camera.position)
    }
    for (const fn of pickers) fn(best?.o ?? null, point)
  }

  function flyTo(object = null, d = at.distance) {
    follow = object
    const end = limit(d)
    if (reduced) {
      at.distance = end
      flight = null
      if (!object) target.set(0, 0, 0)
    } else flight = { from: target.clone(), distance: at.distance, end, t: 0 }
    invalidate()
  }
  const turn = (dAz, dEl) => {
    swing = null
    at.azimuth = (at.azimuth + dAz) % 360
    at.elevation = Math.max(-89, Math.min(89, at.elevation + dEl))
    invalidate()
  }
  const zoomBy = (f) => { flight = null; at.distance = limit(at.distance * f); invalidate() }
  const goHome = () => {
    swing = null
    Object.assign(at, { azimuth: home.azimuth, elevation: home.elevation })
    flyTo(null, home.distance)
  }

  /* ---------------- hands ---------------- */
  const fingers = new Map()
  let down = null
  const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y) }
  const listen = new AbortController()
  const on = (type, fn, more) => canvas.addEventListener(type, fn, { signal: listen.signal, ...more })
  on('pointerdown', (e) => {
    if (e.isPrimary) fingers.clear()
    down = e.isPrimary ? [e.clientX, e.clientY] : null
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    try { canvas.setPointerCapture(e.pointerId) } catch { /* the pointer is already gone */ }
  })
  on('pointermove', (e) => {
    const was = fingers.get(e.pointerId)
    if (!was) return
    const before = fingers.size === 2 && spread()
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (before) return zoomBy(before / spread())
    if (fingers.size === 1) turn((was.x - e.clientX) * (180 / box.clientHeight), (e.clientY - was.y) * (180 / box.clientHeight))
  })
  on('pointercancel', (e) => fingers.delete(e.pointerId))
  on('pointerup', (e) => {
    fingers.delete(e.pointerId)
    if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) pick(e)
    down = null
  })
  on('wheel', (e) => {
    e.preventDefault()
    const delta = e.deltaY * (e.deltaMode === 1 ? 40 : 1) * (e.ctrlKey ? 6 : 1)
    zoomBy(Math.exp(Math.max(-240, Math.min(240, delta)) * 0.0022))
  }, { passive: false })
  on('keydown', (e) => {
    const move = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, 6], ArrowDown: [0, -6] }[e.key]
    if (move) turn(...move)
    else if (e.key === '+' || e.key === '=') zoomBy(0.8)
    else if (e.key === '-') zoomBy(1.25)
    else return
    e.preventDefault()
  })

  /* ---------------- frames ---------------- */
  function tick(now) {
    const dt = last === null ? 0 : Math.min(0.1, (now - last) / 1000)
    last = now
    for (const fn of runners) { fn(dt, now / 1000); dirty = true }
    if (follow && !flight) {
      const p = follow.getWorldPosition(new Vector3())
      if (p.distanceToSquared(target) > 1e-10) { target.copy(p); dirty = true }
    }
    if (flight) {
      flight.t = Math.min(1, flight.t + dt / 0.9)
      const k = flight.t < 0.5 ? 4 * flight.t ** 3 : 1 - (-2 * flight.t + 2) ** 3 / 2
      target.lerpVectors(flight.from, follow ? follow.getWorldPosition(new Vector3()) : new Vector3(), k)
      at.distance = flight.distance * (flight.end / flight.distance) ** k
      if (flight.t === 1) flight = null
      dirty = true
    }
    if (swing) {
      swing.t = Math.min(1, swing.t + dt / 0.9)
      const k = swing.t < 0.5 ? 4 * swing.t ** 3 : 1 - (-2 * swing.t + 2) ** 3 / 2
      at.azimuth = swing.azimuth + swing.by * k
      at.elevation = swing.elevation + swing.up * k
      if (swing.t === 1) swing = null
      dirty = true
    }
    if (!dirty) return false
    dirty = false
    place()
    for (const fn of framers) fn()
    scene.updateMatrixWorld()
    borders()
    layout()
    return true
  }

  function free(object) {
    object.traverse((o) => {
      for (const l of labels) if (l.object === o) l.remove()
      o.geometry?.dispose()
      for (const m of [o.material ?? []].flat()) {
        m.map?.dispose()
        m.dispose()
      }
    })
  }

  globe.setView({
    scene, camera, tick, zoomBy, home: goHome,
    resize(w, hgt) { camera.aspect = w / hgt; camera.updateProjectionMatrix(); invalidate() },
  })

  return {
    scene, camera, reduced, invalidate, flyTo, zoomBy,
    renderer: globe.renderer,
    home: goHome,
    /** Moves the camera round to look from the given side, by the shorter way. */
    turnTo({ azimuth, elevation }) {
      const by = ((((azimuth - at.azimuth) % 360) + 540) % 360) - 180
      if (reduced) Object.assign(at, { azimuth: at.azimuth + by, elevation })
      else swing = { azimuth: at.azimuth, by, elevation: at.elevation, up: elevation - at.elevation, t: 0 }
      invalidate()
    },
    /** Something of the scene's own lying over the picture, removed with it. */
    overlay(el) { box.append(el); extras.push(el) },
    edge(text, object, className = '') {
      const arrow = h('i', {})
      const el = h('span', { className: `sp-label sp-edge ${className}`, hidden: true, 'aria-hidden': 'true' }, arrow, text)
      box.append(el)
      extras.push(el)
      edges.push({ el, arrow, object })
    },
    add(...objects) { scene.add(...objects); invalidate(); return objects[0] },
    remove(...objects) {
      for (const o of objects) { free(o); o.removeFromParent() }
      invalidate()
    },
    label(text, object, { className = '', priority = 0 } = {}) {
      const el = h('span', { className: `sp-label ${className}`, textContent: text })
      layer.append(el)
      const l = {
        el, object, priority,
        text(t) { el.textContent = t; invalidate() },
        remove() { el.remove(); labels.delete(l) },
      }
      labels.add(l)
      invalidate()
      return l
    },
    texture(file) {
      const t = new TextureLoader().load(`${import.meta.env.BASE_URL}textures/${file}`, () => { if (!dead) invalidate() })
      t.colorSpace = SRGBColorSpace
      t.anisotropy = globe.renderer.capabilities.getMaxAnisotropy()
      textures.push(t)
      return t
    },
    onPick(fn) { pickers.push(fn) },
    onFrame(fn) { framers.push(fn) },
    setHome({ min: near = min, max: far = max, ...view }) {
      ;[min, max] = [near, far]
      home = { ...home, ...view }
      Object.assign(at, home)
      follow = flight = swing = null
      target.set(0, 0, 0)
      invalidate()
    },
    run(fn) {
      if (reduced) return () => {}
      runners.add(fn)
      return () => runners.delete(fn)
    },
    stop() { runners.clear() },
    dispose() {
      if (dead) return
      dead = true
      listen.abort()
      runners.clear()
      free(scene)
      for (const t of textures) t.dispose()
      labels.clear()
      layer.remove()
      for (const el of extras) el.remove()
      globe.setView(null)
    },
  }
}
