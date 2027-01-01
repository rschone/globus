import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { makeData, offsetAt } from '../src/data.js'
import { addHours, changes, notes, periods, placeTime, season, sunUp, toInstant, wall } from '../src/timediff.js'

const read = (n) => JSON.parse(fs.readFileSync(new URL(`../public/data/${n}.json`, import.meta.url)))
const data = makeData({ countries: read('countries'), lakes: [], rivers: [], timezones: read('timezones'), elevation: new Int16Array(2048 * 1024) })
const at = (lat, lon, when, rest) => placeTime(data, { lat, lon, ...rest }, new Date(when))
const parts = (t) => [t.byMeridian, t.standard, t.summer, t.offset]
const [WINTER, SUMMER] = ['2027-01-15T12:00Z', '2027-07-15T12:00Z']
const utc = (s) => new Date(`${s}Z`)

test('takes the offset of a place apart', () => {
  const cases = {
    'Praha v zimě': [[50.09, 14.42, WINTER], [1, 1, 0, 1]],
    'Praha v létě': [[50.09, 14.42, SUMMER], [1, 1, 1, 2]],
    'New York v létě': [[40.75, -73.95, SUMMER], [-5, -5, 1, -4]],
    'Sydney v lednu': [[-33.87, 151.1, WINTER], [10, 10, 1, 11]],
    'Dillí': [[28.6, 77.2, SUMMER], [5, 5.5, 0, 5.5]],
    'Káthmándú': [[27.7, 85.3, SUMMER], [6, 5.75, 0, 5.75]],
    'Madrid': [[40.4, -3.7, WINTER], [0, 1, 0, 1]],
    'Lord Howe': [[-31.55, 159.08, WINTER], [11, 10.5, 0.5, 11]],
    'Samoa': [[-13.83, -171.76, WINTER], [-11, 13, 0, 13]],
    'Phoenix': [[33.45, -112.07, SUMMER], [-7, -7, 0, -7]],
    'severní pól': [[90, 0, SUMMER], [null, 0, 0, 0]],
    'střed Atlantiku': [[30, -45, SUMMER], [-3, -3, 0, -3]],
  }
  for (const [name, [args, want]] of Object.entries(cases)) assert.deepEqual(parts(at(...args)), want, name)
})

test('every listed exception is reachable', () => {
  const spots = [[35, 90], [22, 78], [7.5, 80.7], [27.7, 85.3], [40.4, -3.7], [46.5, 2.5], [64.9, -18.5], [60, 60], [1.87, -157.4], [33.45, -112.07], [19.6, -155.5], [-23, 145], [-31.68, 128.2], [-31.55, 159.08], [48.7, -56], [45.0, 34.1], [-80, 60]]
  for (const [lat, lon] of spots) assert.ok(notes(at(lat, lon, WINTER, lat === 1.87 ? { kind: 'country', name: 'Kiribati' } : {})).length, `${lat}, ${lon}`)
  assert.ok(notes(at(-13.83, -171.76, WINTER, { kind: 'country', name: 'Samoa' })).length)
  assert.deepEqual(notes(at(50.09, 14.42, WINTER)), [])
})

test('Crimea keeps Moscow time all year, an hour ahead of Kyiv only in winter', () => {
  for (const [when, kyiv] of [[WINTER, [2, 2, 0, 2]], [SUMMER, [2, 2, 1, 3]]]) {
    const crimea = at(44.95, 34.1, when)
    assert.deepEqual(parts(crimea), [2, 3, 0, 3], when)
    assert.deepEqual(parts(at(50.45, 30.52, when)), kyiv, when)
    assert.equal(crimea.country, 'Ukrajina')
    assert.equal(notes(crimea).length, 1)
    assert.equal(offsetAt('Europe/Simferopol', new Date(when)), crimea.offset)
    assert.equal(offsetAt('Europe/Kyiv', new Date(when)), kyiv[3])
  }
})

test('finds clock changes to the minute', () => {
  assert.deepEqual(changes('Europe/Prague', 2027).map((c) => c.at.toISOString().slice(0, 16)), ['2027-03-28T01:00', '2027-10-31T01:00'])
  assert.deepEqual(changes('America/New_York', 2027).map((c) => c.at.toISOString().slice(0, 16)), ['2027-03-14T07:00', '2027-11-07T06:00'])
  assert.deepEqual(changes('Asia/Tokyo', 2027), [])
})

test('splits the year by the difference', () => {
  assert.deepEqual(periods('Europe/Prague', 'America/New_York', 2027).map((p) => p.diff), [-6, -5, -6, -5, -6])
  assert.deepEqual(periods('Europe/Prague', 'Asia/Tokyo', 2027).map((p) => p.diff), [8, 7, 8])
  assert.deepEqual(periods('Europe/Prague', 'Australia/Sydney', 2027).map((p) => p.diff), [10, 9, 8, 9, 10])
  assert.deepEqual(periods('Europe/Prague', 'Europe/London', 2027).map((p) => p.diff), [-1])
  // Both change on the same day, an hour apart.
  assert.deepEqual(periods('America/New_York', 'America/Chicago', 2027).map((p) => p.diff), [-1])
})

test('turns local time into a moment, with the skipped and the repeated hour', () => {
  const prague = (s) => { const r = toInstant('Europe/Prague', utc(s)); return [r.date.toISOString().slice(0, 16), r.odd] }
  assert.deepEqual(prague('2027-01-15T12:00'), ['2027-01-15T11:00', null])
  assert.deepEqual(prague('2027-07-15T12:00'), ['2027-07-15T10:00', null])
  assert.deepEqual(prague('2027-03-28T02:30'), ['2027-03-28T01:30', 'gap'])
  assert.equal(wall('Europe/Prague', new Date('2027-03-28T01:30Z')).getUTCHours(), 3)
  assert.deepEqual(prague('2027-10-31T02:30'), ['2027-10-31T00:30', 'twice'])
  assert.deepEqual(prague('2027-03-28T03:00'), ['2027-03-28T01:00', null])
})

test('crosses midnight both ways', () => {
  assert.deepEqual(addHours(120, -6), { total: -240, days: -1, minutes: 1200 })
  assert.deepEqual(addHours(20 * 60, 5.5), { total: 1530, days: 1, minutes: 90 })
  assert.deepEqual(addHours(23 * 60, 26), { total: 2940, days: 2, minutes: 60 })
  assert.deepEqual(addHours(600, 0), { total: 600, days: 0, minutes: 600 })
})

test('the steps give the same time as the clock of the place', () => {
  const spots = [[50.09, 14.42], [40.75, -73.95], [-33.87, 151.1], [27.7, 85.3], [-31.55, 159.08], [1.87, -157.4], [21.3, -157.8], [48.7, -56], [-72, 2.5], [90, 0]]
  for (const when of [WINTER, SUMMER, '2027-03-20T23:30Z', '2027-10-31T00:30Z'])
    for (const p of spots) for (const r of spots) {
      const [a, b] = [at(...p, when), at(...r, when)]
      assert.equal(a.standard + a.summer, offsetAt(a.tz, new Date(when)))
      const [wa, wb] = [a, b].map((t) => wall(t.tz, new Date(when)))
      const got = addHours(wa.getUTCHours() * 60 + wa.getUTCMinutes(), b.offset - a.offset)
      assert.equal(got.minutes, wb.getUTCHours() * 60 + wb.getUTCMinutes())
      assert.equal(got.days, Math.round((Date.UTC(wb.getUTCFullYear(), wb.getUTCMonth(), wb.getUTCDate()) - Date.UTC(wa.getUTCFullYear(), wa.getUTCMonth(), wa.getUTCDate())) / 864e5))
    }
})

test('knows day from night', () => {
  assert.equal(sunUp(50.09, 14.42, new Date('2027-01-15T11:00Z')), true)
  assert.equal(sunUp(50.09, 14.42, new Date('2027-01-15T16:30Z')), false)
  assert.equal(sunUp(80, 15, new Date('2027-06-21T23:00Z')), true)
  assert.equal(sunUp(80, 15, new Date('2027-12-21T11:00Z')), false)
})

test('seasons are opposite on the two hemispheres and missing in the tropics', () => {
  const on = (lat, d) => season(lat, utc(`2027-${d}T12:00`))
  assert.deepEqual(['01-15', '03-19', '03-20', '06-21', '09-23', '12-21'].map((d) => on(50, d)), ['zima', 'zima', 'jaro', 'léto', 'podzim', 'zima'])
  assert.deepEqual(['01-15', '04-15', '07-15', '10-15'].map((d) => on(-34, d)), ['léto', 'podzim', 'zima', 'jaro'])
  assert.equal(on(10, '07-15'), null)
})
