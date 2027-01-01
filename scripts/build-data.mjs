// Builds compact public/data/*.json from the Natural Earth and timezone-boundary-builder files in raw/.
import fs from 'node:fs'
import { thin } from './thin.mjs'
import { crimeaToUkraine } from './crimea.mjs'

const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8')).features
const round = (c, d) => (typeof c[0] === 'number' ? c.map((v) => +v.toFixed(d)) : c.map((x) => round(x, d)))
const polys = (g, d = 2) => round(g.type === 'Polygon' ? [g.coordinates] : g.coordinates, d)
const write = (name, data) => {
  const s = JSON.stringify(data)
  fs.writeFileSync(`public/data/${name}.json`, s)
  console.log(name, data.length, `${(s.length / 1e6).toFixed(2)} MB`)
}

const names = new Intl.DisplayNames('cs', { type: 'region' })
const special = {
  Kosovo: 'Kosovo', 'Northern Cyprus': 'Severní Kypr', Somaliland: 'Somaliland',
  'Siachen Glacier': 'ledovec Siačen', 'Indian Ocean Territories': 'Vánoční a Kokosové ostrovy',
  'Ashmore and Cartier Islands': 'Ashmorův a Cartierův ostrov',
  'Hong Kong S.A.R.': 'Hongkong', 'Macao S.A.R': 'Macao', Palestine: 'Palestina',
  'Democratic Republic of the Congo': 'Dem. rep. Kongo', 'Republic of the Congo': 'Kongo',
  'Myanmar': 'Myanmar (Barma)',
}
const country = (d, simplify = (p) => p) => ({ properties: p, geometry }) => {
  const iso = [p.ISO_A2, p.ISO_A2_EH].find((c) => /^[A-Z]{2}$/.test(c))
  const name = special[p.ADMIN] ?? (iso && names.of(iso))
  if (!name) console.warn('no Czech name:', p.ADMIN)
  return { name: name ?? p.ADMIN, en: p.ADMIN, color: p.MAPCOLOR7, rank: p.LABELRANK, lon: +p.LABEL_X.toFixed(1), lat: +p.LABEL_Y.toFixed(1), polys: simplify(polys(geometry, d)) }
}
write('countries', crimeaToUkraine(read('raw/ne_50m_admin_0_countries.geojson')).map(country(2)))

write('lakes', read('raw/ne_50m_lakes.geojson').map(({ properties: p, geometry }) => ({ rank: p.scalerank, polys: polys(geometry) })))
const river = ({ properties: p, geometry: g }, d = 2) => ({
  rank: p.scalerank, name: p.name, lines: round(g.type === 'LineString' ? [g.coordinates] : g.coordinates, d),
})
// The 50m set has no Czech rivers, so the ones pupils know come from the detailed sets.
const czech = (file, names) => read(file).filter((f) => f.geometry && names.includes(f.properties.name) && river(f).lines.flat().some(([x, y]) => x > 12.2 && x < 18.8 && y > 48.6 && y < 51))
write('rivers', [
  ...read('raw/ne_50m_rivers_lake_centerlines.geojson'),
  ...czech('raw/ne_10m_rivers_lake_centerlines.geojson', ['Vltava', 'Morava']),
  ...czech('raw/ne_10m_rivers_europe.geojson', ['Eger', 'Sázava', 'Dyje', 'Svratka']),
].map((f) => river(f)))
// Simplification nibbles the polar corner of the westernmost strip; the last entry is the catch-all for it.
write('timezones', [
  ...read('raw/tz-simple.json').filter((f) => f.geometry).map(({ properties: p, geometry }) => ({ tz: p.tzid, polys: polys(geometry) })),
  { tz: 'Etc/GMT+12', polys: [[[[-180, -90], [-172.5, -90], [-172.5, 90], [-180, 90], [-180, -90]]]] },
])

// Detail for close zooms, fetched by src/detail.js only when the camera gets near.
fs.mkdirSync('public/data/detail', { recursive: true })

const thinPolys = (tolerance) => (list) => list.map((poly) => poly.map((ring) => thin(ring, tolerance)).filter((r) => r.length > 3)).filter((p) => p.length)

write('detail/countries', crimeaToUkraine(read('raw/ne_10m_admin_0_countries.geojson')).map(country(3, thinPolys(0.002))))
write('detail/lakes', read('raw/ne_10m_lakes.geojson').map(({ properties: p, geometry }) => ({ rank: p.scalerank, polys: polys(geometry, 3) })))
write('detail/rivers', [...read('raw/ne_10m_rivers_lake_centerlines.geojson'), ...read('raw/ne_10m_rivers_europe.geojson')]
  .filter((f) => f.geometry)
  .map((f) => river(f, 3)))
write('detail/timezones', [
  ...read('raw/combined-with-oceans-now.json').filter((f) => f.geometry).map(({ properties: p, geometry }) => ({ tz: p.tzid, polys: thinPolys(0.004)(polys(geometry, 3)) })),
  { tz: 'Etc/GMT+12', polys: [[[[-180, -90], [-172.5, -90], [-172.5, 90], [-180, 90], [-180, -90]]]] },
])

await import('./build-river-paths.mjs')
