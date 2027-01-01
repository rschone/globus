// How far a tap is from a place that is more than a point: 0 inside its area, else to the edge of the area or to the
// line of a river. No DOM: a game server can use it too.
import { areaOf, outline } from '../areas.js'
import { EARTH_RADIUS, bbox, contains, fromXYZ, toXYZ } from '../geo.js'
import { answerType } from './model.js'

const flat = new WeakMap()
/** The segments of lines of [lon, lat] as points on the unit sphere, six numbers each. */
function segments(lines) {
  let out = flat.get(lines)
  if (out) return out
  const list = []
  for (const line of lines) {
    let from = toXYZ(line[0][1], line[0][0])
    for (let i = Math.min(1, line.length - 1); i < line.length; i++) {
      const to = toXYZ(line[i][1], line[i][0])
      list.push(...from, ...to)
      from = to
    }
  }
  flat.set(lines, (out = Float64Array.from(list)))
  return out
}

/**
 * The nearest point of lines of [lon, lat] to a place, as {lat, lon, km}; null without lines. Segments have to be
 * short, a few degrees at most. Measured on the sphere, so the 180th meridian needs no care.
 */
export function nearestOnLines({ lat, lon }, lines) {
  if (!lines?.length) return null
  const s = segments(lines)
  const [px, py, pz] = toXYZ(lat, lon)
  let best = -2
  let at = null
  for (let i = 0; i < s.length; i += 6) {
    const dx = s[i + 3] - s[i]
    const dy = s[i + 4] - s[i + 1]
    const dz = s[i + 5] - s[i + 2]
    const length = dx * dx + dy * dy + dz * dz
    const t = length ? Math.max(0, Math.min(1, ((px - s[i]) * dx + (py - s[i + 1]) * dy + (pz - s[i + 2]) * dz) / length)) : 0
    const x = s[i] + t * dx
    const y = s[i + 1] + t * dy
    const z = s[i + 2] + t * dz
    const near = (px * x + py * y + pz * z) / Math.sqrt(x * x + y * y + z * z)
    if (near > best) {
      best = near
      at = [x, y, z]
    }
  }
  return { ...fromXYZ(at), km: Math.acos(Math.min(1, best)) * EARTH_RADIUS }
}

// A river is its line; an area is its polygons, whose edge is the line measured to.
function outlined(target, data, rivers) {
  if (!target?.name || !target.kind) return null
  if (target.kind === 'river') {
    const lines = rivers?.[target.name]
    return lines?.length ? { lines } : null
  }
  const area = data && areaOf(target, data)
  return area ? { lines: [], polys: area.polys } : null
}

const prepared = new WeakMap()
function prepare(shape) {
  let out = prepared.get(shape)
  if (!out)
    prepared.set(shape, (out = {
      lines: shape.lines.length ? shape.lines : outline(shape.polys ?? []),
      parts: shape.polys?.map((p) => ({ polys: [p], box: bbox([p]) })),
    }))
  return out
}

function nearest(shape, { lat, lon }) {
  const { lines, parts } = prepare(shape)
  if (parts?.some((p) => contains(p, lat, lon))) return { lat, lon, km: 0 }
  return nearestOnLines({ lat, lon }, lines)
}

// Three decimals are about 100 m, less than any tolerance of a question.
const rounded = (v) => (Array.isArray(v) ? v.map(rounded) : Math.round(v * 1000) / 1000)

/**
 * The shape of a named target as small JSON for a server without the map data, `{lines, polys?}`, or null when
 * only its point counts. An area carries no `lines`: they are the edge of its `polys`.
 */
export function shapeOf(target, data, rivers) {
  const shape = outlined(target, data, rivers)
  return shape && Object.fromEntries(Object.entries(shape).map(([key, value]) => [key, rounded(value)]))
}

/** `{[questionId]: shape}` for the questions of a set that are answered on the globe and have a shape. */
export function shapesFor(set, data, rivers) {
  return Object.fromEntries(set.questions.flatMap((q) => {
    const shape = answerType(q) === 'globe' && shapeOf(q.target, data, rivers)
    return shape ? [[q.id, shape]] : []
  }))
}

const isPoint = (p) => Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90
const isLine = (l) => Array.isArray(l) && l.length > 0 && l.every(isPoint)

/** Whether a shape from outside is safe to measure with. */
export function isShape(x) {
  if (!x || typeof x !== 'object' || !Array.isArray(x.lines) || !x.lines.every(isLine)) return false
  if (x.polys === undefined) return x.lines.length > 0
  return Array.isArray(x.polys) && x.polys.length > 0 && x.polys.every((p) => Array.isArray(p) && p.length > 0 && p.every(isLine))
}

/** Km from a place to a shape of `shapeOf`, 0 inside its area. */
export const shapeDistance = (shape, point) => nearest(shape, point)?.km ?? null

/**
 * `data` is the app data plus `areas` from `loadAreas()`, `rivers` the lines of `riverPaths()`.
 * Returns `(target, {lat, lon})` -> {lat, lon, km} of the nearest point of the place, or null when the target is a
 * point only: then the distance to that point counts.
 */
export function measurer(data, rivers) {
  const known = new Map()
  return (target, point) => {
    const key = `${target?.kind}:${target?.name}:${target?.lat}:${target?.lon}`
    if (!known.has(key)) known.set(key, outlined(target, data, rivers))
    const shape = known.get(key)
    return shape && nearest(shape, point)
  }
}
