import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  aboutSame, amountText, dividingLine, optionState, revealView, severalText, borderPairs, coordError, crowdFit, forgetRun, liveLeft, pinText, podium, withoutMouth, tally, greatCircle, inPlaceText, loadRun, moveItem, outOf, placeLabels, plural, praise, pointsText,
  saveRun, secondsLeft, sentence,
} from '../src/quiz/play-logic.js'
import { fitView } from '../src/data.js'
import { REGIONS } from '../src/quiz/model.js'
import { STATE_VERSION } from '../src/quiz/session.js'
import { HEMISPHERES, fromHemisphere } from '../src/quiz/make.js'
import samples from '../src/quiz/samples.js'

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
  saveRun(storage, set, 'solo', { v: STATE_VERSION, phase: 'question', index: 0, set: { questions: [{ id: 'y', text: 'changed in storage' }] } })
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
  saveRun(storage, set, 'solo', { v: STATE_VERSION, phase: 'question', index: 0, set, clues: { x: 3 } })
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

test('a highlighted river stops short of its mouth, whatever way its lines run', () => {
  const heightAt = (lat) => lat * 100
  const line = [[0, 20], [0, 16], [0, 12], [0, 8], [0, 4], [0, 1], [0, 0]]
  for (const lines of [[line], [[...line].reverse()]]) {
    const out = withoutMouth(lines, heightAt).flat().map(([, lat]) => lat).sort((a, b) => a - b)
    assert.deepEqual(out, [4, 8, 12, 16, 20])
  }
  assert.deepEqual(withoutMouth([], heightAt), [])
  assert.deepEqual(withoutMouth(undefined, heightAt), [])
  assert.deepEqual(withoutMouth([[[0, 0]]], heightAt), [])
})

test('borders follow the sphere, drop needless points and leave out the cuts of the map', () => {
  const country = (ring) => [{ polys: [[ring]] }]
  assert.equal(borderPairs(country([[0, 0], [3, 0]])).length, 6)
  assert.equal(borderPairs(country([[0, 0], [0.01, 0], [0.5, 0]]), { fine: 0.1 }).length, 2)
  assert.equal(borderPairs(country([[180, 10], [180, 20]])).length, 0)
  assert.equal(borderPairs(country([[0, -90], [10, -90]])).length, 0)
  assert.equal(borderPairs(country([[179.5, 0], [-179.5, 0]])).length, 2)
})

test('a run saved with the old count of points is not taken up again', () => {
  const set = { title: 's', questions: [{ id: 'a' }] }
  const kept = new Map()
  const storage = () => ({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) })
  const state = { v: STATE_VERSION, phase: 'question', index: 0, set }
  saveRun(storage, set, 'solo', state)
  assert.ok(loadRun(storage, set, 'solo'))
  saveRun(storage, set, 'solo', { ...state, v: undefined })
  assert.equal(loadRun(storage, set, 'solo'), null)
})

test('the globe stays where it already shows the region, and moves when it does not', () => {
  const home = { lat: 50, lon: 15, altitude: 0.3 }
  assert.equal(aboutSame({ lat: 51, lon: 16, altitude: 0.31 }, home), true)
  assert.equal(aboutSame({ lat: 50, lon: 15, altitude: 0.1 }, home), false)
  assert.equal(aboutSame({ lat: 20, lon: 15, altitude: 0.3 }, home), false)
  assert.equal(aboutSame({ lat: 0, lon: -179.9, altitude: 1 }, { lat: 0, lon: 179.9, altitude: 1 }), true)
})

test('a narrow screen steps further back than a wide one to show the same region, and shows all of it', () => {
  const globe = { home: 3.6, fov: 38, minAltitude: 0.02 }
  for (const { fit } of REGIONS.slice(0, 4)) {
    const wide = fitView(fit, { ...globe, height: 800, cx: 465, cy: 400, boxes: [[48, 72, 800, 736]] })
    const narrow = fitView(fit, { ...globe, height: 470, cx: 195, cy: 235, boxes: [[8, 98, 382, 414]] })
    assert.ok(wide.fits && narrow.fits && narrow.altitude > wide.altitude)
  }
})

test('the smaller Europe rests closer than the whole of it', () => {
  const at = (region) => fitView(region.fit, { home: 3.6, fov: 38, minAltitude: 0.02, height: 470, cx: 195, cy: 235, boxes: [[8, 98, 382, 414]] }).altitude
  assert.ok(at(REGIONS[1]) < 0.8 * at(REGIONS[2]))
})


test('no point of a fitted view lies under what covers the globe', () => {
  const frame = { home: 3.6, fov: 38, minAltitude: 0.06, height: 390, cx: 195, cy: 195, boxes: [[8, 8, 382, 378]], centred: true }
  const free = fitView(REGIONS[3].fit, frame)
  const covered = fitView(REGIONS[3].fit, { ...frame, covers: [[150, 0, 390, 70]] })
  assert.ok(free.fits && covered.fits && covered.altitude > free.altitude)
})

test('each option of a question with several right ones is told apart after the answer', () => {
  assert.deepEqual([0, 1, 2, 3].map((i) => optionState(i, [0, 1], [1, 2])), ['missed', 'hit', 'wrong', null])
  assert.equal(optionState(0, [0]), 'missed')
  assert.equal(severalText([0, 1, 2], [0, 2]), 'Vybráno 2 ze 3 správných.')
  assert.equal(severalText([0, 1], [3, 4]), 'Vybráno 0 ze 2 správných. Špatně vybráno navíc: 2.')
})

test('the dividing line is the whole equator or both halves of the meridian circle, named near what is shown', () => {
  assert.equal(dividingLine('equator', { lat: 40, lon: 30 }).at.lon, 30)
  assert.equal(dividingLine('prime', { lat: 50, lon: 20 }).name, 'nultý poledník')
  assert.equal(dividingLine('prime', { lat: -10, lon: 160 }).at.lon, 180)
  assert.equal(dividingLine('prime').paths.length, 2)
  assert.equal(dividingLine(undefined), null)
  assert.equal(dividingLine('tropic'), null)
})

// A projector and a phone, as the app draws the whole globe on them.
const SCREENS = [[640, 800], [390, 388]].map(([width, height]) => {
  const half = Math.atan(Math.tan((38 * Math.PI) / 360) * Math.min(1, width / height))
  return { width, height, cx: width / 2, cy: height / 2, dist: 1.09 / Math.sin(half), fov: 38, covers: [[width - 160, 0, width, 180]] }
})
const countries = JSON.parse(readFileSync(new URL('../public/data/countries.json', import.meta.url)))
const asked = [
  ...samples.find((s) => s.title === 'Polokoule').questions.filter((q) => q.type === 'several'),
  ...HEMISPHERES.flatMap((side) => ['easy', 'hard'].flatMap((level) => [1, 2, 3, 4, 5, 6].map((seed) =>
    fromHemisphere(side, { level, seed, data: { countries } })))).filter(Boolean),
]

test('the globe turns to show the right places of every hemisphere question, or as many as one side holds', () => {
  for (const screen of SCREENS) {
    let [right, shown] = [0, 0]
    for (const q of asked) {
      const at = (keep) => q.options.filter((_, i) => keep(i)).map((o) => [o.lon, o.lat])
      const view = revealView([at((i) => q.correct.includes(i)), [], at((i) => !q.correct.includes(i))], q.line, screen)
      const count = view.seen[0].filter(Boolean).length
      assert.ok(count > 0, q.text)
      right += q.correct.length
      shown += count
    }
    assert.ok(shown / right > 0.85, `${shown} of ${right}`)
  }
})

test('the view leans to the right side of the dividing line and keeps it in sight', () => {
  const west = revealView([[[-102, 24], [-64, -34]], [[-3.5, 40]]], 'prime', SCREENS[0])
  assert.deepEqual(west.seen, [[true, true], [true]])
  assert.ok(west.lon < -25 && west.lon > -80, String(west.lon))
  const north = revealView([[[138, 36], [-102, 60]]], 'equator', SCREENS[0])
  assert.deepEqual(north.seen, [[true, true]])
  assert.ok(north.lat > 20 && north.lat <= 55 && Math.abs(north.lon) > 120, `${north.lat} ${north.lon}`)
})
