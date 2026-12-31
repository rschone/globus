import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { makeData } from '../src/data.js'
import { bbox, contains } from '../src/geo.js'
import water from '../src/records/water.js'

const file = (n) => fs.readFileSync(new URL(`../public/data/${n}`, import.meta.url))
const json = (n) => JSON.parse(file(`${n}.json`))
const elevation = new Int16Array(new Uint8Array(file('elevation.bin')).buffer)
const data = makeData({ countries: json('countries'), lakes: json('lakes'), rivers: json('rivers'), timezones: json('timezones'), elevation })
const lakes = data.lakes.map((l) => ({ ...l, box: bbox(l.polys) }))
const items = (...ids) => ids.flatMap((id) => water.find((l) => l.id === id).items)
const bare = /^[a-z0-9 ]+$/

test('lists have the agreed shape', () => {
  assert.equal(new Set(water.map((l) => l.id)).size, water.length)
  for (const l of water) {
    assert.equal(l.group, 'Voda', l.id)
    assert.ok(l.title && l.unit && l.items.length, l.id)
    assert.ok(l.keywords.every((k) => bare.test(k)), `${l.id} keywords`)
    assert.equal(typeof l.note, 'string', l.id)
    assert.match(l.source, /^https:\/\//, l.id)
    assert.ok(!JSON.stringify(l).includes('—'), `${l.id} has an em dash`)
    for (const i of l.items) {
      assert.ok(i.name && i.where && typeof i.note === 'string', `${l.id} ${i.name}`)
      assert.ok(Number.isFinite(i.value) && i.value > 0, `${l.id} ${i.name} value`)
      assert.ok(Math.abs(i.lat) <= 90 && Math.abs(i.lon) <= 180, `${l.id} ${i.name} position`)
      if (l.ranked === false) assert.ok(i.continent, `${l.id} ${i.name} continent`)
    }
  }
})

test('ranked lists run from the largest value down', () => {
  for (const l of water.filter((l) => l.ranked !== false))
    assert.deepEqual(l.items.map((i) => i.value), l.items.map((i) => i.value).sort((a, b) => b - a), l.id)
})

test('oceans, seas and trenches are off land', () => {
  const wrong = items('oceans-area', 'oceans-depth', 'largest-seas', 'deepest-trenches').filter((i) => data.country(i.lat, i.lon))
  assert.deepEqual(wrong.map((i) => i.name), [])
})

test('trenches are deep', () => {
  const wrong = items('deepest-trenches').filter((i) => data.elevation(i.lat, i.lon) > -6000)
  assert.deepEqual(wrong.map((i) => `${i.name} ${data.elevation(i.lat, i.lon)}`), [])
})

test('large lakes are inside lake polygons', () => {
  const wrong = items('deepest-lakes', 'largest-lakes').filter((i) => i.name !== 'Kaspické moře' && !lakes.some((l) => contains(l, i.lat, i.lon)))
  assert.deepEqual(wrong.map((i) => i.name), [])
})

test('long rivers lie on a river line', () => {
  const near = (p) => Math.min(...data.rivers.flatMap((r) => r.lines).flat().map(([x, y]) => Math.hypot((x - p.lon) * Math.cos((p.lat * Math.PI) / 180), y - p.lat)))
  const wrong = items('longest-rivers', 'longest-rivers-continents', 'river-discharge', 'czech-rivers').filter((i) => i.name !== 'Onyx' && near(i) > 0.6)
  assert.deepEqual(wrong.map((i) => `${i.name} ${near(i).toFixed(2)}`), [])
})
