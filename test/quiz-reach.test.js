import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { areaOf } from '../src/areas.js'
import { places } from '../src/places.js'
import { hasShape, tolerance } from '../src/quiz/make.js'
import { grade } from '../src/quiz/model.js'
import { measurer, nearestOnLines } from '../src/quiz/reach.js'
import samples from '../src/quiz/samples.js'

const load = (name) => JSON.parse(fs.readFileSync(new URL(`../public/data/${name}.json`, import.meta.url), 'utf8'))
const data = { countries: load('countries'), lakes: load('lakes'), areas: load('areas') }
const measure = measurer(data, load('river-paths'))
const distance = (target, lat, lon) => measure(target, { lat, lon })?.km ?? null
const place = (kind, name) => {
  const p = places.find((x) => x.kind === kind && x.name === name && !x.dup)
  return { name, kind, lat: p.lat, lon: p.lon }
}
const ask = (target, more = tolerance(target)) => ({ type: 'globe', target, ...more })

test('make.js knows which places have a shape', () => {
  const wrong = places.filter((p) => !p.dup && p.kind !== 'river' && hasShape(p) !== Boolean(areaOf(p, data))).map((p) => `${p.kind}:${p.name}`)
  assert.deepEqual(wrong, [])
})

test('just outside an area is judged from its edge, far outside gets nothing', () => {
  const q = ask(place('desert', 'Sahara'))
  assert.equal(distance(q.target, q.target.lat, q.target.lon), 0)
  const edge = measure(q.target, { lat: 0, lon: 10 })
  // A step of about 45 km from the southern edge, away from the desert.
  const near = grade(q, { lat: edge.lat - 0.4, lon: edge.lon }, { distance })
  assert.ok(near.km > 5 && near.km <= 50 && near.correct && !near.inside, `${near.km}`)
  const far = grade(q, { lat: -25, lon: 25 }, { distance })
  assert.deepEqual([far.score, far.inside], [0, false])
  assert.ok(far.km > 2000)
})

test('a river is measured to its line', () => {
  const q = ask(place('river', 'Nil'))
  const khartoum = grade(q, { lat: 15.6, lon: 32.53 }, { distance })
  assert.ok(khartoum.correct && khartoum.km < 20, `${khartoum.km}`)
  assert.equal(grade(q, { lat: 15.6, lon: 20 }, { distance }).score, 0)
})

test('the 180th meridian changes nothing', () => {
  const along = nearestOnLines({ lat: 0, lon: -179.5 }, [[[179, 0], [180, 0]]])
  assert.ok(Math.abs(along.km - 55.6) < 1)
  assert.equal(nearestOnLines({ lat: 0, lon: 0 }, undefined), null)
  const fiji = { name: 'Fidži', kind: 'country', lat: -17.8, lon: 178 }
  const [west, east] = [distance(fiji, -17, 179.9), distance(fiji, -17, -179.9)]
  assert.ok(Math.abs(west - east) < 60 && east < 300, `${west} ${east}`)
  assert.ok(distance(fiji, -17, 0) > 10000)
})

test('without a distance, and for towns and bare points, the distance to the point counts', () => {
  const sahara = ask(place('desert', 'Sahara'), { full: 100, zero: 1500 })
  const tip = { lat: 30, lon: 13 }
  assert.deepEqual(grade(sahara, tip), grade(sahara, tip, { distance: () => null }))
  assert.ok(grade(sahara, tip).km > 700)
  for (const target of [place('city', 'Praha'), { lat: 30, lon: 30 }]) {
    const q = ask(target, { full: 20, zero: 200 })
    const answer = { lat: target.lat + 1, lon: target.lon }
    assert.deepEqual(grade(q, answer, { distance }), grade(q, answer))
  }
})

test('every place asked for in a ready set counts when tapped, and not from far off', () => {
  for (const q of samples.flatMap((s) => s.questions).filter((x) => x.type === 'globe')) {
    assert.ok(grade(q, q.target, { distance }).correct, q.text)
    assert.ok(grade(q, { lat: q.target.lat > 0 ? -50 : 50, lon: q.target.lon + 120 }, { distance }).score === 0, q.text)
  }
})
