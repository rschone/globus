export const EARTH_RADIUS = 6371
export const EQUATOR_KM = 40075
export const TROPIC = 23.44
export const POLAR = 66.56

const RAD = Math.PI / 180
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

export const normLon = (lon) => (lon >= -180 && lon <= 180 ? lon : ((((lon + 180) % 360) + 360) % 360) - 180)

export function toXYZ(lat, lon, r = 1) {
  const c = Math.cos(lat * RAD)
  return [r * c * Math.cos(lon * RAD), r * Math.sin(lat * RAD), -r * c * Math.sin(lon * RAD)]
}

export function fromXYZ([x, y, z]) {
  return { lat: Math.asin(clamp(y / Math.hypot(x, y, z), -1, 1)) / RAD, lon: Math.atan2(-z, x) / RAD }
}

export function destination(lat, lon, bearing, dist) {
  const [p, b, d] = [lat * RAD, bearing * RAD, dist * RAD]
  const s = clamp(Math.sin(p) * Math.cos(d) + Math.cos(p) * Math.sin(d) * Math.cos(b), -1, 1)
  const dl = Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p), Math.cos(d) - Math.sin(p) * s)
  return [Math.asin(s) / RAD, normLon(lon + dl / RAD)]
}

export const parallelKm = (lat) => EQUATOR_KM * Math.cos(lat * RAD)
export const kmFromEquator = (lat) => Math.abs(lat) * RAD * EARTH_RADIUS
export const antipode = (lat, lon) => ({ lat: -lat || 0, lon: normLon(lon + 180) })

export function belt(lat) {
  const a = Math.abs(lat)
  if (a <= TROPIC) return 'tropický'
  return a < POLAR ? 'mírný' : 'polární'
}

const num = (v, digits = 0) => v.toLocaleString('cs', { maximumFractionDigits: digits })
export const km = (v) => `${num(v >= 100 ? Math.round(v / 10) * 10 : Math.round(v))} km`

function angle(v) {
  const total = Math.round(Math.abs(v) * 60)
  const [d, m] = [Math.floor(total / 60), total % 60]
  return m ? `${d}° ${m}′` : `${d}°`
}
export function formatLat(lat) {
  const a = angle(lat)
  return a === '0°' ? '0° (rovník)' : `${a} ${lat > 0 ? 's. š.' : 'j. š.'}`
}
export function formatLon(lon) {
  const a = angle(lon)
  if (a === '0°') return '0° (nultý poledník)'
  return a === '180°' ? '180°' : `${a} ${lon > 0 ? 'v. d.' : 'z. d.'}`
}
export const formatPoint = ({ lat, lon }) =>
  Math.abs(lat) > 89.99 ? (lat > 0 ? '90° s. š.' : '90° j. š.') : `${formatLat(lat)}, ${formatLon(lon)}`

const NUMBER = String.raw`\d+(?:[.,]\d+)?`
const TOKEN = new RegExp(
  String.raw`([+-]?${NUMBER})\s*(?:°|º|stup\p{L}*)?` +
    String.raw`(?:\s*(${NUMBER})\s*['′’])?(?:\s*(${NUMBER})\s*(?:["″”“]|''))?` +
    String.raw`\s*(\p{L}+)?`,
  'gu',
)

/** Returns {lat, lon}, {error}, or null when the text is not a pair of coordinates. */
export function parseCoords(text) {
  let t = text.trim().toLowerCase().replace(/[−–]/g, '-')
  if (!/^[+-]?\d/.test(t)) return null
  if (/^[+-]?\d+,[+-]?\d+$/.test(t)) t = t.replace(',', ' ')
  const found = [...t.matchAll(TOKEN)]
  if (found.length !== 2) return { error: 'Napiš dvě čísla: nejdřív šířku, potom délku. Třeba 50 s. š., 14 v. d.' }

  const letters = found.map((m) => m[4]?.[0])
  // "S" is north in Czech (sever) but south in English; E or W next to it gives the English notation away.
  const english = letters.some((l) => 'ewn'.includes(l ?? '-'))
  const signs = { n: ['lat', 1], j: ['lat', -1], s: ['lat', english ? -1 : 1], e: ['lon', 1], v: ['lon', 1], w: ['lon', -1], z: ['lon', -1] }
  const out = {}
  for (const [i, m] of found.entries()) {
    const f = (s) => (s ? parseFloat(s.replace(',', '.')) : 0)
    const deg = f(m[1])
    let value = Math.abs(deg) + f(m[2]) / 60 + f(m[3]) / 3600
    if (m[1].startsWith('-')) value = -value
    const [axis, sign] = letters[i] ? (signs[letters[i]] ?? []) : [i ? 'lon' : 'lat', 1]
    if (!axis || axis in out) return { error: 'Jedno číslo musí být šířka (s. š. nebo j. š.) a druhé délka (v. d. nebo z. d.).' }
    out[axis] = value * sign || 0
  }
  if (Math.abs(out.lat) > 90) return { error: 'Zeměpisná šířka může být nejvýš 90°. Tam už je pól.' }
  if (Math.abs(out.lon) > 180) return { error: 'Zeměpisná délka může být nejvýš 180°.' }
  return { lat: out.lat, lon: out.lon }
}

export function bbox(polys) {
  const b = [180, 90, -180, -90]
  for (const [ring] of polys)
    for (const [x, y] of ring) {
      b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y)
      b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y)
    }
  return b
}

/** Planar even-odd test; the source data is cut at the 180th meridian, so no wrapping is needed. */
export function contains({ polys, box }, lat, lon) {
  if (lon < box[0] || lon > box[2] || lat < box[1] || lat > box[3]) return false
  let inside = false
  for (const poly of polys)
    for (const ring of poly)
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i]
        const [xj, yj] = ring[j]
        if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside
      }
  return inside
}

export const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
