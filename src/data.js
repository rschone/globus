import { bbox, contains, fromXYZ, normLon, toXYZ } from './geo.js'

const withBox = (list) => list.map((x) => ({ ...x, box: bbox(x.polys) }))

const offsets = new Map()
/** UTC offset of a zone in hours at the given moment. */
export function offsetAt(tz, date) {
  if (!offsets.has(tz)) offsets.set(tz, new Intl.DateTimeFormat('en', { timeZone: tz, timeZoneName: 'longOffset' }))
  const part = offsets.get(tz).formatToParts(date).find((p) => p.type === 'timeZoneName').value
  const m = part.match(/([+-])(\d+):(\d+)/)
  return m ? (m[1] === '-' ? -1 : 1) * (+m[2] + m[3] / 60) : 0
}

export function standardOffset(tz, year = new Date().getFullYear()) {
  return Math.min(offsetAt(tz, new Date(Date.UTC(year, 0, 1))), offsetAt(tz, new Date(Date.UTC(year, 6, 1))))
}

export function formatOffset(h) {
  if (!h) return '0'
  const m = Math.round((Math.abs(h) % 1) * 60)
  return `${h > 0 ? '+' : '−'}${Math.floor(Math.abs(h))}${m ? `:${String(m).padStart(2, '0')}` : ''}`
}

const clocks = new Map()
export function clock(tz, date = new Date()) {
  if (!clocks.has(tz)) clocks.set(tz, new Intl.DateTimeFormat('cs', { timeZone: tz, hour: 'numeric', minute: '2-digit' }))
  return clocks.get(tz).format(date)
}

export function makeData({ countries, lakes, rivers, timezones, elevation }) {
  const c = withBox(countries)
  const t = withBox(timezones).map((z) => ({ ...z, offset: standardOffset(z.tz) }))
  const country = (lat, lon) => c.find((x) => contains(x, lat, lon))
  const along = (points) => [...new Set(points.map(([la, lo]) => country(la, lo)?.name).filter(Boolean))]
  const steps = (from, to, step) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step)
  return {
    countries: c, lakes, rivers, timezones: t, country,
    zone: (lat, lon) => t.find((x) => contains(x, lat, lon)),
    elevation(lat, lon) {
      const y = Math.min(1023, Math.floor(((90 - lat) / 180) * 1024))
      return elevation[y * 2048 + (Math.floor(((normLon(lon) + 180) / 360) * 2048) % 2048)]
    },
    onParallel: (lat) => along(steps(-180, 180, 0.25).map((lo) => [lat, lo])),
    onMeridian: (lon) => along(steps(-90, 90, 0.25).reverse().map((la) => [la, lon])),
  }
}

export async function loadData() {
  const get = async (f) => {
    const r = await fetch(`${import.meta.env.BASE_URL}data/${f}`)
    if (!r.ok) throw new Error(`${f}: ${r.status}`)
    return r
  }
  const [elevation, ...rest] = await Promise.all([
    get('elevation.bin').then((r) => r.arrayBuffer()).then((b) => new Int16Array(b)),
    ...['countries', 'lakes', 'rivers', 'timezones'].map((n) => get(`${n}.json`).then((r) => r.json())),
  ])
  const [countries, lakes, rivers, timezones] = rest
  return makeData({ countries, lakes, rivers, timezones, elevation })
}

let courses
/** The whole course of every searchable river by its Czech name, as [lon, lat] lines; fetched on first use. */
export function riverPaths() {
  courses ??= fetch(`${import.meta.env.BASE_URL}data/river-paths.json`)
    .then((r) => { if (!r.ok) throw new Error(`river-paths.json: ${r.status}`); return r.json() })
    .catch((e) => { courses = null; throw e })
  return courses
}

/**
 * Where to put the camera so that all `points` ([lon, lat]) show inside one of the `boxes` ([left, top, right, bottom]
 * in stage pixels), as close as possible. `cx`, `cy` is where the middle of the globe is drawn. With `centred` the
 * points also end up in the middle of the box, not merely somewhere inside it. No point may land on a `covers` rectangle,
 * something drawn over the globe.
 */
export function fitView(points, { height, cx, cy, boxes, home, fov, minAltitude, centred = false, covers = [] }) {
  const dots = points.map(([lon, lat]) => toXYZ(lat, lon))
  const mean = fromXYZ([0, 1, 2].map((i) => dots.reduce((s, d) => s + d[i], 0)))
  const tan = Math.tan((fov * Math.PI) / 360)
  const scale = height / 2 / tan
  const attempt = (altitude, [left, top, right, bottom]) => {
    const dist = 1 + altitude * (home - 1)
    let { lat, lon } = mean
    let fits = false
    for (let i = 0; i < 12; i++) {
      const c = toXYZ(lat, lon)
      const east = toXYZ(0, lon + 90)
      const north = toXYZ(lat + 90, lon)
      const dotWith = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
      let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
      let seen = true
      let clear = true
      for (const d of dots) {
        const near = dotWith(d, c)
        // Close to the limb a line is too foreshortened to read.
        seen &&= near > 1 / dist + 0.1 * (1 - 1 / dist)
        const x = cx + (dotWith(d, east) / (dist - near)) * scale
        const y = cy - (dotWith(d, north) / (dist - near)) * scale
        clear &&= !covers.some(([l, t, r, b]) => x > l && x < r && y > t && y < b)
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
      }
      fits = seen && clear && x0 >= left && x1 <= right && y0 >= top && y1 <= bottom
      const off = Math.hypot(left + right - x0 - x1, top + bottom - y0 - y1)
      if ((fits && (!centred || off < 8)) || i === 11) break
      const step = ((dist - 1) / scale) * (180 / Math.PI)
      lat = Math.max(-85, Math.min(85, lat + ((top + bottom - y0 - y1) / 2) * step))
      lon = normLon(lon - (((left + right - x0 - x1) / 2) * step) / Math.cos((lat * Math.PI) / 180))
    }
    return { lat, lon, altitude, fits }
  }
  const closest = (box) => {
    let best = attempt(minAltitude, box)
    if (best.fits) return best
    let [low, high] = [minAltitude, 1]
    best = attempt(high, box)
    for (let i = 0; i < 12; i++) {
      const mid = Math.sqrt(low * high)
      const at = attempt(mid, box)
      if (at.fits) [high, best] = [mid, at]
      else low = mid
    }
    return best
  }
  const best = boxes.map(closest).sort((a, b) => b.fits - a.fits || a.altitude - b.altitude)[0]
  // Nothing fits: the shifted aim means nothing then, so look straight at the middle from afar.
  return best.fits ? best : { ...mean, altitude: 1, fits: false }
}
