import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { makeData } from '../src/data.js'
import { grade, validateSet } from '../src/quiz/model.js'
import { HEMISPHERES, fromHemisphere } from '../src/quiz/make.js'
import { another, clash, composeSet } from '../src/quiz/compose.js'
import states from '../src/quiz/hemispheres.js'
import { hemispheres } from '../scripts/build-hemispheres.mjs'

const read = (f) => JSON.parse(fs.readFileSync(new URL(`../public/data/${f}.json`, import.meta.url)))
const countries = read('countries')
const data = makeData({ countries, lakes: read('lakes'), rivers: [], timezones: read('timezones'), elevation: [] })

test('the data file is what the script makes of the shapes', () => {
  assert.deepEqual(states, hemispheres(countries).states)
})

test('states that are no clear case are left out', () => {
  assert.equal(states.Francie.lat, undefined)
  assert.equal(states['Spojené státy'].lat ?? states['Spojené státy'].lon, undefined)
  for (const name of ['Rusko', 'Nový Zéland', 'Norsko', 'Nizozemsko', 'Dánsko', 'Ghana']) assert.equal(states[name].lon, undefined, name)
  for (const name of ['Peru', 'Venezuela', 'Tanzanie']) assert.equal(states[name].lat, undefined, name)
  for (const name of ['Izrael', 'Maroko', 'Kiribati', 'Fidži']) assert.equal(states[name], undefined, name)
  assert.deepEqual([states['Brazílie'].lat, states['Keňa'].lat, states['Indonésie'].lat, states.Francie.lon], ['x', 'x', 'x', 'x'])
})

const AXIS = { north: ['lat', 'n'], south: ['lat', 's'], east: ['lon', 'e'], west: ['lon', 'w'], equator: ['lat', 'x'] }

test('every made question is valid, right by the data and of some but not all options', () => {
  const counts = new Set()
  for (const side of HEMISPHERES) {
    const [axis, mark] = AXIS[side]
    for (const level of ['easy', 'hard']) {
      for (let seed = 1; seed <= 40; seed++) {
        const q = fromHemisphere(side, { level, seed, data })
        const { set, errors } = validateSet({ v: 1, title: 't', questions: [q] })
        assert.deepEqual(errors, [])
        assert.deepEqual(set.questions[0], q)
        assert.equal(q.options.length, level === 'easy' ? 4 : 5)
        assert.ok(q.correct.length >= 1 && q.correct.length <= 3)
        counts.add(q.correct.length)
        q.options.forEach((o, i) => {
          assert.equal(states[o.text][axis] === mark, q.correct.includes(i), `${q.text} ${o.text}`)
          if (level === 'easy') assert.equal(states[o.text].level, 'easy')
          const [right, wrong] = q.explain.split(' Špatně: ')
          assert.ok((q.correct.includes(i) ? right : wrong).includes(o.text), `${q.explain} ${o.text}`)
        })
        assert.equal(q.line, axis === 'lat' ? 'equator' : 'prime')
        assert.ok(grade(q, { chosen: q.correct }, {}).correct)
      }
    }
  }
  assert.deepEqual([...counts].sort(), [1, 2, 3])
})

test('the same seed gives the same question', () => {
  const strip = ({ id, ...q }) => q
  assert.deepEqual(strip(fromHemisphere('north', { seed: 5, data })), strip(fromHemisphere('north', { seed: 5, data })))
})

test('a made set has one such question in ten, only about the states of the world', () => {
  const ctx = { data, areas: read('areas'), paths: read('river-paths') }
  const of = (set) => set.questions.filter((q) => q.type === 'several').length
  for (const theme of ['states', 'mix']) {
    for (let seed = 1; seed <= 3; seed++) {
      const set = composeSet({ theme, region: 'world', level: 'easy', count: 10, seed }, ctx)
      assert.equal(of(set), 1, `${theme} ${seed}`)
      assert.equal(of(composeSet({ theme, region: 'world', level: 'easy', count: 8, seed }, ctx)), 0)
      assert.equal(of(composeSet({ theme, region: 'europe', level: 'easy', count: 10, seed }, ctx)), 0)
      const more = another({ theme, region: 'world', level: 'easy', seed, used: set.questions }, ctx)
      assert.notEqual(more.type, 'several')
      for (const q of set.questions) assert.ok(!clash(q, more))
    }
  }
})
