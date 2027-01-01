import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { formatOffset, makeData, offsetAt, standardOffset } from '../src/data.js'
import { bbox, contains } from '../src/geo.js'
import { places } from '../src/places.js'

const file = (n) => fs.readFileSync(new URL(`../public/data/${n}`, import.meta.url))
const json = (n) => JSON.parse(file(`${n}.json`))
const elevation = new Int16Array(new Uint8Array(file('elevation.bin')).buffer)
const data = makeData({ countries: json('countries'), lakes: json('lakes'), rivers: json('rivers'), timezones: json('timezones'), elevation })
const lakes = data.lakes.map((l) => ({ ...l, box: bbox(l.polys) }))
// Places of src/places/ are left out: many of them have no shape or line in the map data.
const list = (kind) => places.filter((p) => p.kind === kind && !p.added)

test('finds countries', () => {
  for (const [lat, lon, name] of [[50.08, 14.42, 'Česko'], [-25, 134, 'Austrálie'], [46.5, 2.5, 'Francie'], [61, 9, 'Norsko'], [-80, 0, 'Antarktida'], [66, -172, 'Rusko']])
    assert.equal(data.country(lat, lon)?.name, name)
  assert.equal(data.country(0, -150), undefined)
})

test('standard UTC offsets match reality', () => {
  const expected = { Praha: 1, Londýn: 0, 'New York': -5, 'Los Angeles': -8, Moskva: 3, Dillí: 5.5, Káthmándú: 5.75, Peking: 8, Tokio: 9, Sydney: 10, Auckland: 12, Honolulu: -10, 'Buenos Aires': -3, Káhira: 2 }
  for (const [name, h] of Object.entries(expected)) {
    const p = places.find((x) => x.name === name)
    assert.equal(data.zone(p.lat, p.lon)?.offset, h, name)
  }
  assert.equal(offsetAt('Europe/Prague', new Date('2026-07-01T12:00Z')), 2)
  assert.equal(standardOffset('Europe/Prague'), 1)
  assert.deepEqual([0, 5.75, -3.5, 12].map(formatOffset), ['0', '+5:45', '−3:30', '+12'])
})

test('time zones cover the globe', () => {
  const missing = []
  for (let lat = -88; lat <= 88; lat += 4) for (let lon = -178; lon <= 178; lon += 4) if (!data.zone(lat, lon)) missing.push([lat, lon])
  assert.deepEqual(missing, [])
})

test('lines cross the right countries', () => {
  assert.ok(data.onParallel(50).includes('Česko'))
  assert.ok(data.onMeridian(15).includes('Česko'))
  assert.ok(data.onMeridian(0).includes('Spojené království'))
  assert.ok(['Ekvádor', 'Brazílie', 'Keňa', 'Indonésie'].every((n) => data.onParallel(0).includes(n)))
})

test('labels sit on what they name', () => {
  const wrong = []
  const near = (lines, p) => Math.min(...lines.flat().map(([x, y]) => Math.hypot((x - p.lon) * Math.cos((p.lat * Math.PI) / 180), y - p.lat)))
  for (const p of [...list('ocean'), ...list('sea')]) if (data.country(p.lat, p.lon)) wrong.push(`${p.name} on land`)
  for (const p of ['continent', 'range', 'plain', 'desert', 'peak'].flatMap(list)) if (!data.country(p.lat, p.lon)) wrong.push(`${p.name} off land`)
  for (const p of list('lake')) if (!lakes.some((l) => contains(l, p.lat, p.lon)) && !(p.name === 'Kaspické moře')) wrong.push(`${p.name} outside lakes`)
  for (const p of list('river')) { const d = Math.min(...data.rivers.map((r) => near(r.lines, p))); if (d > 0.6) wrong.push(`${p.name} ${d.toFixed(2)}° from a river`) }
  for (const p of list('range')) if (data.elevation(p.lat, p.lon) < 300) wrong.push(`${p.name} at ${data.elevation(p.lat, p.lon)} m`)
  assert.deepEqual(wrong, [])
})

test('places shown only close up sit in the right country', () => {
  const country = (name) => data.country(...(({ lat, lon }) => [lat, lon])(places.find((p) => p.name === name)))?.name
  for (const p of list('city').filter((c) => c.rank === 6)) assert.equal(data.country(p.lat, p.lon)?.name, 'Česko', p.name)
  for (const [name, expected] of [['Mnichov', 'Německo'], ['Krakov', 'Polsko'], ['Linec', 'Rakousko'], ['Košice', 'Slovensko'], ['Ósaka', 'Japonsko'], ['Kalkata', 'Indie'], ['Toronto', 'Kanada']])
    assert.equal(country(name), expected, name)
  for (const name of ['Jeseníky', 'Beskydy', 'Krušné hory', 'Orlické hory', 'Českomoravská vrchovina', 'Polabí', 'Lysá hora', 'Klínovec'])
    assert.equal(country(name), 'Česko', name)
})

test('Crimea is part of Ukraine, in the coarse shapes and the detailed ones', () => {
  const detail = makeData({ countries: json('detail/countries'), lakes: [], rivers: [], timezones: [], elevation })
  const cases = { Ukrajina: [[44.95, 34.1], [44.58, 33.6], [45.35, 36.43], [46.1, 33.7]], Rusko: [[45.04, 38.98], [45.2, 36.75]] }
  for (const set of [data, detail])
    for (const [name, points] of Object.entries(cases))
      for (const [lat, lon] of points) assert.equal(set.country(lat, lon)?.name, name, `${lat}, ${lon}`)
})

/** Lakes with no shape in Natural Earth: the globe marks them with a dot instead of filling them. */
const DOTS = ['Maracaibo', 'Neziderské jezero', 'Lipno', 'Orlík', 'Slapy', 'Nové Mlýny', 'Švihov', 'Vranovská přehrada', 'Nechranice', 'Rozkoš', 'Slezská Harta', 'Rožmberk', 'Máchovo jezero']

test('an added lake has a shape to fill, or is known to be marked by a dot', () => {
  const detail = json('detail/lakes').map((l) => ({ ...l, box: bbox(l.polys) }))
  const filled = (p) => [...lakes, ...detail].some((l) => contains(l, p.lat, p.lon))
  const added = places.filter((p) => p.kind === 'lake' && p.added)
  assert.deepEqual(added.filter((p) => !filled(p)).map((p) => p.name).sort(), [...DOTS].sort())
})
