// Runs in the browser today and on a game server later: no DOM, no three.js.
import { EARTH_RADIUS, normLon, toXYZ } from '../geo.js'
import RIVERS from './river-names.js'

export const TYPES = ['globe', 'choice', 'number', 'order', 'clues', 'several']

/** Said with every question of type `several`; it must not depend on how many answers are right. */
export const SEVERAL_HINT = 'Vyber všechny správné. Může jich být víc.'
/** A question's line on the globe, shown with the answer only. */
export const LINES = ['equator', 'prime']

export const LIMITS = {
  questions: 40, title: 100, text: 200, explain: 300, option: 80, unit: 20, name: 100, map: 40,
  minOptions: 2, maxOptions: 6, minSeveral: 3, minSeconds: 10, maxSeconds: 300,
  minItems: 3, maxItems: 6, note: 40, end: 40, minClues: 2, maxClues: 5, clue: 160,
}

/** What a question answered fully and in time is worth. */
export const MAX_POINTS = 100
/** 1 is the whole globe on the screen. */
export const VIEW_ALTITUDE = [0.01, 1.2]

const rivers = new Set(RIVERS)
const ID = /^[A-Za-z0-9_-]{1,20}$/
const MAP = /^[A-Za-z][A-Za-z0-9_-]*$/

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const isNumber = (v) => typeof v === 'number' && Number.isFinite(v)
const clamp = (v, min, max) => Math.min(max, Math.max(min, v))
const isLat = (v) => isNumber(v) && v >= -90 && v <= 90
const isLon = (v) => isNumber(v) && v >= -180 && v <= 180
// Ids become object keys, so the names every object already has are refused.
export const isId = (v) => typeof v === 'string' && ID.test(v) && !(v in Object.prototype)

export const newId = () => `q${Math.random().toString(36).slice(2, 10).padEnd(8, '0')}`

export function blank(type) {
  if (!TYPES.includes(type)) throw new Error(`Neznámý typ otázky: ${type}`)
  const base = { id: newId(), type, text: '', map: null, names: false, explain: '', seconds: null }
  if (type === 'globe') return { ...base, target: { lat: 0, lon: 0 }, full: 100, zero: 1000 }
  if (type === 'choice') return { ...base, options: [{ text: '' }, { text: '' }], correct: 0 }
  if (type === 'several') return { ...base, options: [{ text: '' }, { text: '' }, { text: '' }], correct: [0] }
  if (type === 'order') return { ...base, items: [{ text: '' }, { text: '' }, { text: '' }], correct: [0, 1, 2], from: '', to: '' }
  if (type === 'clues') return { ...base, clues: ['', ''], by: 'globe', target: { lat: 0, lon: 0 }, full: 100, zero: 1000 }
  return { ...base, value: 0, unit: '', full: 0, zero: 10 }
}

/** What decides how a question is answered: its type, or `by` for clues. */
export const answerType = (question) => (question?.type === 'clues' ? question.by : question?.type)

const isPermutation = (v, n) => Array.isArray(v) && v.length === n && new Set(v).size === n && v.every((i) => Number.isInteger(i) && i >= 0 && i < n)

/** One or more different indexes below `n`, sorted, or null. */
function indexes(v, n) {
  if (!Array.isArray(v) || !v.length || v.length > n) return null
  const list = Array.from(v)
  if (new Set(list).size !== list.length || !list.every((i) => Number.isInteger(i) && i >= 0 && i < n)) return null
  return list.sort((a, b) => a - b)
}

/** A trimmed string of `min` to `max` characters, or undefined. */
function str(v, max, min = 0) {
  if (typeof v !== 'string') return
  const s = v.trim()
  if (s.length >= min && s.length <= max) return s
}

function tolerance(q, out, fail) {
  if (!isNumber(q.full) || q.full < 0) fail('full', 'Mez pro plný počet bodů musí být číslo od nuly výš.')
  else out.full = q.full
  if (!isNumber(q.zero) || q.zero < 0) fail('zero', 'Mez pro nula bodů musí být číslo od nuly výš.')
  else if (isNumber(q.full) && q.zero <= q.full) fail('zero', 'Mez pro nula bodů musí být větší než mez pro plný počet.')
  else out.zero = q.zero
}

/** Checked options, or null when there are not `min` to `maxOptions` of them. */
function options(q, fail, min) {
  const list = q.options
  if (!Array.isArray(list) || list.length < min || list.length > LIMITS.maxOptions) {
    fail('options', `Možností musí být ${min} až ${LIMITS.maxOptions}.`)
    return null
  }
  const seen = new Set()
  return Array.from(list, (o) => {
    const text = str(o?.text, LIMITS.option, 1)
    if (!text) return fail('options', `Každá možnost potřebuje text, nejvýš ${LIMITS.option} znaků.`)
    const same = text.toLocaleLowerCase('cs').replace(/\s+/g, ' ')
    if (seen.has(same)) fail('options', `Možnost „${text}“ je tu dvakrát.`)
    seen.add(same)
    if (o.lat == null && o.lon == null) return { text }
    if (!isLat(o.lat) || !isLon(o.lon)) return fail('options', `Místo u možnosti „${text}“ má souřadnice mimo rozsah.`)
    return { text, lat: o.lat, lon: o.lon }
  })
}

const checks = {
  globe(q, out, fail) {
    const t = q.target
    if (!isObject(t) || !isLat(t.lat) || !isLon(t.lon)) fail('target', 'Chybí místo na glóbusu, nebo jsou jeho souřadnice mimo rozsah.')
    else {
      out.target = { lat: t.lat, lon: t.lon }
      for (const key of ['name', 'kind'])
        if (t[key] != null && t[key] !== '') {
          const s = str(t[key], LIMITS.name, 1)
          if (s) out.target[key] = s
          else fail('target', 'Název nebo druh místa není v pořádku.')
        }
    }
    tolerance(q, out, fail)
  },
  choice(q, out, fail) {
    out.options = options(q, fail, LIMITS.minOptions)
    if (!out.options) return
    if (!Number.isInteger(q.correct) || q.correct < 0 || q.correct >= out.options.length) fail('correct', 'Vyber správnou možnost.')
    else out.correct = q.correct
  },
  several(q, out, fail) {
    out.options = options(q, fail, LIMITS.minSeveral)
    if (!out.options) return
    const chosen = indexes(q.correct, out.options.length)
    if (!chosen) fail('correct', 'Označ aspoň jednu správnou odpověď.')
    else if (chosen.length === out.options.length) fail('correct', 'Aspoň jedna možnost musí být špatná.')
    else out.correct = chosen
  },
  number(q, out, fail) {
    if (!isNumber(q.value)) fail('value', 'Správná odpověď musí být číslo.')
    else out.value = q.value
    const unit = str(q.unit ?? '', LIMITS.unit)
    if (unit === undefined) fail('unit', `Jednotka může mít nejvýš ${LIMITS.unit} znaků.`)
    else out.unit = unit
    tolerance(q, out, fail)
  },
  order(q, out, fail) {
    for (const key of ['from', 'to']) {
      out[key] = str(q[key], LIMITS.end, 1)
      if (!out[key]) fail(key, `Popis obou konců řady musí mít 1 až ${LIMITS.end} znaků.`)
    }
    const list = q.items
    if (!Array.isArray(list) || list.length < LIMITS.minItems || list.length > LIMITS.maxItems)
      return fail('items', `Položek musí být ${LIMITS.minItems} až ${LIMITS.maxItems}.`)
    const seen = new Set()
    out.items = Array.from(list, (o) => {
      const text = str(o?.text, LIMITS.option, 1)
      if (!text) return fail('items', `Každá položka potřebuje text, nejvýš ${LIMITS.option} znaků.`)
      const same = text.toLocaleLowerCase('cs').replace(/\s+/g, ' ')
      if (seen.has(same)) fail('items', `Položka „${text}“ je tu dvakrát.`)
      seen.add(same)
      const item = { text }
      const note = str(o.note ?? '', LIMITS.note)
      if (note === undefined) fail('items', `Údaj u položky „${text}“ může mít nejvýš ${LIMITS.note} znaků.`)
      else if (note) item.note = note
      if (o.lat == null && o.lon == null) return item
      if (!isLat(o.lat) || !isLon(o.lon)) return fail('items', `Místo u položky „${text}“ má souřadnice mimo rozsah.`)
      return { ...item, lat: o.lat, lon: o.lon }
    })
    if (!isPermutation(q.correct, list.length)) fail('correct', 'Urči správné pořadí všech položek.')
    else out.correct = [...q.correct]
  },
  clues(q, out, fail) {
    const list = q.clues
    if (!Array.isArray(list) || list.length < LIMITS.minClues || list.length > LIMITS.maxClues)
      fail('clues', `Nápověd musí být ${LIMITS.minClues} až ${LIMITS.maxClues}.`)
    else {
      out.clues = Array.from(list, (c) => str(c, LIMITS.clue, 1))
      if (!out.clues.every(Boolean)) fail('clues', `Každá nápověda musí mít 1 až ${LIMITS.clue} znaků.`)
    }
    if (q.by !== 'globe' && q.by !== 'choice') return fail('by', 'Vyber, jak se odpovídá: na glóbusu, nebo výběrem z možností.')
    out.by = q.by
    checks[q.by](q, out, fail)
  },
}

// Fields any question may have. A set without them stays without them.
function extras(q, out, fail) {
  const v = q.view
  if (v != null) {
    if (!isObject(v) || !isNumber(v.lat) || !isNumber(v.lon) || !isNumber(v.altitude)) fail('view', 'Začáteční pohled na glóbus není v pořádku.')
    else out.view = { lat: clamp(v.lat, -90, 90), lon: normLon(v.lon), altitude: clamp(v.altitude, ...VIEW_ALTITUDE) }
  }
  // A river this copy of the app cannot draw is left out, and the question still works.
  if (rivers.has(q.show?.river)) out.show = { river: q.show.river }
  if (q.borders != null && typeof q.borders !== 'boolean') fail('borders', 'Nastavení hranic států není v pořádku.')
  else if (q.borders) out.borders = true
  if (q.line != null && !LINES.includes(q.line)) fail('line', 'Nastavení dělicí čáry není v pořádku.')
  else if (q.line != null) out.line = q.line
}

function cleanQuestion(q, fail) {
  if (!isObject(q)) return fail('question', 'Otázka je poškozená.')
  if (!TYPES.includes(q.type)) return fail('type', 'Tento druh otázky aplikace nezná. Možná je z novější verze.')
  const out = { id: q.id, type: q.type }
  if (!isId(q.id)) fail('id', 'Otázka má chybné označení.')
  out.text = str(q.text, LIMITS.text, 1)
  if (!out.text) fail('text', `Text otázky musí mít 1 až ${LIMITS.text} znaků.`)
  out.map = q.map ?? null
  if (out.map !== null && !(str(out.map, LIMITS.map, 1) === out.map && MAP.test(out.map))) fail('map', 'Neznámá mapa.')
  out.names = q.names ?? false
  if (typeof out.names !== 'boolean') fail('names', 'Nastavení názvů není v pořádku.')
  out.explain = str(q.explain ?? '', LIMITS.explain)
  if (out.explain === undefined) fail('explain', `Vysvětlení může mít nejvýš ${LIMITS.explain} znaků.`)
  out.seconds = q.seconds ?? null
  if (out.seconds !== null && !(Number.isInteger(out.seconds) && out.seconds >= LIMITS.minSeconds && out.seconds <= LIMITS.maxSeconds))
    fail('seconds', `Čas na odpověď je ${LIMITS.minSeconds} až ${LIMITS.maxSeconds} sekund, nebo bez limitu.`)
  extras(q, out, fail)
  checks[q.type](q, out, fail)
  return out
}

/**
 * Checks a set from anywhere and rebuilds it from known fields only. Never throws.
 * `set` is null whenever there is an error, so a broken set cannot be played by mistake.
 */
export function validateSet(x) {
  const errors = []
  const add = (index, field, text) => { errors.push({ index, field, text }) }
  const done = (set) => ({ set: errors.length ? null : set, errors })
  try {
    if (!isObject(x)) {
      add(null, 'set', 'Tohle není sada úloh.')
      return done(null)
    }
    if (x.v !== 1) {
      add(null, 'v', 'Tuto verzi sady aplikace neumí otevřít.')
      return done(null)
    }
    const title = str(x.title, LIMITS.title, 1)
    if (!title) add(null, 'title', `Název sady musí mít 1 až ${LIMITS.title} znaků.`)
    if (!Array.isArray(x.questions) || x.questions.length < 1 || x.questions.length > LIMITS.questions) {
      add(null, 'questions', `Sada musí mít 1 až ${LIMITS.questions} otázek.`)
      return done(null)
    }
    const ids = new Set()
    const questions = Array.from(x.questions, (q, index) => {
      const out = cleanQuestion(q, (field, text) => add(index, field, text))
      if (out && isId(out.id)) {
        if (ids.has(out.id)) add(index, 'id', 'Dvě otázky mají stejné označení.')
        ids.add(out.id)
      }
      return out
    })
    return done({ v: 1, title, questions })
  } catch {
    add(null, 'set', 'Sada je poškozená.')
    return done(null)
  }
}

/** A number as a Czech pupil types it ("1 234,5"), or null. */
export function parseNumber(text) {
  if (typeof text === 'number') return Number.isFinite(text) ? text : null
  if (typeof text !== 'string') return null
  const t = text.trim().replace(/[−–]/g, '-').replace(/\s/g, ' ')
  if (!/^[+-]?(\d{1,3}( \d{3})+|\d+)([.,]\d+)?$/.test(t)) return null
  const n = Number(t.replace(/ /g, '').replace(',', '.'))
  return Number.isFinite(n) ? n || 0 : null
}

/** The answer reduced to the fields its question type takes, or null when it is not a usable answer. */
export function cleanAnswer(question, answer) {
  if (!isObject(answer)) return null
  const type = answerType(question)
  if (type === 'several') {
    const chosen = indexes(answer.chosen, question.options.length)
    return chosen ? { chosen } : null
  }
  if (type === 'order') return isPermutation(answer.order, question.items.length) ? { order: [...answer.order] } : null
  if (type === 'globe')
    return isLat(answer.lat) && isNumber(answer.lon) ? { lat: answer.lat, lon: normLon(answer.lon) } : null
  if (type === 'choice') {
    const i = answer.option
    return Number.isInteger(i) && i >= 0 && i < question.options.length ? { option: i } : null
  }
  if (type === 'number') return isNumber(answer.value) ? { value: answer.value } : null
  return null
}

function kmBetween(a, b) {
  const [u, v] = [toXYZ(a.lat, a.lon), toXYZ(b.lat, b.lon)]
  const cross = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
  return Math.atan2(cross, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) * EARTH_RADIUS
}

// The slack keeps 0,4 - 0,3 from falling just outside a limit of 0,1.
function closeness(off, full, zero) {
  const slack = 1e-9 * Math.max(1, Math.abs(zero))
  if (off <= full + slack) return 1
  if (off >= zero - slack) return 0
  return (zero - off) / (zero - full)
}

const scored = (score, more) => ({ score, correct: score === 1, ...more })

// A wrong pick costs as much as a right one brings, so ticking everything does not pay.
function gradeSeveral(chosen, correct) {
  const right = chosen.filter((i) => correct.includes(i)).length
  const wrong = chosen.length - right
  return scored(Math.max(0, (right - wrong) / correct.length), { right, wrong })
}

// A random order gets about half of the pairs and one item right, so neither is worth anything.
function gradeOrder(order, correct) {
  const rank = []
  correct.forEach((item, place) => { rank[item] = place })
  let [good, total] = [0, 0]
  for (let i = 0; i < order.length; i++)
    for (let j = i + 1; j < order.length; j++) {
      total++
      if (rank[order[i]] < rank[order[j]]) good++
    }
  const right = order.filter((item, i) => item === correct[i]).length
  return scored(Math.max(0, (2 * good - total) / total, (right - 1) / (order.length - 1)), { right })
}

/**
 * `right` counts the items of an order on their own place.
 * `dLat`, `dLon` and `diff` are the answer minus the right one; `dLon` takes the shorter way round.
 * For a named target, `distance(target, lat, lon)` may give km to its area or river, 0 inside; `km` is then that.
 * Where it gives null or is missing, `km` is to the point, and `inside(target, lat, lon)` may still count a hit.
 */
export function grade(question, answer, { inside, distance } = {}) {
  const a = cleanAnswer(question, answer)
  if (!a) return scored(0)
  const type = answerType(question)
  if (type === 'choice') return scored(a.option === question.correct ? 1 : 0)
  if (type === 'order') return gradeOrder(a.order, question.correct)
  if (type === 'several') return gradeSeveral(a.chosen, question.correct)
  if (type === 'number') {
    const diff = a.value - question.value
    return scored(closeness(Math.abs(diff), question.full, question.zero), { diff })
  }
  const { target } = question
  const km = kmBetween(a, target)
  const off = { km, dLat: a.lat - target.lat, dLon: normLon(a.lon - target.lon) }
  const named = Boolean(target.name && target.kind)
  const near = named && distance ? distance(target, a.lat, a.lon) : null
  if (isNumber(near) && near >= 0) return scored(closeness(near, question.full, question.zero), { ...off, km: near, inside: near === 0 })
  if (!(named && inside)) return scored(closeness(km, question.full, question.zero), off)
  const hit = Boolean(inside(target, a.lat, a.lon))
  return scored(hit ? 1 : closeness(km, question.full, question.zero), { ...off, inside: hit })
}

/**
 * 0 to MAX_POINTS, whole. With `speed`, an answer at the very end of the time limit is worth half.
 * `clues` {used, total}: an answer given with all clues uncovered is worth half.
 */
export function points(result, { ms, seconds, speed = false, clues } = {}) {
  let score = Number(result?.score)
  score = score > 0 ? Math.min(1, score) : 0
  const late = speed && seconds > 0 && ms > 0 ? Math.min(1, ms / (seconds * 1000)) : 0
  const helped = clues?.total > 1 && clues.used > 1 ? Math.min(1, (clues.used - 1) / (clues.total - 1)) : 0
  return Math.round(MAX_POINTS * score * (1 - late / 2) * (1 - helped / 2))
}

/** A repeatable generator of numbers in [0, 1). `seed` is a number or a string. */
export function seeded(seed) {
  let a = 2166136261
  for (const c of String(seed)) a = Math.imul(a ^ c.codePointAt(0), 16777619)
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function shuffled(list, seed) {
  const random = seeded(seed)
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** Items mixed by the seed, never already in the right order. */
function mixed(items, correct, seed) {
  const list = items.map((o, i) => ({ i, text: o.text }))
  const solved = (out) => out.every((o, place) => o.i === correct[place])
  let out = shuffled(list, seed)
  for (let n = 1; solved(out) && n < 50; n++) out = shuffled(list, `${seed}:${n}`)
  return solved(out) ? [...out.slice(1), out[0]] : out
}

/** Whether the text says the river's name itself, in a common Czech form. Unsure means no. */
export function namesRiver(text, river) {
  const name = river.split(' (')[0].toLocaleLowerCase('cs')
  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const stem = name.replace(/[aeo]$/, '')
  const forms = stem === name ? `${escape(name)}(?:u|a|e|ě|i|em)?` : `${escape(stem)}(?:a|y|u|o|e|ě|i|ou)`
  return new RegExp(`(?<!\\p{L})(?:${forms})(?!\\p{L})`, 'u').test(String(text).toLocaleLowerCase('cs'))
}

/** What a pupil may see before the answer. Lists the fields it keeps, so a new field stays hidden by default. */
export function publicQuestion(question, seed, { hideRiver = false } = {}) {
  const { id, type, text, map, names, seconds, view, show, borders } = question
  const out = { id, type, text, map, names, seconds }
  if (view) out.view = { lat: view.lat, lon: view.lon, altitude: view.altitude }
  // `hideRiver`: this device must not be able to read a name the text keeps to itself.
  if (show && (!hideRiver || namesRiver(text, show.river))) out.show = { river: show.river }
  if (borders) out.borders = true
  if (type === 'number') out.unit = question.unit
  if (type === 'order') Object.assign(out, { from: question.from, to: question.to, items: mixed(question.items, question.correct, seed) })
  if (type === 'clues') Object.assign(out, { by: question.by, clueCount: question.clues.length })
  if (['choice', 'several'].includes(answerType(question))) out.options = shuffled(question.options.map((o, i) => ({ i, text: o.text })), seed)
  return out
}

// Smallest first. `parts`, [west, south, east, north], say which places belong and overlap where a place belongs to
// two continents. `fit`, [lon, lat], are the outermost real points of the region: they are what a screen has to show.
export const REGIONS = [
  {
    view: { lat: 49.8, lon: 15.5, altitude: 0.08 }, parts: [[11.9, 48.4, 18.95, 51.2]],
    fit: [[12.09, 50.25], [14.31, 51.06], [18.86, 49.55], [16.94, 48.62], [14.33, 48.55]],
  },
  {
    view: { lat: 48, lon: 11, altitude: 0.3 }, parts: [[-11, 34.5, 33.5, 61]],
    fit: [[-9.5, 38.8], [-10.4, 52], [-5, 58.6], [10.7, 59.9], [18.1, 59.3], [30.5, 50.45], [32.3, 46.5], [24.8, 35], [-5.35, 36.1]],
  },
  {
    view: { lat: 53, lon: 15, altitude: 0.45 }, parts: [[-25, 34, 60, 72]],
    fit: [[-24.5, 65.5], [25.8, 71.2], [60, 67], [58.5, 51.5], [49.9, 40.4], [42.4, 43.35], [24.8, 35], [-5.35, 36.1], [-9.5, 38.8], [-10.4, 52]],
  },
  {
    view: { lat: 2, lon: 18, altitude: 0.7 }, parts: [[-19, -36, 52, 12], [-19, 12, 35, 32], [35, 12, 39, 22], [-19, 32, 12, 38], [12, 30, 35, 34]],
    fit: [[-17.45, 14.7], [-13, 28], [-5.8, 35.8], [10.2, 37.3], [32.5, 31.5], [51.4, 11.8], [50.5, -15.5], [47, -25.6], [18.47, -34.35]],
  },
  {
    view: { lat: 35, lon: 90, altitude: 0.85 },
    parts: [[26, 36, 45, 42], [34, 12, 60, 38], [32, 27, 36, 32], [38, 38, 60, 45], [46, 40, 60, 55], [57, 5, 180, 78], [90, -11, 141, 8], [-180, 62, -169, 72]],
    fit: [[26, 40], [43.3, 12.7], [59.8, 22.5], [77.5, 8], [105, -7], [145.8, 43.3], [104, 77.7], [-170, 66]],
  },
  {
    view: { lat: 45, lon: -100, altitude: 0.75 }, parts: [[-170, 15, -50, 84], [-75, 58, -12, 84], [-118, 7, -77, 15], [-90, 11.5, -59, 15]],
    fit: [[-168, 65.6], [-110, 23], [-80, 8.5], [-60, 47], [-55.7, 52], [-75, 78], [-20, 75]],
  },
  {
    view: { lat: -20, lon: -60, altitude: 0.7 }, parts: [[-93, -56, -34, 13]],
    fit: [[-91, -0.5], [-81, -5], [-72, 12], [-62, 11], [-34.8, -7], [-68, -55]],
  },
  {
    view: { lat: -22, lon: 145, altitude: 0.6 }, parts: [[110, -50, 180, 5], [130, 5, 180, 22], [-180, -30, -170, 0]],
    fit: [[113, -22], [144.8, 13.4], [146, -44], [167, -46], [-175, -21], [-171, -14]],
  },
]

const placesOf = (q) => [q?.target, ...(q?.options ?? []), ...(q?.items ?? [])].filter((p) => isLat(p?.lat) && isLon(p?.lon))

/**
 * Where the globe rests between the questions of a set that stays in one region: `{lat, lon, altitude, fit}`, or
 * null. One of a fixed list, never worked out from the places themselves: a centre would point at the answers.
 * `fit` [lon, lat] is what has to show on the screen; `lat`, `lon`, `altitude` serve when it cannot all show.
 */
export function commonView(questions) {
  const asked = (questions ?? []).map(placesOf).filter((list) => list.length)
  if (asked.length < 2) return null
  const places = asked.flat()
  const region = REGIONS.find(({ parts }) => places.every((p) => parts.some(([w, s, e, n]) => p.lon >= w && p.lon <= e && p.lat >= s && p.lat <= n)))
  return region ? { ...region.view, fit: region.fit.map((p) => [...p]) } : null
}
