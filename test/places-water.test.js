import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import water, { linesNeeded, shapes } from '../src/places/water.js'
import { makeData } from '../src/data.js'
import { places } from '../src/places.js'

const json = (f) => JSON.parse(fs.readFileSync(new URL(`../${f}`, import.meta.url)))
const data = makeData({ countries: json('public/data/detail/countries.json'), lakes: [], rivers: [], timezones: [], elevation: new Int16Array(1) })
const entries = Object.entries(water).flatMap(([kind, list]) => list.map(([name, lat, lon, rank, extra = {}]) => ({ kind, name, lat, lon, rank, ...extra })))
const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
/** Different things that share a name with an entry of places.js. */
const HOMONYMS = ['river:Ural', 'river:Opava', 'river:Jihlava']

test('entries are well formed', () => {
  assert.deepEqual(Object.keys(water), ['river', 'lake', 'sea', 'strait', 'trench', 'seafloor', 'waterfall'])
  for (const p of entries) {
    assert.ok(Number.isInteger(p.rank) && p.rank >= 1 && p.rank <= 6, p.name)
    for (const [lat, lon] of [[p.lat, p.lon], ...(p.spots ?? [])]) assert.ok(Math.abs(lat) <= 90 && Math.abs(lon) <= 180, p.name)
  }
  for (const p of entries.filter((e) => e.kind === 'trench')) assert.ok(p.depth > 5000 && p.depth < 11100, p.name)
  for (const p of entries.filter((e) => e.kind === 'waterfall')) assert.ok(p.height > 0 && p.height < 1000, p.name)
})

test('no name twice, here or in places.js', () => {
  const taken = new Set(places.filter((p) => !p.added).map((p) => plain(p.name)))
  const seen = new Set()
  const wrong = []
  for (const p of entries) {
    const key = plain(p.name)
    if (seen.has(key) || (taken.has(key) && !HOMONYMS.includes(`${p.kind}:${p.name}`))) wrong.push(p.name)
    seen.add(key)
  }
  assert.deepEqual(wrong, [])
})

test('rivers sit on a drawn line', () => {
  const lines = [...json('public/data/rivers.json'), ...json('public/data/detail/rivers.json')].flatMap((r) => r.lines)
  const wanted = new Set(linesNeeded.map((l) => l.name))
  const off = (lat, lon) => {
    const k = Math.cos((lat * Math.PI) / 180)
    return !lines.some((l) => l.some(([x, y]) => Math.hypot((x - lon) * k, y - lat) <= 0.15))
  }
  const wrong = entries.filter((p) => p.kind === 'river' && !wanted.has(p.name) && [[p.lat, p.lon], ...(p.spots ?? [])].some(([a, b]) => off(a, b)))
  assert.deepEqual(wrong.map((p) => p.name), [])
})

test('seas, straits and the ocean floor are not on land', () => {
  // A canal is cut through land.
  const wet = entries.filter((p) => ['sea', 'strait', 'trench', 'seafloor'].includes(p.kind) && !p.name.endsWith('průplav'))
  assert.deepEqual(wet.filter((p) => data.country(p.lat, p.lon)).map((p) => p.name), [])
})

test('shapes name entries and Natural Earth areas', () => {
  const source = { sea: 'geography_marine_polys', strait: 'geography_marine_polys', lake: 'lakes' }
  for (const [kind, map] of Object.entries(shapes)) {
    const file = new URL(`../raw/ne_10m_${source[kind]}.geojson`, import.meta.url)
    const known = fs.existsSync(file) ? new Set(JSON.parse(fs.readFileSync(file)).features.map((f) => f.properties.name)) : null
    for (const [name, ne] of Object.entries(map)) {
      assert.ok(water[kind].some((e) => e[0] === name), name)
      for (const n of [ne].flat()) assert.ok(!known || known.has(n), `${name}: ${n}`)
    }
  }
})
