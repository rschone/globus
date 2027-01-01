import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { makeData } from '../src/data.js'
import { places } from '../src/places.js'
import { LEVELS, REGIONS, THEMES, another, available, composeSet, continentsOf, givesAway, poolNames, subjectsOf } from '../src/quiz/compose.js'
import { validateSet } from '../src/quiz/model.js'

const read = (f) => JSON.parse(fs.readFileSync(new URL(`../public/data/${f}.json`, import.meta.url)))
const data = makeData({ countries: read('countries'), lakes: read('lakes'), rivers: [], timezones: read('timezones'), elevation: [] })
const ctx = { data, areas: read('areas'), paths: read('river-paths') }
const choices = THEMES.flatMap((t) => REGIONS.flatMap((r) => LEVELS.map((l) => ({ theme: t.id, region: r.id, level: l.id }))))
const id = (c) => `${c.theme}/${c.region}/${c.level}`
const plain = (set) => set.questions.map(({ id: _, ...q }) => q)

const what = (q) => JSON.stringify([q.text, q.target, q.clues, q.items, q.options])

test('every name of the pools is a place of the app', () => {
  for (const { name, kinds } of poolNames()) {
    const found = kinds[0] === 'country' ? data.countries.some((c) => c.name === name) : places.some((p) => !p.dup && p.name === name && kinds.includes(p.kind))
    assert.ok(found, `${name} (${kinds})`)
  }
})

test('every choice makes a valid set of the promised size, without giveaways', () => {
  for (const c of choices) {
    const most = available(c, ctx)
    assert.ok(most === 0 || (most >= 3 && most <= 20), id(c))
    if (!most) {
      assert.equal(composeSet({ ...c, count: 10 }, ctx), null, id(c))
      continue
    }
    for (const seed of [1, 2, 3]) {
      // The largest size is slow to check, so only for the whole world and Czechia.
      if (seed === 3 && !['world', 'czech'].includes(c.region)) continue
      const count = seed === 3 ? 20 : seed === 2 ? 5 : 10
      const set = composeSet({ ...c, count, seed }, ctx)
      const where = `${id(c)} seed ${seed}`
      assert.equal(validateSet(set).errors.length, 0, where)
      const n = set.questions.length
      assert.ok(n >= Math.min(count, most) - 2 && n <= count, `${where}: ${n} of ${Math.min(count, most)}`)
      assert.ok(set.title.includes(': '), where)
      set.questions.forEach((q, i) => {
        for (const earlier of set.questions.slice(0, i)) assert.ok(!givesAway(earlier, q), `${where}: ${earlier.text} -> ${q.text}`)
      })
      assert.equal(new Set(set.questions.map(what)).size, n, where)
      if (n >= 6) for (const type of ['globe', 'choice', 'number']) assert.ok(set.questions.filter((q) => q.type === type).length <= Math.ceil(n / 2), `${where} ${type}`)
      for (const type of ['order', 'clues']) assert.ok(set.questions.filter((q) => q.type === type).length <= Math.floor(count / 5), `${where} ${type}`)
    }
  }
})

test('the same seed gives the same set, another seed a different one', () => {
  const c = { theme: 'mix', region: 'world', level: 'easy', count: 10 }
  assert.deepEqual(plain(composeSet({ ...c, seed: 5 }, ctx)), plain(composeSet({ ...c, seed: 5 }, ctx)))
  assert.notDeepEqual(plain(composeSet({ ...c, seed: 5 }, ctx)), plain(composeSet({ ...c, seed: 6 }, ctx)))
})

test('without areas and river paths a set is still made', () => {
  const set = composeSet({ theme: 'mix', region: 'europe', level: 'hard', count: 10 }, { data })
  assert.equal(set.questions.length, 10)
})

test('one more question repeats nothing', () => {
  for (const c of [{ theme: 'mix', region: 'world', level: 'easy' }, { theme: 'water', region: 'africa', level: 'hard' }]) {
    const set = composeSet({ ...c, count: 5, seed: 2 }, ctx)
    const used = [...set.questions]
    for (let i = 0; i < 3; i++) {
      const q = another({ ...c, seed: 9, used }, ctx)
      assert.ok(q, id(c))
      for (const e of used) assert.ok(!givesAway(e, q) && what(e) !== what(q), `${e.text} -> ${q.text}`)
      used.push(q)
    }
  }
})

test('available is quick once asked', () => {
  for (const c of choices) available(c, ctx)
  const start = performance.now()
  for (const c of choices) available(c, ctx)
  assert.ok((performance.now() - start) / choices.length < 5)
})

test('argued capitals are neither asked nor told, and wrong capitals come from one part of the world', () => {
  for (const seed of [1, 2, 3, 4, 5]) for (const level of ['easy', 'hard']) {
    const set = composeSet({ theme: 'states', region: 'world', level, count: 20, seed }, ctx)
    for (const q of set.questions) {
      if (!/^Jaké je hlavní město/.test(q.text)) continue
      for (const name of ['Jeruzalém', 'Pretorie', 'La Paz', 'Sucre']) assert.ok(!q.options.some((o) => o.text === name), q.text)
      const lons = q.options.map((o) => o.lon)
      assert.ok(Math.max(...lons) - Math.min(...lons) < 200, `${q.text} ${q.options.map((o) => o.text)}`)
    }
  }
})

const ASKED = [
  ['europe', /(v Evropě|břehy Evropy)\?$/], ['asia', /(v Asii|břehy Asie)\?$/], ['africa', /(v Africe|břehy Afriky)\?$/],
  ['north', /(v Severní Americe|břehy Severní Ameriky)\?$/], ['south', /(v Jižní Americe|břehy Jižní Ameriky)\?$/],
  ['oceania', /(v Austrálii a Oceánii|břehy Austrálie a Oceánie)\?$/],
]
const kindOf = (o) => data.countries.some((c) => c.name === o.text && c.lat === o.lat && c.lon === o.lon) ? 'country'
  : places.find((p) => !p.dup && p.name === o.text && p.lat === o.lat && p.lon === o.lon)?.kind

test('in "which of these lies there" only the right option does, by the list of continents and namesakes', () => {
  let seen = 0
  for (const c of choices.filter((x) => !['world', 'czech'].includes(x.region))) {
    if (!available(c, ctx)) continue
    for (let seed = 1; seed <= 3; seed++) {
      for (const q of composeSet({ ...c, count: 20, seed }, { data }).questions) {
        const region = ASKED.find(([, re]) => re.test(q.text))?.[0]
        if (!region || q.type !== 'choice') continue
        seen++
        q.options.forEach((o, i) => assert.equal(continentsOf(o.text, kindOf(o)).includes(region), i === q.correct, `${q.text} ${o.text}`))
      }
    }
  }
  assert.ok(seen > 60, String(seen))
})

test('seas with more shores, namesakes and islands far from their state', () => {
  assert.deepEqual(continentsOf('Adenský záliv', 'sea'), ['asia', 'africa'])
  assert.deepEqual(continentsOf('Karibské moře', 'sea'), ['north', 'south'])
  assert.ok(continentsOf('Sierra Nevada', 'range').includes('europe'))
  for (const name of ['Velikonoční ostrov', 'Kanárské ostrovy', 'Havajské ostrovy', 'Aleuty', 'Galapágy', 'Kypr']) assert.deepEqual(continentsOf(name, 'island'), [], name)
})

test('a number is never asked about a thing few have heard of', () => {
  for (const seed of [1, 2, 3, 4]) for (const theme of ['mix', 'mountains', 'water', 'lowlands']) for (const region of ['world', 'czech']) {
    const set = composeSet({ theme, region, level: 'hard', count: 20, seed }, ctx)
    for (const q of set?.questions ?? []) if (q.type === 'number') assert.doesNotMatch(q.text, /Tres Cruces|Llullaillaco|Odlezelské|Orinoko|Asalské/)
  }
})

test('one place is the subject of one question, and a wording comes once', () => {
  const picks = [['islands', 'world', 'hard'], ['mix', 'world', 'hard'], ['mountains', 'europe', 'hard']]
  for (const [theme, region, level] of picks) {
    for (let n = 1; n <= 30; n++) {
      const c = { theme, region, level }
      const set = composeSet({ ...c, count: 12, seed: n * 7919 }, ctx)
      const more = another({ ...c, seed: n * 104729, used: set.questions }, ctx)
      const all = more ? [...set.questions, more] : set.questions
      const subjects = all.flatMap((q) => [...new Set(subjectsOf(q))])
      assert.deepEqual(subjects.filter((s, i) => subjects.indexOf(s) !== i), [], `${theme} ${region} ${n}: ${all.map((q) => q.text + ' > ' + subjectsOf(q)).join(' ; ')}`)
      const wordings = all.filter((q) => !q.target).map((q) => q.text)
      assert.deepEqual(wordings.filter((s, i) => wordings.indexOf(s) !== i), [], `${theme} ${region} ${n}`)
      if (all.some((q) => q.text === 'Seřaď ostrovy od největšího po nejmenší.'))
        assert.ok(!all.some((q) => /(Který ostrov|z těchto ostrovů).*(největší|nepatří mezi)/.test(q.text) && q.type !== 'order'), `${theme} ${n}`)
    }
  }
})
