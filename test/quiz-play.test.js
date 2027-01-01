import test from 'node:test'
import assert from 'node:assert/strict'
import {
  amountText, coordError, crowdFit, forgetRun, liveLeft, pinText, podium, tally, greatCircle, inPlaceText, loadRun, moveItem, outOf, placeLabels, plural, praise, pointsText,
  saveRun, secondsLeft, sentence,
} from '../src/quiz/play-logic.js'

test('the way between two places starts and ends at them and stays short across the date line', () => {
  const way = greatCircle({ lat: 0, lon: 170 }, { lat: 0, lon: -170 })
  assert.deepEqual([way[0], way.at(-1)], [[0, 170], [0, -170]])
  assert.ok(way.every(([, lon]) => Math.abs(lon) >= 170 - 1e-9))
})

test('opposite places and the same place still give finite points', () => {
  for (const b of [{ lat: -50, lon: -166 }, { lat: 50, lon: 14 }])
    assert.ok(greatCircle({ lat: 50, lon: 14 }, b).flat().every(Number.isFinite))
})

test('the error of a bare point is said in directions', () => {
  assert.deepEqual(coordError({ lat: 47, lon: 19.5 }, { lat: 50, lon: 14 }), { lat: 'o 3° víc na jih', lon: 'o 5,5° víc na východ' })
  assert.deepEqual(coordError({ lat: 10.2, lon: -179 }, { lat: 10, lon: 179 }), { lat: 'přesně', lon: 'o 2° víc na východ' })
})

test('Czech counts and the clock', () => {
  assert.deepEqual([1, 3, 5, 0].map((n) => plural(n, 'bod', 'body', 'bodů')), ['bod', 'body', 'bodů', 'bodů'])
  assert.equal(pointsText(1), '1 bod')
  assert.equal(secondsLeft(30, 1000, 11500), 20)
  assert.equal(secondsLeft(30, 1000, 99000), 0)
})

test('an unfinished run comes back only for the same set and mode, with the questions of the set', () => {
  const data = new Map()
  const storage = () => ({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) })
  const set = { title: 'a', questions: [{ id: 'x', text: 'first' }, { id: 'y', text: 'second' }] }
  saveRun(storage, set, 'solo', { phase: 'question', index: 0, set: { questions: [{ id: 'y', text: 'changed in storage' }] } })
  assert.equal(loadRun(storage, set, 'solo').state.set.questions[0].text, 'second')
  assert.equal(loadRun(storage, set, 'teams'), null)
  assert.equal(loadRun(storage, { ...set, title: 'b' }, 'solo'), null)
  forgetRun(storage)
  assert.equal(loadRun(storage, set, 'solo'), null)
})

test('blocked storage is not an error', () => {
  const storage = () => { throw new Error('blocked') }
  saveRun(storage, {}, 'solo', {})
  forgetRun(storage)
  assert.equal(loadRun(storage, {}, 'solo'), null)
})

test('praise never calls a poor answer close', () => {
  assert.deepEqual([1, 0.9, 0.3, 0].map((s) => praise(s).tone), ['good', 'near', 'near', 'miss'])
  assert.equal(praise(0.3).head, 'Něco už máš, ale kus ještě chybí.')
})

test('labels keep off each other, the controls and the edges', () => {
  const items = [{ x: 100, y: 100, w: 80, h: 20 }, { x: 110, y: 105, w: 80, h: 20 }, { x: 290, y: 100, w: 80, h: 20 }]
  const blocked = [[0, 0, 300, 60]]
  const boxes = placeLabels(items, blocked, 300, 300).map((p, i) => [p.left, p.top, p.left + items[i].w, p.top + items[i].h])
  const apart = (a, b) => a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1]
  for (const [i, a] of boxes.entries()) {
    assert.ok(a[0] >= 0 && a[2] <= 300 && a[1] >= 0 && a[3] <= 300)
    assert.ok([...blocked, ...boxes.slice(i + 1)].every((b) => apart(a, b)))
  }
})

test('an angle has no space, a temperature does, and no sentence ends with two stops', () => {
  assert.deepEqual([amountText(23, '°'), amountText(23, '°C'), amountText(5, 'km')], ['23°', '23 °C', '5 km'])
  assert.equal(sentence('Správně je: 30° s. š., 31° v. d.'), 'Správně je: 30° s. š., 31° v. d.')
  assert.equal(sentence('Správně je: 23°'), 'Správně je: 23°.')
})

test('moving an item keeps the others in order and stops at the ends', () => {
  assert.deepEqual(moveItem([0, 1, 2, 3], 3, 1), [0, 3, 1, 2])
  assert.deepEqual(moveItem([0, 1, 2], 0, -1), [0, 1, 2])
  assert.deepEqual(moveItem([0, 1, 2], 1, 9), [0, 2, 1])
})

test('items in place are counted in Czech', () => {
  assert.deepEqual([outOf(2, 4), outOf(3, 5)], ['2 ze 4', '3 z 5'])
  assert.equal(inPlaceText(2, 4, true), '2 ze 4 jsou na svém místě.')
  assert.equal(inPlaceText(0, 3, false), 'Žádná položka není na svém místě.')
  assert.equal(inPlaceText(6, 6, true), 'Všechno je na svém místě (6 ze 6).')
})

test('points with few items in place, and items in place with no points, say why', () => {
  assert.equal(inPlaceText(0, 4, true), 'Na svém místě není žádná, ale část pořadí sedí.')
  assert.equal(inPlaceText(1, 4, true), 'Na svém místě je jen 1 ze 4, ale část pořadí sedí.')
  assert.equal(inPlaceText(1, 4, false), 'Na svém místě je 1 ze 4, to je dobrý začátek. Na body to ještě nestačí.')
  assert.equal(inPlaceText(0, 4, true, true), 'Na místě žádná, část pořadí sedí.')
  assert.equal(inPlaceText(1, 4, false, true), '1 ze 4 na místě, na body to ještě nestačí.')
})

test('a saved run keeps how many clues were uncovered', () => {
  const data = new Map()
  const storage = () => ({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) })
  const set = { title: 'a', questions: [{ id: 'x' }] }
  saveRun(storage, set, 'solo', { phase: 'question', index: 0, set, clues: { x: 3 } })
  assert.deepEqual(loadRun(storage, set, 'solo').state.clues, { x: 3 })
})

test('a PIN is read in two halves', () => {
  assert.equal(pinText('483920'), '483 920')
  assert.equal(pinText(undefined), '')
})

test('the time of a live question is the server clock, never below zero, none without a limit', () => {
  assert.equal(liveLeft(10_000, 4000, 1000), 5000)
  assert.equal(liveLeft(10_000, 20_000), 0)
  assert.equal(liveLeft(null, 4000), null)
})

test('a class is counted by how each did, the silent too and the removed not', () => {
  const players = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }]
  const answer = (score) => ({ result: { score } })
  assert.deepEqual(tally(players, { a: answer(1), b: answer(0.4), c: answer(0), gone: answer(1) }), { right: 1, partly: 1, wrong: 1, none: 1 })
  assert.deepEqual(tally([], undefined), { right: 0, partly: 0, wrong: 0, none: 0 })
})

test('one far tap does not decide how a class is framed, one tap alone is shown', () => {
  const tips = [10, 9000, 20, 30].map((km) => ({ result: { km } }))
  assert.deepEqual(crowdFit(tips).map((t) => t.result.km), [10, 20, 30])
  assert.equal(crowdFit(tips.slice(0, 1)).length, 1)
  assert.deepEqual(crowdFit([]), [])
})

test('shared places stand on one step of the podium', () => {
  const rows = [{ name: 'a', place: 1, points: 9 }, { name: 'b', place: 1, points: 9 }, { name: 'c', place: 3, points: 5 }, { name: 'd', place: 4, points: 1 }]
  assert.deepEqual(podium(rows).map((s) => [s.place, s.rows.length]), [[1, 2], [3, 1]])
  assert.deepEqual(podium([]), [])
  assert.deepEqual(podium([{ name: 'a', place: 1, points: 0 }, { name: 'b', place: 1, points: 0 }]), [])
})
