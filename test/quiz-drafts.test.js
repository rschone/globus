import test from 'node:test'
import assert from 'node:assert/strict'
import { addQuestion, dropQuestion, store, titleOf } from '../src/quiz/drafts.js'

const q = { id: 'x', type: 'choice', text: 'Která?', map: null, names: false, explain: '', seconds: null, options: [{ text: 'A' }, { text: 'B' }], correct: 0 }

const storage = (initial = {}) => {
  const data = new Map(Object.entries(initial))
  globalThis.localStorage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)) }
  store.broken = false
  store.memory = []
  return data
}

test.afterEach(() => { delete globalThis.localStorage })

test('a new set gets the question under a fresh id, and undo removes the set', () => {
  storage()
  const { draft, question } = addQuestion(null, q, 'Moje')
  assert.notEqual(question.id, 'x')
  assert.equal(store.get(draft.id).set.title, 'Moje')
  dropQuestion(draft.id, question.id)
  assert.equal(store.read().length, 0)
})

test('undo keeps a set that was there before', () => {
  storage()
  store.save({ id: 'd', set: { v: 1, title: '', questions: [] } })
  const { question } = addQuestion('d', q)
  dropQuestion('d', question.id)
  assert.deepEqual(store.get('d').set.questions, [])
  assert.equal(titleOf(store.get('d').set), 'Sada bez názvu')
})

test('refuses a full set, a deleted one and a broken question', () => {
  storage()
  store.save({ id: 'd', set: { v: 1, title: 'a', questions: Array.from({ length: 40 }, (_, i) => ({ ...q, id: `q${i}` })) } })
  assert.deepEqual(addQuestion('d', q), { error: 'full' })
  assert.deepEqual(addQuestion('no', q), { error: 'gone' })
  assert.deepEqual(addQuestion(null, { ...q, correct: 9 }), { error: 'bad' })
  assert.equal(store.read().length, 1)
})

test('blocked storage keeps the set for this visit', () => {
  storage()
  globalThis.localStorage.setItem = () => { throw new Error('blocked') }
  const { draft } = addQuestion(null, q)
  assert.equal(store.broken, true)
  assert.equal(store.get(draft.id).set.title, 'Nová sada')
})

test('an unreadable store is put aside', () => {
  const data = storage({ 'globus-sets': '{oops' })
  addQuestion(null, q)
  assert.equal(data.get('globus-sets-damaged'), '{oops')
})

test('a bare point is stored as "Najdi souřadnice", a named place is not', () => {
  storage()
  const at = (target) => addQuestion(null, { ...q, type: 'globe', target, full: 1, zero: 2 }).question.ui
  assert.equal(at({ lat: 50, lon: 14 }), 'coords')
  assert.equal(at({ name: 'Praha', kind: 'city', lat: 50, lon: 14 }), undefined)
})

test('a question added to a set keeps view, show and borders', () => {
  const more = { view: { lat: 49.8, lon: 15.5, altitude: 0.08 }, show: { river: 'Rýn' }, borders: true }
  const { question } = addQuestion(null, { type: 'number', text: 'Kolik?', value: 1, full: 0, zero: 1, ...more }, 'x')
  assert.deepEqual([question.view, question.show, question.borders], [more.view, more.show, true])
})
