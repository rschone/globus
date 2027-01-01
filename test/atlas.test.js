import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { bbox, contains } from '../src/geo.js'
import { places } from '../src/places.js'
import { GREAT } from '../src/layers/quakes-data.js'
import { BIOMES } from '../src/layers/biomes.js'

const read = (f) => JSON.parse(fs.readFileSync(new URL(`../public/data/atlas/${f}`, import.meta.url)))

test('biomes: known places lie in the right landscape', () => {
  const areas = read('biomes.json').map((a) => ({ ...a, box: bbox(a.polys) }))
  const at = (lat, lon) => areas.filter((a) => contains(a, lat, lon)).map((a) => a.id)
  assert.deepEqual(areas.map((a) => a.id).sort(), Object.keys(BIOMES).sort())
  const cases = { rainforest: [[-3, -62], [0.5, 22], [1, 114]], desert: [[23, 10], [-24, 134], [43, 105]], savanna: [[-14, 24], [-14, -47]], temperate: [[49.8, 15.5], [37, -81]],
    taiga: [[62, 100], [60, -115]], tundra: [[72, 100], [66, -105]], steppe: [[51.5, 68], [45, -101]], mediterranean: [[37.5, -5], [36, -120.9]], monsoon: [[21, 79]], wetland: [[31, 47]], alpine: [[33, 90]], ice: [[75, -40], [-80, 60]] }
  for (const [id, list] of Object.entries(cases)) for (const p of list) assert.deepEqual(at(...p), [id], `${id} ${p}`)
})

test('climate of cities is plausible', () => {
  const c = read('cities.json')
  const known = new Set(places.filter((p) => p.kind === 'city').map((p) => p.name))
  for (const [name, [jan, jul, mm]] of Object.entries(c)) {
    assert.ok(known.has(name), name)
    assert.ok(jan === null || (jan > -50 && jan < 35 && jul > -20 && jul < 42), name)
    assert.ok(mm === null || (mm >= 0 && mm < 6000), name)
  }
  assert.ok(c.Praha[0] <= 0 && c.Praha[1] >= 16 && c.Praha[2] > 400 && c.Praha[2] < 700)
  assert.ok(c.Sydney[0] > c.Sydney[1], 'seasons are opposite in the south')
  assert.ok(c.Káhira[2] < 100 && c.Singapur[2] > 2000)
})

test('every named earthquake is in the data', () => {
  const { quakes, volcanoes } = read('quakes.json')
  for (const [name, year, lat, lon, mag] of GREAT)
    assert.ok(quakes.some((q) => q[4] === year && q[3] === mag && Math.hypot(q[0] - lon, q[1] - lat) < 0.5), `${name} ${year}`)
  for (const [lon, lat] of [...quakes, ...volcanoes]) assert.ok(Math.abs(lon) <= 180 && Math.abs(lat) <= 90)
  const big = (m) => quakes.filter((q) => q[3] >= m).length
  assert.ok(big(6.5) > 2000 && big(8) < 100)
})

test('tiles of the night picture exist', () => {
  const root = new URL('../public/tiles/', import.meta.url)
  const [level] = JSON.parse(fs.readFileSync(new URL('index.json', root))).night
  assert.equal(level.tiles.length, 50)
  for (const key of level.tiles) assert.ok(fs.existsSync(new URL(`${level.dir}/${key}.jpg`, root)), key)
})
