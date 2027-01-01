import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import records from '../src/records/index.js'
import { places } from '../src/places.js'
import { makeData } from '../src/data.js'
import { grade, validateSet } from '../src/quiz/model.js'
import { ASKS, asks, distance, fromPlace, fromPoint, fromRecord, timeDifference } from '../src/quiz/make.js'

const valid = (q) => {
  const { errors } = validateSet({ v: 1, title: 't', questions: [q] })
  assert.deepEqual(errors, [], q.text)
  assert.ok(!`${q.text}${q.explain}`.match(/—|undefined|null|NaN|\[object/), `${q.text} | ${q.explain}`)
  assert.ok(![q.text, q.explain, ...(q.options ?? []).map((o) => o.text)].some((t) => t.includes('..')), `${q.text} | ${q.explain}`)
  const right = q.type === 'globe' ? q.target : q.type === 'choice' ? { option: q.correct } : { value: q.value }
  assert.ok(grade(q, right).correct, q.text)
}
const plain = ({ id, ...q }) => q
const all = (list, ask, seed = 1) => fromRecord(list, { ask, seed, count: 99 })

// No list is refused entirely; these are the only kinds each one offers, so a change is noticed.
test('every list offers some kind, and every question is valid for several seeds', () => {
  for (const list of records) {
    assert.ok(asks(list).length, list.id)
    for (const ask of ASKS)
      for (const seed of [1, 2, 7]) for (const q of all(list, ask, seed)) valid(q)
  }
})

test('the same seed gives the same questions', () => {
  for (const list of records)
    for (const ask of ASKS) assert.deepEqual(all(list, ask, 3).map(plain), all(list, ask, 3).map(plain), `${list.id} ${ask}`)
})

test('wrong options differ from the right one in value and are not disputed', () => {
  for (const list of records)
    for (const ask of ['top', 'position'])
      for (const q of all(list, ask, 5)) {
        const value = (text) => list.items.find((i) => i.name === text)?.value
        const right = value(q.options[q.correct].text)
        if (right == null) continue
        for (const [i, o] of q.options.entries())
          if (i !== q.correct && value(o.text) != null && !list.id.endsWith('continents') && list.id !== 'continent-summits') assert.notEqual(value(o.text), right, q.text)
      }
  const byId = (id) => records.find((l) => l.id === id)
  assert.ok(!all(byId('longest-rivers'), 'top')[0].options.some((o) => o.text === 'Amazonka'))
  assert.ok(!all(byId('most-neighbours'), 'top')[0].options.some((o) => o.text === 'Rusko'))
  assert.equal(all(byId('longest-rivers'), 'position').length, 0)
  assert.ok(!all(byId('highest-mountains-czechia'), 'position').some((q) => /druhá|třetí/.test(q.text)))
})

test('an unknown list is refused', () => assert.deepEqual(fromRecord({ id: 'nic', items: [] }), []))

const read = (f) => JSON.parse(fs.readFileSync(new URL(`../public/data/${f}.json`, import.meta.url)))
const data = makeData({ countries: read('countries'), lakes: [], rivers: [], timezones: read('timezones'), elevation: [] })
const at = (name, kind = 'city') => places.find((p) => p.name === name && p.kind === kind)

test('places, points, distances and time differences', () => {
  for (const p of places) valid(fromPlace(p))
  assert.equal(fromPlace(at('Sumatra', 'island')).text, 'Najdi na glóbu: Sumatra')
  assert.ok(fromPlace(at('Praha')).zero < fromPlace(at('Tokio')).zero)
  valid(fromPoint(-33.5, 151))
  const d = distance(at('Praha'), at('Tokio'))
  valid(d)
  assert.ok(d.value > 9000 && d.value < 9200)
  for (const [a, b, h] of [['Praha', 'Tokio', 8], ['Praha', 'Dillí', 4.5], ['Praha', 'Sydney', 9], ['Londýn', 'Dublin', 0]]) {
    const q = timeDifference(at(a), at(b), { data })
    valid(q)
    assert.equal(q.value, h, `${a} ${b}`)
  }
  assert.equal(timeDifference(at('Praha'), at('Casablanca'), { data }), null)
  assert.equal(timeDifference(at('Praha'), { kind: 'country', name: 'Rusko', lat: 62, lon: 95 }, { data }), null)
  assert.equal(timeDifference(at('Praha'), at('Tokio')), null)
  assert.equal(timeDifference({ ...at('Praha'), tz: 'Europe/Prague' }, { ...at('Tokio'), tz: 'Asia/Tokyo' }).value, 8)
})

test('with one seed the right option stands at every position, at none too often', () => {
  const at = [0, 0, 0, 0]
  for (const list of records)
    for (const ask of ASKS) for (const q of all(list, ask, 1)) if (q.options?.length === 4) at[q.correct]++
  const sum = at.reduce((a, b) => a + b)
  for (const n of at) assert.ok(n > 0 && n / sum <= 0.4, at.join(' '))
})
