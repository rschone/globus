import test from 'node:test'
import assert from 'node:assert/strict'
import { TRUE_AU, bodyRadius, cardRows, layoutNames, orbitRadius, orbitalSpeed, place, scaleText, viewDistance } from '../src/space/system-logic.js'

const AUS = [0.387, 0.723, 1, 1.524, 5.203, 9.537, 19.19, 30.07]
const KM = { sun: 1_392_000, mercury: 4879, earth: 12742, jupiter: 139_820 }
const every = [false, true].flatMap((trueSizes) => [false, true].map((trueDistances) => ({ trueSizes, trueDistances })))

test('distances keep their order, and their proportion only when asked', () => {
  for (const real of [false, true]) {
    const drawn = AUS.map((au) => orbitRadius(au, real))
    assert.deepEqual(drawn, [...drawn].sort((a, b) => a - b))
  }
  assert.equal(orbitRadius(30, true) / orbitRadius(1, true), 30)
  assert.ok(orbitRadius(30, false) / orbitRadius(1, false) < 6)
})

test('a place keeps its direction from the Sun', () => {
  const p = { x: 3, y: 4, z: 0 }
  for (const real of [false, true]) {
    const [x, y, z] = place(p, real)
    assert.ok(Math.abs(Math.hypot(x, y, z) - orbitRadius(5, real)) < 1e-9)
    assert.ok(Math.abs(x / -z - 3 / 4) < 1e-9)
    assert.equal(y, 0)
  }
  assert.deepEqual(place({ x: 0, y: 0, z: 0 }, true), [0, 0, 0])
})

test('sizes are in true proportion when asked', () => {
  for (const s of every) {
    const ratio = bodyRadius('jupiter', KM.jupiter, s) / bodyRadius('earth', KM.earth, s)
    if (s.trueSizes) assert.ok(Math.abs(ratio - KM.jupiter / KM.earth) < 1e-9)
    else assert.ok(ratio > 1 && ratio < 4)
  }
})

test('in every scale the Sun does not swallow the orbit of Mercury', () => {
  for (const s of every) assert.ok(bodyRadius('sun', KM.sun, s) + bodyRadius('mercury', KM.mercury, s) < orbitRadius(0.307, s.trueDistances))
})

test('with both in true proportion they share one unit', () => {
  const s = { trueSizes: true, trueDistances: true }
  assert.ok(Math.abs(bodyRadius('earth', KM.earth, s) / orbitRadius(1, true) - KM.earth / 2 / 149_597_870.7) < 1e-12)
  assert.equal(orbitRadius(1, true), TRUE_AU)
})

test('each scale says in its own words what it shows, without long dashes', () => {
  const texts = every.map(scaleText)
  assert.equal(new Set(texts).size, 4)
  for (const t of texts) assert.ok(!t.includes('—'))
})

const body = (more) => ({ id: 'x', diameterKm: 4879, massEarths: 0.055, distance: { mkm: 57.9, au: 0.387, from: 'Slunce' }, year: { days: 88, of: 'Slunce' }, rotationHours: 1407.6, retrograde: false, solarDayHours: 4222.6, tiltDeg: 0.03, temperature: { c: 167, of: 'povrch' }, moons: { count: 0, year: 2026 }, ...more })
const rows = (more) => Object.fromEntries(cardRows(body(more)))

test('inner planets run faster', () => {
  assert.ok(orbitalSpeed(body()) > 45 && orbitalSpeed(body()) < 50)
  assert.ok(orbitalSpeed(body({ distance: { au: 30.07 }, year: { days: 60190, of: 'Slunce' } })) < 6)
  assert.equal(orbitalSpeed(body({ distance: null })), null)
  assert.equal(orbitalSpeed(body({ year: { days: 27.3, of: 'Země' } })), null)
})

test('a card has a row only for what is known', () => {
  assert.equal(rows()['Rok (oběh kolem Slunce)'], '88 dní')
  assert.equal(rows()['Měsíce'], 'žádný')
  assert.equal(rows({ year: { days: 60190, of: 'Slunce' } })['Rok (oběh kolem Slunce)'], '165 roku')
  assert.match(rows({ retrograde: true })['Otočí se kolem osy za'], /opačným směrem/)
  assert.equal(rows({ rotationHours: 9.9 })['Otočí se kolem osy za'], '9,9 hodiny')
  const sun = rows({ id: 'sun', distance: null, year: null, moons: null, solarDayHours: null })
  for (const label of ['Od Slunce', 'Rok (oběh kolem Slunce)', 'Měsíce', 'Od poledne do poledne', 'Rychlost na dráze']) assert.equal(sun[label], undefined)
  assert.equal(rows({ distance: { mkm: 0.384, au: 0.00257, from: 'Země' }, year: { days: 27.3, of: 'Země' } })['Od Země'], '384 tisíc km')
  assert.equal(rows({ id: 'earth' })['Hmotnost'], undefined)
})

test('a view of the inner planets comes closer than the whole', () => {
  for (const real of [false, true]) {
    assert.ok(viewDistance('inner', real) < viewDistance('all', real) / 2)
    assert.ok(viewDistance('inner', real) > 1.5)
  }
})

const screen = { w: 400, h: 400 }
const disc = (x, y, r, priority) => ({ x, y, r, w: 60, h: 18, priority })
const box = (item, at) => ({ ...at, w: item.w, h: item.h })
const apart = (a, b) => a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h
const clear = (rect, c) => Math.hypot(c.x - Math.max(rect.x, Math.min(c.x, rect.x + rect.w)), c.y - Math.max(rect.y, Math.min(c.y, rect.y + rect.h))) >= c.r

test('names cover neither one another nor a body', () => {
  const items = [disc(200, 200, 40, 9), disc(255, 200, 5, 8), disc(145, 200, 5, 7), disc(200, 148, 5, 6), disc(200, 252, 5, 5)]
  const spots = layoutNames(items, screen)
  const rects = items.map((it, i) => spots[i] && box(it, spots[i])).filter(Boolean)
  assert.equal(rects.length, 5)
  for (const [i, a] of rects.entries()) {
    for (const b of rects.slice(i + 1)) assert.ok(apart(a, b))
    for (const body of items) assert.ok(clear(a, body))
  }
})

test('without room the less important name goes, and what is off the screen has none', () => {
  const tight = { w: 70, h: 40 }
  const [low, high] = layoutNames([disc(35, 30, 2, 1), disc(35, 31, 2, 2)], tight)
  assert.ok(high && !low)
  assert.deepEqual(layoutNames([disc(-5, 10, 2, 1), disc(200, 500, 2, 1)], screen), [null, null])
  assert.equal(layoutNames([disc(370, 30, 2, 1)], screen, [{ x: 0, y: 0, w: 400, h: 400 }])[0], null)
})
