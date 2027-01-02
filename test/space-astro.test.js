import test from 'node:test'
import assert from 'node:assert/strict'
import { AXIS, RANGE, clampDate, daylight, moon, orbit, planets, seasons, sun, sunAt } from '../src/space/astro.js'

const PRAHA = [50.08, 14.42]
const TROMSO = [69.65, 18.96]
const utc = (s) => new Date(`${s}Z`)
const near = (got, want, tolerance, what = '') => assert.ok(Math.abs(got - want) <= tolerance, `${what}: ${got}, expected ${want} ± ${tolerance}`)
const minutes = (got, want, tolerance) => near(got.getTime() / 60000, utc(want).getTime() / 60000, tolerance, want)

// US Naval Observatory, Earth's Seasons, https://aa.usno.navy.mil/api/seasons?year=2027 (UT). Tolerance 10 minutes.
test('equinoxes and solstices', () => {
  const s = seasons(2027)
  minutes(s.march, '2027-03-20T20:25', 10)
  minutes(s.june, '2027-06-21T14:11', 10)
  minutes(s.september, '2027-09-23T06:02', 10)
  minutes(s.december, '2027-12-22T02:42', 10)
  assert.equal(seasons(2028).march.getUTCFullYear(), 2028)
  assert.throws(() => seasons(2027.5), RangeError)
})

// USNO, Rise/Set/Transit for one day, https://aa.usno.navy.mil/api/rstt/oneday (UT). Tolerance 2 minutes.
test('sunrise, noon and sunset in Praha and Tromsø', () => {
  for (const [day, [lat, lon], rise, noon, set] of [
    ['2027-06-21', PRAHA, '02:53', '11:04', '19:16'],
    ['2027-12-21', PRAHA, '06:58', '11:00', '15:02'],
    ['2027-03-01', TROMSO, '06:11', '10:57', '15:44'],
  ]) {
    const d = daylight(utc(`${day}T11:00`), lat, lon)
    minutes(d.rise, `${day}T${rise}`, 2)
    minutes(d.noon, `${day}T${noon}`, 2)
    minutes(d.set, `${day}T${set}`, 2)
    near(d.hours, (utc(`${day}T${set}`) - utc(`${day}T${rise}`)) / 3600000, 0.05, day)
    assert.equal(d.always, null)
  }
})

// The same service: "continuously above" on 21 June and "continuously below the Horizon" on 21 December.
test('polar day and polar night', () => {
  const june = daylight(utc('2027-06-21T11:00'), ...TROMSO)
  assert.deepEqual([june.rise, june.set, june.hours, june.always], [null, null, 24, 'day'])
  const december = daylight(utc('2027-12-21T11:00'), ...TROMSO)
  assert.deepEqual([december.rise, december.set, december.hours, december.always], [null, null, 0, 'night'])
  for (const [lat, always] of [[90, 'day'], [-90, 'night']]) assert.equal(daylight(utc('2027-06-21T12:00'), lat, 0).always, always)
})

test('no day of a year at any latitude gives a broken answer', () => {
  for (const lat of [-90, -78, -66.6, -45, 0, 45, 66.6, 69.65, 80, 90])
    for (let day = 0; day < 366; day++) {
      const d = daylight(new Date(Date.UTC(2028, 0, 1 + day, 12)), lat, 0)
      assert.ok(d.hours >= 0 && d.hours <= 24.5, `${lat} ${day}: ${d.hours}`)
      for (const t of [d.rise, d.noon, d.set]) assert.ok(t === null || !Number.isNaN(t.getTime()))
      if (d.always) assert.deepEqual([d.rise, d.set], [null, null])
    }
})

test('the equator has about twelve hours all year, and the date line is no seam', () => {
  for (const day of ['2027-03-20', '2027-06-21', '2027-12-21']) near(daylight(utc(`${day}T12:00`), 0, 0).hours, 12.1, 0.05, day)
  const [east, west] = [180, -180].map((lon) => daylight(utc('2027-04-01T00:00'), 10, lon))
  near(east.hours, west.hours, 0.001)
  const a = daylight(utc('2027-04-01T00:00'), 10, 179.9)
  minutes(a.noon, '2027-04-01T00:04', 2)
})

test('the day asked for is the one whose noon is nearest, also on a leap day', () => {
  const d = daylight(utc('2028-02-29T11:00'), ...PRAHA)
  assert.deepEqual([d.rise.getUTCDate(), d.set.getUTCDate(), d.noon.getUTCMonth()], [29, 29, 1])
  assert.equal(daylight(utc('2028-02-29T00:30'), ...PRAHA).noon.getUTCDate(), 29)
})

test('the height and direction of the Sun', () => {
  const noon = daylight(utc('2027-06-21T11:00'), ...PRAHA).noon
  const at = sunAt(noon, ...PRAHA)
  near(at.height, 90 - 50.08 + 23.44, 0.05, 'noon height')
  near(at.azimuth, 180, 0.5, 'south')
  const rise = daylight(noon, ...PRAHA).rise
  near(sunAt(rise, ...PRAHA).height, -0.833, 0.05, 'rise')
  assert.ok(sunAt(rise, ...PRAHA).azimuth > 40 && sunAt(rise, ...PRAHA).azimuth < 60, 'north east in June')
})

// USNO seasons 2027: perihelion 3 January, aphelion 5 July.
test('the Earth is nearest the Sun in January', () => {
  near(sun(utc('2027-01-03T02:33')).distanceKm / 1e6, 147.1, 0.1)
  near(sun(utc('2027-07-05T05:06')).distanceKm / 1e6, 152.1, 0.1)
  near(sun(utc('2027-06-21T14:11')).declination, 23.44, 0.02)
})

// USNO, Phases of the Moon, https://aa.usno.navy.mil/api/moon/phases/date?date=2027-01-01&nump=12 (UT).
test('the phases of the Moon', () => {
  for (const [at, phase, name] of [
    ['2027-01-07T20:24', 0, 'nov'], ['2027-01-15T20:34', 0.25, 'první čtvrť'], ['2027-01-22T12:17', 0.5, 'úplněk'],
    ['2027-01-29T10:55', 0.75, 'poslední čtvrť'], ['2027-02-20T23:23', 0.5, 'úplněk'], ['2027-03-22T10:44', 0.5, 'úplněk'],
  ]) {
    const m = moon(utc(at))
    near(((m.phase - phase + 1.5) % 1) - 0.5, 0, 0.006, at)
    assert.equal(m.name, name)
  }
  assert.ok(moon(utc('2027-01-22T12:17')).lit > 0.99 && moon(utc('2027-01-07T20:24')).lit < 0.01)
  assert.deepEqual(['2027-01-11T12:00', '2027-01-19T12:00', '2027-01-25T12:00', '2027-02-02T12:00'].map((d) => moon(utc(d)).name),
    ['dorůstající srpek', 'dorůstající Měsíc', 'couvající Měsíc', 'couvající srpek'])
})

// JPL Horizons, observer table of the Moon (301) from the Earth's centre, 2027-Jan-01 00:00 UT:
// DEC -13.82488, delta 0.00261675600517 AU. Tolerance 0.3 degree and 2000 km.
test('where the Moon is', () => {
  const m = moon(utc('2027-01-01T00:00'))
  near(m.declination, -13.82488, 0.3)
  near(m.distanceKm, 0.00261675600517 * 149597870.7, 2000)
})

// JPL Horizons, vectors from the Sun (500@10), ecliptic of J2000, AU, 2027-Jan-01 00:00 TDB, as printed by
// https://ssd.jpl.nasa.gov/api/horizons.api. Tolerance 0.3 % of the distance from the Sun.
const HORIZONS = {
  mercury: [6.864169760500659e-2, -4.513173755755742e-1, -4.31791200681535e-2],
  venus: [-5.613590637336355e-1, 4.468537489122199e-1, 3.853130012758718e-2],
  earth: [-1.698296285976292e-1, 9.685670008781251e-1, -5.717119717126204e-5],
  mars: [-1.024376958261713, 1.288218684488785, 5.211339359015956e-2],
  jupiter: [-3.991350126604693, 3.540350312725012, 7.459471817826221e-2],
  saturn: [9.120719959429772, 2.266634782946377, -4.025362771525189e-1],
  uranus: [8.604630194873007, 17.41469181323617, -4.689073583760936e-2],
  neptune: [29.82043182655337, 1.670023624202873, -0.721599956137728],
}

test('where the planets are', () => {
  const got = planets(utc('2027-01-01T00:00'))
  assert.deepEqual(got.map((p) => p.id), Object.keys(HORIZONS))
  for (const p of got) {
    const [x, y, z] = HORIZONS[p.id]
    const r = Math.hypot(x, y, z)
    near(Math.hypot(p.x - x, p.y - y, p.z - z), 0, 0.003 * r, p.id)
    near(p.sunAU, r, 0.003 * r, p.id)
    near(p.earthAU, Math.hypot(x - HORIZONS.earth[0], y - HORIZONS.earth[1], z - HORIZONS.earth[2]), 0.003 * r + 0.001, p.id)
  }
  assert.equal(got[2].earthAU, 0)
})

test('an orbit is a ring the planet stays on', () => {
  const ring = orbit('mars', 360)
  assert.equal(ring.length, 360)
  const mars = planets(utc('2027-01-01T00:00'))[3]
  assert.ok(Math.min(...ring.map((p) => Math.hypot(p.x - mars.x, p.y - mars.y, p.z - mars.z))) < 0.02)
  assert.ok(Math.hypot(ring[0].x - ring[359].x, ring[0].y - ring[359].y) > 0.01, 'the first point is not repeated')
})

test("the Earth's axis leans towards the June side of its orbit's frame and never changes", () => {
  near(Math.hypot(...AXIS), 1, 1e-12)
  // In June the Earth stands opposite the Sun's longitude 90, so its north pole leans towards the Sun.
  const june = planets(seasons(2027).june)[2]
  assert.ok(-(june.x * AXIS[0] + june.y * AXIS[1] + june.z * AXIS[2]) > 0.39)
})

test('what is no date or no place is refused, and dates are held inside the range', () => {
  for (const bad of [new Date('x'), '2027-01-01', 0, null, undefined]) {
    for (const call of [() => sun(bad), () => moon(bad), () => planets(bad), () => daylight(bad, 0, 0), () => sunAt(bad, 0, 0), () => clampDate(bad)])
      assert.throws(call, RangeError)
  }
  for (const [lat, lon] of [[91, 0], [NaN, 0], [0, NaN], [-91, 0], [0, Infinity]]) {
    assert.throws(() => sunAt(new Date(0), lat, lon), RangeError)
    assert.throws(() => daylight(new Date(0), lat, lon), RangeError)
  }
  assert.throws(() => orbit('pluto'), RangeError)
  assert.throws(() => orbit('toString'), RangeError)
  assert.equal(clampDate(utc('1500-01-01T00:00')).getTime(), RANGE.from.getTime())
  assert.equal(clampDate(utc('2100-01-01T00:00')).getTime(), RANGE.to.getTime())
  assert.equal(clampDate(utc('2027-01-01T00:00')).getTime(), utc('2027-01-01T00:00').getTime())
})

// The ends of the clock's range. JPL Horizons, https://ssd.jpl.nasa.gov/api/horizons.api, at 1800-01-01, 1900-01-01
// and 2050-12-31, 00:00. Planets: vectors from the Sun (500@10), ecliptic of J2000, AU, dynamical time (TDB).
// Sun (10) and Moon (301): observer tables from the Earth's centre in UT, apparent RA and DEC and delta (AU); the
// apparent sidereal time at 0 N 0 E (hours) from the same tables. The code takes every Date as UT: the two scales
// differ by under two minutes in these years, which moves no planet by 0.01 % and the Moon by 0.02 degree.
const FAR_DATES = ['1800-01-01T00:00', '1900-01-01T00:00', '2050-12-31T00:00'].map(utc)
const FAR_PLANETS = {
  mercury: [[-0.211017039504102, 0.250490474942619, 0.0398734179407789], [-0.3873786086579065, -0.1626546484088456, 0.02239016479422692], [-0.3887104801701761, -0.01349786197084249, 0.03452277571646785]],
  venus: [[-0.6146735311863512, 0.3700477245303873, 0.04042985773461467], [0.6998542285711752, -0.1936805114475438, -0.04304705980257389], [-0.5818885348103169, 0.4197842163080366, 0.03936000383137745]],
  earth: [[-0.2250166372828223, 0.9571256442418263, 0.0004265711732381446], [-0.1968875343395437, 0.9633523543749501, 0.0002139422806843124], [-0.1498900796569198, 0.9718440765906764, -0.0001091832678425987]],
  mars: [[-1.096269329011603, -1.109396990047623, 0.004256544573939317], [0.4353672637661962, -1.352511632053388, -0.03907972599748535], [1.013418109804915, 1.055625405758568, -0.002660283307019719]],
  jupiter: [[-0.02950367180452556, 5.132251005824536, -0.01979011721300067], [-3.016040410743296, -4.460193700714686, 0.08580442433439912], [-4.453907160104319, 2.978359912751975, 0.08714799136186144]],
  saturn: [[-5.68610894906374, 7.110000857547584, 0.09822177102927949], [-0.3669663184937633, -10.05835317286966, 0.1915846966740642], [6.33385211976876, -7.642955825972299, -0.1199771969082633]],
  uranus: [[-18.27116526907822, 0.9816670693102162, 0.2420129966727424], [-6.479256690534942, -17.85344415641349, 0.01776408265131592], [-18.09659005955542, 2.595675084665823, 0.2439245506635024]],
  neptune: [[-20.31023510815904, -22.49417451983968, 0.9309124791653681], [1.514876809881821, 29.8255708590277, -0.6491142369486043], [16.44953210884371, 24.85274852892094, -0.8909024946409644]],
}
const SIDEREAL = [6.6932252012, 6.6792155469, 6.6415524873]
const FAR_SUN = [[281.34619, -23.05697, 0.98322029921735], [281.04592, -23.06292, 0.98326627302333], [280.31277, -23.09203, 0.98333512827366]]
const FAR_MOON = [[350.83637, -7.91419, 0.00262539853292], [272.61163, -22.32148, 0.00246250044096], [133.44881, 12.19855, 0.00264484469396]]

const turn = (d) => ((((d + 180) % 360) + 360) % 360) - 180

test('the planets are still in place at the ends of the range', () => {
  FAR_DATES.forEach((date, k) => {
    for (const p of planets(date)) {
      const [x, y, z] = FAR_PLANETS[p.id][k]
      near(Math.hypot(p.x - x, p.y - y, p.z - z), 0, 0.0035 * Math.hypot(x, y, z), `${p.id} ${date.getUTCFullYear()}`)
    }
  })
})

test('the Sun and the Moon stand over the right place at the ends of the range', () => {
  FAR_DATES.forEach((date, k) => {
    for (const [name, got, [ra, dec, au], degrees, part] of [
      ['sun', sun(date), FAR_SUN[k], 0.02, 0.001],
      ['moon', moon(date), FAR_MOON[k], 0.2, 0.005],
    ]) {
      const what = `${name} ${date.getUTCFullYear()}`
      near(got.declination, dec, degrees, what)
      near(turn(got.lon - (ra - SIDEREAL[k] * 15)), 0, degrees, what)
      near(got.distanceKm / (au * 149597870.7), 1, part, what)
    }
  })
})
