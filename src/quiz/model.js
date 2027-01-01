// Runs in the browser today and on a game server later: no DOM, no three.js.
import { EARTH_RADIUS, normLon, toXYZ } from '../geo.js'

export const TYPES = ['globe', 'choice', 'number', 'order', 'clues']

export const LIMITS = {
  questions: 40, title: 100, text: 200, explain: 300, option: 80, unit: 20, name: 100, map: 40,
  minOptions: 2, maxOptions: 6, minSeconds: 10, maxSeconds: 300,
  minItems: 3, maxItems: 6, note: 40, end: 40, minClues: 2, maxClues: 5, clue: 160,
}

const ID = /^[A-Za-z0-9_-]{1,20}$/
const MAP = /^[A-Za-z][A-Za-z0-9_-]*$/

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const isNumber = (v) => typeof v === 'number' && Number.isFinite(v)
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
  if (type === 'order') return { ...base, items: [{ text: '' }, { text: '' }, { text: '' }], correct: [0, 1, 2], from: '', to: '' }
  if (type === 'clues') return { ...base, clues: ['', ''], by: 'globe', target: { lat: 0, lon: 0 }, full: 100, zero: 1000 }
  return { ...base, value: 0, unit: '', full: 0, zero: 10 }
}

/** What decides how a question is answered: its type, or `by` for clues. */
export const answerType = (question) => (question?.type === 'clues' ? question.by : question?.type)

const isPermutation = (v, n) => Array.isArray(v) && v.length === n && new Set(v).size === n && v.every((i) => Number.isInteger(i) && i >= 0 && i < n)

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
    const list = q.options
    if (!Array.isArray(list) || list.length < LIMITS.minOptions || list.length > LIMITS.maxOptions)
      return fail('options', `Možností musí být ${LIMITS.minOptions} až ${LIMITS.maxOptions}.`)
    const seen = new Set()
    out.options = Array.from(list, (o) => {
      const text = str(o?.text, LIMITS.option, 1)
      if (!text) return fail('options', `Každá možnost potřebuje text, nejvýš ${LIMITS.option} znaků.`)
      const same = text.toLocaleLowerCase('cs').replace(/\s+/g, ' ')
      if (seen.has(same)) fail('options', `Možnost „${text}“ je tu dvakrát.`)
      seen.add(same)
      if (o.lat == null && o.lon == null) return { text }
      if (!isLat(o.lat) || !isLon(o.lon)) return fail('options', `Místo u možnosti „${text}“ má souřadnice mimo rozsah.`)
      return { text, lat: o.lat, lon: o.lon }
    })
    if (!Number.isInteger(q.correct) || q.correct < 0 || q.correct >= list.length) fail('correct', 'Vyber správnou možnost.')
    else out.correct = q.correct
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
 * 0 to 1000. With `speed`, an answer at the very end of the time limit is worth half.
 * `clues` {used, total}: an answer given with all clues uncovered is worth half.
 */
export function points(result, { ms, seconds, speed = false, clues } = {}) {
  let score = Number(result?.score)
  score = score > 0 ? Math.min(1, score) : 0
  const late = speed && seconds > 0 && ms > 0 ? Math.min(1, ms / (seconds * 1000)) : 0
  const helped = clues?.total > 1 && clues.used > 1 ? Math.min(1, (clues.used - 1) / (clues.total - 1)) : 0
  return Math.round(1000 * score * (1 - late / 2) * (1 - helped / 2))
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

/** What a pupil may see before the answer. Lists the fields it keeps, so a new field stays hidden by default. */
export function publicQuestion(question, seed) {
  const { id, type, text, map, names, seconds } = question
  const out = { id, type, text, map, names, seconds }
  if (type === 'number') out.unit = question.unit
  if (type === 'order') Object.assign(out, { from: question.from, to: question.to, items: mixed(question.items, question.correct, seed) })
  if (type === 'clues') Object.assign(out, { by: question.by, clueCount: question.clues.length })
  if (answerType(question) === 'choice') out.options = shuffled(question.options.map((o, i) => ({ i, text: o.text })), seed)
  return out
}
