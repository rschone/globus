import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { bbox, contains } from '../src/geo.js'
import { FEATURES, MAIN, PARENT, VOLCANOES, motion } from '../src/layers/plates-data.js'

const text = fs.readFileSync(new URL('../public/data/plates.json', import.meta.url), 'utf8')
const data = JSON.parse(text)
const plates = data.plates.map((p) => ({ ...p, box: bbox(p.polys) }))
const at = (lat, lon) => plates.find((p) => contains(p, lat, lon))?.code
const points = data.bounds.flatMap((b) => b.line)
const toBoundary = (lat, lon) => Math.min(...points.map(([x, y]) => Math.hypot((((x - lon + 540) % 360) - 180) * Math.cos((lat * Math.PI) / 180), y - lat)))

test('known places lie on the right plate', () => {
  for (const [lat, lon, code] of [[50.08, 14.42, 'EU'], [21.31, -157.86, 'PA'], [34.05, -118.24, 'PA'], [37.87, -122.27, 'NA'], [28.61, 77.21, 'IN'], [-33.87, 151.21, 'AU']])
    assert.equal(at(lat, lon), code, `${lat},${lon}`)
  assert.ok(toBoundary(64.15, -21.94) < 2, 'Reykjavík')
  assert.ok(toBoundary(50.08, 14.42) > 5, 'Praha')
})

test('plates cover the globe', () => {
  const holes = []
  for (let lat = -89; lat <= 89; lat += 2) for (let lon = -179; lon <= 179; lon += 2) if (!at(lat, lon)) holes.push([lat, lon])
  assert.deepEqual(holes, [])
})

test('every plate has a name or a parent', () => {
  for (const { code } of plates) assert.ok(MAIN[code] || MAIN[PARENT[code]], code)
})

test('labels and arrows sit on their plate', () => {
  for (const [code, p] of Object.entries(MAIN))
    for (const [lat, lon] of [p.label, ...p.spots, ...p.arrows]) assert.equal(at(lat, lon), code, `${p.name} ${lat},${lon}`)
})

test('boundaries are short segments with a known kind', () => {
  for (const { kind, line, teeth } of data.bounds) {
    assert.ok(['apart', 'collide', 'slide'].includes(kind))
    assert.ok([undefined, 'L', 'R'].includes(teeth))
    line.slice(1).forEach(([x, y], i) => {
      const d = Math.hypot((x - line[i][0]) * Math.cos((y * Math.PI) / 180), y - line[i][1])
      assert.ok(d < 3, `${d} at ${x},${y}`)
    })
  }
  assert.ok(text.length < 1e6)
})

test('teeth point into the overriding plate', () => {
  const overriding = (lat, lon) => {
    let best
    for (const b of data.bounds) if (b.teeth) for (let i = 1; i < b.line.length; i++) {
      const d = Math.hypot(b.line[i][0] - lon, b.line[i][1] - lat)
      if (!best || d < best.d) best = { d, b, i }
    }
    const [x, y] = best.b.line[best.i]
    const [a, c] = best.b.line[best.i - 1]
    const k = Math.cos((y * Math.PI) / 180)
    const [dx, dy] = [(x - a) * k, y - c]
    const s = (best.b.teeth === 'L' ? 1 : -1) / Math.hypot(dx, dy)
    return at((y + c) / 2 + dx * s * 0.5, (x + a) / 2 - (dy * s * 0.5) / k)
  }
  assert.equal(overriding(-23, -71.5), 'SA')
  assert.equal(overriding(38, 144), 'OK')
  assert.equal(overriding(-20, -173), 'TO')
  assert.equal(overriding(-10, 110), 'SU')
})

test('plate motion matches what is measured', () => {
  const within = (code, lat, lon, speed, from, to) => {
    const m = motion(code, lat, lon)
    assert.ok(Math.abs(m.speed - speed) < 1, `${code} ${m.speed} cm`)
    assert.ok(m.bearing > from && m.bearing < to, `${code} ${m.bearing}°`)
  }
  within('PA', 20, -156, 7, 280, 310)
  within('EU', 50, 14, 2.3, 40, 80)
  within('NZ', -15, -90, 6.8, 60, 110)
  within('IN', 20, 78, 5.5, 20, 60)
  within('AU', -25, 134, 6.7, 0, 40)
  within('NA', 45, -100, 2, 220, 290)
})

test('volcanoes and features are sensible', () => {
  assert.ok(VOLCANOES.length >= 20 && VOLCANOES.length <= 27)
  for (const v of [...VOLCANOES, ...FEATURES]) assert.ok(Math.abs(v.lat) < 85 && Math.abs(v.lon) <= 180 && v.rank >= 1 && v.rank <= 4, v.name)
  for (const f of FEATURES) assert.ok(toBoundary(f.lat, f.lon) < 3, `${f.name} ${toBoundary(f.lat, f.lon)}`)
})
