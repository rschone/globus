import test from 'node:test'
import assert from 'node:assert/strict'
import { RANGE } from '../src/space/astro.js'
import { SPEEDS, createClock, dayValue, onDay } from '../src/space/clock.js'

const fake = (more) => {
  let next = null
  const clock = createClock({ now: () => Date.UTC(2027, 0, 2, 12), frame: (fn) => { next = fn; return 1 }, cancel: () => { next = null }, reduced: () => false, ...more })
  return { clock, run: (t) => next?.(t), running: () => next !== null }
}

test('playing moves by the chosen speed, and a long gap between frames does not jump', () => {
  const { clock, run } = fake()
  clock.setSpeed('day')
  clock.play()
  const start = +clock.date
  run(1000)
  run(1050)
  assert.equal(+clock.date - start, 0.05 * SPEEDS.day.ms)
  run(60_000)
  assert.equal(+clock.date - start, 0.15 * SPEEDS.day.ms)
})

test('the clock stays inside the years the sky is good for, and stops at their end', () => {
  const { clock, run } = fake()
  clock.set(new Date(Date.UTC(1500, 0, 1)))
  assert.equal(+clock.date, +RANGE.from)
  clock.set(new Date(Date.UTC(2050, 11, 30)))
  clock.setSpeed('year')
  clock.play()
  run(0)
  run(100)
  assert.equal(+clock.date, +RANGE.to)
  assert.equal(clock.playing, false)
})

test('no date and no speed that does not exist change nothing', () => {
  const { clock } = fake()
  const was = +clock.date
  let calls = 0
  clock.on(() => calls++)
  clock.set(new Date('x'))
  clock.setSpeed('toString-no')
  assert.equal(+clock.date, was)
  assert.equal(calls, 0)
})

test('with reduced motion play is one step and nothing runs', () => {
  const { clock, running } = fake({ reduced: () => true })
  const was = +clock.date
  clock.play()
  assert.equal(+clock.date - was, SPEEDS.hour.ms)
  assert.equal(clock.playing, false)
  assert.equal(running(), false)
})

test('another day keeps the time of day', () => {
  const at = new Date(2027, 0, 2, 14, 30)
  assert.equal(dayValue(onDay(at, '2028-02-29')), '2028-02-29')
  assert.equal(onDay(at, '2028-02-29').getHours(), 14)
  assert.equal(onDay(at, ''), null)
})
