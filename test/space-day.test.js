import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { toXYZ } from '../src/geo.js'
import { sun, sunAt } from '../src/space/astro.js'
import { SUNWARD, earthTurn } from '../src/space/orient.js'

const HOUR = 3600e3
const sunward = new Vector3(...SUNWARD)
const at = (date, lat, lon) => new Vector3(...toXYZ(lat, lon)).applyQuaternion(earthTurn(sun(date)))
const DATES = ['2027-01-02', '2027-03-20', '2027-06-21', '2027-09-23'].map((d) => new Date(`${d}T00:00:00Z`))

test('the point under the Sun faces the Sun, and the axis leans toward it by the declination', () => {
  for (const date of DATES) {
    const s = sun(date)
    assert.ok(at(date, s.lat, s.lon).distanceTo(sunward) < 1e-9)
    const pole = at(date, 90, 0)
    assert.ok(Math.abs(pole.dot(sunward) - Math.sin((s.lat * Math.PI) / 180)) < 1e-9)
    assert.ok(Math.abs(pole.z) < 1e-9)
  }
})

test('the Earth turns eastwards, about 15 degrees an hour', () => {
  for (const date of DATES) {
    const later = new Date(+date + HOUR)
    const [a, b] = [at(date, 0, 14), at(later, 0, 14)]
    const axis = at(date, 90, 0)
    assert.ok(a.clone().cross(b).dot(axis) > 0)
    assert.ok(Math.abs((a.angleTo(b) * 180) / Math.PI - 15) < 0.5)
  }
})

test('what is lit agrees with the height of the Sun at the place', () => {
  for (const date of DATES) {
    for (let h = 0; h < 24; h += 3) {
      const t = new Date(+date + h * HOUR)
      const height = sunAt(t, 50.087, 14.421).height
      if (Math.abs(height) > 2) assert.equal(at(t, 50.087, 14.421).dot(sunward) > 0, height > 0)
    }
  }
})
