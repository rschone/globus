import test from 'node:test'
import assert from 'node:assert/strict'
import records, { matchLists } from '../src/records/index.js'

const list = (id, title, ...keywords) => ({ id, title, keywords })
const fixtures = [
  list('continents', 'Nejvyšší hora každého světadílu', 'nejvyssi hora kontinentu'),
  list('mountains', 'Nejvyšší hory světa', 'nejvyssi hora'),
  list('deep', 'Nejhlubší jezera', 'nejhlubsi jezero'),
  list('lakes', 'Největší jezera', 'nejvetsi jezero'),
  list('rivers', 'Nejdelší řeky', 'nejdelsi reka'),
  list('islands', 'Největší ostrovy', 'nejvetsi ostrov'),
  list('people', 'Nejlidnatější státy', 'nejlidnatejsi stat', 'nejlidnatejsi zeme'),
  list('area', 'Největší státy', 'nejvetsi stat'),
  list('deserts', 'Největší pouště', 'nejvetsi poust'),
  list('volcanoes', 'Nejvyšší sopky', 'nejvyssi sopka'),
]
const find = (q) => matchLists(q, fixtures)
const ids = (q) => find(q).lists.map((l) => l.id)

test('finds the list whatever the diacritics and endings', () => {
  for (const [q, id, count] of [
    ['nejvyssi hora', 'mountains', 1], ['nejvyšší hory', 'mountains', null], ['nejhlubší jezero', 'deep', 1],
    ['5 nejdelších řek', 'rivers', 5], ['pět nejdelších řek', 'rivers', 5], ['nejdelších řek', 'rivers', null],
    ['nejvetsi ostrov', 'islands', 1], ['nejlidnatější stát', 'people', 1], ['nejlidnatější země', 'people', 1],
    ['největší poušť', 'deserts', 1], ['Kde je nejvyšší sopka na světě?', 'volcanoes', 1], ['tři největší ostrovy', 'islands', 3],
    ['nejvyšší hora Afriky', 'mountains', 1],
  ]) {
    assert.equal(ids(q)[0], id, q)
    assert.equal(find(q).count, count, q)
  }
})

test('a shared superlative is not a match', () => {
  assert.deepEqual(ids('nejvetsi ostrov'), ['islands'])
  assert.deepEqual(ids('největší dům'), [])
  assert.deepEqual(ids('nejmenší jezero'), [])
})

test('nothing for empty, unknown or place-like text', () => {
  for (const q of ['', '   ', 'na světě', 'Praha', 'Nil', '50 s. š., 14 v. d.', '<b>']) assert.deepEqual(ids(q), [], q)
})

test('the real lists are well formed and each is found by its title and keywords', () => {
  assert.equal(new Set(records.map((l) => l.id)).size, records.length)
  for (const l of records) {
    assert.ok(l.items.length, l.id)
    for (const i of l.items) assert.ok(Math.abs(i.lat) <= 90 && Math.abs(i.lon) <= 180 && (i.value !== null || i.note), `${l.id}: ${i.name}`)
    for (const q of [l.title, ...l.keywords]) assert.ok(matchLists(q, records).lists.includes(l), `${l.id}: ${q}`)
  }
})

test('typical olympiad questions find something in the real lists', () => {
  for (const q of ['nejvyssi hora', 'nejvyšší hory', 'nejhlubší jezero', '5 nejdelších řek', 'nejvetsi ostrov', 'nejlidnatější stát', 'největší poušť']) {
    const [first] = matchLists(q, records).lists
    assert.ok(first, q)
    console.log(`${q} -> ${first.title}`)
  }
})
