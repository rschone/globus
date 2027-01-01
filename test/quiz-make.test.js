import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import records from '../src/records/index.js'
import { places } from '../src/places.js'
import { makeData } from '../src/data.js'
import { grade, validateSet } from '../src/quiz/model.js'
import { areaOf } from '../src/areas.js'
import { ASKS, asks, cluesFor, distance, fromPlace, fromPoint, fromRecord, names, orderFromRecord, orderPlaces, timeDifference } from '../src/quiz/make.js'

const valid = (q) => {
  const { errors } = validateSet({ v: 1, title: 't', questions: [q] })
  assert.deepEqual(errors, [], q.text)
  assert.ok(!`${q.text}${q.explain}`.match(/—|undefined|null|NaN|\[object/), `${q.text} | ${q.explain}`)
  assert.ok(![q.text, q.explain, ...(q.options ?? []).map((o) => o.text)].some((t) => t.includes('..')), `${q.text} | ${q.explain}`)
  const right = q.type === 'order' ? { order: q.correct } : q.target ? q.target : q.options ? { option: q.correct } : { value: q.value }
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

test('order questions: every list is answered or refused, values are apart and never stored solved', () => {
  const refused = []
  for (const list of records) {
    let any = false
    for (let seed = 1; seed <= 20; seed++) {
      const q = orderFromRecord(list, { seed })
      if (!q) continue
      any = true
      valid(q)
      assert.notDeepEqual(q.correct, q.items.map((_, i) => i), list.id)
      assert.ok(q.items.length >= 3 && q.items.length <= 4 && q.items.every((i) => i.note), list.id)
      const values = q.correct.map((i) => list.items.find((x) => q.items[i].text === x.name.replace(/ \(nej[^)]*\)$/, '')).value)
      const down = values.every((v, i) => !i || v < values[i - 1])
      assert.ok(down || values.every((v, i) => !i || v > values[i - 1]), `${list.id} ${values}`)
      assert.deepEqual(plain(orderFromRecord(list, { seed })), plain(q))
      if (list.ranked === false) assert.fail(`${list.id} is not ranked`)
    }
    if (!any) refused.push(list.id)
  }
  assert.deepEqual(refused.sort(), [
    'continent-summits', 'czech-extreme-points', 'driest-places', 'europe-extreme-points', 'highest-waterfalls', 'largest-cities', 'largest-peninsulas',
    'largest-seas', 'longest-rivers', 'longest-rivers-continents', 'northernmost-capitals', 'southernmost-capitals', 'temperature-records', 'wettest-places',
  ])
})

test('ordering places by position', () => {
  const cities = ['Praha', 'Ostrava', 'Plzeň'].map((n) => at(n))
  const q = orderPlaces(cities, 'lon')
  valid(q)
  assert.deepEqual(q.correct.map((i) => q.items[i].text), ['Plzeň', 'Praha', 'Ostrava'])
  assert.equal(orderPlaces([at('Tokio'), at('Honolulu'), at('Praha')], 'lon'), null)
  assert.equal(orderPlaces([at('Praha'), at('Plzeň'), at('Londýn')], 'lat'), null)
  assert.equal(orderPlaces(cities.slice(0, 2), 'lon'), null)
})

const areas = read('areas')
const app = { ...data, areas, paths: read('river-paths') }
const everyPlace = [...places.filter((p) => !p.dup), ...data.countries.map((c) => ({ name: c.name, lat: c.lat, lon: c.lon, kind: 'country' }))]

// Checked apart from make.js: the shape or course has points on both sides of the line.
const goesAcross = (place, line) => {
  const [axis, at] = {
    'rovník': [1, 0], 'nultý poledník': [0, 0], 'obratník Raka': [1, 23.44], 'obratník Kozoroha': [1, -23.44],
    'severní polární kruh': [1, 66.56], 'jižní polární kruh': [1, -66.56],
  }[line]
  const rings = place.kind === 'river' ? [app.paths[place.name].flat()] : areaOf(place, app).polys.map((p) => p[0])
  return rings.some((r) => r.some((p) => p[axis] < at) && r.some((p) => p[axis] > at))
}

test('a large shape is judged whole, not by its label point', () => {
  const draft = (n, kind) => cluesFor(everyPlace.find((p) => p.name === n && p.kind === kind), { data: app }).clues.join(' ')
  assert.match(draft('Nil', 'river'), /Protínám rovník/)
  assert.match(draft('Nil', 'river'), /Protínám obratník Raka|Protínám rovník/)
  assert.doesNotMatch(cluesFor(everyPlace.find((p) => p.name === 'Nil'), { data }).clues.join(' '), /Protínám/)
})

test('clues never name the answer and end with one that fits it alone', () => {
  const seen = new Set()
  let drafts = 0
  for (const place of everyPlace) {
    const q = cluesFor(place, { data: app, seed: 2 })
    if (!q) continue
    drafts++
    valid(q)
    for (const clue of q.clues) assert.ok(!names(clue, place.name), `${place.name}: ${clue}`)
    for (const clue of q.clues) {
      assert.doesNotMatch(clue, /polokoul|poledníku/, `${place.name}: ${clue}`)
      const line = /^(?:Protínám|Prochází mnou) (.+)\.$/.exec(clue)?.[1]
      if (line) assert.ok(goesAcross(place, line), `${place.name}: ${clue}`)
    }
    const last = q.clues.at(-1)
    assert.match(last, /hlavní město|hlavních měst|Jsem |jsem /, `${place.name}: ${last}`)
    assert.ok(!seen.has(last), last)
    seen.add(last)
  }
  assert.ok(drafts > 150, String(drafts))
  const france = cluesFor(everyPlace.find((p) => p.name === 'Francie'), { data: app })
  assert.doesNotMatch(france.clues.join(' '), /rovník|Brazílie/)
  assert.equal(cluesFor(at('Sumatra', 'island'), { data: app }), null)
  assert.equal(cluesFor(at('Praha'), {}), null)
})
