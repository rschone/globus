import test from 'node:test'
import assert from 'node:assert/strict'
import samples from '../src/quiz/samples.js'
import { LIMITS, REGIONS, TYPES, answerType, blank, cleanAnswer, commonView, namesRiver, grade, newId, parseNumber, points, publicQuestion, seeded, shuffled, validateSet } from '../src/quiz/model.js'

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
    [null, 'question'], [{ id: 'x', type: 'pairs', text: 'a' }, 'type'], [{ id: 'x', text: 'a' }, 'type'],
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
  assert.throws(() => blank('pairs'))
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
  assert.deepEqual(grade({ type: 'pairs' }, { option: 0 }), { score: 0, correct: false })
})

test('points, with speed only when asked', () => {
  assert.equal(points({ score: 1 }, { ms: 30000, seconds: 30 }), 100)
  assert.equal(points({ score: 1 }, { ms: 30000, seconds: 30, speed: true }), 50)
  assert.equal(points({ score: 1 }, { ms: 0, seconds: 30, speed: true }), 100)
  assert.equal(points({ score: 1 }, { ms: 99999, seconds: 30, speed: true }), 50)
  assert.equal(points({ score: 1 }, { ms: 5000, seconds: null, speed: true }), 100)
  assert.equal(points({ score: 1 }, { ms: null, seconds: 30, speed: true }), 100)
  assert.equal(points({ score: 1 / 3 }), 33)
  for (const bad of [undefined, null, {}, { score: NaN }, { score: -1 }]) assert.equal(points(bad), 0)
  assert.equal(points({ score: 7 }), 100)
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

const order = (more) => ({ ...blank('order'), id: 'o', text: 'Seřaď.', from: 'nejdelší', to: 'nejkratší',
  items: [{ text: 'Labe', note: '1 154 km' }, { text: 'Nil', note: '6 671 km', lat: 30, lon: 31 }, { text: 'Vltava' }, { text: 'Dunaj' }], correct: [1, 3, 0, 2], ...more })
const TEXTS = ['nápověda jedna', 'nápověda dvě', 'nápověda tři']
const cluesGlobe = (more) => ({ ...globe(), id: 'kg', type: 'clues', by: 'globe', clues: TEXTS, ...more })
const cluesChoice = (more) => ({ ...choice(), id: 'kc', type: 'clues', by: 'choice', clues: TEXTS, ...more })

test('order and clues come back clean', () => {
  const { set: out, errors } = validateSet(set(order({ junk: 1 }), cluesGlobe({ options: 'junk' }), cluesChoice({ target: 'junk' })))
  assert.deepEqual(errors, [])
  assert.deepEqual(out.questions[0].items, order().items)
  assert.equal('junk' in out.questions[0], false)
  assert.equal('options' in out.questions[1], false)
  assert.equal('target' in out.questions[2], false)
  assert.deepEqual(out.questions.map(answerType), ['order', 'globe', 'choice'])
  assert.deepEqual(validateSet(out).set, out)
  assert.equal('note' in validateSet(set(order({ items: [{ text: 'a', note: '' }, { text: 'b' }, { text: 'c' }], correct: [0, 1, 2] }))).set.questions[0].items[0], false)
})

test('each broken field of order and clues is named', () => {
  const items = (n) => Array.from({ length: n }, (_, i) => ({ text: `${i}` }))
  const three = (last) => order({ items: [...items(2), last], correct: [0, 1, 2] })
  const cases = [
    [order({ items: items(2), correct: [0, 1] }), 'items'], [order({ items: items(7), correct: [0, 1, 2, 3, 4, 5, 6] }), 'items'], [order({ items: 'abc' }), 'items'],
    [three({ text: ' ' }), 'items'], [three(null), 'items'], [three({ text: '0' }), 'items'], [three({ text: 'a'.repeat(81) }), 'items'],
    [three({ text: 'c', note: 'a'.repeat(41) }), 'items'], [three({ text: 'c', note: 5 }), 'items'], [three({ text: 'c', lat: 1 }), 'items'],
    [order({ correct: [0, 1, 1, 2] }), 'correct'], [order({ correct: [0, 1, 2, 4] }), 'correct'], [order({ correct: [0, 1, 2] }), 'correct'],
    [order({ correct: '0123' }), 'correct'], [order({ correct: ['0', '1', '2', '3'] }), 'correct'], [order({ correct: undefined }), 'correct'], [order({ correct: new Array(4) }), 'correct'],
    [order({ from: '' }), 'from'], [order({ to: 'a'.repeat(41) }), 'to'], [order({ to: 3 }), 'to'],
    [cluesGlobe({ clues: ['a'] }), 'clues'], [cluesGlobe({ clues: ['a', 'b', 'c', 'd', 'e', 'f'] }), 'clues'], [cluesGlobe({ clues: 'ab' }), 'clues'],
    [cluesGlobe({ clues: ['a', ' '] }), 'clues'], [cluesGlobe({ clues: ['a', 'b'.repeat(161)] }), 'clues'], [cluesGlobe({ clues: ['a', 2] }), 'clues'],
    [cluesGlobe({ by: 'number' }), 'by'], [cluesGlobe({ by: 'toString' }), 'by'], [cluesGlobe({ by: undefined }), 'by'],
    [cluesGlobe({ target: null }), 'target'], [cluesGlobe({ zero: 1 }), 'zero'], [cluesChoice({ options: [{ text: 'a' }] }), 'options'], [cluesChoice({ correct: 9 }), 'correct'],
  ]
  for (const [question, field] of cases)
    assert.deepEqual(validateSet(set(question)).errors.map((e) => [e.index, e.field]), [[0, field]], JSON.stringify(question))
})

test('order grading: right, one neighbour swap, reversed', () => {
  assert.deepEqual(grade(order(), { order: [1, 3, 0, 2] }), { score: 1, correct: true, right: 4 })
  const swap = grade(order(), { order: [3, 1, 0, 2] })
  assert.ok(Math.abs(swap.score - 2 / 3) < 1e-12)
  assert.deepEqual([swap.correct, swap.right], [false, 2])
  assert.deepEqual(grade(order(), { order: [2, 0, 3, 1] }), { score: 0, correct: false, right: 0 })
  const two = grade(order(), { order: [1, 2, 0, 3] })
  assert.deepEqual([two.score, two.right], [1 / 3, 2])
  assert.deepEqual([grade(order(), { order: [2, 3, 1, 0] }).score, grade(order(), { order: [2, 3, 1, 0] }).right], [0, 1])
  const all = (list) => (list.length ? list.flatMap((x) => all(list.filter((y) => y !== x)).map((rest) => [x, ...rest])) : [[]])
  const scores = all([0, 1, 2, 3]).map((o) => grade(order(), { order: o }).score)
  assert.ok(scores.reduce((a, b) => a + b) / scores.length < 0.25)
})

test('anything but a full permutation is no answer', () => {
  for (const bad of [[0, 1, 2, 2], [0, 1, 2, 4], [0, 1, 2], [0, 1, 2, 3, 4], '0123', ['0', '1', '2', '3'], new Array(4), null, undefined]) {
    assert.equal(cleanAnswer(order(), { order: bad }), null, String(bad))
    assert.deepEqual(grade(order(), { order: bad }), { score: 0, correct: false })
  }
})

test('the shuffle never shows the right order, and repeats with its seed', () => {
  const q = order({ items: [{ text: 'a', note: 'tajný údaj', lat: 1, lon: 2 }, { text: 'b' }, { text: 'c' }], correct: [2, 0, 1] })
  const seen = new Set()
  for (let seed = 0; seed < 2000; seed++) {
    const out = publicQuestion(q, seed)
    const shown = out.items.map((o) => o.i).join('')
    assert.notEqual(shown, '201', `seed ${seed}`)
    seen.add(shown)
    for (const o of out.items) assert.equal(q.items[o.i].text, o.text)
  }
  assert.equal(seen.size, 5)
  assert.deepEqual(publicQuestion(q, 7), publicQuestion(q, 7))
  assert.deepEqual([publicQuestion(q, 1).from, publicQuestion(q, 1).to], ['nejdelší', 'nejkratší'])
})

test('clues are answered and graded as their kind', () => {
  assert.equal(grade(cluesGlobe(), { lat: 50, lon: 14 }).score, 1)
  assert.equal(grade(cluesGlobe(), { option: 0 }).score, 0)
  assert.deepEqual(grade(cluesChoice(), { option: 0 }), grade(choice(), { option: 0 }))
  assert.equal(cleanAnswer(cluesChoice(), { lat: 1, lon: 1 }), null)
})

test('publicQuestion of order and clues hides notes, places, answers and clue texts', () => {
  for (const q of [order({ explain: 'protože' }), cluesGlobe({ explain: 'protože' }), cluesChoice({ explain: 'protože' })]) {
    const out = publicQuestion(q, 3)
    for (const key of keys(out)) assert.ok(!['note', 'target', 'correct', 'explain', 'full', 'zero', 'lat', 'lon', 'clues'].includes(key), `${q.type}: ${key}`)
    assert.doesNotMatch(JSON.stringify(out), /protože|nápověda|671/)
  }
  assert.equal(publicQuestion(cluesChoice(), 1).clueCount, 3)
  assert.equal(publicQuestion(cluesChoice(), 1).options.length, 3)
  assert.equal(publicQuestion(cluesGlobe(), 1).by, 'globe')
})

test('points fall with the clues, together with speed', () => {
  const full = { score: 1 }
  assert.deepEqual([1, 2, 3].map((used) => points(full, { clues: { used, total: 3 } })), [100, 75, 50])
  assert.deepEqual([1, 2].map((used) => points(full, { clues: { used, total: 2 } })), [100, 50])
  assert.equal(points(full, { clues: { used: 3, total: 3 }, ms: 30000, seconds: 30, speed: true }), 25)
  assert.equal(points({ score: 0.5 }, { clues: { used: 2, total: 5 } }), 44)
  assert.equal(points(full, { clues: { used: 9, total: 3 } }), 50)
  assert.equal(points(full, { clues: undefined }), 100)
})

test('view, show and borders are kept, clamped or dropped, for every type', () => {
  const extra = { view: { lat: 50, lon: 15, altitude: 0.2 }, show: { river: 'Dunaj', junk: 1 }, borders: true }
  for (const q of [globe(extra), choice(extra), number(extra), order(extra), cluesGlobe(extra), cluesChoice(extra)]) {
    const { set: out, errors } = validateSet(set(q))
    assert.deepEqual(errors, [])
    const got = out.questions[0]
    assert.deepEqual([got.view, got.show, got.borders], [extra.view, { river: 'Dunaj' }, true])
    assert.deepEqual(validateSet(out).set, out)
    const seen = publicQuestion(got, 1)
    assert.deepEqual([seen.view, seen.show, seen.borders], [extra.view, { river: 'Dunaj' }, true])
  }
  const bare = validateSet(set(number())).set.questions[0]
  for (const key of ['view', 'show', 'borders']) {
    assert.equal(key in bare, false)
    assert.equal(key in publicQuestion(bare, 1), false)
  }
  const one = (more) => validateSet(set(number(more))).set.questions[0]
  assert.deepEqual(one({ view: { lat: 100, lon: 190, altitude: 99 } }).view, { lat: 90, lon: -170, altitude: 1.2 })
  assert.equal(one({ view: { lat: -100, lon: 0, altitude: -1 } }).view.altitude, 0.01)
  assert.equal(one({ view: null, borders: false }).view, undefined)
  assert.equal(one({ borders: false }).borders, undefined)
  for (const show of [null, 'Dunaj', {}, { river: 'Nikde' }, { river: '__proto__' }, { river: 5 }, { river: 'dunaj' }]) assert.equal(one({ show }).show, undefined, JSON.stringify(show))
  for (const view of ['x', [], {}, { lat: 1, lon: 2 }, { lat: NaN, lon: 0, altitude: 1 }, { lat: 0, lon: Infinity, altitude: 1 }, { lat: '1', lon: 0, altitude: 1 }])
    assert.deepEqual(fields(set(number({ view }))), ['view'], JSON.stringify(view))
  assert.deepEqual(fields(set(number({ borders: 'yes' }))), ['borders'])
})

test('a river is named only by its own word', () => {
  for (const [text, river] of [['Kam teče Dunaj?', 'Dunaj'], ['Města na Dunaji', 'Dunaj'], ['Ústí Rýna', 'Rýn'], ['Kde pramení Vltava?', 'Vltava'], ['Na Vltavě', 'Vltava'], ['Jak dlouhá je Chuang-che?', 'Chuang-che (Žlutá řeka)'], ['Kudy teče Modrý Nil?', 'Modrý Nil']])
    assert.ok(namesRiver(text, river), text)
  for (const [text, river] of [['Která řeka je zvýrazněná?', 'Dunaj'], ['Kam slunce zapadá?', 'Pád'], ['Dunajská nížina', 'Dunaj'], ['Do kterého moře ústí tato řeka?', 'Rýn'], ['Nilská delta', 'Nil']])
    assert.equal(namesRiver(text, river), false, text)
})

test('the river names are those the app has outlines of', async () => {
  const { readFileSync } = await import('node:fs')
  const { default: names } = await import('../src/quiz/river-names.js')
  assert.deepEqual(names, Object.keys(JSON.parse(readFileSync(new URL('../public/data/river-paths.json', import.meta.url), 'utf8'))))
})

const pin = (lat, lon) => globe({ target: { lat, lon } })
const centre = (...qs) => { const v = commonView(qs); return v && [v.lat, v.lon] }
const PRAHA = [50.08, 14.43]

test('the ready sets rest over their region', () => {
  const found = Object.fromEntries(samples.map((s) => [s.questions[0].id.replace(/\d+$/, ''), centre(...s.questions)]))
  assert.deepEqual([found.evr, found.afr, found.cz, found.rek, found.oly], [[53, 15], [2, 18], [49.8, 15.5], null, null])
})

test('the common view is the smallest region holding every place', () => {
  assert.deepEqual(centre(pin(...PRAHA), pin(49.2, 16.6)), [49.8, 15.5])
  assert.deepEqual(centre(pin(...PRAHA), pin(48.15, 17.11)), [48, 11])
  assert.deepEqual(centre(pin(...PRAHA), pin(40.42, -3.7), pin(41.9, 12.5)), [48, 11])
  assert.deepEqual(centre(pin(...PRAHA), pin(61, 59.3)), [53, 15])
  assert.deepEqual(centre(pin(41.01, 28.98), pin(...PRAHA)), [48, 11])
  assert.deepEqual(centre(pin(41.01, 28.98), pin(35.7, 139.7)), [35, 90])
  assert.deepEqual(centre(pin(30.04, 31.24), pin(-33.9, 18.4)), [2, 18])
  assert.deepEqual(centre(pin(28.5, 34), pin(35.7, 139.7)), [35, 90])
  assert.deepEqual(centre(pin(28.5, 34), pin(0, 20)), [2, 18])
  assert.deepEqual(centre(pin(40.7, -74), pin(19.4, -99.1)), [45, -100])
  assert.deepEqual(centre(pin(8.98, -79.5), pin(10.5, -66.9)), [-20, -60])
  assert.deepEqual(centre(pin(-33.9, 151.2), pin(-18, 178)), [-22, 145])
  assert.deepEqual(centre(pin(66, -172), pin(35.7, 139.7)), [35, 90])
  for (const far of [[pin(...PRAHA), pin(-33.9, 151.2)], [pin(21.3, -157.8), pin(-33.9, 151.2)], [pin(-90, 0), pin(-80, 100)], [pin(55.75, 37.6), pin(35.7, 139.7)]]) assert.equal(commonView(far), null)
})

test('places of options and items count, questions without one do not', () => {
  const placed = choice({ options: [{ text: 'a', lat: 50, lon: 14 }, { text: 'b' }] })
  const items = order({ items: [{ text: 'a', lat: 48, lon: 2 }, { text: 'b' }, { text: 'c' }], correct: [0, 1, 2] })
  assert.deepEqual(centre(placed, items, number()), [48, 11])
  assert.equal(commonView([placed, order({ items: [{ text: 'a', lat: -30, lon: 150 }], correct: [0] })]), null)
  assert.equal(commonView([pin(...PRAHA), number(), number()]), null)
  assert.equal(commonView([number(), number()]), null)
  for (const none of [[], undefined, null]) assert.equal(commonView(none), null)
  const a = commonView([pin(49, 13), pin(50, 14)])
  assert.deepEqual(a, commonView([pin(51, 18), pin(49, 17)]))
  a.fit[0][0] = 0
  assert.equal(commonView([pin(49, 13), pin(50, 14)]).fit[0][0], 12.09)
})

test('what a region asks to show lies inside it', () => {
  for (const { fit, parts } of REGIONS)
    for (const [lon, lat] of fit)
      assert.ok(parts.some(([w, s, e, n]) => lon >= w - 4 && lon <= e + 4 && lat >= s - 4 && lat <= n + 4), `${lon} ${lat}`)
})

const several = (rest) => ({ ...blank('several'), text: 'Které?', options: [{ text: 'a' }, { text: 'b' }, { text: 'c' }, { text: 'd' }], correct: [0, 2], ...rest })
const checked = (q) => validateSet({ v: 1, title: 't', questions: [q] })

test('a question with several right answers needs a right and a wrong option', () => {
  assert.deepEqual(checked(several({ correct: [2, 0] })).set.questions[0].correct, [0, 2])
  for (const correct of [[], [0, 1, 2, 3], [0, 0], [4], [-1], [0.5], ['0'], 0, null, undefined, Array(1000).fill(0)])
    assert.deepEqual(checked(several({ correct })).errors.map((e) => e.field), ['correct'], String(correct).slice(0, 20))
  for (const options of [[{ text: 'a' }, { text: 'b' }], Array.from({ length: 7 }, (_, i) => ({ text: `${i}` })), null])
    assert.deepEqual(checked(several({ options })).errors.map((e) => e.field), ['options'])
})

test('the line of a question is one of two and is not shown before the answer', () => {
  for (const line of ['equator', 'prime']) {
    const q = checked(several({ line })).set.questions[0]
    assert.equal(q.line, line)
    assert.ok(!('line' in publicQuestion(q, 1)))
  }
  assert.ok(!('line' in checked(several()).set.questions[0]))
  assert.deepEqual(checked(several({ line: 'tropic' })).errors.map((e) => e.field), ['line'])
})

test('an answer with several picks is one or more different options', () => {
  const q = several()
  assert.deepEqual(cleanAnswer(q, { chosen: [2, 0], option: 1 }), { chosen: [0, 2] })
  for (const chosen of [[], [0, 0], [4], [-1], ['1'], [1.5], [NaN], 1, null, Array(1000).fill(1)])
    assert.equal(cleanAnswer(q, { chosen }), null, String(chosen).slice(0, 20))
  assert.equal(cleanAnswer(q, { option: 0 }), null)
  assert.equal(cleanAnswer({ ...blank('choice'), options: q.options }, { chosen: [0] }), null)
})

test('a wrong pick takes away what a right one brings', () => {
  const q = several({ correct: [0, 1, 2] })
  const score = (chosen) => points(grade(q, { chosen }))
  assert.deepEqual([score([0, 1, 2]), score([0, 1]), score([0]), score([0, 1, 2, 3]), score([0, 3]), score([3])], [100, 67, 33, 67, 0, 0])
  assert.deepEqual(grade(q, { chosen: [0, 3] }), { score: 0, correct: false, right: 1, wrong: 1 })
  assert.equal(grade(q, { chosen: [2, 1, 0] }).correct, true)
  assert.equal(points(grade(several(), { chosen: [0, 1, 2, 3] })), 0)
})

test('what is shown before the answer does not depend on how many are right', () => {
  const shown = (correct) => JSON.stringify(publicQuestion(several({ id: 'a', correct }), 7))
  assert.equal(shown([1]), shown([0, 2, 3]))
})
