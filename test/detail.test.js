import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { PerspectiveCamera, Vector3 } from 'three'
import { covers, cull, pickLevels, plan, tilesIn, visibleWindow, worlds } from '../src/detail.js'
import { toXYZ } from '../src/geo.js'

const look = (lat, lon, height) => {
  const camera = new PerspectiveCamera(38, 1.3, 0.005, 20)
  camera.position.copy(new Vector3(...toXYZ(lat, lon, 1 + height)))
  camera.lookAt(0, 0, 0)
  return camera
}

test('the window follows the view, over the 180th meridian and the poles too', () => {
  const czechia = visibleWindow(look(49.8, 15.5, 0.055))
  assert.ok(czechia.south < 48.8 && czechia.north > 50.8 && czechia.west < 13 && czechia.east > 18, JSON.stringify(czechia))
  assert.ok(czechia.east - czechia.west < 10)
  const fiji = visibleWindow(look(-17, 180, 0.1))
  assert.ok(fiji.west < 180 && fiji.east > 180 && fiji.east - fiji.west < 20, JSON.stringify(fiji))
  assert.deepEqual(worlds(fiji).map(([shift]) => shift), [0, 360])
  const pole = visibleWindow(look(89, 0, 0.1))
  assert.deepEqual([pole.north, pole.west, pole.east], [90, -180, 180])
})

test('a patch is planned only when it beats the base texture, within the canvas cap', () => {
  assert.equal(plan({ south: -80, north: 80, west: -180, east: 180 }, 500, 4096), null)
  const p = plan({ south: 48, north: 52, west: 12, east: 19 }, 800, 4096)
  assert.ok(p.W <= 4096 && p.H <= 4096 && p.ppdLat === 800 && p.ppdLon < 800 * Math.cos((48 * Math.PI) / 180) + 1)
  assert.ok(covers(p, p, { south: 48.5, north: 51.5, west: 13, east: 18 }))
  assert.ok(covers(p, p, { south: 48.5, north: 51.5, west: 373, east: 378 }))
  assert.ok(!covers(p, p, { south: 47, north: 51, west: 13, east: 18 }))
  assert.ok(!covers(p, { ...p, ppdLat: 2000 }, { south: 49, north: 50, west: 14, east: 15 }))
})

test('culling keeps what touches the box', () => {
  const square = (x, y) => [[[x, y], [x + 1, y], [x + 1, y + 1], [x, y]]]
  const shapes = { countries: [{ name: 'a', self: [], polys: [square(0, 0), square(50, 50)] }, { name: 'b', polys: [square(100, 0)] }], lakes: [], timezones: [], rivers: [{ rank: 1, lines: [[[0, 0], [1, 1]], [[60, 0], [61, 1]]] }] }
  const out = cull({ country: 'kept' }, shapes, [-2, -2, 2, 2], 3)
  assert.deepEqual([out.countries.map((c) => c.name), out.countries[0].polys.length, out.countries[0].self, out.rivers[0].lines.length, out.deeper, out.country], [['a'], 1, undefined, 1, 3, 'kept'])
})

test('tiles of every level exist and cover what they should', () => {
  const root = new URL('../public/tiles/', import.meta.url)
  const index = JSON.parse(fs.readFileSync(new URL('index.json', root)))
  for (const level of [...index.terrain, ...index.satellite])
    for (const key of level.tiles) assert.ok(fs.existsSync(new URL(`${level.dir}/${key}.jpg`, root)), `${level.dir}/${key}`)
  const prague = [14.4, 50, 14.5, 50.1]
  for (const level of index.terrain) assert.equal(tilesIn(level, prague).length, 1, level.dir)
  assert.equal(pickLevels(index.terrain, 40).length, 1)
  assert.equal(pickLevels(index.terrain, 600).length, index.terrain.length)
})
