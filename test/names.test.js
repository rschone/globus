import test from 'node:test'
import assert from 'node:assert/strict'
import { CATEGORIES, DETAIL, HOP, LIMIT, budget, categoryOf, enabled, inZoom, moves, offered, readChoice, repeatKey, repeats } from '../src/filter.js'
import { KIND, dropped, merge, places, stateOf } from '../src/places.js'
import { makeData } from '../src/data.js'
import fs from 'node:fs'

test('only the same name of the same kind counts as a repeat', () => {
  const written = new Map([[repeatKey({ kind: 'city', name: 'Jihlava' }), [[100, 100]]]])
  assert.ok(repeats(written, { kind: 'city', name: 'Jihlava' }, 150, 100, 200))
  assert.ok(!repeats(written, { kind: 'river', name: 'Jihlava' }, 150, 100, 200))
  assert.ok(!repeats(written, { kind: 'city', name: 'Jihlava' }, 400, 100, 200))
})

test('the label of a line hops only when it left the view, or hides something while the globe rests', () => {
  const at = { onStage: true, hides: false, still: true, since: HOP }
  assert.ok(!moves(at))
  assert.ok(moves({ ...at, hides: true }))
  assert.ok(!moves({ ...at, hides: true, still: false }))
  assert.ok(moves({ ...at, onStage: false, still: false }))
  assert.ok(!moves({ ...at, onStage: false, since: HOP - 1 }))
})

test('merging keeps a name once per kind and leaves out what the list already has', () => {
  const base = { range: [['Alpy', 46.6, 10, 1]], city: [['Praha', 50, 14, 1]] }
  const files = [{ city: [['Praha', 50, 14, 1], ['Vídeň', 48.2, 16.4, 2, { pop: 2000000 }]], plateau: [['Alpy', 46, 10, 2]] }, { city: [['Vídeň', 48.2, 16.4, 3]], river: [['Praha', 1, 1, 3]] }]
  const { list, dropped } = merge(base, files, ['Praha'])
  assert.deepEqual(list.map((p) => `${p.kind}:${p.name}`), ['range:Alpy', 'city:Praha', 'city:Vídeň', 'river:Praha'])
  assert.deepEqual(dropped, ['city:Praha', 'plateau:Alpy', 'city:Vídeň'])
  assert.equal(list[1].capital, true)
  assert.equal(list[2].pop, 2000000)
  assert.equal(list[2].added, true)
})

test('a capital knows its state, also off the coarse coast or inside a neighbour', () => {
  const countries = JSON.parse(fs.readFileSync(new URL('../public/data/countries.json', import.meta.url)))
  const data = makeData({ countries, lakes: [], rivers: [], timezones: [], elevation: null })
  const capitals = places.filter((p) => p.capital)
  assert.deepEqual(capitals.filter((p) => !countries.some((c) => c.name === stateOf(p, data))).map((p) => p.name), [])
  for (const [city, state] of [['Praha', 'Česko'], ['Vatikán', 'Vatikán'], ['Lisabon', 'Portugalsko'], ['Nikósie', 'Kypr']]) {
    const p = capitals.find((x) => x.name === city)
    assert.equal(p && stateOf(p, data), state, city)
  }
})

test('notes of capitals from places.js are merged in', () => {
  const { list } = merge({ city: [['Praha', 50, 14, 1]] }, [], ['Praha'], { Praha: 'poznámka' })
  assert.equal(list[0].note, 'poznámka')
})

test('every place has a known kind, a valid point and rank, and no name comes twice', () => {
  const wrong = []
  const seen = new Set()
  for (const p of places) {
    const id = `${p.kind}:${p.name}`
    if (!KIND[p.kind]) wrong.push(`${id}: unknown kind`)
    if (!p.name?.trim() || !(Math.abs(p.lat) <= 90) || !(Math.abs(p.lon) <= 180)) wrong.push(`${id}: ${p.lat}, ${p.lon}`)
    if (!Number.isInteger(p.rank) || p.rank < 1 || p.rank > 6) wrong.push(`${id}: rank ${p.rank}`)
    for (const [lat, lon] of p.spots ?? []) if (!(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) wrong.push(`${id}: spot ${lat}, ${lon}`)
    if (!p.dup && seen.has(id)) wrong.push(`${id} twice`)
    seen.add(id)
  }
  assert.deepEqual(wrong, [])
  assert.ok(Array.isArray(dropped))
})

test('every kind of place has a category but the continents and points of interest', () => {
  assert.deepEqual([...new Set(places.map((p) => p.kind))].filter((k) => !categoryOf(k)).sort(), ['continent', 'point'])
  assert.equal(categoryOf('plate'), undefined)
})

test('a map offers the categories it has names for', () => {
  assert.deepEqual(offered([{ kind: 'river' }, { kind: 'city' }, { kind: 'plate' }]).map((c) => c.id), ['cities', 'rivers'])
})

test('a switch set by hand beats the default of the map', () => {
  assert.deepEqual([...enabled(['cities', 'relief'], {})], ['cities', 'relief'])
  assert.deepEqual([...enabled(['cities', 'relief'], { cities: false, seas: true })], ['relief', 'seas'])
})

test('the remembered choice survives broken storage', () => {
  for (const text of [null, '', 'x{', '7', '{"detail":"huge","user":{"cities":"yes"}}']) assert.deepEqual(readChoice(text), { detail: 'mid', user: {} })
  assert.deepEqual(readChoice('{"detail":"high","user":{"seas":false}}'), { detail: 'high', user: { seas: false } })
})

test('each step of detail shows names at its own zoom, and rank 1 always', () => {
  for (const detail of Object.keys(DETAIL)) for (const altitude of [1.25, 1, 0.01]) assert.ok(inZoom(1, altitude, detail))
  for (let rank = 2; rank <= 6; rank++) {
    const at = (detail) => LIMIT[rank] * DETAIL[detail].zoom
    assert.ok(at('low') < at('mid') && at('mid') < at('high'))
    for (const detail of Object.keys(DETAIL)) {
      assert.ok(inZoom(rank, at(detail) * 0.99, detail), `${detail} ${rank}`)
      assert.ok(!inZoom(rank, at(detail) * 1.01, detail), `${detail} ${rank}`)
    }
  }
  assert.ok(!inZoom(2, 1, 'low') && inZoom(2, 1, 'mid') && !inZoom(3, 1, 'mid') && !inZoom(4, 1, 'high'), 'the whole globe is not covered')
})

test('no limit sits on the height of the whole globe, where rounding would make names blink', () => {
  for (const { zoom } of Object.values(DETAIL)) for (const limit of LIMIT.slice(2)) assert.ok(Math.abs(limit * zoom - 1) > 0.02, `${limit} x ${zoom}`)
})

test('more detail and a larger stage hold more names, larger text fewer', () => {
  assert.ok(budget(1000, 800, 'low') < budget(1000, 800, 'mid') && budget(1000, 800, 'mid') < budget(1000, 800, 'high'))
  assert.ok(budget(390, 470) < budget(1000, 800))
  assert.ok(budget(1000, 800, 'mid', 1, 1) < budget(1000, 800, 'mid', 1, 0.5), 'fewer over the whole globe')
  assert.ok(budget(1000, 800, 'mid', 1.3) < budget(1000, 800, 'mid', 1))
  assert.equal(CATEGORIES.length, 6)
})
