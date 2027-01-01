import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { makeData, offsetAt } from '../src/data.js'
import { bbox, contains } from '../src/geo.js'
import { areaOf } from '../src/areas.js'
import { grade, validateSet } from '../src/quiz/model.js'
import samples from '../src/quiz/samples.js'

const read = (f) => JSON.parse(fs.readFileSync(new URL(`../public/data/${f}.json`, import.meta.url)))
const data = makeData({ countries: read('countries'), lakes: read('lakes'), rivers: [], timezones: read('timezones'), elevation: [] })
const areas = read('areas')
const inside = (target, lat, lon) => {
  const area = areaOf(target, { ...data, areas })
  return Boolean(area) && contains({ polys: area.polys, box: bbox(area.polys) }, lat, lon)
}
const all = samples.flatMap((s) => s.questions)
const the = (title, part) => samples.find((s) => s.title === title).questions.find((q) => q.text.includes(part))

test('six sets of 8 to 10 questions that pass the check unchanged', () => {
  assert.equal(samples.length, 6)
  for (const s of samples) {
    assert.ok(s.questions.length >= 8 && s.questions.length <= 10, s.title)
    const { set, errors } = validateSet(s)
    assert.deepEqual(errors, [], s.title)
    assert.deepEqual(set, s, s.title)
    for (const q of s.questions) assert.ok(!q.text.includes('—') && !q.explain.includes('—'), q.text)
  }
})

test('the right answer grades as correct and a far one does not', () => {
  for (const q of all) {
    const right = q.type === 'globe' ? q.target : q.type === 'choice' ? { option: q.correct } : { value: q.value }
    assert.ok(grade(q, right, { inside }).correct, q.text)
    const wrong = q.type === 'globe' ? { lat: -q.target.lat - 40, lon: q.target.lon > 0 ? q.target.lon - 150 : q.target.lon + 150 }
      : q.type === 'choice' ? { option: (q.correct + 1) % q.options.length } : { value: q.value + q.zero + 1 }
    assert.equal(grade(q, wrong, { inside }).score, 0, q.text)
  }
})

// The state under the point of each target on land; null means open water.
const WHERE = {
  Egypt: 'Egypt', Madagaskar: 'Madagaskar', 'Kilimandžáro': 'Tanzanie', Atlas: 'Maroko', 'Sněžka': 'Česko', 'Praděd': 'Česko', 'Šumava': 'Česko', Brno: 'Česko',
  Bajkal: 'Rusko', 'Grónsko': 'Grónsko', 'Mys Dobré naděje': undefined, 'Guinejský záliv': null, 'Mariánský příkop': null,
}
test('targets lie in the expected country', () => {
  for (const q of all.filter((x) => x.target?.name)) {
    const { name, lat, lon } = q.target
    if (WHERE[name] !== undefined) assert.equal(data.country(lat, lon)?.name ?? null, WHERE[name], name)
  }
  const cairo = the('Poledníky a rovnoběžky', '30° s. š.').target
  assert.equal(data.country(cairo.lat, cairo.lon).name, 'Egypt')
  const ship = the('Zeměpisná dílna pro 6. a 7. třídu', 'Loď').target
  assert.equal(data.country(ship.lat, ship.lon), undefined)
})

test('named targets that are areas have a shape to hit', () => {
  for (const q of all.filter((x) => x.target?.name && !['peak', 'city', 'cape', 'trench'].includes(x.target.kind)))
    assert.ok(areaOf(q.target, { ...data, areas }), q.target.name)
})

test('the clock question agrees with the time zones', () => {
  const jan = new Date(Date.UTC(2027, 0, 15, 12))
  assert.equal(12 + offsetAt('Asia/Tokyo', jan) - offsetAt('Europe/Prague', jan), the('Zeměpisná dílna pro 6. a 7. třídu', 'Tokiu').value)
})

test('no answer is given away by an earlier question of its set', () => {
  // "1 603" is the number 1603.
  const plain = (t) => t.replace(/(\d)\s(?=\d{3})/g, '$1').toLocaleLowerCase('cs')
  for (const set of samples) {
    let seen = ''
    for (const q of set.questions) {
      if (q.type === 'number') assert.doesNotMatch(seen, new RegExp(`(?<![\\d,])${String(q.value).replace('.', ',')}(?![\\d]|,\\d)`), `${set.title}: ${q.text}`)
      if (q.type === 'choice') assert.ok(!seen.includes(plain(q.options[q.correct].text)), `${set.title}: ${q.text}`)
      seen += ` ${plain(q.text)} ${plain(q.explain)}`
    }
  }
})

test('the point where the equator meets the prime meridian is in the Atlantic', () => {
  assert.ok(inside({ name: 'Atlantský oceán', kind: 'ocean', lat: 28, lon: -43 }, 0, 0))
})
