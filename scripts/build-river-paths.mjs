// Builds public/data/river-paths.json: the whole course of every searchable river, fetched when one is chosen.
import fs from 'node:fs'
import { thin } from './thin.mjs'

// Place name: Natural Earth names that make up the river, and a box [west, south, east, north] against namesakes.
const RIVERS = {
  Nil: ['Nile', 'El Bahr el Abyad', 'Bahr el Jebel', 'Albert Nile', 'Victoria Nile', 'Rosetta Branch', 'Damietta Branch'],
  Amazonka: ['Amazonas', 'Ucayali'],
  Kongo: ['Congo', 'Lualaba'],
  Niger: ['Niger'],
  Zambezi: ['Zambezi'],
  Oranje: ['Orange'],
  Mississippi: ['Mississippi'],
  Missouri: ['Missouri'],
  Colorado: ['Colorado', [-116, 31, -105, 41]],
  Mackenzie: ['Mackenzie', [-137, 60, -113, 70]],
  Yukon: ['Yukon'],
  Orinoko: ['Orinoco'],
  'Paraná': ['Paraná'],
  Volha: ['Volga', [30, 45, 52, 59]],
  Dunaj: ['Danube', 'Donau', 'Bratul Chillia', 'Bratul Sulina', 'Bratul Sfintu Gheorghe'],
  'Rýn': ['Rhine', 'Rhein', 'Rhin', 'Waal'],
  Labe: ['Elbe', [9, 49.9, 16, 54]],
  Visla: ['Vistula'],
  Odra: ['Oder', [14, 49.5, 18.5, 54]],
  Vltava: ['Vltava'],
  Morava: ['Morava', [16, 48, 18, 50.5]],
  'Ohře': ['Eger'],
  'Sázava': ['Sázava'],
  Dyje: ['Dyje'],
  Svratka: ['Svratka'],
  'Dněpr': ['Dnipro', 'Dnepre'],
  Don: ['Don', [37, 46, 45, 55]],
  Seina: ['Seine'],
  'Temže': ['Thames'],
  'Rhôna': ['Rhône'],
  Tejo: ['Tejo', 'Tajo'],
  'Pád': ['Po'],
  Ob: ['Ob'],
  Jenisej: ['Yenisey', 'Verkhniy Yenisey'],
  Lena: ['Lena'],
  Amur: ['Amur', 'Heilong Jiang'],
  'Irtyš': ['Irtysh', 'Ertis', 'Ertix'],
  'Chuang-che (Žlutá řeka)': ['Huang'],
  'Jang-c’-ťiang (Dlouhá řeka)': ['Yangtze', 'Chang Jiang', 'Jinsha', 'Tongtian', 'Tuotuo'],
  Mekong: ['Mekong', 'Lancang'],
  Ganga: ['Ganges'],
  Indus: ['Indus', 'Shiquan'],
  Brahmaputra: ['Brahmaputra', 'Dihang', 'Yarlung', 'Maquan'],
  Eufrat: ['Euphrates', 'Al Furat', 'Firat'],
  Tigris: ['Tigris', 'Dicle'],
  Murray: ['Murray'],
  Darling: ['Darling'],
  // Natural Earth has this river only down to near Montreal (its North America set adds nothing), so it has no line.
}

const read = (f) => JSON.parse(fs.readFileSync(`raw/${f}.geojson`, 'utf8')).features.filter((f) => f.geometry)
const world = read('ne_10m_rivers_lake_centerlines')
const europe = read('ne_10m_rivers_europe')
const parts = (g) => (g.type === 'LineString' ? [g.coordinates] : g.coordinates)

const out = {}
for (const [river, spec] of Object.entries(RIVERS)) {
  const names = spec.filter((s) => typeof s === 'string')
  const [w, s, e, n] = spec.find(Array.isArray) ?? [-180, -90, 180, 90]
  const inside = ([x, y]) => x >= w && x <= e && y >= s && y <= n
  const pick = (set) => set.filter((f) => names.includes(f.properties.name)).flatMap((f) => parts(f.geometry)).filter((l) => l.every(inside))
  // The European set repeats the big rivers in finer branches; it only fills in those the world set lacks.
  let lines = pick(world)
  if (!lines.length) lines = pick(europe)
  if (!lines.length) throw new Error(`${river}: no line in Natural Earth`)
  out[river] = lines.map((l) => thin(l, 0.006).map((p) => p.map((v) => +v.toFixed(3))))
    .filter((l) => l.length > 1 && l.some((p) => p[0] !== l[0][0] || p[1] !== l[0][1]))
}

const text = JSON.stringify(out)
fs.writeFileSync('public/data/river-paths.json', text)
console.log('river-paths', Object.keys(out).length, `${(text.length / 1e6).toFixed(2)} MB`)
