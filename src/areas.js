// Shapes of named areas, and the geometry for drawing them. No DOM: Node tests import this.
import { ShapeUtils, Vector2 } from 'three'
import { fitView } from './data.js'
import { bbox, contains, normLon } from './geo.js'

const RAD = Math.PI / 180

let shapes
/** The shapes of public/data/areas.json, fetched on first use. */
export function loadAreas() {
  shapes ??= fetch(`${import.meta.env.BASE_URL}data/areas.json`)
    .then((r) => { if (!r.ok) throw new Error(`areas.json: ${r.status}`); return r.json() })
    .catch((e) => { shapes = null; throw e })
  return shapes
}

/** Rough area in square degrees of a great circle, good for comparing parts. */
const size = (ring) => {
  const [x0, y0] = ring[0]
  let [sum, lats] = [0, 0]
  for (let i = 0; i < ring.length; i++) {
    const [[x, y], [u, v]] = [ring[i], ring[(i + 1) % ring.length]]
    sum += (x - x0) * (v - y0) - (u - x0) * (y - y0)
    lats += y
  }
  return (Math.abs(sum) / 2) * Math.cos((lats / ring.length) * RAD)
}

/** The smallest lon/lat box around boxes, going across the 180th meridian when that is shorter: east may pass 180. */
function around(boxes) {
  const south = Math.min(...boxes.map((b) => b[1]))
  const north = Math.max(...boxes.map((b) => b[3]))
  const runs = boxes.map((b) => [b[0], b[2]]).sort((a, b) => a[0] - b[0])
  let reach = runs[0][1]
  let gap = [0, 0, 0]
  for (const [from, to] of runs) {
    if (from - reach > gap[0]) gap = [from - reach, reach, from]
    reach = Math.max(reach, to)
  }
  const west = runs[0][0]
  if (gap[0] > west + 360 - reach) return [gap[2], south, gap[1] + 360, north]
  return [west, south, reach, north]
}

/** The parts the camera should frame: the one at `place`, what lies close to it and what is nearly as big. */
function mainParts(polys, { lat, lon }) {
  const parts = polys.map((poly) => ({ poly, box: bbox([poly]), size: size(poly[0]) }))
  const home = parts.find((p) => contains({ polys: [p.poly], box: p.box }, lat, lon)) ?? parts.reduce((a, b) => (b.size > a.size ? b : a))
  const [w, s, e, n] = home.box
  const near = Math.max(5, 0.2 * Math.max(e - w, n - s))
  const apart = (a, b) => Math.max(b[1] - a[3], a[1] - b[3], Math.min(...[-360, 0, 360].map((t) => Math.max(b[0] + t - a[2], a[0] - b[2] - t))))
  return parts.filter((p) => p === home || p.size > 0.3 * home.size || apart(home.box, p.box) < near).map((p) => p.poly)
}

/**
 * The area of a place, or null when it has none. `data` is the app data plus `areas` from `loadAreas()`.
 * `polys` is all of it in [lon, lat]; `main`, `box` and `center` are the part to look at.
 * `approx` says the edge is not a real line, so the shape only shows roughly where it is.
 */
export function areaOf(place, data) {
  let polys
  if (place.kind === 'country') polys = data.countries.find((c) => c.name === place.name)?.polys
  else polys = data.areas?.[`${place.kind}:${place.name}`]
  // An island that is a whole country has its shape there.
  if (!polys && place.kind === 'island') polys = data.countries.find((c) => c.name === place.name)?.polys
  if (!polys && place.kind === 'lake') polys = data.lakes.flatMap((l) => l.polys.filter((p) => contains({ polys: [p], box: bbox([p]) }, place.lat, place.lon)))
  if (!polys?.length) return null
  const main = mainParts(polys, place)
  const box = around(main.map((p) => bbox([p])))
  const [w, s, e, n] = box
  const center = e - w > 200 ? { lat: place.lat, lon: place.lon } : { lat: (s + n) / 2, lon: normLon((w + e) / 2) }
  return { polys, main, box, center, approx: ['range', 'plain', 'desert', 'plateau', 'basin', 'peninsula', 'trench', 'seafloor'].includes(place.kind) }
}

/** Where to fly so that the area shows. `frame` is what `fitView` takes; a very large area gets the whole globe. */
export function areaView(area, frame) {
  const ring = area.main.flatMap(([outer]) => outer)
  const step = Math.max(1, Math.floor(ring.length / 300))
  const view = fitView(ring.filter((_, i) => !(i % step)), { ...frame, minAltitude: Math.max(frame.minAltitude, 0.025) })
  return view.fits ? view : { ...area.center, altitude: 1 }
}

// A lon step this wide is a short chord near a pole, but the triangle it bounds would fold there.
const tooLong = ([ax, ay], [bx, by], max) =>
  Math.abs(by - ay) > max || Math.abs(bx - ax) > 6 || Math.hypot((bx - ax) * Math.cos(((ay + by) / 2) * RAD), by - ay) > max
const middle = ([ax, ay], [bx, by]) => [(ax + bx) / 2, (ay + by) / 2]

// Whether an edge is split depends on its two ends only, so neighbouring triangles always agree and leave no crack.
function split(a, b, c, max, out) {
  const long = [tooLong(a, b, max), tooLong(b, c, max), tooLong(c, a, max)]
  const n = long[0] + long[1] + long[2]
  if (!n) return out.push(...a, ...b, ...c)
  // Turned so that the only long edge, or the only short one, is ab.
  const turn = n === 1 ? long.indexOf(true) : n === 2 ? long.indexOf(false) : 0
  const [p, q, r] = [[a, b, c], [b, c, a], [c, a, b]][turn]
  const pq = middle(p, q)
  const qr = middle(q, r)
  const rp = middle(r, p)
  const next = n === 1 ? [[p, pq, r], [pq, q, r]]
    : n === 2 ? [[qr, r, rp], [p, q, qr], [p, qr, rp]]
      : [[p, pq, rp], [pq, q, qr], [rp, qr, r], [pq, qr, rp]]
  for (const t of next) split(...t, max, out)
}

/** Triangles covering the polygons, as lon, lat numbers, counterclockwise, no edge longer than about `max` degrees. */
export function triangulate(polys, max = 2) {
  const out = []
  for (const poly of polys) {
    const rings = poly.map((r) => {
      const open = r.map(([x, y]) => new Vector2(x, y))
      if (open.length > 1 && open[0].equals(open.at(-1))) open.pop()
      return open
    }).filter((r) => r.length > 2)
    if (!rings.length) continue
    const [outer, ...holes] = rings
    const faces = ShapeUtils.triangulateShape(outer, holes)
    const points = [outer, ...holes].flat().map((v) => [v.x, v.y])
    for (const face of faces) {
      let [a, b, c] = face.map((i) => points[i])
      const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
      if (cross < 0) [b, c] = [c, b]
      split(a, b, c, max, out)
    }
  }
  return out
}

/** The borders of the polygons as [[lon, lat], [lon, lat]] pieces, without the cuts along ±180 and at the poles. */
export function outline(polys, max = 1.5) {
  const out = []
  for (const poly of polys)
    for (const ring of poly)
      for (let i = 1; i < ring.length; i++) {
        const [a, b] = [ring[i - 1], ring[i]]
        if ((Math.abs(a[0]) > 179.98 && Math.abs(b[0]) > 179.98) || (Math.abs(a[1]) > 89.98 && Math.abs(b[1]) > 89.98)) continue
        const n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / max))
        const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
        for (let j = 0; j < n; j++) out.push([at(j / n), at((j + 1) / n)])
      }
  return out
}
