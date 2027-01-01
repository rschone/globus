import test from 'node:test'
import assert from 'node:assert/strict'
import { LIMITS, TYPES, blank, grade, newId, parseNumber, points, publicQuestion, seeded, shuffled, validateSet } from '../src/quiz/model.js'

const globe = (more) => ({ ...blank('globe'), id: 'g', text: 'Kde je Praha?', target: { lat: 50, lon: 14 }, full: 100, zero: 1000, ...more })
const choice = (more) => ({ ...blank('choice'), id: 'c', text: 'Která?', options: [{ text: 'Sněžka', lat: 50.7, lon: 15.7 }, { text: 'Říp' }, { text: 'Praděd' }], correct: 0, ...more })
const number = (more) => ({ ...blank('number'), id: 'n', text: 'Kolik?', value: 1603, unit: 'm', full: 10, zero: 110, ...more })
const set = (...questions) => ({ v: 1, title: 'Sada', questions })
const fields = (x) => validateSet(x).errors.map((e) => e.field)
const KM_PER_DEGREE = (6371 * Math.PI) / 180

test('a valid set comes back clean, without unknown fields', () => {
  const { set: out, errors } = validateSet({ ...set(globe({ junk: 1 }), choice(), number()), extra: true })
  assert.deepEqual(errors, [])
  assert.deepEqual(Object.keys(out), ['v', 'title', 'questions'])
  assert.equal('junk' in out.questions[0], false)
  assert.deepEqual(JSON.parse(JSON.stringify(out)), out)
})

test('optional fields get defaults', () => {
  const { set: out } = validateSet(set({ id: 'n', type: 'number', text: 'Kolik?', value: 1, full: 0, zero: 1 }))
  assert.deepEqual(out.questions[0], { id: 'n', type: 'number', text: 'Kolik?', map: null, names: false, explain: '', seconds: null, value: 1, unit: '', full: 0, zero: 1 })
})

test('what is not a set is refused without throwing', () => {
  for (const x of [undefined, null, 0, '', 'x', [], true, {}, { v: 2, title: 'a', questions: [globe()] }, { v: '1' }]) {
    const out = validateSet(x)
    assert.equal(out.set, null)
    assert.equal(out.errors.length, 1)
    assert.equal(out.errors[0].index, null)
  }
  const hostile = { v: 1, title: 'a', get questions() { throw new Error('boom') } }
  assert.equal(validateSet(hostile).set, null)
})

test('0 and 41 questions are refused, 40 pass', () => {
  const many = (n) => set(...Array.from({ length: n }, (_, i) => number({ id: `n${i}` })))
  assert.deepEqual(fields(many(0)), ['questions'])
  assert.deepEqual(fields(many(41)), ['questions'])
  assert.deepEqual(fields(many(40)), [])
  assert.deepEqual(fields({ v: 1, title: 'a', questions: 'no' }), ['questions'])
})

test('each broken field is named with the index of its question', () => {
  const cases = [
    [null, 'question'], [{ id: 'x', type: 'order', text: 'a' }, 'type'], [{ id: 'x', text: 'a' }, 'type'],
    [globe({ id: undefined }), 'id'], [globe({ id: '__proto__' }), 'id'], [globe({ id: 'constructor' }), 'id'], [globe({ id: 5 }), 'id'],
    [globe({ text: '  ' }), 'text'], [globe({ text: 'a'.repeat(201) }), 'text'], [globe({ text: 7 }), 'text'],
    [globe({ explain: 'a'.repeat(301) }), 'explain'], [globe({ explain: 3 }), 'explain'],
    [globe({ map: 3 }), 'map'], [globe({ map: 'a b' }), 'map'], [globe({ names: 'yes' }), 'names'],
    [globe({ seconds: 9 }), 'seconds'], [globe({ seconds: 301 }), 'seconds'], [globe({ seconds: '30' }), 'seconds'], [globe({ seconds: NaN }), 'seconds'],
    [globe({ target: undefined }), 'target'], [globe({ target: { lat: NaN, lon: 0 } }), 'target'], [globe({ target: { lat: 91, lon: 0 } }), 'target'],
    [globe({ target: { lat: 0, lon: Infinity } }), 'target'], [globe({ target: { lat: 0, lon: 181 } }), 'target'], [globe({ target: { lat: '50', lon: 14 } }), 'target'],
    [globe({ target: { lat: 0, lon: 0, name: 'a'.repeat(101), kind: 'sea' } }), 'target'],
    [globe({ full: -1 }), 'full'], [globe({ full: Infinity }), 'full'], [globe({ zero: 100 }), 'zero'], [globe({ zero: 50 }), 'zero'], [globe({ zero: undefined }), 'zero'],
    [choice({ options: [{ text: 'a' }] }), 'options'], [choice({ options: Array.from({ length: 7 }, (_, i) => ({ text: `${i}` })) }), 'options'],
    [choice({ options: [{ text: 'a' }, { text: ' ' }] }), 'options'], [choice({ options: [{ text: 'Říp' }, { text: ' říp ' }] }), 'options'],
    [choice({ options: [{ text: 'a' }, null] }), 'options'], [choice({ options: [{ text: 'a' }, { text: 'b', lat: 1 }] }), 'options'],
    [choice({ options: [{ text: 'a' }, { text: 'b'.repeat(81) }] }), 'options'],
    [choice({ correct: 3 }), 'correct'], [choice({ correct: -1 }), 'correct'], [choice({ correct: 0.5 }), 'correct'], [choice({ correct: '0' }), 'correct'],
    [number({ value: NaN }), 'value'], [number({ value: '5' }), 'value'], [number({ unit: 'x'.repeat(21) }), 'unit'], [number({ zero: 10 }), 'zero'],
  ]
  for (const [question, field] of cases) {
    const { set: out, errors } = validateSet(set(number({ id: 'first' }), question))
    assert.equal(out, null, field)
    assert.deepEqual(errors.map((e) => [e.index, e.field]), [[1, field]], JSON.stringify(question))
    assert.match(errors[0].text, /\S/)
    assert.doesNotMatch(errors[0].text, /—/)
  }
  assert.deepEqual(fields(set(number(), number())), ['id'])
  assert.deepEqual(fields({ ...set(number()), title: '' }), ['title'])
})

test('markup stays as text', () => {
  const text = '<img src=x onerror=alert(1)>'
  assert.equal(validateSet(set(number({ text }))).set.questions[0].text, text)
})

test('blank gives each type, ids differ', () => {
  assert.deepEqual(TYPES.map((t) => blank(t).type), TYPES)
  assert.throws(() => blank('order'))
  assert.equal(new Set(Array.from({ length: 200 }, newId)).size, 200)
  assert.equal(LIMITS.questions, 40)
})

test('parseNumber reads Czech numbers only when they are whole numbers', () => {
  assert.equal(parseNumber('3,5'), 3.5)
  assert.equal(parseNumber(' 1 234 567,25 '), 1234567.25)
  assert.equal(parseNumber('1\u00a0000'), 1000)
  assert.equal(parseNumber('−12'), -12)
  assert.equal(parseNumber('12.5'), 12.5)
  assert.equal(parseNumber('-0'), 0)
  assert.equal(parseNumber(7), 7)
  for (const bad of ['', ' ', 'abc', '12 m', '1,2,3', '1.234,5', '1 2', 'Infinity', 'NaN', '1e5', NaN, Infinity, null, undefined, {}]) assert.equal(parseNumber(bad), null, String(bad))
})

test('distance: exactly full, between, exactly zero', () => {
  const q = globe({ target: { lat: 0, lon: 0 }, full: KM_PER_DEGREE, zero: 3 * KM_PER_DEGREE })
  assert.equal(grade(q, { lat: 0, lon: 1 }).score, 1)
  assert.equal(grade(q, { lat: 0, lon: 1 }).correct, true)
  assert.ok(Math.abs(grade(q, { lat: 2, lon: 0 }).score - 0.5) < 1e-9)
  assert.equal(grade(q, { lat: 2, lon: 0 }).correct, false)
  assert.equal(grade(q, { lat: 3, lon: 0 }).score, 0)
  assert.equal(grade(q, { lat: -60, lon: 100 }).score, 0)
})

test('across the 180th meridian and at the poles', () => {
  const pacific = grade(globe({ target: { lat: 0, lon: 179 } }), { lat: 0, lon: -179 })
  assert.equal(pacific.dLon, 2)
  assert.ok(Math.abs(pacific.km - 2 * KM_PER_DEGREE) < 1e-6)
  assert.equal(grade(globe({ target: { lat: 0, lon: -179 } }), { lat: 0, lon: 179 }).dLon, -2)
  assert.equal(grade(globe({ target: { lat: 0, lon: 0 } }), { lat: 0, lon: 361 }).dLon, 1)
  const pole = grade(globe({ target: { lat: 90, lon: 0 } }), { lat: 90, lon: 137 })
  assert.ok(pole.km < 1e-6)
  assert.equal(pole.score, 1)
  const antipodes = grade(globe({ target: { lat: 90, lon: 0 } }), { lat: -90, lon: 0 })
  assert.ok(Math.abs(antipodes.km - 6371 * Math.PI) < 1e-6)
  assert.equal(antipodes.dLat, -180)
})

test('inside the area of a named target counts fully, however far its point is', () => {
  const q = globe({ target: { name: 'Sahara', kind: 'desert', lat: 23, lon: 13 } })
  const far = { lat: 23, lon: -10 }
  const yes = grade(q, far, { inside: () => true })
  assert.deepEqual([yes.score, yes.correct, yes.inside], [1, true, true])
  assert.ok(yes.km > 2000)
  assert.deepEqual([grade(q, far, { inside: () => false }).score, grade(q, far, { inside: () => false }).inside], [0, false])
  assert.equal(grade(q, far).score, 0)
  assert.equal(grade(globe(), far, { inside: () => assert.fail('a bare point has no area') }).inside, undefined)
})

test('number and choice grading', () => {
  assert.deepEqual(grade(number(), { value: 1613 }), { score: 1, correct: true, diff: 10 })
  assert.equal(grade(number(), { value: 1543 }).score, 0.5)
  assert.equal(grade(number(), { value: 1493 }).score, 0)
  assert.equal(grade(number({ value: 0.3, full: 0.1, zero: 0.2 }), { value: 0.4 }).score, 1)
  assert.equal(grade(number({ value: 5, full: 0 }), { value: 5 }).score, 1)
  assert.equal(grade(choice(), { option: 0 }).correct, true)
  assert.equal(grade(choice(), { option: 1 }).score, 0)
})

test('a missing or malformed answer scores nothing', () => {
  const answers = [undefined, null, 5, 'x', [], {}, { lat: NaN, lon: 0 }, { lat: 95, lon: 0 }, { lat: 0, lon: Infinity }, { option: '0' }, { option: 9 }, { value: NaN }, { value: '1603' }]
  for (const question of [globe(), choice(), number()])
    for (const answer of answers) assert.deepEqual(grade(question, answer), { score: 0, correct: false })
  assert.deepEqual(grade({ type: 'order' }, { option: 0 }), { score: 0, correct: false })
})

test('points, with speed only when asked', () => {
  assert.equal(points({ score: 1 }, { ms: 30000, seconds: 30 }), 1000)
  assert.equal(points({ score: 1 }, { ms: 30000, seconds: 30, speed: true }), 500)
  assert.equal(points({ score: 1 }, { ms: 0, seconds: 30, speed: true }), 1000)
  assert.equal(points({ score: 1 }, { ms: 99999, seconds: 30, speed: true }), 500)
  assert.equal(points({ score: 1 }, { ms: 5000, seconds: null, speed: true }), 1000)
  assert.equal(points({ score: 1 }, { ms: null, seconds: 30, speed: true }), 1000)
  assert.equal(points({ score: 1 / 3 }), 333)
  for (const bad of [undefined, null, {}, { score: NaN }, { score: -1 }]) assert.equal(points(bad), 0)
  assert.equal(points({ score: 7 }), 1000)
})

const keys = (x, out = []) => {
  if (x && typeof x === 'object')
    for (const [k, v] of Object.entries(x)) { out.push(k); keys(v, out) }
  return out
}

test('publicQuestion leaks nothing', () => {
  const secret = { explain: 'protože', target: { name: 'Praha', kind: 'city', lat: 50, lon: 14 } }
  for (const q of [globe(secret), choice(secret), number(secret)]) {
    const out = publicQuestion({ ...q, answerKey: 'x' }, 3)
    for (const key of keys(out)) assert.ok(!['target', 'correct', 'value', 'explain', 'full', 'zero', 'lat', 'lon', 'answerKey', 'kind'].includes(key), `${q.type}: ${key}`)
    assert.doesNotMatch(JSON.stringify(out), /protože|Praha"|1603/)
  }
})

test('shuffled options keep their original index, and the seed repeats the order', () => {
  const q = choice({ options: ['a', 'b', 'c', 'd', 'e', 'f'].map((text) => ({ text })) })
  const out = publicQuestion(q, 'seed')
  assert.deepEqual(out, publicQuestion(q, 'seed'))
  for (const o of out.options) assert.equal(q.options[o.i].text, o.text)
  assert.deepEqual(out.options.map((o) => o.i).sort(), [0, 1, 2, 3, 4, 5])
  assert.ok(new Set(Array.from({ length: 20 }, (_, s) => shuffled([1, 2, 3, 4], s).join(''))).size > 5)
  const list = [1, 2, 3]
  shuffled(list, 1)
  assert.deepEqual(list, [1, 2, 3])
  const random = seeded(1)
  for (let i = 0; i < 100; i++) { const v = random(); assert.ok(v >= 0 && v < 1) }
})
