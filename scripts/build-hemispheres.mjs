// Writes src/quiz/hemispheres.js: on which hemisphere each state of the quiz lies whole, from the shapes in public/data/countries.json.
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const EASY = `Česko|Slovensko|Německo|Polsko|Rakousko|Itálie|Francie|Španělsko|Spojené království|Řecko|Švédsko|Norsko|Island|Ukrajina|Rusko|Turecko|Čína|Japonsko|Indie|Egypt|Kanada|Mexiko|Kuba|Brazílie|Argentina|Chile|Austrálie|Nový Zéland|Keňa|Indonésie|Jihoafrická republika|Madagaskar`
const HARD = `Portugalsko|Irsko|Dánsko|Nizozemsko|Maďarsko|Finsko|Spojené státy|Vietnam|Thajsko|Írán|Saúdská Arábie|Mongolsko|Kazachstán|Pákistán|Filipíny|Srí Lanka|Papua-Nová Guinea|Alžírsko|Libye|Súdán|Mali|Nigérie|Etiopie|Ghana|Somálsko|Uganda|Gabon|Kongo|Dem. rep. Kongo|Tanzanie|Angola|Namibie|Botswana|Zambie|Zimbabwe|Mosambik|Kolumbie|Ekvádor|Venezuela|Peru|Bolívie|Paraguay|Uruguay|Guatemala`
// A state on both sides of a line is asked about only where a pupil can know it.
const ACROSS = {
  lat: ['Brazílie', 'Keňa', 'Indonésie', 'Ekvádor', 'Kolumbie', 'Gabon', 'Kongo', 'Dem. rep. Kongo', 'Uganda', 'Somálsko'],
  lon: ['Francie', 'Španělsko', 'Spojené království', 'Alžírsko'],
}
// What the shapes alone cannot tell: territories far off that a pupil does not think of.
const LEFT_OUT = { 'Spojené státy': ['lat', 'lon'], 'Dánsko': ['lon'] }
// A state whose edge is nearer to the line than this, in degrees, is left out.
const NEAR = 1

/** 'n', 's', 'e', 'w' for a state whole on one side, 'x' for one across the line, else undefined. */
function side(min, max, [below, above], across) {
  if (min >= NEAR) return above
  if (max <= -NEAR) return below
  if (across && min <= -NEAR && max >= NEAR) return 'x'
}

export function hemispheres(countries) {
  const states = {}
  const left = []
  for (const [level, list] of [['easy', EASY], ['hard', HARD]]) {
    for (const name of list.split('|')) {
      const country = countries.find((c) => c.name === name)
      if (!country) throw new Error(`no such state: ${name}`)
      const points = country.polys.flatMap((p) => p[0])
      const lons = points.map(([lon]) => lon)
      const lats = points.map(([, lat]) => lat)
      // A shape that reaches 180° lies on both sides of it.
      const dateline = lons.some((lon) => Math.abs(lon) > 180 - NEAR)
      const lat = side(Math.min(...lats), Math.max(...lats), ['s', 'n'], ACROSS.lat.includes(name))
      const lon = dateline ? undefined : side(Math.min(...lons), Math.max(...lons), ['w', 'e'], ACROSS.lon.includes(name))
      const row = { level }
      if (lat && !LEFT_OUT[name]?.includes('lat')) row.lat = lat
      if (lon && !LEFT_OUT[name]?.includes('lon')) row.lon = lon
      if (!row.lat) left.push(`${name}: lat`)
      if (!row.lon) left.push(`${name}: lon`)
      states[name] = row
    }
  }
  return { states, left }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = new URL('../', import.meta.url)
  const { states, left } = hemispheres(JSON.parse(fs.readFileSync(new URL('public/data/countries.json', root))))
  const rows = Object.entries(states).map(([name, row]) => `  ${JSON.stringify(name)}: ${JSON.stringify(row)},`)
  fs.writeFileSync(new URL('src/quiz/hemispheres.js', root), `// Written by scripts/build-hemispheres.mjs; do not edit by hand.\nexport default {\n${rows.join('\n')}\n}\n`)
  console.log(left.join(', '))
}
