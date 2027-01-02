import test from 'node:test'
import assert from 'node:assert/strict'
import { BODIES, PART1, STORY } from '../src/space/bodies.js'
import { daylight } from '../src/space/astro.js'
import samples from '../src/quiz/samples.js'

const by = Object.fromEntries(BODIES.map((b) => [b.id, b]))
const planets = BODIES.filter((b) => b.kind === 'planeta')

test('the Sun, eight planets, the Moon and Pluto, each once', () => {
  assert.deepEqual(BODIES.map((b) => b.id).sort(), ['earth', 'jupiter', 'mars', 'mercury', 'moon', 'neptune', 'pluto', 'saturn', 'sun', 'uranus', 'venus'])
  assert.equal(planets.length, 8)
  assert.equal(by.pluto.kind, 'trpasličí planeta')
})

test('every body has all its fields, and only the Sun stands still', () => {
  for (const b of BODIES) {
    for (const key of ['diameterKm', 'massEarths', 'rotationHours', 'tiltDeg']) assert.ok(b[key] > 0, `${b.id} ${key}`)
    assert.equal(b.distance === null, b.id === 'sun', b.id)
    assert.equal(b.year === null, b.id === 'sun', b.id)
    assert.equal(b.moons === null, ['sun', 'moon'].includes(b.id), b.id)
    assert.ok(b.facts.length >= 2 && b.facts.length <= 3 && b.mistake, b.id)
    assert.match(b.color, /^#[0-9a-f]{6}$/)
    assert.equal(b.retrograde, b.tiltDeg > 90, b.id)
  }
})

test('planets go outwards with ever longer years, and the two units of distance agree', () => {
  for (let i = 1; i < planets.length; i++) {
    assert.ok(planets[i].distance.au > planets[i - 1].distance.au)
    assert.ok(planets[i].year.days > planets[i - 1].year.days)
  }
  for (const p of planets) assert.ok(Math.abs(p.distance.mkm / 149.6 / p.distance.au - 1) < 0.02, p.id)
  // Kepler's third law catches a mistyped year or distance.
  for (const p of planets) assert.ok(Math.abs((p.year.days / 365.25) ** 2 / p.distance.au ** 3 - 1) < 0.03, p.id)
})

test('the story runs from the past to the future', () => {
  const when = STORY.steps.map((s) => s.gyr)
  assert.deepEqual(when, [...when].sort((a, b) => a - b))
  assert.equal(new Set(STORY.steps.map((s) => s.id)).size, STORY.steps.length)
})

test('the day lengths of the set "Vesmír" agree with the computed ones', () => {
  const june = new Date(Date.UTC(2027, 5, 21, 12))
  const order = samples.find((s) => s.title === 'Vesmír').questions.find((q) => q.type === 'order')
  for (const item of order.items) assert.ok(Math.abs(daylight(june, item.lat, item.lon).hours - Number(item.note.match(/\d+/)[0])) < 1, item.text)
  const polar = samples.find((s) => s.title === 'Vesmír').questions.find((q) => q.type === 'several')
  polar.options.forEach((o, i) => assert.equal(daylight(june, o.lat, o.lon).always === 'day', polar.correct.includes(i), o.text))
})

test('no text has a long dash', () => {
  assert.doesNotMatch(JSON.stringify([BODIES, STORY, PART1, samples]), /—|–/)
})
