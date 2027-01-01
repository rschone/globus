// Builds public/data/areas.json: the outline of every named area that countries.json and lakes.json do not hold.
import fs from 'node:fs'
import mapshaper from 'mapshaper'
import { shapes as landShapes } from '../src/places/land.js'
import * as water from '../src/places/water.js'
import { places } from '../src/places.js'
import { bbox, contains } from '../src/geo.js'
import { thin } from './thin.mjs'

const read = (f) => JSON.parse(fs.readFileSync(`raw/${f}.geojson`, 'utf8')).features
const polysOf = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)
const collection = (polys) => ({ type: 'FeatureCollection', features: polys.map((p) => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: p } })) })

async function shape(polys, command = '', other) {
  const input = { 'in.json': collection(polys), ...(other && { 'other.json': collection([other]) }) }
  const out = await mapshaper.applyCommands(`-i in.json ${command} -dissolve2 gap-fill-area=2000km2 -o out.json format=geojson geojson-type=FeatureCollection`, input)
  return JSON.parse(out['out.json']).features.filter((f) => f.geometry).flatMap((f) => polysOf(f.geometry))
}

// Continents. Europe and Asia meet along the Ural mountains, the Ural river, the Caspian Sea, the Kuma-Manych
// depression, the Black Sea and the Bosporus, as Czech schools draw it, so the Caucasus is in Asia.
const uralRiver = read('ne_10m_rivers_lake_centerlines')
  .filter((f) => f.properties.name === 'Ural')
  .flatMap((f) => (f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates))
  // Three pieces, each running downstream; the northernmost start is the spring.
  .sort((a, b) => b[0][1] - a[0][1])
  .flat()
const europeOfRussia = [[
  [15, 83], [70, 83], [70, 77], [60, 70.6], [66.2, 69], [66, 67.8], [65.2, 67], [63, 66], [61, 65], [59.5, 64],
  [59.3, 62.5], [59.4, 61], [59, 59.5], [59.5, 58], [59.7, 55.7],
  ...thin(uralRiver, 0.05),
  // The Kuma from its mouth, then the Manych lakes to the Don and the Sea of Azov.
  [47, 44.8], [45.5, 44.8], [44.2, 45.4], [43, 46.2], [41.5, 46.7], [40, 47.2], [39, 47.2], [36.6, 45.4], [36, 43.5], [15, 43.5], [15, 83],
]]
const sinai = [[[32.3, 31.5], [36, 31.5], [36, 27.5], [33.9, 27.5], [32.6, 29.9], [32.35, 30.6], [32.3, 31.5]]]

const continents = { Europe: [], Asia: [], Africa: [], 'North America': [], 'South America': [], Oceania: [], Antarctica: [] }
const OCEAN_STATES = { Maldives: 'Asia', Seychelles: 'Africa', Mauritius: 'Africa', 'Saint Helena': 'Africa' }
for (const { properties: p, geometry } of read('ne_50m_admin_0_countries')) {
  const polys = polysOf(geometry)
  const home = OCEAN_STATES[p.ADMIN] ?? p.CONTINENT
  if (p.ADMIN === 'Russia' || p.ADMIN === 'Kazakhstan') {
    continents.Europe.push(...await shape(polys, '-clip other.json', europeOfRussia))
    continents.Asia.push(...await shape(polys, '-erase other.json', europeOfRussia))
    continue
  }
  if (p.ADMIN === 'Egypt') {
    continents.Asia.push(...await shape(polys, '-clip other.json', sinai))
    continents.Africa.push(...await shape(polys, '-erase other.json', sinai))
    continue
  }
  for (const poly of polys) {
    const [w, s, e, n] = bbox([poly])
    let to = home
    if (p.ADMIN === 'Turkey' && e < 29.5) to = 'Europe'
    if (p.ADMIN === 'Indonesia' && w > 130.5 && n < 1) to = 'Oceania'
    if (p.ADMIN === 'United States of America' && e < -150 && n < 30) to = 'Oceania'
    if (p.ADMIN === 'Chile' && e < -100) to = 'Oceania'
    if ((p.ADMIN === 'Spain' || p.ADMIN === 'Portugal') && n < 34 && e < -10) to = 'Africa'
    if (p.ADMIN === 'France' && e < -40) to = s < 10 ? 'South America' : 'North America'
    if (p.ADMIN === 'France' && w > 40) to = 'Africa'
    if (p.ADMIN === 'Netherlands' && e < -40) to = 'North America'
    continents[to]?.push(poly)
  }
}

// Natural Earth names. A list is a union; `null` means the source has no shape that is really this area.
const CONTINENTS = {
  Evropa: 'Europe', Asie: 'Asia', Afrika: 'Africa', 'Severní Amerika': 'North America', 'Jižní Amerika': 'South America',
  Austrálie: 'Oceania', Antarktida: 'Antarctica',
}
const marine = {
  ocean: {
    'Tichý oceán': ['North Pacific Ocean', 'South Pacific Ocean', 'Bering Sea', 'Sea of Okhotsk', 'Sea of Japan', 'Inner Sea', 'Yellow Sea', 'Bo Hai', 'East China Sea', 'South China Sea', 'Philippine Sea', 'Sulu Sea', 'Celebes Sea', 'Molucca Sea', 'Halmahera Sea', 'Ceram Sea', 'Banda Sea', 'Java Sea', 'Bali Sea', 'Flores Sea', 'Savu Sea', 'Samar Sea', 'Sibuyan Sea', 'Visayan Sea', 'Bohol Sea', 'Arafura Sea', 'Coral Sea', 'Tasman Sea', 'Solomon Sea', 'Bismarck Sea', 'Salish Sea'],
    'Atlantský oceán': ['North Atlantic Ocean', 'South Atlantic Ocean', 'Sargasso Sea', 'Caribbean Sea', 'Gulf of Mexico', 'Yucatan Channel', 'Hudson Bay', 'Hudson Strait', 'Labrador Sea', 'Norwegian Sea', 'North Sea', 'Baltic Sea', 'Gulf of Bothnia', 'Kattegat', 'English Channel', 'Irish Sea', 'Bristol Channel', 'Inner Seas', 'Bay of Biscay', 'Gulf of Guinea', 'Strait of Gibraltar', 'Alboran Sea', 'Balearic Sea', 'Ligurian Sea', 'Tyrrhenian Sea', 'Ionian Sea', 'Adriatic Sea', 'Aegean Sea', 'Sea of Crete', 'Mediterranean Sea', 'Sea of Marmara', 'Black Sea', 'Sea of Azov'],
    'Indický oceán': ['INDIAN OCEAN', 'Arabian Sea', 'Laccadive Sea', 'Bay of Bengal', 'Andaman Sea', 'Red Sea', 'Persian Gulf', 'Mozambique Channel', 'Timor Sea'],
    'Severní ledový oceán': ['Arctic Ocean', 'Greenland Sea', 'Barents Sea', 'White Sea', 'Kara Sea', 'Laptev Sea', 'East Siberian Sea', 'Chukchi Sea', 'Beaufort Sea', 'Lincoln Sea', 'The North Western Passages'],
    'Jižní oceán': ['SOUTHERN OCEAN', 'Weddell Sea', 'Ross Sea', 'Amundsen Sea', 'Bellingshausen Sea', 'Davis Sea'],
  },
  sea: {
    'Středozemní moře': ['Mediterranean Sea', 'Alboran Sea', 'Balearic Sea', 'Ligurian Sea', 'Tyrrhenian Sea', 'Ionian Sea', 'Adriatic Sea', 'Aegean Sea', 'Sea of Crete'],
    'Karibské moře': 'Caribbean Sea', 'Arabské moře': 'Arabian Sea', 'Bengálský záliv': 'Bay of Bengal', 'Mexický záliv': 'Gulf of Mexico',
    'Hudsonův záliv': 'Hudson Bay', 'Severní moře': 'North Sea', 'Baltské moře': ['Baltic Sea', 'Gulf of Bothnia'], 'Černé moře': 'Black Sea',
    'Rudé moře': 'Red Sea', 'Norské moře': 'Norwegian Sea', 'Barentsovo moře': 'Barents Sea', 'Karské moře': 'Kara Sea',
    'Moře Laptěvů': 'Laptev Sea', 'Beringovo moře': 'Bering Sea', 'Ochotské moře': 'Sea of Okhotsk', 'Japonské moře': 'Sea of Japan',
    'Žluté moře': 'Yellow Sea', 'Východočínské moře': 'East China Sea', 'Jihočínské moře': 'South China Sea', 'Filipínské moře': 'Philippine Sea',
    'Korálové moře': 'Coral Sea', 'Tasmanovo moře': 'Tasman Sea', 'Perský záliv': 'Persian Gulf', 'Jaderské moře': 'Adriatic Sea',
    'Egejské moře': 'Aegean Sea', 'Biskajský záliv': 'Bay of Biscay', 'Guinejský záliv': 'Gulf of Guinea', 'Labradorské moře': 'Labrador Sea',
    'Grónské moře': 'Greenland Sea', 'Weddellovo moře': 'Weddell Sea', 'Rossovo moře': 'Ross Sea', 'Mosambický průliv': 'Mozambique Channel',
    'Gibraltarský průliv': 'Strait of Gibraltar', 'Lamanšský průliv': 'English Channel', 'Beringův průliv': null,
    'Arafurské moře': 'Arafura Sea', 'Azovské moře': 'Sea of Azov', 'Botnický záliv': 'Gulf of Bothnia',
  },
  lake: { 'Kaspické moře': 'Caspian Sea' },
}
const land = {
  range: {
    Himálaj: 'HIMALAYAS', Andy: 'ANDES', 'Skalnaté hory': 'ROCKY MOUNTAINS', Alpy: 'ALPS',
    Karpaty: ['CARPATHIAN MOUNTAINS', 'Transylvanian Alps'], Pyreneje: 'PYRENEES', Kavkaz: 'CAUCASUS MTS.', Ural: 'URAL MOUNTAINS',
    'Skandinávské pohoří': 'KJØLEN MOUNTAINS', Atlas: 'ATLAS MOUNTAINS', 'Appalačské pohoří': 'APPALACHIAN MTS.',
    'Velké předělové pohoří': 'GREAT DIVIDING RANGE', 'Dračí hory': 'DRAKENSBERG', 'Ťan-šan': 'TIAN SHAN', Altaj: 'ALTAY MOUNTAINS',
    'Kchun-lun-šan': 'KUNLUN MOUNTAINS', 'Tibetská náhorní plošina': 'PLATEAU OF TIBET', Hindúkuš: 'HINDU KUSH',
    'Etiopská vysočina': 'ETHIOPIAN HIGHLANDS', 'Brazilská vysočina': 'BRAZILIAN HIGHLANDS', 'Dekánská plošina': 'DECCAN PLATEAU',
    'Transantarktické pohoří': 'Transantarctic Mountains', Šumava: 'Böhmerwald', Apeniny: 'APPENNINI', 'Dinárské hory': 'Dinaric Alps',
    'Krušné hory': 'Erzgebirge',
    Krkonoše: null, Tatry: null, Jeseníky: null, Beskydy: null, 'Orlické hory': null, 'Českomoravská vrchovina': null,
    'Jizerské hory': null, 'Český les': null, 'Bílé Karpaty': null, Brdy: null,
  },
  plain: {
    'Amazonská nížina': 'AMAZON BASIN', 'Západosibiřská rovina': 'WESTERN SIBERIAN PLAIN', 'Středosibiřská plošina': 'CENTRAL SIBERIAN PLATEAU',
    'Velké planiny': 'GREAT PLAINS', 'Konžská pánev': 'CONGO BASIN', 'Indoganžská nížina': 'GANGES PLAIN',
    'Velká čínská nížina': 'NORTH CHINA PLAIN', 'Laplatská nížina': 'PAMPAS', 'Panonská nížina': 'Alföld',
    'Východoevropská rovina': null, 'Severoněmecká nížina': null, 'Pádská nížina': null, Polabí: null,
    'Hornomoravský úval': null, 'Dolnomoravský úval': null, 'Třeboňská pánev': null,
  },
  desert: {
    Sahara: 'SAHARA', Gobi: 'GOBI DESERT', Kalahari: 'KALAHARI DESERT', Namib: 'NAMIB DESERT', Atacama: 'DESIERTO DE ATACAMA',
    'Arabská poušť': ['RUB’ AL KHALI', 'An Nafud Desert'], 'Velká Viktoriina poušť': 'GREAT VICTORIA DESERT',
    'Velká písečná poušť': 'GREAT SANDY DESERT', Taklamakan: 'TAKLIMAKAN DESERT', Thár: 'THAR DESERT', Karakum: 'GARAGUM DESERT',
  },
}

/** Cuts off needles: the ring runs far out and comes back within a few km, which shows as one fat line. */
function blunt(ring) {
  const km = ([x, y], [u, v]) => 111 * Math.hypot((u - x) * Math.cos(((y + v) * Math.PI) / 360), v - y)
  let r = ring
  for (let i = 0; i < r.length - 3; i++)
    for (let j = r.length - 2; j > i + 1; j--) {
      if (km(r[i], r[j]) > 5) continue
      const loop = r.slice(i, j + 1)
      let [path, area] = [0, 0]
      const [x0, y0] = loop[0]
      const wide = Math.cos((y0 * Math.PI) / 180)
      for (let k = 0; k < loop.length; k++) {
        const [a, b] = [loop[k], loop[(k + 1) % loop.length]]
        path += km(a, b)
        area += (((a[0] - x0) * (b[1] - y0) - (b[0] - x0) * (a[1] - y0)) * wide * 111 * 111) / 2
      }
      if (path > 150 && (2 * Math.abs(area)) / path < 8) {
        r = [...r.slice(0, i + 1), ...r.slice(j + 1)]
        break
      }
    }
  return r
}

/** Rings thinned to what their size can show; specks too small to see are left out. */
function tidy(polys, { parts = 1500, coarsest = 0.08, needles = true } = {}) {
  const [w, s, e, n] = bbox(polys)
  const tolerance = Math.max(0.004, Math.min(coarsest, Math.hypot(e - w, n - s) / parts))
  const size = (r) => Math.abs(r.reduce((sum, [x, y], i) => sum + x * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * y, 0)) / 2
  const ring = (r) => thin(needles ? blunt(r) : r, tolerance).map(([x, y]) => [+x.toFixed(2), +y.toFixed(2)])
  const speck = (r) => size(r) < (4 * tolerance) ** 2
  const biggest = Math.max(...polys.map((p) => size(p[0])))
  return polys.filter((p) => !speck(p[0]) || size(p[0]) === biggest)
    .map(([outer, ...holes]) => [ring(outer), ...holes.filter((h) => !speck(h)).map(ring).filter((h) => h.length > 3)])
    .filter((p) => p[0].length > 3)
}

const out = {}
// Thinning and rounding can make a ring cross itself, which triangulates into stray wedges; mapshaper mends that.
async function mend(polys) {
  const out = await mapshaper.applyCommands('-i in.json -clean gap-width=0 -o out.json format=geojson geojson-type=FeatureCollection precision=0.01', { 'in.json': collection(polys) })
  return JSON.parse(out['out.json']).features.filter((f) => f.geometry).flatMap((f) => polysOf(f.geometry))
}
const add = async (key, polys, detail) => { out[key] = await mend(tidy(await shape(polys), detail)) }
for (const [name, source] of Object.entries(CONTINENTS)) await add(`continent:${name}`, continents[source])
for (const [tables, file] of [[marine, 'ne_10m_geography_marine_polys'], [land, 'ne_10m_geography_regions_polys']]) {
  const features = read(file)
  for (const [kind, table] of Object.entries(tables))
    for (const [name, wanted] of Object.entries(table)) {
      if (!wanted) continue
      const polys = [wanted].flat().flatMap((source) => {
        const found = features.filter((f) => (f.properties.name ?? f.properties.NAME) === source)
        if (!found.length) throw new Error(`${file}: no ${source}`)
        return found.flatMap((f) => polysOf(f.geometry))
      })
      await add(`${kind}:${name}`, polys)
    }
}
// The names of the other place files, drawn more coarsely: there are many, and most are small. Their `shapes` are
// `{kind: {name: source name or list}}`; a name the tables above already drew is left alone. An island that is a whole
// country is left to `areaOf`, which takes the country.
// A long thin lake or island would pass for a needle, so none are cut.
const COARSE = { parts: 500, coarsest: 0.15, needles: false }
const COUNTRY_ISLANDS = [
  'Bahamy', 'Bermudy', 'Cookovy ostrovy', 'Faerské ostrovy', 'Fidži', 'Filipíny', 'Grónsko', 'Guam',
  'Island', 'Jamajka', 'Kapverdy', 'Kiribati', 'Komory', 'Kuba', 'Kypr', 'Madagaskar',
  'Maledivy', 'Malta', 'Marshallovy ostrovy', 'Mauricius', 'Nová Kaledonie', 'Pitcairnovy ostrovy', 'Portoriko', 'Seychely',
  'Svatá Helena', 'Tchaj-wan', 'Tonga', 'Vanuatu',
]
const SOURCES = ['ne_10m_geography_regions_polys', 'ne_10m_geography_marine_polys', 'ne_10m_lakes']
const WATER = ['ocean', 'sea', 'strait', 'trench', 'seafloor', 'lake']
const loaded = {}
const named = (file, source) => (loaded[file] ??= read(file)).filter((f) => (f.properties.name ?? f.properties.NAME) === source)
// Sources that are only a sliver of what they are named after.
const SLIVERS = ['sea:Moře Scotia', 'strait:Drakeův průliv', 'strait:Luzonský průliv']
const listed = new Map(places.map((p) => [`${p.kind}:${p.name}`, p]))
// A lake that lakes.json holds at its point is left to `areaOf`.
const lakes = JSON.parse(fs.readFileSync('public/data/lakes.json', 'utf8'))
const inLakes = ({ lat, lon }) => lakes.some((l) => l.polys.some((p) => contains({ polys: [p], box: bbox([p]) }, lat, lon)))
for (const table of [landShapes, water.shapes ?? {}])
  for (const [kind, names] of Object.entries(table))
    for (const [name, wanted] of Object.entries(names)) {
      const key = `${kind}:${name}`
      if (!wanted || out[key] || !listed.has(key) || SLIVERS.includes(key) || (kind === 'island' && COUNTRY_ISLANDS.includes(name))) continue
      if (kind === 'lake' && inLakes(listed.get(key))) continue
      const files = WATER.includes(kind) ? [SOURCES[1], SOURCES[2], SOURCES[0]] : SOURCES
      const polys = [wanted].flat().flatMap((source) => {
        const file = files.find((f) => named(f, source).length)
        if (!file) throw new Error(`${key}: no source ${source}`)
        return named(file, source).flatMap((f) => polysOf(f.geometry))
      })
      await add(key, polys, COARSE)
      if (!out[key].length) { delete out[key]; console.warn('no visible shape:', key) }
    }

for (const p of places) {
  if (p.added) continue
  const table = marine[p.kind] ?? land[p.kind]
  if (table && p.kind !== 'lake' && !(p.name in table)) console.warn('not in any table:', p.kind, p.name)
}

const json = JSON.stringify(out)
fs.writeFileSync('public/data/areas.json', json)
const sizes = Object.entries(out).map(([k, v]) => [k, JSON.stringify(v).length]).sort((a, b) => b[1] - a[1])
console.log('areas', sizes.length, `${(json.length / 1e3).toFixed(0)} kB`, 'largest', sizes.slice(0, 8))
