// Pure helpers of the play screens. No DOM: Node tests import this.
import { EARTH_RADIUS, fromXYZ, normLon, toXYZ } from '../geo.js'
import { STATE_VERSION } from './session.js'

/** Points along the shortest way between two places, as [lat, lon], both ends included. */
export function greatCircle(a, b, step = 2) {
  const [u, v] = [toXYZ(a.lat, a.lon), toXYZ(b.lat, b.lon)]
  const angle = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2])))
  // Opposite places are joined by any half circle: this one goes over the nearer pole.
  if (angle > Math.PI - 1e-6) {
    const pole = { lat: a.lat >= 0 ? 90 : -90, lon: a.lon }
    return [...greatCircle(a, pole, step), ...greatCircle(pole, b, step).slice(1)]
  }
  const n = Math.max(1, Math.ceil((angle * 180) / Math.PI / step))
  return Array.from({ length: n + 1 }, (_, i) => {
    if (i === 0) return [a.lat, a.lon]
    if (i === n) return [b.lat, b.lon]
    const t = i / n
    const p = [0, 1, 2].map((k) => (u[k] * Math.sin((1 - t) * angle) + v[k] * Math.sin(t * angle)) / Math.sin(angle))
    const { lat, lon } = fromXYZ(p)
    return [lat, lon]
  })
}

/**
 * A river ([lon, lat] lines in no order) without the stretch before its mouth, so that a highlight does not show
 * where it ends. The mouth is the lowest end of any line; `heightAt(lat, lon)` gives the height.
 */
export function withoutMouth(lines, heightAt) {
  const drawn = (lines ?? []).filter((l) => l.length > 1)
  if (!drawn.length) return []
  const ends = drawn.flatMap((l) => [l[0], l.at(-1)])
  const heights = ends.map(([x, y]) => heightAt(y, x))
  const [mx, my] = ends[heights.indexOf(Math.min(...heights))]
  const apart = ([ax, ay], [bx, by]) => {
    const [u, v] = [toXYZ(ay, ax), toXYZ(by, bx)]
    return Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]) * EARTH_RADIUS
  }
  const length = drawn.reduce((sum, l) => sum + l.reduce((s, p, i) => (i ? s + apart(l[i - 1], p) : s), 0), 0)
  const cut = Math.max(40, Math.min(500, length * 0.15))
  const out = []
  for (const l of drawn) {
    let run = []
    for (const point of l) {
      if (apart(point, [mx, my]) > cut) run.push(point)
      else {
        if (run.length > 1) out.push(run)
        run = []
      }
    }
    if (run.length > 1) out.push(run)
  }
  return out
}

/**
 * The outlines of countries as pairs of [lat, lon]. Points closer than `fine` degrees are dropped and edges longer than
 * `step` split so that they follow the sphere. The cuts a map makes at the 180th meridian and the pole are no borders.
 */
export function borderPairs(countries, { step = 1, fine = 0.05 } = {}) {
  const out = []
  const seam = (ax, ay, bx, by) => (Math.abs(ax) > 179.99 && Math.abs(bx) > 179.99) || (ay < -89.9 && by < -89.9)
  for (const { polys } of countries)
    for (const rings of polys)
      for (const ring of rings) {
        let [ax, ay] = ring[0]
        for (let i = 1; i < ring.length; i++) {
          const [bx, by] = ring[i]
          const dx = normLon(bx - ax)
          const far = Math.max(Math.abs(dx), Math.abs(by - ay))
          if (far < fine && i < ring.length - 1) continue
          if (!seam(ax, ay, bx, by)) {
            const n = Math.max(1, Math.ceil(far / step))
            for (let k = 0; k < n; k++)
              out.push([ay + ((by - ay) * k) / n, ax + (dx * k) / n], [ay + ((by - ay) * (k + 1)) / n, ax + (dx * (k + 1)) / n])
          }
          ;[ax, ay] = [bx, by]
        }
      }
  return out
}

/** Whether a globe at `a` {lat, lon, altitude} already shows what `b` would: a flight there would only unsettle. */
export function aboutSame(a, b) {
  const [u, v] = [toXYZ(a.lat, a.lon), toXYZ(b.lat, b.lon)]
  const apart = (Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]))) * 180) / Math.PI
  return apart <= Math.max(0.5, b.altitude * 12) && Math.abs(Math.log(a.altitude / b.altitude)) <= 0.15
}

/** One option of a "several" question after the answer: 'hit', 'missed' (right, not chosen), 'wrong' (chosen) or null. */
export function optionState(i, correct, chosen = []) {
  if (correct.includes(i)) return chosen.includes(i) ? 'hit' : 'missed'
  return chosen.includes(i) ? 'wrong' : null
}

/** How many of the right options were chosen, and how many wrong ones with them. */
export function severalText(correct, chosen) {
  const hits = chosen.filter((i) => correct.includes(i)).length
  const extra = chosen.length - hits
  return [`Vybráno ${outOf(hits, correct.length)} správných.`, extra ? `Špatně vybráno navíc: ${extra}.` : ''].filter(Boolean).join(' ')
}

/**
 * The line that splits the world in two as [lat, lon] paths, `line` being 'equator' or 'prime' (the prime meridian
 * with the 180th), with its name and the place of the name nearest to `near`.
 */
export function dividingLine(line, near = { lat: 0, lon: 0 }) {
  const run = (from, to) => Array.from({ length: Math.round((to - from) / 1.5) + 1 }, (_, i) => from + i * 1.5)
  if (line === 'equator') return { name: 'rovník', paths: [run(-180, 180).map((lon) => [0, lon])], at: { lat: 0, lon: near.lon } }
  if (line !== 'prime') return null
  const lon = Math.abs(near.lon) > 90 ? 180 : 0
  return {
    name: lon ? '180. poledník' : 'nultý poledník', at: { lat: Math.max(-70, Math.min(70, near.lat)), lon },
    paths: [0, 180].map((meridian) => run(-90, 90).map((lat) => [lat, meridian])),
  }
}

const RAD = Math.PI / 180
/** Farther than this from the middle of the globe a place is too close to the rim to be made out. */
const CLEAR = Math.cos(65 * RAD)

/** How far in degrees the dividing line is from the middle of a globe looking at (lat, lon). */
const fromLine = (line, lat, lon) => line === 'equator' ? Math.abs(lat)
  : line === 'prime' ? Math.asin(Math.abs(Math.cos(lat * RAD) * Math.sin(lon * RAD))) / RAD : 0

/**
 * Where to look at the whole globe after an answer. `groups` are lists of [lon, lat] by importance: as many of the first
 * as possible show clear of the rim and of `covers` ([left, top, right, bottom]), then of the second, and so on, with the
 * dividing `line` in sight. `width`, `height`, `cx`, `cy`, `dist` (Earth radii from the centre) and `fov` are the
 * screen's. `seen` tells for each point whether it shows.
 */
export function revealView(groups, line, { width, height, cx, cy, dist, fov, covers = [] }) {
  const scale = height / 2 / Math.tan((fov * RAD) / 2)
  const places = groups.map((group) => group.map(([lon, lat]) => toXYZ(lat, lon)))
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  let best = null
  for (let lat = -55; lat <= 55; lat += 5) for (let lon = -180; lon < 180; lon += 5) {
    if (fromLine(line, lat, lon) > 55) continue
    const [c, east, north] = [toXYZ(lat, lon), toXYZ(0, lon + 90), toXYZ(lat + 90, lon)]
    let comfort = -((lat / 90) ** 2)
    const seen = places.map((group, rank) => group.map((d) => {
      const near = dot(d, c)
      if (near < CLEAR) return false
      const x = cx + (dot(d, east) / (dist - near)) * scale
      const y = cy - (dot(d, north) / (dist - near)) * scale
      const shows = x > 12 && x < width - 12 && y > 12 && y < height - 12
        && !covers.some(([l, t, r, b]) => x > l - 6 && x < r + 6 && y > t - 6 && y < b + 6)
      if (shows) comfort += near * [1, 0.3, 0.1][Math.min(rank, 2)]
      return shows
    }))
    const score = [...seen.map((group) => group.filter(Boolean).length), comfort]
    const first = best ? score.findIndex((x, i) => x !== best.score[i]) : 0
    if (!best || (first >= 0 && score[first] > best.score[first])) best = { lat, lon, seen, score }
  }
  return { lat: best.lat, lon: best.lon, seen: best.seen }
}

const degrees = (v) => `${v.toLocaleString('cs', { maximumFractionDigits: v < 10 ? 1 : 0 })}°`
const off = (d, plus, minus) => {
  const v = Math.abs(d) < 10 ? Math.round(Math.abs(d) * 10) / 10 : Math.round(Math.abs(d))
  return v < 0.5 ? 'přesně' : `o ${degrees(v)} víc na ${d > 0 ? plus : minus}`
}

/** How far the tip lies from a bare point, separately in latitude and longitude, in plain words. */
export function coordError(tip, target) {
  return {
    lat: off(tip.lat - target.lat, 'sever', 'jih'),
    lon: off(normLon(tip.lon - target.lon), 'východ', 'západ'),
  }
}

/** How good an answer was, in words that are kind and true. `team` is the short form for a standings row. */
export function praise(score) {
  if (score >= 1) return { head: 'Výborně, správně!', team: 'Správně!', tone: 'good', mark: '✓' }
  if (score >= 0.8) return { head: 'Velmi blízko!', team: 'Velmi blízko.', tone: 'near', mark: '≈' }
  if (score > 0) return { head: 'Něco už máš, ale kus ještě chybí.', team: 'Zčásti.', tone: 'near', mark: '≈' }
  return { head: 'Tentokrát to nevyšlo. Teď už to víš.', team: 'Tentokrát ne.', tone: 'miss', mark: '•' }
}

const shared = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]))

/**
 * Where to write each label so that it covers no control, no marked point and no other label.
 * `items` are { x, y, w, h, on } in stage pixels, the more important first; `on` wants to sit on its point
 * (a numbered marker). `blocked` are [left, top, right, bottom]. Returns { left, top, lead } for each:
 * `lead` says that it stands so far off that a line has to tie it to its point.
 */
export function placeLabels(items, blocked, W, H) {
  const taken = items.map((p) => [p.x - 9, p.y - 9, p.x + 9, p.y + 9])
  const placed = []
  return items.map((p, i) => {
    const near = (gap) => {
      const [sx, sy] = [p.w / 2 + gap, p.h / 2 + gap]
      return [[sx, 0], [-sx, 0], [0, -sy], [0, sy], [sx, -sy], [-sx, -sy], [sx, sy], [-sx, sy]]
    }
    const spots = [...(p.on ? [[0, 0]] : []), ...near(13), ...near(34), ...near(62), ...near(100)]
    let best = null
    for (const [k, [dx, dy]] of spots.entries()) {
      const box = [p.x + dx - p.w / 2, p.y + dy - p.h / 2, p.x + dx + p.w / 2, p.y + dy + p.h / 2]
      const outside = p.w * p.h - shared(box, [0, 0, W, H])
      const others = [...blocked, ...placed, ...taken.filter((_, j) => j !== i)]
      const cost = others.reduce((sum, o) => sum + shared(box, o), 0) + 4 * outside
      if (!best || cost < best.cost) best = { cost, box, lead: Math.hypot(dx, dy) > Math.max(p.w, p.h) / 2 + 24 || k > (p.on ? 8 : 7) }
      if (!cost) break
    }
    placed.push(best.box)
    return { left: best.box[0], top: best.box[1], lead: best.lead }
  })
}

export const plural = (n, one, few, many) => (n === 1 ? one : n >= 2 && n <= 4 && Number.isInteger(n) ? few : many)
export const pointsText = (n) => `${n.toLocaleString('cs')} ${plural(Math.abs(n), 'bod', 'body', 'bodů')}`
// A sign of an angle stands right at its number; "°C" is a unit like any other.
export const amountText = (value, unit) =>
  `${value.toLocaleString('cs', { maximumFractionDigits: 3 })}${unit ? `${unit === '°' || unit.startsWith('° ') ? '' : ' '}${unit}` : ''}`
/** Closes a sentence, unless an abbreviation such as "v. d." has already done it. */
export const sentence = (text) => (/[.!?…]$/.test(text) ? text : `${text}.`)

/** A copy of `list` with the entry at `from` moved to `to`; a place outside the list is the nearest end. */
export function moveItem(list, from, to) {
  const out = [...list]
  const [item] = out.splice(from, 1)
  out.splice(Math.max(0, Math.min(list.length - 1, to)), 0, item)
  return out
}

/** "2 ze 4": Czech says "z pěti", but "ze dvou, tří, čtyř, šesti". */
export const outOf = (n, total) => `${n} ${total === 1 || total === 5 ? 'z' : 'ze'} ${total}`

/**
 * How many items of an order stand in place. Points can also come from pairs in the right mutual order, so a count
 * that seems to disagree with them says why. `short` is the form for a standings row.
 */
export function inPlaceText(right, total, scored, short = false) {
  if (right === total) return short ? `${outOf(right, total)} na místě.` : `Všechno je na svém místě (${outOf(right, total)}).`
  const few = right * 2 < total
  if (scored && few) {
    if (short) return `${right ? `${outOf(right, total)} na místě` : 'Na místě žádná'}, část pořadí sedí.`
    return `Na svém místě ${right ? `je jen ${outOf(right, total)}` : 'není žádná'}, ale část pořadí sedí.`
  }
  if (!scored && right) {
    if (short) return `${outOf(right, total)} na místě, na body to ještě nestačí.`
    return `Na svém místě ${plural(right, 'je', 'jsou', 'je')} ${outOf(right, total)}, to je dobrý začátek. Na body to ještě nestačí.`
  }
  if (short) return right ? `${outOf(right, total)} na místě.` : 'Na místě žádná.'
  return right ? `${outOf(right, total)} ${plural(right, 'je', 'jsou', 'je')} na svém místě.` : 'Žádná položka není na svém místě.'
}

export const pinText = (pin) => String(pin ?? '').replace(/(\d{3})(?=\d)/g, '$1 ')

/** Milliseconds a live question still has, by the server's clock (`offset` ahead of ours); null without a limit. */
export const liveLeft = (endsAt, now, offset = 0) => (endsAt ? Math.max(0, endsAt - now - offset) : null)

/** How a class did on one question: { right, partly, wrong, none } children. */
export function tally(players, answers) {
  const out = { right: 0, partly: 0, wrong: 0, none: 0 }
  for (const { id } of players) {
    const score = answers?.[id]?.result.score
    out[score === undefined ? 'none' : score >= 1 ? 'right' : score > 0 ? 'partly' : 'wrong']++
  }
  return out
}

/** The nearer three quarters of the tips: one tap on the far side must not turn the whole map away from the truth. */
export const crowdFit = (tips) =>
  [...tips].sort((a, b) => (a.result.km ?? 0) - (b.result.km ?? 0)).slice(0, Math.ceil(tips.length * 0.75))

/** The steps of the podium, each with everyone who shares it; nobody stands there without points. `rows` are standings, best first. */
export const podium = (rows) => [1, 2, 3].map((place) => ({ place, rows: rows.filter((r) => r.place === place && r.points > 0) })).filter((s) => s.rows.length)

/** Whole seconds left of a question, never below zero. */
export const secondsLeft = (seconds, startedAt, now) => Math.max(0, Math.ceil(seconds - (now - startedAt) / 1000))

const KEY = 'globus-play'

export const averageText = (percent) => `Průměr ${percent} %`

/**
 * The unfinished run of this set in this mode, or null. Questions come from `set`, never from storage, which only
 * says which of them are being played. `storage()` returns localStorage, or anything like it, and may throw.
 */
export function loadRun(storage, set, mode) {
  try {
    const run = JSON.parse(storage().getItem(KEY))
    // A run of another version counts its points on another scale.
    if (run?.set !== JSON.stringify(set) || run.mode !== mode || run.state?.v !== STATE_VERSION || !['question', 'reveal'].includes(run.state?.phase)) return null
    const questions = run.state.set.questions.map(({ id }) => set.questions.find((q) => q.id === id))
    if (!questions.every(Boolean) || !questions[run.state.index]) return null
    return { ...run, state: { ...run.state, set: { ...set, questions } } }
  } catch {
    return null
  }
}
export function saveRun(storage, set, mode, state, extra = {}) {
  try {
    storage().setItem(KEY, JSON.stringify({ ...extra, set: JSON.stringify(set), mode, state }))
  } catch { /* blocked or full: the run is then not kept */ }
}
export function forgetRun(storage) {
  try {
    storage().removeItem(KEY)
  } catch { /* nothing was kept */ }
}
