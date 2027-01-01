import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { areaOf, outline, triangulate } from '../src/areas.js'
import { bbox, contains, normLon } from '../src/geo.js'
import { places } from '../src/places.js'
import { shapes as landShapes } from '../src/places/land.js'
import { shapes as waterShapes } from '../src/places/water.js'

const load = (name) => JSON.parse(fs.readFileSync(new URL(`../public/data/${name}.json`, import.meta.url), 'utf8'))
const data = { countries: load('countries'), lakes: load('lakes'), areas: load('areas') }
const KINDS = ['continent', 'ocean', 'sea', 'lake', 'range', 'plain', 'desert']

// Places for which the sources have no shape of their own; docs/agentic/features/areas.md says why.
const WITHOUT = [
  'sea:Beringův průliv',
  ...['Krkonoše', 'Tatry', 'Jeseníky', 'Beskydy', 'Orlické hory', 'Českomoravská vrchovina', 'Jizerské hory', 'Český les', 'Bílé Karpaty', 'Brdy'].map((n) => `range:${n}`),
  ...['Východoevropská rovina', 'Severoněmecká nížina', 'Pádská nížina', 'Polabí', 'Hornomoravský úval', 'Dolnomoravský úval', 'Třeboňská pánev'].map((n) => `plain:${n}`),
]
const areas = places.filter((p) => KINDS.includes(p.kind) && !p.added)
const find = (kind, name) => areaOf(places.find((p) => p.kind === kind && p.name === name), data)
const inside = (area, lat, lon) => area.polys.some((p) => contains({ polys: [p], box: bbox([p]) }, lat, lon))

/** Degrees from the point to the area, 0 inside. */
function distance(area, lat, lon) {
  if (inside(area, lat, lon)) return 0
  const wide = Math.cos((lat * Math.PI) / 180)
  return Math.min(...outline(area.polys, 0.2).map(([[x, y]]) => Math.hypot(normLon(x - lon) * wide, y - lat)))
}

test('every area place has a shape or is a known exception, and its point lies in or by it', () => {
  const wrong = []
  for (const p of areas) {
    const area = areaOf(p, data)
    const excepted = WITHOUT.includes(`${p.kind}:${p.name}`)
    if (!area !== excepted) wrong.push(`${p.kind}:${p.name} ${area ? 'has a shape but is excepted' : 'has no shape'}`)
    else if (area && distance(area, p.lat, p.lon) > 1.5) wrong.push(`${p.kind}:${p.name} is ${distance(area, p.lat, p.lon).toFixed(1)} degrees off`)
  }
  assert.deepEqual(wrong, [])
})

// Their Natural Earth polygons are only a sliver of what they are named after.
const SLIVERS = ['sea:Moře Scotia', 'strait:Drakeův průliv', 'strait:Luzonský průliv']

test('every shape named in the other place files is there, with its point in or by it', () => {
  const wrong = []
  for (const table of [landShapes, waterShapes])
    for (const [kind, names] of Object.entries(table))
      for (const name of Object.keys(names)) {
        const p = places.find((x) => x.kind === kind && x.name === name)
        if (!p || SLIVERS.includes(`${kind}:${name}`)) continue
        const area = areaOf(p, data)
        if (!area) wrong.push(`${kind}:${name} has no shape`)
        else if (distance(area, p.lat, p.lon) > 2) wrong.push(`${kind}:${name} is ${distance(area, p.lat, p.lon).toFixed(1)} degrees off`)
      }
  assert.deepEqual(wrong, [])
})

test('every country has an area', () => {
  for (const c of data.countries) assert.ok(areaOf({ ...c, kind: 'country' }, data), c.name)
})

test('the continents end where Czech schools draw them', () => {
  const cases = {
    Evropa: { in: [[55.76, 37.62], [41.05, 28.8], [64.1, -21.9], [56, 55], [75, 60]], out: [[55.03, 82.92], [56.84, 61], [43.35, 42.44], [39.9, 32.86], [48, 66], [4, -53], [28, -15.5]] },
    Asie: { in: [[55.03, 82.92], [56.84, 61], [43.35, 42.44], [39.9, 32.86], [29.5, 34], [66, -172]], out: [[55.76, 37.62], [30.04, 31.24], [-4, 138]] },
    Afrika: { in: [[30.04, 31.24], [-19, 47]], out: [[29.5, 34], [48, 2]] },
    Austrálie: { in: [[-25, 134], [-4, 138], [-43, 171]], out: [[-6.2, 106.8]] },
    'Jižní Amerika': { in: [[4, -53]], out: [[9.5, -84]] },
  }
  for (const [name, points] of Object.entries(cases)) {
    const area = find('continent', name)
    for (const [lat, lon] of points.in) assert.ok(inside(area, lat, lon), `${lat},${lon} in ${name}`)
    for (const [lat, lon] of points.out) assert.ok(!inside(area, lat, lon), `${lat},${lon} not in ${name}`)
  }
})

test('ranges, plains and deserts are marked as rough', () => {
  assert.ok(find('desert', 'Arabská poušť').approx && find('range', 'Alpy').approx)
  assert.ok(!find('sea', 'Černé moře').approx && !find('lake', 'Bajkal').approx)
})

test('boxes cross the 180th meridian the short way and reach the pole', () => {
  const [w, , e] = find('sea', 'Beringovo moře').box
  assert.ok(e > 180 && e - w < 60, `${w} ${e}`)
  assert.equal(find('continent', 'Antarktida').box[1], -90)
})

test('the triangles cover each area exactly, counterclockwise and in small pieces', () => {
  const ring = (r) => r.reduce((s, [x, y], i) => s + x * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * y, 0) / 2
  for (const p of [...areas.filter((a) => !a.dup), ...places.filter((a) => a.added && data.areas[`${a.kind}:${a.name}`]), { kind: 'country', name: 'Rusko' }, { kind: 'country', name: 'Jihoafrická republika', lat: -30, lon: 25 }]) {
    const area = areaOf(p.lat === undefined ? { ...p, lat: 60, lon: 90 } : p, data)
    if (!area) continue
    const want = area.polys.reduce((s, [outer, ...holes]) => s + Math.abs(ring(outer)) - holes.reduce((h, r) => h + Math.abs(ring(r)), 0), 0)
    const t = triangulate(area.polys)
    let got = 0
    for (let i = 0; i < t.length; i += 6) {
      const [ax, ay, bx, by, cx, cy] = t.slice(i, i + 6)
      const twice = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
      assert.ok(twice > -1e-9, `${p.name} has a clockwise triangle`)
      assert.ok(Math.max(Math.abs(by - ay), Math.abs(cy - by), Math.abs(ay - cy)) <= 2 && Math.max(Math.abs(bx - ax), Math.abs(cx - bx), Math.abs(ax - cx)) <= 6, `${p.name} has a long edge`)
      got += twice / 2
    }
    assert.ok(Math.abs(got - want) <= Math.max(0.02 * want, 0.01), `${p.name}: ${got.toFixed(2)} of ${want.toFixed(2)}`)
  }
})

test('no ring crosses itself or another, which would fill stray wedges', () => {
  const side = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
  for (const [key, polys] of Object.entries(data.areas)) {
    const pieces = polys.flat().flatMap((r) => r.slice(1).map((b, i) => [r[i], b]))
      .sort((a, b) => Math.min(a[0][0], a[1][0]) - Math.min(b[0][0], b[1][0]))
    const crossing = pieces.find(([a, b], i) => {
      const east = Math.max(a[0], b[0])
      for (let j = i + 1; j < pieces.length; j++) {
        const [c, d] = pieces[j]
        if (Math.min(c[0], d[0]) > east) return false
        if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true
      }
      return false
    })
    assert.equal(crossing, undefined, key)
  }
})
