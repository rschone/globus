import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { makeData } from '../src/data.js'
import lists from '../src/records/people.js'

const file = (n) => fs.readFileSync(new URL(`../public/data/${n}`, import.meta.url))
const json = (n) => JSON.parse(file(`${n}.json`))
const elevation = new Int16Array(new Uint8Array(file('elevation.bin')).buffer)
const data = makeData({ countries: json('countries'), lakes: json('lakes'), rivers: json('rivers'), timezones: json('timezones'), elevation })

const byId = Object.fromEntries(lists.map((l) => [l.id, l]))
const items = lists.flatMap((l) => l.items.map((i) => ({ ...i, list: l.id })))
const ascending = ['smallest-countries']
const isCountry = ['largest-countries', 'smallest-countries', 'populous-countries', 'most-neighbours']
// Too small or too close to the coast for the map's resolution.
const offMap = ['Vatikán', 'Monako', 'Nauru', 'Tuvalu', 'San Marino', 'Mys Nordkinn (nejsevernější)', 'Mys Tarifa (nejjižnější)', 'Mys Roca (nejzápadnější)', 'Stockholm',
  // Czech extreme points sit on the border itself.
  'Nejsevernější bod', 'Nejjižnější bod', 'Nejzápadnější bod', 'Nejvýchodnější bod']

test('lists follow the contract', () => {
  assert.equal(Object.keys(byId).length, lists.length)
  for (const l of lists) {
    assert.ok(['Státy a města', 'Podnebí a krajní body'].includes(l.group), l.id)
    for (const key of ['id', 'title', 'source']) assert.ok(l[key], `${l.id} ${key}`)
    for (const key of ['unit', 'note']) assert.equal(typeof l[key], 'string', `${l.id} ${key}`)
    assert.match(l.source, /^https:\/\//)
    assert.ok(l.keywords.every((k) => /^[a-z0-9 ]+$/.test(k)), l.id)
    assert.ok(l.items.length, l.id)
  }
  for (const i of items) {
    assert.ok(i.name && i.where && typeof i.note === 'string', `${i.list} ${i.name}`)
    assert.ok(Number.isFinite(i.value) || (i.value === null && byId[i.list].unit === '' && i.note), `${i.list} ${i.name}`)
    assert.ok(Math.abs(i.lat) <= 90 && Math.abs(i.lon) <= 180, `${i.list} ${i.name}`)
  }
})

test('ranked lists are in order', () => {
  for (const l of lists.filter((l) => l.ranked !== false)) {
    const values = l.items.map((i) => i.value)
    const dir = ascending.includes(l.id) ? 1 : -1
    assert.deepEqual(values, [...values].sort((a, b) => dir * (a - b)), l.id)
  }
})

test('points lie in the right country', () => {
  const wrong = []
  for (const i of items) {
    if (i.list === 'continents-population' || offMap.includes(i.name)) continue
    const expected = isCountry.includes(i.list) ? i.name : i.list === 'czech-extreme-points' ? 'Česko' : i.where
    const found = data.country(i.lat, i.lon)?.name
    if (found !== expected) wrong.push(`${i.list}: ${i.name} expected ${expected}, got ${found}`)
  }
  assert.deepEqual(wrong, [])
})
