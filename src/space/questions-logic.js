// What the experiments of "Otázky z vesmíru" compute for their pictures. No DOM, no three.js: Node tests import this.
import { COLOURS, ENDS, ICE_KELVIN, STARS, UNIVERSE_GYR, discKelvin, lifetimeGyr } from './why.js'

/** A value of `STARS` for any mass, straight between the neighbours on a scale of logarithms. */
function between(mass, key) {
  const m = Math.max(STARS[0].mass, Math.min(STARS.at(-1).mass, mass))
  const i = Math.max(1, STARS.findIndex((s) => s.mass >= m))
  const [a, b] = [STARS[i - 1], STARS[i]]
  const t = Math.log(m / a.mass) / Math.log(b.mass / a.mass)
  return a[key] * (b[key] / a[key]) ** t
}

export const endOf = (mass) => ENDS.find((e) => mass <= e.upTo)

/**
 * A star of `mass` Suns at `age` billions of years: `phase` is 'main', 'giant', 'flash' (the explosion of a heavy
 * one) or 'end'; `radius` in Suns, `kelvin` of the surface.
 */
export function starAt(mass, age) {
  const life = lifetimeGyr(mass)
  const end = endOf(mass)
  const [radius, kelvin] = [between(mass, 'radius'), between(mass, 'kelvin')]
  if (age < life || end.id === 'dim') return { phase: 'main', radius, kelvin, life, end }
  if (age < life * 1.1) return { phase: 'giant', radius: radius * 20, kelvin: 3500, life, end }
  if (end.id !== 'white' && age < life * 1.25) return { phase: 'flash', radius: radius * 30, kelvin: 20000, life, end }
  return { phase: 'end', radius: 0, kelvin: end.id === 'white' ? 12000 : 30000, life, end }
}

export const colourOf = (kelvin) => COLOURS.find((c) => kelvin < c.below)

const plain = (v) => v.toLocaleString('cs', { maximumSignificantDigits: 2 })

/** A length of time in words, from billions of years. */
export function years(gyr) {
  if (gyr >= 1) {
    const v = Number(gyr.toPrecision(2))
    return `${plain(v)} ${!Number.isInteger(v) ? 'miliardy' : v === 1 ? 'miliarda' : v < 5 ? 'miliardy' : 'miliard'} let`
  }
  const v = Number((gyr * 1000).toPrecision(2))
  return `${plain(v)} ${!Number.isInteger(v) ? 'milionu' : v === 1 ? 'milion' : v < 5 ? 'miliony' : 'milionů'} let`
}

export const lifeText = (mass) => (lifetimeGyr(mass) > UNIVERSE_GYR ? 'déle, než je starý vesmír' : `asi ${years(lifetimeGyr(mass))}`)

/** The age on a slider from 0 to 1: a million years to the age of the universe, each tenfold as wide. */
export const ageAt = (t) => 0.001 * (UNIVERSE_GYR / 0.001) ** t

/** What is solid at `au` from the young Sun. */
export function grainAt(au) {
  const kelvin = discKelvin(au)
  return { kelvin, celsius: Math.round((kelvin - 273) / 10) * 10, ice: kelvin < ICE_KELVIN }
}

/** A slider from 0 to 1 over `min` to `max`, each tenfold as wide. */
export const logValue = (t, min, max) => min * (max / min) ** t
export const logPlace = (v, min, max) => Math.log(v / min) / Math.log(max / min)
