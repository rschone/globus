import { bbox, contains, normLon } from './geo.js'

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
