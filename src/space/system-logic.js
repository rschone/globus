// The scales of the solar system model and the rows of a body's card. No DOM, no three.js: Node tests import this.

const AU_KM = 149_597_870.7
/** Scene units to one astronomical unit where distances are in true proportion. */
export const TRUE_AU = 2
const SUN_KM = 1_392_000

/**
 * How far from the Sun a planet is drawn. With `trueDistances` off the far ones are pulled in (the square root),
 * so that all eight fit on a screen.
 */
export const orbitRadius = (au, trueDistances) => (trueDistances ? au * TRUE_AU : 10 * Math.sqrt(au))

/** A point of the ecliptic in AU as a point of the scene, whose second axis points up. The direction stays true. */
export function place({ x, y, z }, trueDistances) {
  const au = Math.hypot(x, y, z)
  if (!au) return [0, 0, 0]
  const k = orbitRadius(au, trueDistances) / au
  return [x * k, z * k, -y * k]
}

/**
 * The radius a body is drawn with. In true proportion of sizes only: the Sun keeps its room and the others shrink
 * to it. With both in true proportion sizes and distances share one unit, and next to nothing is left to see.
 */
export function bodyRadius(id, diameterKm, { trueSizes, trueDistances }) {
  if (trueSizes && trueDistances) return (diameterKm / 2 / AU_KM) * TRUE_AU
  const sun = trueDistances ? 0.5 : 3
  if (trueSizes) return (sun * diameterKm) / SUN_KM
  if (id === 'sun') return sun
  return 0.75 * (diameterKm / 12_742) ** 0.55 * (trueDistances ? 0.15 : 1)
}

/** The farthest a planet is drawn from the Sun, in scene units: what the camera can take in on a tall screen. */
export const REACH = 20
/** Scene units to a unit of the model above, so that Neptune's orbit fits. */
export const modelScale = (trueDistances) => REACH / orbitRadius(30.1, trueDistances)

/** What the picture shows and what it does not, in one plain paragraph. */
export function scaleText({ trueSizes, trueDistances }) {
  if (trueSizes && trueDistances)
    return 'Takhle to doopravdy je. I Slunce je proti vzdálenostem jen tečka a planety nejsou vidět vůbec. Zbývají jména, a když se překrývají, přibliž si je. Vesmír je hlavně prázdný prostor.'
  if (trueSizes) return 'Velikosti jsou ve správném poměru: Slunce je obrovské a planety maličké. Vzdálenosti ve správném poměru nejsou.'
  if (trueDistances) return 'Vzdálenosti jsou ve správném poměru: první čtyři planety se mačkají u Slunce a další jsou daleko od sebe. Velikosti jsou zvětšené.'
  return 'Nic tu není ve správném poměru: tělesa jsou zvětšená a vzdálenosti zkrácené, aby bylo všechno vidět. Směry od Slunce jsou správné.'
}

const number = (v) => v.toLocaleString('cs', v >= 100 ? { maximumFractionDigits: 0 } : { maximumSignificantDigits: 3 })
const count = (v, one, few, many, part) => `${number(v)} ${!Number.isInteger(v) ? part : v === 1 ? one : v > 1 && v < 5 ? few : many}`

function span(days) {
  if (days < 700) return count(Math.round(days), 'den', 'dny', 'dní', 'dne')
  return count(Math.round((days / 365.25) * 10) / 10, 'rok', 'roky', 'let', 'roku')
}

function turn(hours) {
  if (hours < 48) return count(Math.round(hours * 10) / 10, 'hodinu', 'hodiny', 'hodin', 'hodiny')
  return count(Math.round((hours / 24) * 10) / 10, 'den', 'dny', 'dní', 'dne')
}

/** The speed on a nearly round orbit around the Sun, in km a second; null for what does not circle it. */
export function orbitalSpeed({ distance, year }) {
  if (!distance?.au || year?.of !== 'Slunce') return null
  return (2 * Math.PI * distance.au * AU_KM) / (year.days * 86_400)
}

/** The rows of a card as [label, value]; what a body has no value for is left out. */
export function cardRows(body) {
  const { diameterKm, massEarths, distance, year, rotationHours, retrograde, solarDayHours, tiltDeg, temperature, moons } = body
  const speed = orbitalSpeed(body)
  return [
    ['Průměr', `${number(diameterKm)} km`],
    massEarths != null && body.id !== 'earth' && ['Hmotnost', `${number(massEarths)}× Země`],
    distance && [distance.from === 'Země' ? 'Od Země' : 'Od Slunce', distance.mkm < 1 ? `${number(distance.mkm * 1000)} tisíc km` : `${number(distance.mkm)} milionů km`],
    year && [year.of === 'Země' ? 'Oběh kolem Země' : 'Rok (oběh kolem Slunce)', span(year.days)],
    speed && ['Rychlost na dráze', `${number(speed)} km za sekundu`],
    rotationHours && ['Otočí se kolem osy za', `${turn(Math.abs(rotationHours))}${retrograde ? ', opačným směrem než Země' : ''}`],
    solarDayHours && ['Od poledne do poledne', turn(solarDayHours).replace(/ hodinu$/, ' hodina')],
    tiltDeg != null && ['Sklon osy', `${number(tiltDeg)}°`],
    temperature && [`Teplota (${temperature.of})`, `${temperature.c.toLocaleString('cs')} °C`],
    moons && ['Měsíce', moons.count ? `${number(moons.count)} (stav ${moons.year})` : 'žádný'],
  ].filter(Boolean)
}

/** What a view takes in: the farthest orbit it has to show, in AU. */
export const VIEWS = { all: 30.1, inner: 1.67 }

/** The camera's distance for a view; 2.9 of the radius fits it on a tall screen. */
export const viewDistance = (view, trueDistances) => 2.9 * orbitRadius(VIEWS[view], trueDistances) * modelScale(trueDistances)

const hits = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
const covers = (rect, c) => Math.hypot(c.x - Math.max(rect.x, Math.min(c.x, rect.x + rect.w)), c.y - Math.max(rect.y, Math.min(c.y, rect.y + rect.h))) < c.r

/**
 * Where to write the names: none over another name, over a body or over what `taken` holds. `items` are
 * `{x, y, r, w, h, priority}` in pixels (the body and the size of its name); the result keeps their order and holds
 * the name's corner, or null where there is no room, which the less important ones find first.
 */
export function layoutNames(items, view, taken = []) {
  const placed = [...taken]
  const out = items.map(() => null)
  const order = items.map((_, i) => i).sort((a, b) => items[b].priority - items[a].priority)
  for (const i of order) {
    const { x, y, r, w, h } = items[i]
    if (x < 0 || x > view.w || y < 0 || y > view.h) continue
    const d = r * 0.75 + 3
    const spots = [
      [x - w / 2, y - r - h - 2], [x - w / 2, y + r + 2], [x + r + 3, y - h / 2], [x - r - 3 - w, y - h / 2],
      [x + d, y - d - h], [x - d - w, y - d - h], [x + d, y + d], [x - d - w, y + d],
    ]
    const spot = spots.map(([left, top]) => ({ x: left, y: top, w, h })).find((rect) =>
      rect.x >= 0 && rect.y >= 0 && rect.x + w <= view.w && rect.y + h <= view.h
      && !placed.some((p) => hits(rect, p)) && !items.some((b) => covers(rect, b)))
    if (!spot) continue
    placed.push(spot)
    out[i] = { x: spot.x, y: spot.y }
  }
  return out
}
