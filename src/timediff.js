import { offsetAt, standardOffset } from './data.js'

const HOUR = 3600e3
const DAY = 24 * HOUR
const RAD = Math.PI / 180

/** Wall-clock time of a zone, readable through the getUTC* methods. */
export const wall = (tz, date) => new Date(+date + offsetAt(tz, date) * HOUR)

/** The moment when clocks in the zone show `local` (a Date read as UTC). `odd` is 'gap' for an hour skipped in spring, 'twice' for one repeated in autumn. */
export function toInstant(tz, local) {
  const [before, after] = [-DAY, DAY].map((d) => offsetAt(tz, new Date(+local + d)))
  const fits = [...new Set([before, after])].map((o) => [new Date(+local - o * HOUR), o]).filter(([d, o]) => offsetAt(tz, d) === o).map(([d]) => d).sort((a, b) => a - b)
  if (!fits.length) return { date: new Date(+local - before * HOUR), odd: 'gap' }
  return { date: fits[0], odd: fits.length > 1 ? 'twice' : null }
}

const known = new Map()
/** Clock changes of a zone in a year: [{at, from, to}]. */
export function changes(tz, year) {
  const key = `${tz} ${year}`
  if (known.has(key)) return known.get(key)
  const out = []
  let last = offsetAt(tz, new Date(Date.UTC(year, 0, 1)))
  for (let t = Date.UTC(year, 0, 2); t <= Date.UTC(year + 1, 0, 1); t += DAY) {
    const now = offsetAt(tz, new Date(t))
    if (now === last) continue
    let [lo, hi] = [t - DAY, t]
    while (hi - lo > 60e3) {
      const mid = Math.floor((lo + hi) / 2 / 60e3) * 60e3
      if (offsetAt(tz, new Date(mid)) === last) lo = mid
      else hi = mid
    }
    out.push({ at: new Date(hi), from: last, to: now })
    last = now
  }
  known.set(key, out)
  return out
}

/** Stretches of the year with one difference between two zones: [{from, diff}]. Those under a day, when two places change on the same day, are left out. */
export function periods(a, b, year) {
  const starts = [new Date(Date.UTC(year, 0, 1)), ...[...changes(a, year), ...changes(b, year)].map((c) => c.at)].sort((x, y) => x - y)
  return starts.filter((s, i) => !starts[i + 1] || starts[i + 1] - s >= DAY).map((from) => ({ from, diff: offsetAt(b, from) - offsetAt(a, from) })).filter((p, i, all) => !i || p.diff !== all[i - 1].diff)
}

/** Whether the Sun is above the horizon; good to a few minutes. */
export function sunUp(lat, lon, date) {
  const day = (date - Date.UTC(date.getUTCFullYear(), 0, 1)) / DAY
  const tilt = -23.44 * RAD * Math.cos((2 * Math.PI * (day + 10)) / 365)
  const turn = ((date.getUTCHours() + date.getUTCMinutes() / 60) * 15 + lon - 180) * RAD
  return Math.sin(lat * RAD) * Math.sin(tilt) + Math.cos(lat * RAD) * Math.cos(tilt) * Math.cos(turn) > -0.0145
}

/** Offsets of one place, taken apart: by meridian, agreed standard time, summer time. */
export function placeTime(data, p, date) {
  const pole = Math.abs(p.lat) > 89.9
  const byMeridian = pole ? null : Math.round(p.lon / 15) || 0
  const tz = data.zone(p.lat, p.lon)?.tz ?? (byMeridian ? `Etc/GMT${byMeridian > 0 ? '-' : '+'}${Math.abs(byMeridian)}` : 'Etc/GMT')
  const year = wall(tz, date).getUTCFullYear()
  const standard = standardOffset(tz, year)
  const offset = offsetAt(tz, date)
  const country = p.kind === 'country' ? p.name : data.country(p.lat, p.lon)?.name
  return { tz, byMeridian, standard, offset, summer: offset - standard, changes: changes(tz, year), country, sea: !country && !pole && (!p.kind || ['ocean', 'sea'].includes(p.kind)) }
}

const SEASONS = ['zima', 'jaro', 'léto', 'podzim']
/** Season at a place on a local date; null in the tropics, where the year has no summer and winter like ours. */
export function season(lat, local) {
  if (Math.abs(lat) < 23.44) return null
  const day = (local.getUTCMonth() + 1) * 100 + local.getUTCDate()
  const north = day >= 1221 || day < 320 ? 0 : day < 621 ? 1 : day < 923 ? 2 : 3
  return SEASONS[(north + (lat < 0 ? 2 : 0)) % 4]
}

/** Adds hours to a clock time; `days` says how many midnights were crossed. */
export function addHours(minutes, hours) {
  const total = minutes + Math.round(hours * 60)
  const days = Math.floor(total / 1440)
  return { total, days, minutes: total - days * 1440 }
}

// Zones in the data are merged by equal clocks, so a country is recognised by its name, not by the zone id. Without a name only the zone decides: tiny islands have no outline.
const NOTES = [
  ['Čína', (t) => t.standard === 8, 'Celá Čína má jediný čas podle Pekingu, i když je široká skoro na pět pásem.'],
  ['Indie', (t) => t.standard === 5.5, 'Indie je široká skoro na dvě pásma. Zvolila si jeden čas mezi nimi, proto ta půlhodina.'],
  ['Srí Lanka', (t) => t.standard === 5.5, 'Srí Lanka má stejný čas jako sousední Indie.'],
  ['Nepál', (t) => t.standard === 5.75, 'Nepál má vlastní čas, o čtvrt hodiny napřed před Indií.'],
  ['Španělsko', (t) => t.standard === 1, 'Španělsko leží kolem nultého poledníku, ale hodiny má stejné jako střední Evropa. Slunce tam proto vychází i zapadá „později“.'],
  ['Francie', (t) => t.standard === 1, 'Francie má hodiny stejné jako střední Evropa, i když většina země leží blíž nultému poledníku.'],
  ['Island', (t) => t.standard === 0, 'Island používá celý rok základní čas UTC, i když podle poledníku by měl mít méně.'],
  ['Rusko', () => true, 'Rusko je tak široké, že má 11 časových pásem. Letní čas nepoužívá.'],
  ['Samoa', (t) => t.standard === 13, 'Samoa leží na západní polokouli, ale na konci roku 2011 přešla na druhou stranu datové hranice a jeden den úplně přeskočila.'],
  ['Kiribati', (t) => t.standard > 12, 'Kiribati si posunulo datovou hranici, aby v celém státě bylo stejné datum. Proto má čas až +14.'],
  ['Spojené státy', (t) => t.tz === 'America/Phoenix', 'Arizona letní čas nepoužívá, i když okolní státy USA ano.'],
  ['Spojené státy', (t) => t.tz === 'Pacific/Honolulu', 'Havaj letní čas nepoužívá, i když většina USA ano.'],
  ['Austrálie', (t) => !t.changes.length && t.standard !== 8.75, 'Austrálie není jednotná: tady se hodiny neposouvají, ale na jihovýchodě země ano.'],
  ['Austrálie', (t) => t.standard === 8.75, 'V okolí osady Eucla si místní nastavili vlastní čas na půl cesty mezi sousedními pásmy.'],
  [null, (t) => t.tz === 'Australia/Lord_Howe', 'Ostrov Lord Howe je rarita: na letní čas posouvá hodiny jen o půl hodiny.'],
  ['Kanada', (t) => t.standard === -3.5, 'Ostrov Newfoundland má vlastní čas, o půl hodiny napřed před sousedy.'],
  ['Ukrajina', (t) => t.standard === 3, 'Krym od roku 2014 ovládá Rusko a hodiny tam jdou podle Moskvy. Na zbytku Ukrajiny je v zimě o hodinu méně, v létě stejně.'],
  ['Antarktida', () => true, 'V Antarktidě si čas volí polární stanice, často podle země, odkud k nim létají zásoby.'],
]
export const notes = (t) => NOTES.filter(([c, when]) => (!c || c === t.country) && when(t)).map(([, , text]) => text)
