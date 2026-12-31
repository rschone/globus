import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { makeData } from '../src/data.js'
import { normLon } from '../src/geo.js'
import { currents, smooth, sources } from '../src/layers/currents.js'

const file = (n) => fs.readFileSync(new URL(`../public/data/${n}`, import.meta.url))
const json = (n) => JSON.parse(file(`${n}.json`))
const elevation = new Int16Array(new Uint8Array(file('elevation.bin')).buffer)
const data = makeData({ countries: json('countries'), lakes: json('lakes'), rivers: json('rivers'), timezones: json('timezones'), elevation })

const angle = ([a, b], [c, d]) => {
  const r = Math.PI / 180
  return Math.acos(Math.min(1, Math.sin(a * r) * Math.sin(c * r) + Math.cos(a * r) * Math.cos(c * r) * Math.cos((b - d) * r))) / r
}

test('ids and names are unique, entries are complete', () => {
  for (const key of ['id', 'name']) assert.equal(new Set(currents.map((c) => c[key])).size, currents.length, key)
  for (const c of currents) {
    assert.ok(c.path.length >= 5 && c.path.length <= 12, c.id)
    assert.ok(typeof c.warm === 'boolean' && c.rank >= 1 && c.rank <= 4 && c.text.endsWith('.') && !c.text.includes('—'), c.id)
  }
  assert.ok(sources.length && sources.every((s) => /^https?:\/\//.test(s)))
})

test('control points and the smooth curves stay in the sea', () => {
  const wrong = []
  for (const c of currents)
    for (const [lat, lon] of [...c.path, ...smooth(c.path)]) {
      const land = data.country(lat, lon)
      if (land) wrong.push(`${c.id} ${lat.toFixed(1)},${lon.toFixed(1)} ${land.name}`)
    }
  assert.deepEqual(wrong, [])
})

test('neighbouring points are close, also across the 180th meridian', () => {
  for (const c of currents) {
    c.path.slice(1).forEach((p, i) => assert.ok(angle(c.path[i], p) < 27, `${c.id} ${i}`))
    const line = smooth(c.path)
    line.slice(1).forEach((p, i) => assert.ok(angle(line[i], p) < 3, `${c.id} curve ${i}`))
  }
})

// Signs of the change in latitude (north +) and longitude (east +) from start to end; 0 = not checked.
const heading = {
  golf: [1, 1], severoatlantsky: [1, 1], norsky: [1, 1], labradorsky: [-1, 1], vychodogronsky: [-1, -1], kanarsky: [-1, -1],
  'rovnikovy-s-atlantik': [0, -1], 'rovnikovy-j-atlantik': [0, -1], brazilsky: [-1, -1], falklandsky: [1, 1], benguelsky: [1, -1],
  guinejsky: [-1, 1], 'kuro-sio': [1, 1], 'oja-sio': [-1, -1], severotichomorsky: [1, 1], kalifornsky: [-1, 1], aljassky: [0, -1],
  'rovnikovy-s-tichy': [0, -1], 'rovnikovy-j-tichy': [0, -1], vychodoaustralsky: [-1, 0], peruansky: [1, -1],
  zapadoaustralsky: [1, -1], mosambicky: [-1, -1], 'rovnikovy-s-indicky': [0, -1], 'rovnikovy-j-indicky': [0, -1],
}

test('every current flows the right way', () => {
  for (const { id, path } of currents) {
    if (id === 'zapadni-prihon') {
      path.slice(1).forEach(([, lon], i) => assert.ok(normLon(lon - path[i][1]) > 0, `${id} goes east at ${i}`))
      continue
    }
    const [dLat, dLon] = heading[id]
    const [a, b] = [path[0], path.at(-1)]
    if (dLat) assert.equal(Math.sign(b[0] - a[0]), dLat, `${id} latitude`)
    if (dLon) assert.equal(Math.sign(normLon(b[1] - a[1])), dLon, `${id} longitude`)
  }
})
