import test from 'node:test'
import assert from 'node:assert/strict'
import { antipode, belt, destination, formatLat, formatLon, formatPoint, fromXYZ, parallelKm, parseCoords, toXYZ } from '../src/geo.js'

const near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`)

test('parses the notations pupils and maps use', () => {
  const cases = {
    '50.08, 14.42': [50.08, 14.42],
    '50,08 14,42': [50.08, 14.42],
    '50,08; 14,42': [50.08, 14.42],
    '50,14': [50, 14],
    '50 14': [50, 14],
    '-33.9 151.2': [-33.9, 151.2],
    '50° s. š., 14° v. d.': [50, 14],
    '50°s.š. 14°v.d.': [50, 14],
    '34° j. š., 58° z. d.': [-34, -58],
    '14° v. d., 50° s. š.': [50, 14],
    '50°05′ s. š., 14°25′ v. d.': [50.0833, 14.4167],
    '50°5\'30" N 14°25\'0" E': [50.0917, 14.4167],
    '33.87 S, 151.2 E': [-33.87, 151.2],
    '50 S, 14 V': [50, 14],
    '50 stupňů severní šířky 14 stupňů východní délky': [50, 14],
    '0 0': [0, 0],
    '−10, −20': [-10, -20],
  }
  for (const [text, [lat, lon]] of Object.entries(cases)) {
    const r = parseCoords(text)
    assert.ok(r && !r.error, `${text}: ${JSON.stringify(r)}`)
    near(r.lat, lat); near(r.lon, lon)
  }
})

test('rejects what is not a valid pair', () => {
  assert.equal(parseCoords('Praha'), null)
  assert.equal(parseCoords(''), null)
  for (const t of ['50', '95 10', '10 190', '50 s. š., 14 j. š.', '1 2 3']) assert.ok(parseCoords(t).error, t)
})

test('sphere conversions round-trip', () => {
  for (const [lat, lon] of [[50, 14], [-33, 151], [0, -179], [89, 45]]) {
    const p = fromXYZ(toXYZ(lat, lon, 2))
    near(p.lat, lat); near(p.lon, lon)
  }
})

test('destination follows compass bearings', () => {
  near(destination(0, 0, 0, 10)[0], 10)
  near(destination(0, 0, 90, 10)[1], 10)
  near(destination(0, 0, 180, 10)[0], -10)
  near(destination(0, 175, 90, 10)[1], -175)
})

test('facts', () => {
  near(parallelKm(60), 20037.5, 1)
  assert.deepEqual(antipode(50, 14), { lat: -50, lon: -166 })
  assert.deepEqual([0, 50, -70].map(belt), ['tropický', 'mírný', 'polární'])
  assert.equal(formatLat(50.0833), '50° 5′ s. š.')
  assert.equal(formatLat(-49.9999), '50° j. š.')
  assert.equal(formatLon(-58), '58° z. d.')
  assert.equal(formatLon(0), '0° (nultý poledník)')
  assert.equal(formatPoint({ lat: 90, lon: 12 }), '90° s. š.')
})
