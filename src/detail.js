// The sharp patch over the part of the globe in view: the current map drawn again at screen resolution.
import {
  CanvasTexture, Mesh, MeshBasicMaterial, Raycaster, SRGBColorSpace, SphereGeometry, Vector2,
} from 'three'
import { standardOffset } from './data.js'
import { bbox, fromXYZ, normLon } from './geo.js'

const RAD = Math.PI / 180
/** Pixels per degree of an 8192 px base texture, which line widths are stated for. */
export const BASE_PPD = 8192 / 360
/** From this resolution the 10m shapes replace the 50m ones. */
const FINE_PPD = 45
const url = (path) => `${import.meta.env.BASE_URL}${path}`

/** The lon/lat box the camera sees, with a margin. West and east may run past ±180. */
export function visibleWindow(camera, margin = 0.15) {
  camera.updateMatrixWorld()
  const centre = fromXYZ(camera.position.toArray())
  const ray = new Raycaster()
  const ndc = new Vector2()
  let south = centre.lat
  let north = centre.lat
  let west = 0
  let east = 0
  const N = 16
  for (let i = 0; i <= N; i++)
    for (let j = 0; j <= N; j++) {
      ray.setFromCamera(ndc.set((2 * i) / N - 1, (2 * j) / N - 1), camera)
      const { origin, direction } = ray.ray
      const b = origin.dot(direction)
      const disc = b * b - (origin.lengthSq() - 1)
      // A ray past the horizon takes its closest approach, which lies just beyond the limb.
      const p = direction.clone().multiplyScalar(disc > 0 ? -b - Math.sqrt(disc) : -b).add(origin)
      const { lat, lon } = fromXYZ(p.toArray())
      const d = normLon(lon - centre.lon)
      south = Math.min(south, lat); north = Math.max(north, lat)
      west = Math.min(west, d); east = Math.max(east, d)
    }
  let around = false
  for (const s of [1, -1]) {
    if (camera.position.y * s <= 1) continue
    const v = camera.position.clone().set(0, s, 0).project(camera)
    if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1) continue
    around = true
    if (s > 0) north = 90
    else south = -90
  }
  const my = (north - south) * margin
  const mx = (east - west) * margin
  south = Math.max(-90, south - my)
  north = Math.min(90, north + my)
  if (around || east - west + 2 * mx >= 360) return { south, north, west: -180, east: 180 }
  return { south, north, west: centre.lon + west - mx, east: centre.lon + east + mx }
}

/** Canvas size and scale for a window; null when the base texture is already as sharp. */
export function plan(win, screenPpd, cap, basePpd = BASE_PPD) {
  const spanLat = win.north - win.south
  const spanLon = win.east - win.west
  const ppdLat = Math.min(screenPpd, cap / spanLat)
  if (ppdLat < basePpd * 1.3) return null
  // Meridians converge, so a degree of longitude needs fewer pixels away from the equator.
  const widest = win.south <= 0 && win.north >= 0 ? 0 : Math.min(Math.abs(win.south), Math.abs(win.north))
  const ppdLon = Math.min(screenPpd * Math.max(0.03, Math.cos(widest * RAD)), cap / spanLon)
  return { ...win, ppdLat, ppdLon, W: Math.max(16, Math.round(spanLon * ppdLon)), H: Math.max(16, Math.round(spanLat * ppdLat)) }
}

/** True when the patch drawn for `have` still serves a view `win` that would be planned as `want`. */
export function covers(have, want, win) {
  if (!have) return false
  const span = win.east - win.west
  // How far the view starts east of the patch, whichever copy of the world each is counted in.
  const lon = normLon(win.west - have.west + span / 2) - span / 2
  const inside = win.south >= have.south && win.north <= have.north &&
    (have.east - have.west >= 360 || (lon >= -0.001 && lon + span <= have.east - have.west + 0.001))
  const sharp = (a, b) => a > b * 0.75 && a < b * 1.7
  return inside && sharp(have.ppdLat, want.ppdLat) && sharp(have.ppdLon, want.ppdLon)
}

/** The parts of a window inside each copy of the world, as [shift in degrees, west, east]. */
export function worlds({ west, east }) {
  return [-360, 0, 360]
    .map((shift) => [shift, Math.max(west - shift, -180), Math.min(east - shift, 180)])
    .filter(([, a, b]) => b > a)
}

const boxes = new WeakMap()
const boxOf = (poly) => {
  if (!boxes.has(poly)) boxes.set(poly, bbox([poly]))
  return boxes.get(poly)
}
const meets = (b, [w, s, e, n]) => b[2] >= w && b[0] <= e && b[3] >= s && b[1] <= n

/** `data` with `shapes` cut down to what touches the box [west, south, east, north]; `deeper` adds river ranks. */
export function cull(data, shapes, box, deeper = 0) {
  const areas = (list) => list.flatMap((item) => {
    const polys = item.polys.filter((p) => meets(boxOf(p), box))
    if (!polys.length) return []
    // `self` is a map's cache of the uncut shape.
    const { self, ...rest } = item
    return [{ ...rest, polys }]
  })
  const rivers = shapes.rivers.flatMap((r) => {
    const lines = r.lines.filter((l) => meets(boxOf([l]), box))
    return lines.length ? [{ ...r, lines }] : []
  })
  return { ...data, countries: areas(shapes.countries), lakes: areas(shapes.lakes), timezones: areas(shapes.timezones), rivers, deeper }
}

/**
 * Scales every line width and dash a map sets, so strokes grow far slower than the map.
 * `ctx.shrink` is for sizes a map states in degrees of latitude.
 */
export function damped(ctx, damp, shrink) {
  const width = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(ctx), 'lineWidth')
  Object.defineProperty(ctx, 'lineWidth', {
    configurable: true,
    get() { return width.get.call(this) / damp },
    set(v) { width.set.call(this, v * damp) },
  })
  const dash = ctx.setLineDash
  ctx.setLineDash = (list) => dash.call(ctx, list.map((v) => v * damp))
  return Object.assign(ctx, { damp, shrink })
}

/** Tile levels to draw, coarse to fine, for a patch of this resolution. */
export function pickLevels(levels, ppd) {
  let have = 0
  return levels.filter((l) => {
    if (ppd <= have * 1.15) return false
    have = l.px / l.deg
    return true
  })
}

/** Tiles of a level that touch the box [west, south, east, north]. */
export function tilesIn(level, [w, s, e, n]) {
  const { deg } = level
  level.set ??= new Set(level.tiles)
  const out = []
  for (let y = Math.floor((90 - n) / deg); y * deg < 90 - s; y++)
    for (let x = Math.floor((w + 180) / deg); x * deg < e + 180; x++)
      if (level.set.has(`${x}_${y}`)) out.push({ src: `${level.dir}/${x}_${y}.jpg`, west: x * deg - 180, north: 90 - y * deg, deg })
  return out
}

const json = async (path) => {
  const r = await fetch(url(path))
  if (!r.ok) throw new Error(`${path}: ${r.status}`)
  return r.json()
}

let fine
function fineShapes() {
  fine ??= Promise.all(['countries', 'lakes', 'rivers', 'timezones'].map((n) => json(`data/detail/${n}.json`)))
    .then(([countries, lakes, rivers, timezones]) => ({
      countries, lakes, rivers, timezones: timezones.map((z) => ({ ...z, offset: standardOffset(z.tz) })),
    }))
    .catch((e) => { fine = null; throw e })
  return fine
}

let index
const bitmaps = new Map()
function bitmap(src) {
  let b = bitmaps.get(src)
  if (b) bitmaps.delete(src)
  else {
    b = fetch(url(`tiles/${src}`))
      .then((r) => { if (!r.ok) throw new Error(`${src}: ${r.status}`); return r.blob() })
      .then(createImageBitmap)
    b.catch(() => bitmaps.delete(src))
  }
  bitmaps.set(src, b)
  // Decoded tiles are about 4 MB each. Dropped ones are left to the garbage collector, a draw may still hold them.
  for (const key of bitmaps.keys()) { if (bitmaps.size <= 32) break; bitmaps.delete(key) }
  return b
}

export class Detail {
  constructor(globe) {
    this.globe = globe
    this.token = 0
    this.view = ''
  }

  /** Called after every rendered frame; redraws once the camera has been still for a moment. */
  moved() {
    const { camera, stage } = this.globe
    const view = `${camera.position.toArray().map((v) => v.toFixed(5))} ${stage.clientWidth} ${stage.clientHeight}`
    if (view === this.view) return
    this.view = view
    this.token++
    this.schedule()
  }

  schedule() {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.update().catch((e) => console.error(e)), 120)
  }

  want(map) {
    const { camera, stage, renderer } = this.globe
    const dpr = renderer.getPixelRatio()
    const screenPpd = ((stage.clientHeight * dpr) / (2 * Math.tan((camera.fov * RAD) / 2) * (camera.position.length() - 1))) * RAD
    const long = Math.max(stage.clientWidth, stage.clientHeight) * dpr
    const cap = Math.min(renderer.capabilities.maxTextureSize, 4096, Math.max(2048, Math.ceil(long * 1.4)))
    // Satellite pictures are coarser than the drawn maps, so their tiles pay off sooner.
    const { baseWidth } = this.globe
    // A smaller base texture has to stay enough for the whole Earth, or a patch would take memory all the time.
    const base = baseWidth < 8192 ? (baseWidth / 360) * 1.3 : BASE_PPD / (map.coarse ? 1.5 : 1)
    return plan(visibleWindow(camera), screenPpd, cap, base)
  }

  async update() {
    if (!this.map) return
    const p = this.want(this.map)
    if (!p) return this.show(null)
    if (covers(this.mesh?.userData.plan, p, visibleWindow(this.globe.camera, 0))) return
    const mesh = await this.draw(this.map, this.data, p, ++this.token)
    if (mesh) this.show(mesh)
  }

  /** The patch for a map that is about to be shown; nothing when none is needed. */
  async prepare(map, data) {
    const p = this.want(map)
    return p ? this.draw(map, data, p, ++this.token) : null
  }

  use(map, data, mesh) {
    this.map = map
    this.data = data
    this.token++
    this.show(mesh ?? null)
    this.schedule()
  }

  /** Forgets the patch, so the next rendered frame draws a new one. */
  drop() {
    this.token++
    this.view = ''
    this.show(null)
  }

  show(mesh) {
    const old = this.mesh
    if (old === mesh) return
    this.mesh = mesh
    if (mesh) this.globe.scene.add(mesh)
    if (old) {
      this.globe.scene.remove(old)
      old.geometry.dispose()
      old.material.map.dispose()
      old.material.dispose()
    }
    this.globe.dirty = true
  }

  /** Draws the planned window; resolves to nothing when the camera or map changed meanwhile. */
  async draw(map, data, p, token) {
    const shapes = p.ppdLat > FINE_PPD ? await fineShapes() : data
    let tiles = []
    if (map.image) {
      index ??= await json('tiles/index.json')
      const levels = pickLevels(index[map.image.replace('.jpg', '')] ?? [], p.ppdLat)
      tiles = await Promise.all(levels.flatMap((level) => worlds(p).flatMap(([shift, w, e]) =>
        tilesIn(level, [w, p.south, e, p.north]).map(async (t) => ({ ...t, shift, img: await bitmap(t.src) })))))
    }
    if (token !== this.token) return

    const start = performance.now()
    const canvas = Object.assign(document.createElement('canvas'), { width: p.W, height: p.H })
    const VW = p.ppdLon * 360
    const VH = p.ppdLat * 180
    const zoom = Math.max(1, p.ppdLat / BASE_PPD)
    const ctx = damped(canvas.getContext('2d'), (zoom ** 0.3 * 8192) / VW, zoom ** -0.7)
    const deeper = Math.min(6, Math.floor(Math.log2(zoom)))
    for (const [shift, w, e] of worlds(p)) {
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, -(p.west + 180 - shift) * p.ppdLon, -(90 - p.north) * p.ppdLat)
      ctx.beginPath()
      ctx.rect(0, 0, VW, VH)
      ctx.clip()
      for (const t of tiles) {
        if (t.shift !== shift) continue
        // Half a pixel of overlap hides the seams between tiles.
        ctx.drawImage(t.img, (t.west + 180) * p.ppdLon, (90 - t.north) * p.ppdLat, t.deg * p.ppdLon + 0.5, t.deg * p.ppdLat + 0.5)
      }
      map.draw?.(ctx, VW, VH, cull(data, shapes, [w - 0.5, p.south - 0.5, e + 0.5, p.north + 0.5], deeper))
      ctx.restore()
    }

    const tex = new CanvasTexture(canvas)
    tex.colorSpace = SRGBColorSpace
    tex.anisotropy = this.globe.renderer.capabilities.getMaxAnisotropy()
    this.globe.renderer.initTexture(tex)
    canvas.width = canvas.height = 0

    const spanLon = (p.east - p.west) * RAD
    const top = Math.max(1e-4, (90 - p.north) * RAD)
    const bottom = Math.min(Math.PI - 1e-4, (90 - p.south) * RAD)
    const segments = (rad) => Math.max(32, Math.min(256, Math.ceil(rad / RAD / 1.4)))
    const mesh = new Mesh(
      new SphereGeometry(1, segments(spanLon), segments(bottom - top), (p.west + 180) * RAD, spanLon, top, bottom - top),
      // Drawn right over the base sphere and under everything else, so tool lines and dots stay on top.
      new MeshBasicMaterial({ map: tex, depthTest: false, depthWrite: false }),
    )
    mesh.renderOrder = -1
    mesh.userData.plan = p
    this.stats = { ms: Math.round(performance.now() - start), W: p.W, H: p.H, ppd: Math.round(p.ppdLat), tiles: tiles.length }
    return mesh
  }
}
