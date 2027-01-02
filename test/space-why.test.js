import test from 'node:test'
import assert from 'node:assert/strict'
import { COLOURS, ENDS, SNOW_LINE_AU, STARS, UNIVERSE_GYR, WHY, discKelvin, lifetimeGyr, spinUp } from '../src/space/why.js'
import { BODIES } from '../src/space/bodies.js'

const by = (id) => WHY.find((x) => x.id === id)

test('twelve questions, the three of the user first, each with a guess, one control and what is uncertain', () => {
  assert.equal(WHY.length, 12)
  assert.deepEqual(WHY.slice(0, 3).map((x) => x.id), ['stars', 'snowline', 'spin'])
  assert.equal(new Set(WHY.map((x) => x.id)).size, 12)
  for (const q of WHY) {
    assert.ok(q.guess.options.length >= 3 && q.guess.options[q.guess.correct], q.id)
    assert.equal(new Set(q.guess.options).size, q.guess.options.length, q.id)
    for (const key of ['question', 'answer', 'changes', 'uncertain', 'note']) assert.ok(q[key], `${q.id} ${key}`)
    assert.ok(q.answer.match(/[.!?](\s|$)/g).length <= 3, q.id)
    const { kind, min, max, start, options } = q.control
    if (kind === 'slider' || kind === 'drag') assert.ok(min < max && start >= min && start <= max, q.id)
    if (kind === 'toggle') assert.ok(options.length === 2 && options[start], q.id)
  }
  assert.doesNotMatch(JSON.stringify(WHY), /—|–/)
})

test('the right guess stands at every place about as often', () => {
  const places = [0, 1, 2].map((i) => WHY.filter((q) => q.guess.correct === i).length)
  assert.deepEqual(places, [4, 4, 4])
})

test('a heavier star is bigger, hotter and dies sooner', () => {
  for (let i = 1; i < STARS.length; i++) {
    assert.ok(STARS[i].mass > STARS[i - 1].mass && STARS[i].radius > STARS[i - 1].radius && STARS[i].kelvin > STARS[i - 1].kelvin)
    assert.ok(lifetimeGyr(STARS[i].mass) < lifetimeGyr(STARS[i - 1].mass))
  }
  assert.equal(lifetimeGyr(1), 10)
  assert.ok(lifetimeGyr(0.5) > UNIVERSE_GYR)
  assert.equal(lifetimeGyr(40), 0.003)
  assert.deepEqual([0.1, 1, 10, 30].map((m) => ENDS.find((e) => m <= e.upTo).id), ['dim', 'white', 'neutron', 'hole'])
  assert.equal(COLOURS.find((c) => 5780 < c.below).name, 'žlutobílá')
})

test('the snow line lies between the Earth and Jupiter', () => {
  assert.ok(SNOW_LINE_AU > 2.5 && SNOW_LINE_AU < 3.2)
  assert.ok(Math.abs(discKelvin(SNOW_LINE_AU) - 170) < 0.01)
})

test('the numbers of the other scenes hang together', () => {
  assert.equal(spinUp(0.5), 4)
  const f = by('falling')
  assert.ok(Math.abs(f.escape / f.circular - Math.SQRT2) < 0.01)
  assert.ok(Math.abs(f.fallDays - 365.25 / (4 * Math.SQRT2)) < 1)
  for (const p of by('venus').planets) assert.ok(Math.abs(p.sunlight - 1 / p.au ** 2) < 0.15, p.id)
  assert.deepEqual(Object.keys(by('weight').gravity).sort(), BODIES.filter((b) => b.id !== 'sun').map((b) => b.id).sort())
  assert.ok(Math.abs(by('light').secondsPerAu - 149_597_870.7 / 299_792.458) < 1)
})
