import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { makeData, offsetAt } from '../src/data.js'
import { bbox, contains } from '../src/geo.js'
import { areaOf } from '../src/areas.js'
import { grade, publicQuestion, validateSet } from '../src/quiz/model.js'
import { names } from '../src/quiz/make.js'
import { places } from '../src/places.js'
import records from '../src/records/index.js'
import samples from '../src/quiz/samples.js'
import states from '../src/quiz/hemispheres.js'

const read = (f) => JSON.parse(fs.readFileSync(new URL(`../public/data/${f}.json`, import.meta.url)))
const data = makeData({ countries: read('countries'), lakes: read('lakes'), rivers: [], timezones: read('timezones'), elevation: [] })
const areas = read('areas')
const inside = (target, lat, lon) => {
  const area = areaOf(target, { ...data, areas })
  return Boolean(area) && contains({ polys: area.polys, box: bbox(area.polys) }, lat, lon)
}
const all = samples.flatMap((s) => s.questions)
const the = (title, part) => samples.find((s) => s.title === title).questions.find((q) => q.text.includes(part))

test('eight sets of 8 to 10 questions that pass the check unchanged', () => {
  assert.equal(samples.length, 8)
  for (const s of samples) {
    assert.ok(s.questions.length >= 8 && s.questions.length <= 10, s.title)
    const { set, errors } = validateSet(s)
    assert.deepEqual(errors, [], s.title)
    assert.deepEqual(set, s, s.title)
    for (const q of s.questions) assert.ok(!q.text.includes('—') && !q.explain.includes('—'), q.text)
  }
})

const rightAnswer = (q) => {
  if (q.type === 'order') return { order: q.correct }
  if (q.target) return q.target
  if (q.type === 'several') return { chosen: q.correct }
  return q.options ? { option: q.correct } : { value: q.value }
}
const wrongAnswer = (q) => {
  if (q.type === 'order') return { order: [...q.correct].reverse() }
  if (q.target) return { lat: -q.target.lat - 40, lon: q.target.lon > 0 ? q.target.lon - 150 : q.target.lon + 150 }
  if (q.type === 'several') return { chosen: q.options.flatMap((_, i) => (q.correct.includes(i) ? [] : [i])) }
  return q.options ? { option: (q.correct + 1) % q.options.length } : { value: q.value + q.zero + 1 }
}

test('the right answer grades as correct and a far one does not', () => {
  for (const q of all) {
    assert.ok(grade(q, rightAnswer(q), { inside }).correct, q.text)
    assert.equal(grade(q, wrongAnswer(q), { inside }).score, 0, q.text)
  }
})

test('ordered items do not arrive solved, and clues do not name the answer', () => {
  for (const q of all.filter((x) => x.type === 'order')) {
    assert.notDeepEqual(q.correct, q.items.map((_, i) => i), q.text)
    for (let seed = 0; seed < 20; seed++) assert.notDeepEqual(publicQuestion(q, seed).items.map((x) => x.i), q.correct, q.text)
  }
  for (const q of all.filter((x) => x.type === 'clues')) {
    const answer = q.target?.name ?? q.options[q.correct].text
    for (const clue of q.clues) assert.ok(!names(clue, answer), `${answer}: ${clue}`)
  }
})

// The state under the point of each target on land; null means open water.
const WHERE = {
  Egypt: 'Egypt', Madagaskar: 'Madagaskar', 'Kilimandžáro': 'Tanzanie', Atlas: 'Maroko', 'Sněžka': 'Česko', 'Praděd': 'Česko', 'Šumava': 'Česko', Brno: 'Česko',
  'Brazílie': 'Brazílie', Tokio: 'Japonsko', Bajkal: 'Rusko', 'Grónsko': 'Grónsko', 'Mys Dobré naděje': undefined, 'Guinejský záliv': null, 'Mariánský příkop': null,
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

test('the Czech questions found on the map start from one view of Czechia with state borders', () => {
  const cz = samples.find((s) => s.title === 'Česko').questions
  const located = cz.filter((q) => q.target || q.options || q.items)
  assert.equal(located.length, 9)
  for (const q of located) assert.deepEqual([q.view, q.borders], [located[0].view, true], q.text)
  assert.ok(inside({ name: 'Česko', kind: 'country', lat: 49.8, lon: 15.5 }, located[0].view.lat, located[0].view.lon))
})

test('the river asked about is shown, and the text names it', () => {
  const shown = all.filter((q) => q.show)
  assert.deepEqual(shown.map((q) => q.show.river), ['Dunaj', 'Rýn'])
  for (const q of shown) {
    assert.ok(q.text.includes(q.show.river), q.text)
    assert.ok(read('river-paths')[q.show.river], q.text)
  }
})

test('"Kdo jsem?" has ten riddles and no clue said twice', () => {
  const who = samples.find((s) => s.title.startsWith('Kdo jsem?')).questions
  assert.equal(who.length, 10)
  for (const q of who) assert.equal(new Set(q.clues).size, q.clues.length)
})

test('"Polokoule" has five "choose all" questions that agree with the data of hemispheres', () => {
  const asked = samples.find((s) => s.title === 'Polokoule').questions
  assert.equal(asked.length, 10)
  const several = asked.filter((q) => q.type === 'several')
  assert.equal(several.length, 5)
  const marks = { severní: ['lat', 'n'], jižní: ['lat', 's'], východní: ['lon', 'e'], západní: ['lon', 'w'] }
  for (const q of several) {
    assert.ok(q.line, q.text)
    const side = Object.keys(marks).find((word) => q.text.includes(word))
    if (!side) continue
    const [axis, mark] = marks[side]
    q.options.forEach((o, i) => {
      assert.ok(states[o.text]?.[axis], `${q.text} ${o.text}`)
      assert.equal(states[o.text][axis] === mark, q.correct.includes(i), `${q.text} ${o.text}`)
      const c = data.countries.find((x) => x.name === o.text)
      assert.deepEqual([o.lat, o.lon], [c.lat, c.lon], o.text)
    })
  }
})

test('no answer is given away by an earlier question of its set', () => {
  // "1 603" is the number 1603.
  const plain = (t) => t.replace(/(\d)\s(?=\d{3})/g, '$1').toLocaleLowerCase('cs')
  for (const set of samples) {
    let seen = ''
    for (const q of set.questions) {
      const where = `${set.title}: ${q.text} ${q.clues?.[0] ?? ''}`
      if (q.type === 'number') assert.doesNotMatch(seen, new RegExp(`(?<![\\d,])${String(q.value).replace('.', ',')}(?![\\d]|,\\d)`), where)
      // Reading a state's name tells nothing about where it lies.
      if (q.type === 'choice' || q.by === 'choice') assert.ok(!seen.includes(plain(q.options[q.correct].text)), where)
      if (q.type === 'clues' && q.target) assert.ok(!seen.includes(plain(q.target.name)), where)
      for (const item of q.items ?? []) if (item.note) assert.ok(!seen.includes(plain(item.note)), `${where} ${item.note}`)
      seen += ` ${plain([q.text, q.explain, ...(q.clues ?? []), ...(q.items ?? []).flatMap((i) => [i.text, i.note ?? ''])].join(' '))}`
    }
  }
})

test('the point where the equator meets the prime meridian is in the Atlantic', () => {
  assert.ok(inside({ name: 'Atlantský oceán', kind: 'ocean', lat: 28, lon: -43 }, 0, 0))
})

test('an option that is exactly the name of a place has its point', () => {
  const known = new Set([...places, ...data.countries, ...records.flatMap((l) => l.items)].map((p) => p.name))
  for (const q of all) for (const o of q.options ?? []) if (known.has(o.text)) assert.ok(Number.isFinite(o.lat) && Number.isFinite(o.lon), `${q.text}: ${o.text}`)
})
