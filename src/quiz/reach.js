// How far a tap is from a place that is more than a point: 0 inside its area, else to the edge of the area or to the
// line of a river. No DOM: a game server can use it too.
import { areaOf, outline } from '../areas.js'
import { EARTH_RADIUS, bbox, contains, fromXYZ, toXYZ } from '../geo.js'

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

/**
 * `data` is the app data plus `areas` from `loadAreas()`, `rivers` the lines of `riverPaths()`.
 * Returns `(target, {lat, lon})` -> {lat, lon, km} of the nearest point of the place, or null when the target is a
 * point only: then the distance to that point counts.
 */
export function measurer(data, rivers) {
  const known = new Map()
  function shape(target) {
    const key = `${target.kind}:${target.name}:${target.lat}:${target.lon}`
    if (!known.has(key)) {
      const area = target.kind === 'river' ? null : areaOf(target, data)
      const lines = target.kind === 'river' ? rivers?.[target.name] : area && outline(area.polys)
      known.set(key, lines?.length ? { lines, parts: area?.polys.map((p) => ({ polys: [p], box: bbox([p]) })) } : null)
    }
    return known.get(key)
  }
  return (target, { lat, lon }) => {
    if (!target?.name || !target.kind) return null
    const place = shape(target)
    if (!place) return null
    if (place.parts?.some((p) => contains(p, lat, lon))) return { lat, lon, km: 0 }
    return nearestOnLines({ lat, lon }, place.lines)
  }
}
