// Builds public/data/river-paths.json: the whole course of every searchable river, fetched when one is chosen.
import fs from 'node:fs'
import { thin } from './thin.mjs'
import { places } from '../src/places.js'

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

// Rivers whose course is the connected part around the point in src/places.js, which keeps namesakes out.
const MORE = {
  'Loira': ['Loire'], 'Garonna': ['Garonne'], 'Ebro': ['Ebro'], 'Douro': ['Duero'], 'Guadiana': ['Guadiana'], 'Guadalquivir': ['Guadalquivir'],
  'Tibera': ['Tevere', 'Tiber'], 'Arno': ['Arno'], 'Adiže': ['Adige'], 'Sáva': ['Sava'], 'Prut': ['Prut'],
  'Drina': ['Drina'], 'Neretva': ['Neretva'], 'Váh': ['Váh'], 'Hron': ['Hron'], 'Inn': ['Inn'], 'Isar': ['Isar'],
  'Mosela': ['Mosel'], 'Mohan': ['Main'], 'Máza': ['Maas'], 'Vezera': ['Weser'], 'Lužická Nisa': ['Luzicka Nisa', 'Lusatian Neisse'], 'Varta': ['Warta'],
  'Bug': ['Bug'], 'Dněstr': ['Dniester'], 'Desna': ['Desna'], 'Západní Dvina': ['Zapadnaya Dvina', 'Daugava'],
  'Severní Dvina': ['Severnaya Dvina'], 'Pečora': ['Pechora'], 'Kama': ['Kama'], 'Oka': ['Oka'], 'Něva': ['Neva'],
  'Kubáň': ['Kuban'], 'Ural': ['Ural'], 'Shannon': ['Shannon'], 'Svitava': ['Svitava'], 'Úhlava': ['Úhlava', 'Uhlava'], 'Amudarja': ['Amu  Darya'],
  'Syrdarja': ['Syr  Darya'], 'Ili': ['Ile'], 'Tarim': ['Tarim'], 'Kolyma': ['Kolyma'], 'Indigirka': ['Indigirka'], 'Angara': ['Angara'],
  'Dolní Tunguzka': ['Lower Tunguska'], 'Podkamenná Tunguska': ['Podkamennaya Tunguska'], 'Aldan': ['Aldan'], 'Viljuj': ['Vilyuy'], 'Tobol': ['Tobol'],
  'Išim': ['Ishim', 'Esil'], 'Selenga': ['Selenga'], 'Sungari': ['Songhua'], 'Ussuri': ['Ussuri', 'Wusuli'], 'Si-ťiang (Západní řeka)': ['Xi', 'Xun', 'Hongshui'],
  'Chuaj-che': ['Huai'], 'Jalu': ['Yalu'], 'Iravadi': ['Ayeyarwady', 'Irrawaddy'], 'Salwin': ['Salween', 'Nu'], 'Čao Praja': ['Chao Phraya'],
  'Gódávarí': ['Godävari'], 'Krišna': ['Krishna'], 'Narmada': ['Narmada'], 'Jamuna': ['Yamuna'], 'Satladž': ['Sutlej'], 'Jordán': ['Jordan'],
  'Kura': ['Kura'], 'Araks': ['Aras'], 'Kizilirmak': ['Kiz?lirmak'], 'Helmand': ['Helmand'], 'Šatt al-Arab': ['Shatt al Arab'],
  'Kamčatka': ['Kamchatka'], 'Modrý Nil': ['El Bahr el Azraq', 'Blue Nile', 'Abay'], 'Bílý Nil': ['El Bahr el Abyad'], 'Senegal': ['Sénégal'],
  'Gambie': ['Gambia'], 'Volta': ['Volta'], 'Benue': ['Benue', 'Bénoué'], 'Ubangi': ['Ubangi'], 'Kasai': ['Kasai'], 'Limpopo': ['Limpopo'],
  'Okavango': ['Okavango', 'Cubango'], 'Vaal': ['Vaal'], 'Šari': ['Chari'], 'Džuba': ['Jubba'], 'Šibelli': ['Shebele', 'Shabeelle'],
  'Ruvuma': ['Ruvuma'], 'Kunene': ['Cunene'], 'Ogooué': ['Ogooué'], 'Rio Grande': ['Rio Grande'], 'Columbia': ['Columbia'], 'Arkansas': ['Arkansas'],
  'Red River': ['Red'], 'Ohio': ['Ohio'], 'Tennessee': ['Tennessee'], 'Hudson': ['Hudson'], 'Yellowstone': ['Yellowstone'],
  'Fraser': ['Fraser'], 'Nelson': ['Nelson'], 'Saskatchewan': ['Saskatchewan'], 'Athabasca': ['Athabasca'], 'Peace': ['Peace'],
  'Sacramento': ['Sacramento'], 'Madeira': ['Madeira'], 'Rio Negro': ['Negro'], 'Tapajós': ['Tapajós'], 'Xingu': ['Xingu'], 'Tocantins': ['Tocantins'],
  'Araguaia': ['Araguaia'], 'Putumayo': ['Putumayo'], 'Juruá': ['Juruá'], 'Purus': ['Purús'], 'Marañón': ['Marañón'],
  'São Francisco': ['São  Francisco'], 'Uruguay': ['Uruguay'], 'Pilcomayo': ['Pilcomayo'], 'Magdalena': ['Magdalena'], 'Sepik': ['Sepik'],
  'Červená řeka': ['Hong'],
}

// Rivers that Natural Earth lacks or has only in part, from OpenStreetMap (ODbL, scripts/fetch-raw.sh), by Wikidata id.
const OSM = {
  Jizera: 'Q582675', Berounka: 'Q827033', 'Lužnice': 'Q279943', Otava: 'Q1507602', 'Bečva': 'Q854608', Opava: 'Q577026', Jihlava: 'Q1598984',
  Orlice: 'Q45653', 'Mže': 'Q704800', Radbuza: 'Q1503349', Paraguay: 'Q179396', Vardar: 'Q189596', 'Ipeľ': 'Q748872', 'Rába': 'Q182138',
  Murrumbidgee: 'Q475597',
  // Natural Earth has only a part of these.
  'Dráva': 'Q171009', Tisa: 'Q134350', Snake: 'Q272074', 'Němen': 'Q5622', 'Pripjať': 'Q157042', Marica: 'Q204347',
}

const read = (f) => JSON.parse(fs.readFileSync(`raw/${f}.geojson`, 'utf8')).features.filter((f) => f.geometry)
const world = read('ne_10m_rivers_lake_centerlines')
const europe = read('ne_10m_rivers_europe')
const parts = (g) => (g.type === 'LineString' ? [g.coordinates] : g.coordinates)
const simplify = (lines, tolerance) => lines.map((l) => thin(l, tolerance).map((p) => p.map((v) => +v.toFixed(3))))
  .filter((l) => l.length > 1 && l.some((p) => p[0] !== l[0][0] || p[1] !== l[0][1]))

/** Vertices in cells, to ask quickly whether a point is close to any of them. */
function index(lines, reach) {
  const cells = new Map()
  const add = (line) => {
    for (const [x, y] of line) {
      const key = `${Math.floor(x / reach)},${Math.floor(y / reach)}`
      if (!cells.has(key)) cells.set(key, [])
      cells.get(key).push([x, y])
    }
  }
  lines.forEach(add)
  const near = ([x, y]) => {
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        if (cells.get(`${Math.floor(x / reach) + i},${Math.floor(y / reach) + j}`)?.some(([a, b]) => Math.hypot(a - x, b - y) <= reach)) return true
    return false
  }
  return { add, near }
}
const share = (line, set) => line.filter((p) => set.near(p)).length / line.length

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
  out[river] = simplify(lines, 0.006)
}

const place = (name) => places.find((p) => p.kind === 'river' && p.name === name)
for (const [river, names] of Object.entries(MORE)) {
  const pick = (set) => set.filter((f) => names.includes(f.properties.name)).flatMap((f) => parts(f.geometry))
  const all = pick(world)
  const have = index(all, 0.08)
  all.push(...pick(europe).filter((l) => share(l, have) < 0.4))
  const p = place(river)
  if (!p || !all.length) throw new Error(`${river}: no point or no line`)
  const off = (l) => Math.min(...l.map(([x, y]) => Math.hypot((x - p.lon) * Math.cos((p.lat * Math.PI) / 180), y - p.lat)))
  const first = all.reduce((a, b) => (off(b) < off(a) ? b : a))
  const course = [first]
  const reached = index(course, 0.3)
  let rest = all.filter((l) => l !== first)
  for (let grew = true; grew;) {
    grew = false
    rest = rest.filter((l) => {
      // An end of one piece close to the other joins them.
      const joins = reached.near(l[0]) || reached.near(l.at(-1)) || (() => { const own = index([l], 0.3); return course.some((c) => own.near(c[0]) || own.near(c.at(-1))) })()
      if (joins) { course.push(l); reached.add(l); grew = true }
      return !joins
    })
  }
  out[river] = simplify(course, 0.006)
}

/** Joins ways that share an end, so that simplifying works on whole stretches. */
function chain(ways) {
  const key = (p) => p.join()
  const rest = [...ways]
  const lines = []
  while (rest.length) {
    const line = rest.pop()
    for (let grew = true; grew;) {
      grew = false
      for (let i = rest.length - 1; i >= 0; i--) {
        const way = rest[i]
        const [a, b, c, d] = [key(line[0]), key(line.at(-1)), key(way[0]), key(way.at(-1))]
        if (b === c) line.push(...way.slice(1))
        else if (b === d) line.push(...way.slice(0, -1).reverse())
        else if (a === d) line.unshift(...way.slice(0, -1))
        else if (a === c) line.unshift(...way.slice(1).reverse())
        else continue
        rest.splice(i, 1)
        grew = true
      }
    }
    lines.push(line)
  }
  return lines
}
const relations = fs.readdirSync('raw/osm-rivers').filter((f) => f.endsWith('.json'))
  .flatMap((f) => JSON.parse(fs.readFileSync(`raw/osm-rivers/${f}`, 'utf8')).elements)
const fine = {}
for (const [river, id] of Object.entries(OSM)) {
  const relation = relations.find((r) => r.tags.wikidata === id)
  if (!relation) throw new Error(`${river}: not in raw/osm-rivers`)
  const ways = relation.members.filter((m) => m.type === 'way' && m.role !== 'side_stream' && m.geometry).map((m) => m.geometry.map((p) => [p.lon, p.lat]))
  const lines = chain(ways)
  out[river] = simplify(lines, 0.006)
  fine[river] = simplify(lines, 0.002)
}

const text = JSON.stringify(out)
fs.writeFileSync('public/data/river-paths.json', text)
console.log('river-paths', Object.keys(out).length, `${(text.length / 1e6).toFixed(2)} MB`)

// The maps must draw a line wherever a river is named: lines they lack are added, and named ones get a rank
// that src/paint.js draws at the zoom of the name (5 on every map with rivers, 6 for names shown only close up).
for (const [file, detail] of [['public/data/rivers.json', false], ['public/data/detail/rivers.json', true]]) {
  const drawn = JSON.parse(fs.readFileSync(file, 'utf8')).filter((r) => !r.added)
  const have = index(drawn.flatMap((r) => r.lines), 0.1)
  const added = []
  for (const [river, lines] of Object.entries(out)) {
    const rank = place(river)?.rank >= 6 ? 6 : 5
    const course = index(lines, 0.1)
    for (const r of drawn) if (r.rank > rank && r.lines.every((l) => share(l, course) >= 0.7)) r.rank = rank
    const missing = fine[river] ? (detail ? fine[river] : lines) : lines.filter((l) => share(l, have) < 0.5)
    if (missing.length) added.push({ rank, name: river, lines: missing, added: true })
  }
  const json = JSON.stringify([...drawn, ...added])
  fs.writeFileSync(file, json)
  console.log(file, added.length, 'rivers added', `${(json.length / 1e6).toFixed(2)} MB`)
}
