import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { makeData } from '../src/data.js'
import lists from '../src/records/land.js'

const file = (n) => fs.readFileSync(new URL(`../public/data/${n}`, import.meta.url))
const json = (n) => JSON.parse(file(`${n}.json`))
const elevation = new Int16Array(new Uint8Array(file('elevation.bin')).buffer)
const data = makeData({ countries: json('countries'), lakes: json('lakes'), rivers: json('rivers'), timezones: json('timezones'), elevation })

// The elevation grid is a 0.18 degree average, so summits read far below their height.
const minGround = {
  'highest-mountains': 3500,
  'continent-summits': 1500,
  'highest-mountains-czechia': 700,
  'highest-volcanoes': 4000,
}

test('lists have the agreed shape', () => {
  const text = (s) => typeof s === 'string' && !s.includes('—')
  for (const l of lists) {
    for (const k of ['id', 'group', 'title', 'unit', 'source']) assert.ok(text(l[k]) && l[k], `${l.id}.${k}`)
    assert.ok(text(l.note), l.id)
    assert.match(l.source, /^https:\/\//)
    assert.ok(Array.isArray(l.keywords) && l.keywords.every((k) => /^[a-z0-9 ]+$/.test(k)), `${l.id} keywords`)
    assert.ok(l.items.length >= 3, l.id)
    for (const i of l.items) {
      assert.ok(i.name && text(i.name) && i.where && text(i.where) && text(i.note), `${l.id} ${i.name}`)
      assert.ok(Number.isFinite(i.value), `${l.id} ${i.name}`)
      if ('approx' in i) assert.equal(typeof i.approx, 'boolean')
      if (l.ranked === false) assert.ok(i.continent, `${l.id} ${i.name}`)
    }
  }
})

test('ids are unique', () => {
  assert.equal(new Set(lists.map((l) => l.id)).size, lists.length)
})

test('ranked lists are sorted from rank 1', () => {
  for (const l of lists.filter((x) => x.ranked !== false)) {
    const dir = l.id === 'lowest-places' ? 1 : -1
    assert.deepEqual(l.items.map((i) => i.value), l.items.map((i) => i.value).sort((a, b) => dir * (a - b)), l.id)
  }
})

test('continent lists name all seven', () => {
  assert.equal(new Set(lists.find((l) => l.id === 'continent-summits').items.map((i) => i.continent)).size, 7)
  assert.equal(lists.find((l) => l.id === 'continents-by-area').items.length, 7)
})

test('points are valid and on land', () => {
  const wrong = []
  for (const l of lists) for (const i of l.items) {
    if (!(Math.abs(i.lat) <= 90 && Math.abs(i.lon) <= 180)) wrong.push(`${i.name} bad coordinates`)
    else if (!data.country(i.lat, i.lon)) wrong.push(`${i.name} off land`)
  }
  assert.deepEqual(wrong, [])
})

test('mountains stand on high ground', () => {
  const wrong = []
  for (const [id, min] of Object.entries(minGround))
    for (const i of lists.find((l) => l.id === id).items) {
      const h = data.elevation(i.lat, i.lon)
      if (h < min) wrong.push(`${i.name} at ${h} m`)
    }
  assert.deepEqual(wrong, [])
})
