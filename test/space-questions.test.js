import test from 'node:test'
import assert from 'node:assert/strict'
import { ageAt, colourOf, endOf, grainAt, lifeText, logPlace, logValue, starAt, years } from '../src/space/questions-logic.js'
import { SNOW_LINE_AU, UNIVERSE_GYR, WHY, lifetimeGyr, spinUp } from '../src/space/why.js'

test('a star of the Sun now shines as the Sun', () => {
  const s = starAt(1, 4.6)
  assert.equal(s.phase, 'main')
  assert.equal(s.radius, 1)
  assert.equal(s.kelvin, 5780)
})

test('the heavier star dies first, and each ends by its mass', () => {
  assert.ok(lifetimeGyr(20) < lifetimeGyr(1) && lifetimeGyr(1) < lifetimeGyr(0.2))
  assert.deepEqual([0.1, 1, 12, 30].map((m) => starAt(m, UNIVERSE_GYR).end.id), ['dim', 'white', 'neutron', 'hole'])
  assert.equal(starAt(0.1, UNIVERSE_GYR).phase, 'main')
  assert.equal(starAt(1, UNIVERSE_GYR).phase, 'end')
})

test('a star passes through its stages in order; only a heavy one explodes', () => {
  const phases = (m) => [0.5, 1.05, 1.15, 1.3].map((k) => starAt(m, lifetimeGyr(m) * k).phase)
  assert.deepEqual(phases(1), ['main', 'giant', 'end', 'end'])
  assert.deepEqual(phases(15), ['main', 'giant', 'flash', 'end'])
})

test('masses outside the table take its edges', () => {
  assert.equal(starAt(0.01, 0).radius, starAt(0.1, 0).radius)
  assert.equal(starAt(99, 0).radius, starAt(40, 0).radius)
  assert.equal(endOf(8).id, 'white')
  assert.equal(colourOf(39000).name, 'modrobílá')
})

test('a length of life in words', () => {
  assert.equal(years(10), '10 miliard let')
  assert.equal(years(1), '1 miliarda let')
  assert.equal(years(2), '2 miliardy let')
  assert.equal(years(0.003), '3 miliony let')
  assert.equal(lifeText(0.1), 'déle, než je starý vesmír')
  assert.ok(Math.abs(ageAt(0) - 0.001) < 1e-12 && Math.abs(ageAt(1) - UNIVERSE_GYR) < 1e-9)
})

test('ice is solid only past the snow line', () => {
  assert.equal(grainAt(1).ice, false)
  assert.equal(grainAt(SNOW_LINE_AU * 1.01).ice, true)
  assert.equal(grainAt(30).ice, true)
})

test('the sliders come back to where they were put, and half the cloud turns four times faster', () => {
  assert.ok(Math.abs(logValue(logPlace(1, 0.1, 40), 0.1, 40) - 1) < 1e-9)
  assert.equal(spinUp(0.5), 4)
})

test('the first three questions have the control their scene reads', () => {
  for (const id of ['stars', 'snowline', 'spin']) {
    const q = WHY.find((x) => x.id === id)
    assert.ok(q.control.min < q.control.max && q.guess.options.length === 3 && q.guess.correct >= 0 && q.guess.correct < 3)
  }
})
