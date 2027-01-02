// Where the Sun, the Moon and the planets are. No DOM, no three.js: Node tests import it.
// Sun and Moon: the low-precision formulae of the Astronomical Almanac. Planets: JPL's approximate Keplerian
// elements, https://ssd.jpl.nasa.gov/planets/approx_pos.html, table 1.
import { normLon } from '../geo.js'

const RAD = Math.PI / 180
const DAY = 86_400_000
const AU_KM = 149_597_870.7
/** The Sun's centre stands this low at rise and set: refraction and the radius of its disc. */
const RISE = -0.833

/** The planets' elements are fitted to these years; outside them the numbers drift, so the controls stop here. */
export const RANGE = { from: new Date(Date.UTC(1800, 0, 1)), to: new Date(Date.UTC(2050, 11, 31)) }

const OBLIQUITY = 23.439
/** The Earth's north axis among the planets (ecliptic x, y, z). It keeps this direction all year. */
export const AXIS = Object.freeze([0, Math.sin(OBLIQUITY * RAD), Math.cos(OBLIQUITY * RAD)])

const sin = (d) => Math.sin(d * RAD)
const cos = (d) => Math.cos(d * RAD)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const turn = (d) => ((d % 360) + 360) % 360

function time(date) {
  const ms = date instanceof Date ? date.getTime() : NaN
  if (Number.isNaN(ms)) throw new RangeError('invalid date')
  return ms
}

function place(lat, lon) {
  if (!(lat >= -90 && lat <= 90) || !Number.isFinite(lon)) throw new RangeError('invalid place')
}

export const clampDate = (date) => new Date(clamp(time(date), RANGE.from.getTime(), RANGE.to.getTime()))

/** Days since 2000-01-01 12:00. */
const days = (ms) => ms / DAY - 10957.5

/** From ecliptic longitude and latitude to the place on the Earth the body stands over. */
function over(lambda, beta, n) {
  const e = OBLIQUITY - 0.0000004 * n
  const dec = Math.asin(sin(beta) * cos(e) + cos(beta) * sin(e) * sin(lambda)) / RAD
  const ra = Math.atan2(sin(lambda) * cos(e) - Math.tan(beta * RAD) * sin(e), cos(lambda)) / RAD
  const gmst = 280.46061837 + 360.98564736629 * n
  return { lat: dec, lon: normLon(turn(ra - gmst + 180) - 180), declination: dec }
}

function sunLongitude(n) {
  const g = 357.528 + 0.9856003 * n
  return { lambda: turn(280.46 + 0.9856474 * n + 1.915 * sin(g) + 0.02 * sin(2 * g)), g }
}

/** `lat`, `lon`: where the Sun is overhead. */
export function sun(date) {
  const n = days(time(date))
  const { lambda, g } = sunLongitude(n)
  return { ...over(lambda, 0, n), distanceKm: (1.00014 - 0.01671 * cos(g) - 0.00014 * cos(2 * g)) * AU_KM }
}

const PHASES = ['nov', 'dorůstající srpek', 'první čtvrť', 'dorůstající Měsíc', 'úplněk', 'couvající Měsíc', 'poslední čtvrť', 'couvající srpek']
/** A new or full Moon or a quarter keeps its name about a day to each side. */
const EXACT = 1 / 29.53

function phaseName(phase) {
  const quarter = Math.round(phase * 4)
  if (Math.abs(phase - quarter / 4) <= EXACT) return PHASES[(quarter * 2) % 8]
  return PHASES[Math.floor(phase * 4) * 2 + 1]
}

/** As `sun`, and `phase` (0 new, 0.5 full), `lit` (the share of the disc in light) and the Czech `name`. */
export function moon(date) {
  const n = days(time(date))
  const t = n / 36525
  const wave = (f, a, b) => f(a + b * t)
  const lambda = turn(218.32 + 481267.881 * t
    + 6.29 * wave(sin, 135.0, 477198.87) - 1.27 * wave(sin, 259.3, -413335.36) + 0.66 * wave(sin, 235.7, 890534.22)
    + 0.21 * wave(sin, 269.9, 954397.74) - 0.19 * wave(sin, 357.5, 35999.05) - 0.11 * wave(sin, 186.5, 966404.03))
  const beta = 5.13 * wave(sin, 93.3, 483202.02) + 0.28 * wave(sin, 228.2, 960400.89)
    - 0.28 * wave(sin, 318.3, 6003.15) - 0.17 * wave(sin, 217.6, -407332.21)
  const parallax = 0.9508 + 0.0518 * wave(cos, 135.0, 477198.87) + 0.0095 * wave(cos, 259.3, -413335.36)
    + 0.0078 * wave(cos, 235.7, 890534.22) + 0.0028 * wave(cos, 269.9, 954397.74)
  const ahead = turn(lambda - sunLongitude(n).lambda)
  const phase = ahead / 360
  return { ...over(lambda, beta, n), distanceKm: 6378.14 / sin(parallax), phase, lit: (1 - cos(beta) * cos(ahead)) / 2, name: phaseName(phase) }
}

/** `height` above the horizon without refraction; `azimuth` from north through east. */
export function sunAt(date, lat, lon) {
  place(lat, lon)
  const s = sun(date)
  const h = lon - s.lon
  const height = Math.asin(clamp(sin(lat) * sin(s.declination) + cos(lat) * cos(s.declination) * cos(h), -1, 1)) / RAD
  const azimuth = turn(Math.atan2(-sin(h) * cos(s.declination), cos(lat) * sin(s.declination) - sin(lat) * cos(s.declination) * cos(h)) / RAD)
  return { height, azimuth }
}

/** The moment between `below` and `above` (ms) when the Sun crosses the horizon. */
function crossing(below, above, lat, lon) {
  while (Math.abs(above - below) > 1000) {
    const mid = (below + above) / 2
    if (sunAt(new Date(mid), lat, lon).height > RISE) above = mid
    else below = mid
  }
  return new Date((below + above) / 2)
}

/**
 * The solar day whose noon is nearest to `date`: pass the local noon of the calendar day meant.
 * `always` 'day' or 'night': the Sun does not cross the horizon, and `rise` and `set` are null. On the first and
 * last day of such a stretch one of the two may be null while `always` is null.
 */
export function daylight(date, lat, lon) {
  place(lat, lon)
  let noon = time(date)
  for (let i = 0; i < 4; i++) noon -= (normLon(turn(lon - sun(new Date(noon)).lon + 180) - 180) / 360) * DAY
  const up = (ms) => sunAt(new Date(ms), lat, lon).height > RISE
  const [before, top, after] = [up(noon - DAY / 2), up(noon), up(noon + DAY / 2)]
  const at = new Date(noon)
  if (!top) return { rise: null, noon: at, set: null, hours: 0, always: 'night' }
  if (before && after) return { rise: null, noon: at, set: null, hours: 24, always: 'day' }
  const rise = before ? null : crossing(noon - DAY / 2, noon, lat, lon)
  const set = after ? null : crossing(noon + DAY / 2, noon, lat, lon)
  const hours = ((set?.getTime() ?? noon + DAY / 2) - (rise?.getTime() ?? noon - DAY / 2)) / 3_600_000
  return { rise, noon: at, set, hours, always: null }
}

/** The equinoxes and solstices of a year: the Sun's longitude passes 0, 90, 180 and 270 degrees. */
export function seasons(year) {
  if (!Number.isInteger(year)) throw new RangeError('invalid year')
  const at = (month, target) => {
    let ms = new Date(0).setUTCFullYear(year, month, 21)
    for (let i = 0; i < 6; i++) ms += ((turn(target - sunLongitude(days(ms)).lambda + 180) - 180) / 0.9856474) * DAY
    return new Date(ms)
  }
  return { march: at(2, 0), june: at(5, 90), september: at(8, 180), december: at(11, 270) }
}

// [a (AU), e, I, L, longitude of perihelion, longitude of node] at J2000, and their change in a century.
const ELEMENTS = {
  mercury: [[0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593], [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081]],
  venus: [[0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255], [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418]],
  // The centre of mass of the Earth and the Moon.
  earth: [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0], [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0]],
  mars: [[1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891], [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]],
  jupiter: [[5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106]],
  saturn: [[9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794]],
  uranus: [[19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503], [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589]],
  neptune: [[30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574], [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664]],
}

function elements(id, date) {
  if (!Object.hasOwn(ELEMENTS, id)) throw new RangeError('unknown planet')
  const t = days(time(date)) / 36525
  const [base, rate] = ELEMENTS[id]
  const [a, e, i, l, peri, node] = base.map((v, k) => v + rate[k] * t)
  return { a, e, i, node, w: peri - node, m: turn(l - peri + 180) - 180 }
}

/** The point of the ellipse at eccentric anomaly `E` (radians), in the ecliptic. */
function point({ a, e, i, node, w }, E) {
  const [u, v] = [a * (Math.cos(E) - e), a * Math.sqrt(1 - e * e) * Math.sin(E)]
  return {
    x: (cos(w) * cos(node) - sin(w) * sin(node) * cos(i)) * u + (-sin(w) * cos(node) - cos(w) * sin(node) * cos(i)) * v,
    y: (cos(w) * sin(node) + sin(w) * cos(node) * cos(i)) * u + (-sin(w) * sin(node) + cos(w) * cos(node) * cos(i)) * v,
    z: sin(w) * sin(i) * u + cos(w) * sin(i) * v,
  }
}

function position(id, date) {
  const el = elements(id, date)
  const m = el.m * RAD
  let E = m + el.e * Math.sin(m)
  for (let k = 0; k < 8; k++) E -= (E - el.e * Math.sin(E) - m) / (1 - el.e * Math.cos(E))
  return point(el, E)
}

/** The eight planets from the Sun outwards: heliocentric ecliptic J2000 `x, y, z` and distances, all in AU. */
export function planets(date) {
  const earth = position('earth', date)
  return Object.keys(ELEMENTS).map((id) => {
    const p = id === 'earth' ? earth : position(id, date)
    return { id, ...p, sunAU: Math.hypot(p.x, p.y, p.z), earthAU: Math.hypot(p.x - earth.x, p.y - earth.y, p.z - earth.z) }
  })
}

/** `n` points of a planet's path, the first not repeated at the end. */
export function orbit(id, n = 180, date = new Date(Date.UTC(2000, 0, 1, 12))) {
  const el = elements(id, date)
  return Array.from({ length: n }, (_, k) => point(el, (k / n) * 2 * Math.PI))
}
