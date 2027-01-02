import test from 'node:test'
import assert from 'node:assert/strict'
import records from '../src/records/index.js'
import { borrowedMap, sizeLabel } from '../src/records/view.js'

const pupil = (start = 'terrain') => {
  const state = { map: start, sets: [] }
  state.borrow = borrowedMap('political', () => state.map, (id) => { state.sets.push(id); state.map = id })
  /** The pupil's own pick in the map menu. */
  state.pick = (id) => { state.map = id; state.borrow.chosen() }
  return state
}

test('a list of states borrows the political map and gives the pupil map back', () => {
  const p = pupil('satellite')
  p.borrow.need(true)
  p.borrow.need(true)
  assert.equal(p.map, 'political')
  p.borrow.need(false)
  p.borrow.need(false)
  assert.deepEqual(p.sets, ['political', 'satellite'])
})

test('a pupil already on the political map is left alone', () => {
  const p = pupil('political')
  p.borrow.need(true)
  p.borrow.need(false)
  assert.deepEqual(p.sets, [])
})

test('a map picked meanwhile stays, also after coming back to the tab', () => {
  for (const pick of ['water', 'political']) {
    const p = pupil()
    p.borrow.need(true)
    p.pick(pick)
    p.borrow.need(false)
    p.borrow.need(true)
    p.borrow.need(false)
    assert.deepEqual([p.map, p.sets], [pick, ['political']])
  }
})

test('the next list of states borrows the map again', () => {
  const p = pupil()
  p.borrow.need(true)
  p.pick('water')
  p.borrow.need(false)
  p.borrow.fresh()
  p.borrow.need(true)
  assert.equal(p.map, 'political')
  p.borrow.need(false)
  assert.equal(p.map, 'water')
})

test('lists of states are marked', () => {
  assert.deepEqual(records.filter((l) => l.states).map((l) => l.id).sort(), ['largest-countries', 'most-neighbours', 'populous-countries', 'smallest-countries'])
})

test('a button says "all" only for a list that holds everything', () => {
  assert.deepEqual(records.filter((l) => l.complete).map((l) => l.id).sort(), ['continents-by-area', 'continents-population', 'oceans-area', 'oceans-depth'])
  const by = (id) => records.find((l) => l.id === id)
  const all = (id) => sizeLabel(by(id).items.length, by(id))
  assert.equal(all('largest-peninsulas'), 'První 3')
  assert.equal(all('river-discharge'), 'První 4')
  assert.equal(all('largest-countries'), 'Prvních pět')
  assert.equal(all('continents-population'), 'Všech 6')
  assert.equal(all('continents-by-area'), 'Všech 7')
  assert.equal(all('oceans-area'), 'Všech 5')
  assert.equal(sizeLabel(1, by('largest-peninsulas')), 'Jen první')
  assert.equal(sizeLabel(3, by('continents-by-area')), 'První 3')
})

test('a short ranked list says why it is short', () => {
  const why = records.find((l) => l.id === 'largest-peninsulas').why
  assert.match(why, /jen tři/)
  assert.ok(!why.includes('—'))
})
