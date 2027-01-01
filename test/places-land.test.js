import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import land, { shapes } from '../src/places/land.js'
import { dropped, places } from '../src/places.js'
import { makeData } from '../src/data.js'

const file = (n) => fs.readFileSync(new URL(`../public/data/${n}`, import.meta.url))
const json = (n) => JSON.parse(file(`${n}.json`))
const elevation = new Int16Array(new Uint8Array(file('elevation.bin')).buffer)
const coarse = makeData({ countries: json('countries'), lakes: [], rivers: [], timezones: [], elevation })
const detail = makeData({ countries: json('detail/countries'), lakes: [], rivers: [], timezones: [], elevation })
const country = (lat, lon) => (detail.country(lat, lon) ?? coarse.country(lat, lon))?.name

const all = Object.entries(land).flatMap(([kind, list]) => list.map(([name, lat, lon, rank, extra = {}]) => ({ kind, name, lat, lon, rank, ...extra })))
const plain = (name) => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

test('kinds, ranks and coordinates are valid', () => {
  assert.deepEqual(Object.keys(land), ['range', 'plain', 'desert', 'plateau', 'basin', 'island', 'peninsula', 'cape', 'peak'])
  for (const p of all) {
    assert.ok(Number.isInteger(p.rank) && p.rank >= 1 && p.rank <= 6, p.name)
    for (const [lat, lon] of [[p.lat, p.lon], ...(p.spots ?? [])]) assert.ok(Math.abs(lat) <= 90 && Math.abs(lon) <= 180, p.name)
  }
})

test('no name twice, here or in places.js', () => {
  // places.js merges this file in, so compare with what it had before the merge.
  const seen = new Set(places.filter((p) => !p.added).map((p) => plain(p.name)))
  const twice = all.filter((p) => seen.has(plain(p.name)) || !seen.add(plain(p.name))).map((p) => p.name)
  assert.deepEqual(twice, [])
  assert.deepEqual(dropped.filter((d) => Object.keys(land).some((kind) => d.startsWith(`${kind}:`))), [])
})

test('peaks have a height', () => {
  for (const p of all.filter((p) => p.kind === 'peak')) assert.ok(p.height > 0, p.name)
})

test('samples sit in the expected country', () => {
  const samples = {
    'Francouzské středohoří': 'Francie', 'České středohoří': 'Česko', 'Doupovské hory': 'Česko', 'Chřiby': 'Česko', 'Chebská pánev': 'Česko',
    'Moravská brána': 'Česko', 'Blaník': 'Česko', 'Radhošť': 'Česko', 'Rysy': 'Slovensko', 'Meseta': 'Španělsko', 'Íránská vysočina': 'Írán',
    'Korsika': 'Francie', 'Sicílie': 'Itálie', 'Kréta': 'Řecko', 'Honšú': 'Japonsko', 'Krym': 'Ukrajina', 'Kamčatka': 'Rusko',
    'Florida': 'Spojené státy', 'Střelkový mys': 'Jihoafrická republika', 'Galdhøpiggen': 'Norsko', 'Mount Kenya': 'Keňa',
  }
  for (const [name, expected] of Object.entries(samples)) {
    const p = all.find((x) => x.name === name)
    assert.equal(country(p.lat, p.lon), expected, name)
  }
})

test('every point is on land', () => {
  // Too small for the country outlines.
  const missing = ['Krakatoa', 'Maskarény']
  assert.deepEqual(all.filter((p) => !country(p.lat, p.lon) && !missing.includes(p.name)).map((p) => p.name), [])
})

const raw = new URL('../raw/ne_10m_geography_regions_polys.geojson', import.meta.url)
test('Natural Earth names in shapes exist', { skip: !fs.existsSync(raw) }, () => {
  const known = new Set(JSON.parse(fs.readFileSync(raw)).features.map((f) => f.properties.NAME))
  for (const [kind, list] of Object.entries(shapes))
    for (const [name, ne] of Object.entries(list)) {
      assert.ok(land[kind].some((p) => p[0] === name), `${kind} ${name}`)
      for (const n of [ne].flat()) assert.ok(known.has(n), n)
    }
})
