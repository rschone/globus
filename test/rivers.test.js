import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fitView } from '../src/data.js'
import { toXYZ } from '../src/geo.js'
import { places } from '../src/places.js'

const courses = JSON.parse(fs.readFileSync(new URL('../public/data/river-paths.json', import.meta.url)))
const rivers = places.filter((p) => p.kind === 'river')
/** Natural Earth lacks most of their course. */
const NO_LINE = ['Řeka svatého Vavřince']

const km = (p, [lon, lat]) => Math.hypot((lon - p.lon) * Math.cos((p.lat * Math.PI) / 180), lat - p.lat) * 111

test('every searchable river has a line passing its listed point', () => {
  const wrong = []
  for (const p of rivers) {
    const lines = courses[p.name]
    if (!lines) { if (!NO_LINE.includes(p.name)) wrong.push(`${p.name}: no line`); continue }
    const near = Math.min(...lines.flat().map((q) => km(p, q)))
    if (near > 60) wrong.push(`${p.name}: ${near.toFixed(0)} km away`)
  }
  assert.deepEqual(wrong, [])
  assert.deepEqual(Object.keys(courses).filter((n) => !rivers.some((p) => p.name === n)), [])
})

test('every named river is drawn at the zoom of its name', () => {
  for (const file of ['rivers', 'detail/rivers']) {
    const lines = JSON.parse(fs.readFileSync(new URL(`../public/data/${file}.json`, import.meta.url)))
    // src/paint.js draws rank 5 on every map that names rivers; rank 6 joins close up, where rank 6 names show.
    const drawn = rivers.filter((p) => courses[p.name] && !lines.some((r) => r.rank <= (p.rank >= 6 ? 6 : 5) &&
      r.lines.some((l) => l.some((q) => km(p, q) <= 60))))
    assert.deepEqual(drawn.map((p) => p.name), [], file)
  }
})

const home = 3.5
const frame = { height: 700, cx: 450, cy: 350, boxes: [[40, 40, 600, 660]], home, fov: 38, minAltitude: 0.05 / (home - 1) }

/** Stage pixels of a point for the camera over `view`. */
function project([lon, lat], view) {
  const dist = 1 + view.altitude * (home - 1)
  const scale = frame.height / 2 / Math.tan((frame.fov * Math.PI) / 360)
  const dot = (a) => toXYZ(lat, lon).reduce((s, v, i) => s + v * a[i], 0)
  const depth = dist - dot(toXYZ(view.lat, view.lon))
  return [frame.cx + (dot(toXYZ(0, view.lon + 90)) / depth) * scale, frame.cy - (dot(toXYZ(view.lat + 90, view.lon)) / depth) * scale]
}

test('a river fits the free part of the stage', () => {
  const across = { 'through the date line': [[[170, 60], [180, 62], [-170, 64]]] }
  for (const [name, lines] of Object.entries({ ...courses, ...across })) {
    const view = fitView(lines.flat(), frame)
    assert.ok(view.fits, name)
    const [l, t, r, b] = frame.boxes[0]
    for (const p of lines.flat()) {
      const [x, y] = project(p, view)
      assert.ok(x >= l - 0.5 && x <= r + 0.5 && y >= t - 0.5 && y <= b + 0.5, `${name} at ${p}: ${x.toFixed(0)}, ${y.toFixed(0)}`)
    }
  }
})
