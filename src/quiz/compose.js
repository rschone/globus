// A whole set from theme, region, level and count. No DOM, deterministic by seed (question ids aside).
import { fold } from '../geo.js'
import { places, stateOf } from '../places.js'
import records from '../records/index.js'
import { ARGUED, ASKS, HEMISPHERES, ONE_STATE_PEAKS, capitals, cluesFor, distance, fromHemisphere, fromPlace, fromRecord, names, orderFromRecord, orderPlaces, orderQuestion } from './make.js'
import { newId, shuffled, validateSet } from './model.js'

export const THEMES = [
  { id: 'mix', name: 'Mix' }, { id: 'states', name: 'Státy a hlavní města' }, { id: 'mountains', name: 'Hory a pohoří' },
  { id: 'water', name: 'Řeky a jezera' }, { id: 'seas', name: 'Moře a oceány' }, { id: 'islands', name: 'Ostrovy a poloostrovy' },
  { id: 'lowlands', name: 'Pouště a nížiny' },
]
export const REGIONS = [
  { id: 'world', name: 'Celý svět' }, { id: 'europe', name: 'Evropa' }, { id: 'asia', name: 'Asie' }, { id: 'africa', name: 'Afrika' },
  { id: 'north', name: 'Severní Amerika' }, { id: 'south', name: 'Jižní Amerika' }, { id: 'oceania', name: 'Austrálie a Oceánie' },
  { id: 'czech', name: 'Česko' },
]
export const LEVELS = [{ id: 'easy', name: 'Lehčí' }, { id: 'hard', name: 'Těžší' }]
export const MOST = 20

const KINDS = {
  countries: ['country'], cities: ['city'], mountains: ['peak', 'range'], water: ['river', 'lake'], seas: ['sea', 'ocean', 'strait'],
  islands: ['island', 'peninsula'], lowlands: ['desert', 'plain', 'basin'],
}

/*
 * Places are sorted into regions by hand, so that nothing on a border is asked about as part of one continent.
 * [known to a sixth grader, added for the harder level]; `both` belong to the whole world only.
 */
const POOL = {
  europe: {
    countries: ['Německo|Polsko|Slovensko|Rakousko|Francie|Itálie|Španělsko|Spojené království|Řecko|Maďarsko|Švýcarsko|Norsko|Švédsko|Portugalsko', 'Nizozemsko|Belgie|Dánsko|Finsko|Irsko|Chorvatsko|Slovinsko|Rumunsko|Bulharsko|Ukrajina|Island|Srbsko|Litva|Lotyšsko|Estonsko|Bělorusko|Albánie'],
    cities: ['Londýn|Paříž|Berlín|Řím|Madrid|Vídeň|Bratislava|Varšava|Budapešť|Atény|Lisabon|Moskva', 'Oslo|Stockholm|Helsinky|Kodaň|Dublin|Kyjev|Brusel|Amsterdam|Bělehrad|Sofie|Bukurešť|Záhřeb|Reykjavík|Lublaň|Bern|Vilnius|Riga|Tallinn'],
    mountains: ['Alpy|Pyreneje|Karpaty|Mont Blanc', 'Apeniny|Skandinávské pohoří|Dinárské hory|Balkán (Stara planina)|Etna|Vesuv|Matterhorn|Gerlachovský štít|Olymp'],
    water: ['Dunaj|Volha|Rýn|Labe', 'Seina|Temže|Visla|Odra|Dněpr|Don|Rhôna|Pád|Tejo|Ladožské jezero|Oněžské jezero|Balaton|Vänern|Ženevské jezero'],
    seas: ['Baltské moře|Severní moře|Jaderské moře', 'Norské moře|Biskajský záliv|Lamanšský průliv|Tyrhénské moře|Jónské moře'],
    islands: ['Island|Velká Británie|Irsko|Sicílie|Skandinávský poloostrov|Pyrenejský poloostrov|Apeninský poloostrov|Balkánský poloostrov', 'Sardinie|Korsika|Kréta|Špicberky|Krym|Jutský poloostrov'],
    lowlands: ['Východoevropská rovina|Severoevropská nížina|Panonská nížina', 'Francouzská nížina|Pádská nížina|Polabí'],
  },
  asia: {
    countries: ['Čína|Indie|Japonsko|Mongolsko|Vietnam|Thajsko|Írán|Saúdská Arábie|Izrael', 'Pákistán|Irák|Jižní Korea|Severní Korea|Nepál|Afghánistán|Sýrie|Filipíny|Malajsie|Uzbekistán|Bangladéš|Kambodža|Jemen|Jordánsko'],
    cities: ['Tokio|Peking|Dillí|Bangkok|Soul', 'Šanghaj|Bombaj|Teherán|Bagdád|Kábul|Káthmándú|Hanoj|Manila|Rijád|Damašek|Ulánbátar|Singapur|Dubaj'],
    mountains: ['Himálaj|Mount Everest|Ťan-šan', 'K2|Altaj|Kchun-lun-šan|Hindúkuš|Pamír|Karákóram|Fudži|Zagros|Kančendženga'],
    water: ['Jang-c’-ťiang (Dlouhá řeka)|Ganga|Indus|Bajkal', 'Chuang-che (Žlutá řeka)|Mekong|Ob|Jenisej|Lena|Amur|Eufrat|Tigris|Brahmaputra|Balchaš'],
    seas: ['Arabské moře|Japonské moře|Bengálský záliv', 'Ochotské moře|Jihočínské moře|Východočínské moře|Žluté moře|Perský záliv|Andamanské moře'],
    islands: ['Japonské ostrovy|Arabský poloostrov|Přední Indie|Kamčatka|Srí Lanka (Cejlon)', 'Sumatra|Borneo (Kalimantan)|Jáva|Honšú|Tchaj-wan|Korejský poloostrov|Malajský poloostrov|Zadní Indie|Sachalin|Luzon'],
    lowlands: ['Gobi|Arabská poušť|Západosibiřská rovina', 'Taklamakan|Thár|Karakum|Rub al-Chálí|Kyzylkum|Indoganžská nížina|Velká čínská nížina|Mezopotámská nížina|Turanská nížina'],
  },
  africa: {
    countries: ['Maroko|Alžírsko|Libye|Súdán|Keňa|Jihoafrická republika|Nigérie|Madagaskar|Etiopie', 'Tunisko|Mali|Niger|Čad|Angola|Tanzanie|Namibie|Somálsko|Mauritánie|Ghana|Kamerun|Mosambik|Botswana|Zambie'],
    cities: ['Káhira|Nairobi|Kapské Město', 'Lagos|Dakar|Addis Abeba|Rabat|Kinshasa|Alžír|Tunis|Tripolis|Johannesburg|Abuja'],
    mountains: ['Atlas|Kilimandžáro|Dračí hory', 'Etiopská vysočina|Mount Kenya|Ahaggar|Tibesti|Margherita (Mount Stanley)'],
    water: ['Nil|Kongo|Niger|Viktoriino jezero', 'Zambezi|Oranje|Limpopo|Tanganika|Malawi|Čadské jezero'],
    seas: ['Guinejský záliv', 'Mosambický průliv|Adenský záliv'],
    islands: ['Madagaskar|Somálský poloostrov', 'Kapverdy'],
    lowlands: ['Sahara|Kalahari|Namib', 'Libyjská poušť|Konžská pánev|Čadská pánev'],
  },
  north: {
    countries: ['Spojené státy|Kanada|Mexiko|Kuba', 'Guatemala|Panama|Jamajka|Kostarika|Nikaragua|Honduras|Haiti|Dominikánská republika'],
    cities: ['New York|Washington|Los Angeles', 'Chicago|San Francisco|Ottawa|Vancouver|Havana|Anchorage|Mexico'],
    mountains: ['Skalnaté hory|Appalačské pohoří|Denali', 'Kaskádové pohoří|Sierra Nevada|Mount Logan|Pico de Orizaba|Popocatépetl'],
    water: ['Mississippi|Missouri|Hořejší jezero|Colorado|Michiganské jezero', 'Mackenzie|Yukon|Rio Grande|Řeka svatého Vavřince|Huronské jezero|Erijské jezero|Ontario|Velké Medvědí jezero|Velké Otročí jezero|Winnipeg'],
    seas: ['Mexický záliv|Hudsonův záliv', 'Labradorské moře|Baffinovo moře|Kalifornský záliv|Aljašský záliv'],
    islands: ['Grónsko|Kuba|Florida', 'Baffinův ostrov|Newfoundland|Yucatánský poloostrov|Labrador|Kalifornský poloostrov|Viktoriin ostrov'],
    lowlands: ['Velké planiny', 'Mississippská nížina|Sonorská poušť'],
  },
  south: {
    countries: ['Brazílie|Argentina|Chile|Peru', 'Kolumbie|Venezuela|Bolívie|Ekvádor|Paraguay|Uruguay|Guyana|Surinam'],
    cities: ['Rio de Janeiro|Buenos Aires|Lima', 'Brasília|Bogotá|Santiago de Chile|Quito|Ushuaia|Caracas'],
    mountains: ['Andy|Aconcagua', 'Brazilská vysočina|Guyanská vysočina|Chimborazo|Huascarán|Ojos del Salado'],
    water: ['Amazonka|Titicaca|Orinoko|Paraná', 'São Francisco|Magdalena|Madeira|Rio Negro'],
    seas: ['', ''],
    islands: ['Ohňová země', 'Falklandy'],
    lowlands: ['Amazonská nížina|Atacama', 'Laplatská nížina|Patagonská poušť|Gran Chaco|Pampa|Orinocká nížina (Llanos)'],
  },
  oceania: {
    countries: ['Austrálie|Nový Zéland', 'Fidži|Vanuatu|Samoa|Tonga'],
    cities: ['Sydney|Canberra', 'Melbourne|Perth|Auckland|Wellington|Darwin|Port Moresby|Suva'],
    mountains: ['Mount Kosciuszko', 'Velké předělové pohoří|Mount Cook|Jižní Alpy|Mauna Kea'],
    water: ['Murray', 'Darling|Eyreovo jezero'],
    seas: ['Korálové moře|Tasmanovo moře', 'Velký australský záliv'],
    islands: ['Tasmánie|Severní ostrov|Jižní ostrov', 'Nová Kaledonie|Fidži|Šalomounovy ostrovy|Polynésie|Mikronésie|Melanésie|Arnhemská země|Yorský poloostrov'],
    lowlands: ['Velká Viktoriina poušť|Velká písečná poušť', 'Simpsonova poušť'],
  },
  czech: {
    countries: ['', ''],
    cities: ['Praha|Brno|Ostrava|Plzeň|Liberec|Olomouc|České Budějovice', 'Hradec Králové|Pardubice|Zlín|Jihlava|Karlovy Vary|Ústí nad Labem|Český Krumlov|Znojmo|Cheb|Kutná Hora|Tábor|Opava'],
    mountains: ['Krkonoše|Šumava|Sněžka|Praděd|Krušné hory|Beskydy|Jeseníky', 'Orlické hory|Jizerské hory|Českomoravská vrchovina|Český les|Bílé Karpaty|Brdy|Říp|Ještěd|Lysá hora|Klínovec|Radhošť|Plechý|Králický Sněžník'],
    water: ['Vltava|Labe|Morava|Ohře|Lipno|Rožmberk|Orlík|Máchovo jezero', 'Sázava|Dyje|Odra|Svratka|Berounka|Otava|Lužnice|Jihlava'],
    seas: ['', ''],
    islands: ['', ''],
    lowlands: ['Polabí|Hornomoravský úval|Třeboňská pánev', 'Dolnomoravský úval|Českobudějovická pánev|Plzeňská pánev|Mostecká pánev'],
  },
}
// On a border between two continents, or around none: asked about only in the whole world.
const BOTH = {
  countries: ['Rusko|Egypt|Turecko', 'Kazachstán|Indonésie'],
  cities: ['Istanbul', 'Ankara'],
  mountains: ['Ural|Kavkaz', 'Elbrus|Puncak Jaya'],
  water: ['Kaspické moře', 'Ural'],
  seas: ['Tichý oceán|Atlantský oceán|Indický oceán|Středozemní moře|Černé moře|Rudé moře|Karibské moře', 'Severní ledový oceán|Jižní oceán|Egejské moře|Barentsovo moře|Beringovo moře|Gibraltarský průliv|Sargasové moře'],
  islands: ['Nová Guinea|Havajské ostrovy|Galapágy|Kanárské ostrovy', 'Kypr|Malá Asie|Britské ostrovy|Aleuty|Velikonoční ostrov'],
  lowlands: ['', ''],
}

// Every continent whose shores a sea, gulf or strait of the pools touches.
const SHORES = Object.fromEntries(Object.entries({
  europe: 'Baltské moře|Severní moře|Jaderské moře|Norské moře|Biskajský záliv|Lamanšský průliv|Tyrhénské moře|Jónské moře|Barentsovo moře',
  asia: 'Japonské moře|Bengálský záliv|Ochotské moře|Jihočínské moře|Východočínské moře|Žluté moře|Perský záliv|Andamanské moře',
  africa: 'Guinejský záliv|Mosambický průliv',
  north: 'Mexický záliv|Hudsonův záliv|Labradorské moře|Baffinovo moře|Kalifornský záliv|Aljašský záliv',
  oceania: 'Korálové moře|Tasmanovo moře|Velký australský záliv',
  'asia africa': 'Arabské moře|Adenský záliv|Rudé moře',
  'europe asia': 'Černé moře|Egejské moře',
  'europe asia africa': 'Středozemní moře',
  'europe africa': 'Gibraltarský průliv',
  'north south': 'Karibské moře',
  'asia north': 'Beringovo moře',
  'europe asia north': 'Severní ledový oceán',
  'europe africa north south': 'Atlantský oceán',
  'asia north south oceania': 'Tichý oceán',
  'africa asia oceania': 'Indický oceán',
  '': 'Sargasové moře|Jižní oceán',
}).flatMap(([where, list]) => list.split('|').map((name) => [name, where ? where.split(' ') : []])))

// Names that something else of the same sort bears on another continent, so as a wrong answer there they would be right.
const NAMESAKES = {
  'Sierra Nevada': ['europe'], Colorado: ['south'], 'Rio Grande': ['south'], 'Jižní Alpy': ['europe'], Olymp: ['north', 'asia'],
  'Mount Cook': ['north'], Tripolis: ['europe', 'asia'], Perth: ['europe'],
  'Severní ostrov': ['europe', 'asia', 'africa', 'north', 'south'], 'Jižní ostrov': ['europe', 'asia', 'africa', 'north', 'south'],
}

/** The continents a place of the pools lies on or is washed by, or where a namesake of it does. */
export function continentsOf(name, kind) {
  const group = Object.keys(KINDS).find((g) => KINDS[g].includes(kind))
  const own = group === 'seas' && SHORES[name] ? SHORES[name] : Object.keys(POOL).filter((id) => id !== 'czech' && POOL[id][group]?.join('|').split('|').includes(name))
  return [...own, ...(NAMESAKES[name] ?? [])]
}

/** Every place name of the pools with its kinds, for the tests. */
export const poolNames = () => [...Object.values(POOL), BOTH].flatMap((region) =>
  Object.entries(region).flatMap(([group, rows]) => rows.join('|').split('|').filter(Boolean).map((name) => ({ name, kinds: KINDS[group] }))))

const groupsOf = (theme) => (theme === 'mix' ? Object.keys(KINDS) : theme === 'states' ? ['countries', 'cities'] : [theme])

function find(name, group, data) {
  if (group === 'countries') {
    const c = data.countries.find((x) => x.name === name)
    return c && { name, kind: 'country', lat: c.lat, lon: c.lon, rank: c.rank }
  }
  // A name may be both, such as the Ural river and mountains: the group says which is meant.
  return places.find((p) => !p.dup && p.name === name && KINDS[group].includes(p.kind))
}

/** The places of a choice, each once. */
function subjects({ theme, region, level }, data) {
  const regions = region === 'world' ? [...Object.entries(POOL).filter(([id]) => id !== 'czech').map(([, r]) => r), BOTH] : [POOL[region]]
  const named = (rows) => rows.join('|').split('|').filter(Boolean)
  return groupsOf(theme).flatMap((group) => {
    const known = named(regions.map((r) => r[group][0]))
    const more = named(regions.map((r) => r[group][1]))
    // The harder level does without the best known, unless too little would be left.
    const rows = level === 'easy' ? known : more.length >= ENOUGH ? more : [...more, ...known]
    return rows.map((name) => find(name, group, data)).filter(Boolean)
  })
}
const ENOUGH = 8

// Record lists by theme: [for the easier level too, harder only]. World lists are never used for one continent.
const LISTS = {
  world: {
    states: [['largest-countries', 'smallest-countries', 'populous-countries'], ['most-neighbours', 'northernmost-capitals', 'southernmost-capitals', 'highest-capitals', 'largest-cities']],
    mountains: [['highest-mountains'], ['highest-volcanoes', 'longest-ranges']],
    water: [['longest-rivers', 'deepest-lakes', 'largest-lakes'], ['river-discharge', 'highest-waterfalls']],
    seas: [['oceans-area'], ['oceans-depth', 'deepest-trenches', 'largest-seas']],
    islands: [['largest-islands'], ['largest-peninsulas']],
    lowlands: [['largest-deserts'], ['lowest-places']],
  },
  czech: {
    states: [['czech-cities'], ['czech-extreme-points']],
    mountains: [['highest-mountains-czechia'], []],
    water: [['czech-rivers', 'czech-ponds'], ['czech-lakes']],
  },
}
const listsFor = ({ theme, region, level }) => {
  const mine = LISTS[region]
  if (!mine) return []
  const ids = Object.entries(mine).filter(([id]) => theme === 'mix' || id === theme).flatMap(([, [easy, more]]) => (level === 'easy' ? easy : [...easy, ...more]))
  return records.filter((l) => ids.includes(l.id))
}

// Country names that do not go after "státu".
const OF = { 'Spojené státy': 'Spojených států', 'Spojené království': 'Spojeného království' }

const option = (p) => ({ text: p.name, lat: p.lat, lon: p.lon })
const choice = (text, answer, wrong, key, map = 'political') => {
  const options = shuffled([answer, ...wrong].map(option), `${key}|order`)
  return {
    id: newId(), type: 'choice', text, map, names: false, explain: '', seconds: null, options,
    correct: options.findIndex((o) => o.text === answer.name),
  }
}

// States on two continents still need wrong capitals from one.
const NEAREST = { Rusko: 'europe', Egypt: 'africa', Turecko: 'asia', 'Kazachstán': 'asia', 'Indonésie': 'asia' }
const regionOf = (group, name) => Object.keys(POOL).find((id) => POOL[id][group]?.join('|').split('|').includes(name))
const inRegion = (region, group, data) => POOL[region][group].join('|').split('|').filter(Boolean).map((name) => find(name, group, data)).filter(Boolean)

function capitalQuestion(country, capital, data, byState, key) {
  if (names(country.name, capital.name) || names(capital.name, country.name)) return null
  // Wrong answers from the same part of the world, or the right one stands out.
  const region = NEAREST[country.name] ?? regionOf('countries', country.name)
  if (!region) return null
  const others = inRegion(region, 'cities', data).filter((c) => c.capital && c.name !== capital.name && [...byState.values()].some((l) => l.includes(c)))
  const wrong = shuffled(others, key).slice(0, 3)
  return wrong.length < 2 ? null : choice(`Jaké je hlavní město ${OF[country.name] ?? `státu ${country.name}`}?`, capital, wrong, key)
}

// The noun before a name, and how to ask which of several lies somewhere.
const NOUN = {
  country: ['stát', 'Který z těchto států leží'], city: ['město', 'Které z těchto měst leží'], peak: ['hora', 'Která z těchto hor stojí'],
  range: ['pohoří', 'Které z těchto pohoří leží'], river: ['řeka', 'Která z těchto řek teče'], lake: ['jezero', 'Které z těchto jezer leží'],
  desert: ['poušť', 'Která z těchto pouští leží'], plain: ['nížina', 'Která z těchto nížin leží'], island: ['ostrov', 'Který z těchto ostrovů leží'],
  peninsula: ['poloostrov', 'Který z těchto poloostrovů leží'], sea: ['moře', 'Které z těchto moří omývá břehy'],
}
const IN = {
  europe: ['v Evropě', 'Evropy', 'Evropa'], asia: ['v Asii', 'Asie', 'Asie'], africa: ['v Africe', 'Afriky', 'Afrika'],
  north: ['v Severní Americe', 'Severní Ameriky', 'Severní Amerika'], south: ['v Jižní Americe', 'Jižní Ameriky', 'Jižní Amerika'],
  oceania: ['v Austrálii a Oceánii', 'Austrálie a Oceánie', 'Austrálie a Oceánie'],
}
const CONTINENT_PLACE = { oceania: 'Austrálie' }
const groupOf = (kind) => Object.keys(KINDS).find((g) => KINDS[g].includes(kind))
const ARCHIPELAGOS = [
  'Japonské ostrovy', 'Šalomounovy ostrovy', 'Fidži', 'Kapverdy', 'Polynésie', 'Mikronésie', 'Melanésie', 'Nová Kaledonie', 'Špicberky', 'Falklandy',
]
const NOT_LAKES = ['Lipno', 'Orlík', 'Slapy', 'Rožmberk', 'Máchovo jezero']

/** The question with a word for the group that is true of every option. */
function whichOf(kind, options, where, shore) {
  const named = options.map((o) => o.name)
  if (kind === 'sea') return named.every((n) => n.includes('moře')) ? `Které z těchto moří omývá břehy ${shore}?` : `Která z těchto vodních ploch omývá břehy ${shore}?`
  if (kind === 'lake' && named.some((n) => NOT_LAKES.includes(n))) return `Která z těchto vodních ploch leží ${where}?`
  if (kind === 'plain' && !named.every((n) => /nížina|rovina/.test(n))) return `Které z těchto území leží ${where}?`
  if (kind === 'range' && named.some((n) => n.includes('vysočina'))) return `Která z těchto horských oblastí leží ${where}?`
  if (kind === 'island' && named.some((n) => ARCHIPELAGOS.includes(n))) return `Které z těchto ostrovů či souostroví leží ${where}?`
  return `${NOUN[kind][1]} ${where}?`
}

const withNoun = (p) => {
  const noun = NOUN[p.kind]?.[0]
  // A plain may be a valley or a basin, and these islands are a group.
  return !noun || p.kind === 'plain' || ARCHIPELAGOS.includes(p.name) || fold(p.name).includes(fold(noun)) ? p.name : `${noun} ${p.name}`
}
// Islands far out in an ocean are not plainly part of a continent.
const FAR = ['Grónsko', 'Island', 'Havajské ostrovy', 'Galapágy', 'Falklandy', 'Velikonoční ostrov', 'Kapverdy', 'Polynésie', 'Mikronésie', 'Melanésie', 'Špicberky']

function continentQuestion(p, key) {
  const home = regionOf(groupOf(p.kind), p.name)
  if (!IN[home] || FAR.includes(p.name) || NAMESAKES[p.name] || !NOUN[p.kind] || p.kind === 'sea') return null
  const at = (id) => {
    const c = places.find((x) => x.kind === 'continent' && x.name === (CONTINENT_PLACE[id] ?? IN[id][2]))
    return { name: IN[id][2], lat: c.lat, lon: c.lon }
  }
  const wrong = shuffled(Object.keys(IN).filter((id) => id !== home), key).slice(0, 3).map(at)
  return choice(`Na kterém světadílu ${p.kind === 'river' ? 'teče' : 'leží'} ${withNoun(p)}?`, at(home), wrong, key, 'terrain')
}

// Plainly not in Czechia.
const ABROAD = {
  river: 'Seina|Temže|Pád|Tejo|Don|Rhôna|Volha', city: 'Vídeň|Bratislava|Drážďany|Mnichov|Krakov|Varšava|Budapešť|Berlín',
  peak: 'Etna|Vesuv|Olymp|Matterhorn|Mont Blanc|Gerlachovský štít', range: 'Alpy|Pyreneje|Apeniny|Kavkaz|Atlas|Dinárské hory',
  lake: 'Balaton|Ženevské jezero|Ladožské jezero|Vänern', plain: 'Panonská nížina|Francouzská nížina|Pádská nížina|Východoevropská rovina',
}

/** "Which of these lies here?": one from the region, the others plainly from elsewhere. */
function whichQuestion(p, region, data, key) {
  const group = groupOf(p.kind)
  if (!NOUN[p.kind] || FAR.includes(p.name)) return null
  const czech = region === 'czech'
  const home = czech ? 'czech' : regionOf(group, p.name)
  if (!czech && !IN[home]) return null
  const others = czech
    ? (ABROAD[p.kind]?.split('|') ?? []).map((name) => places.find((x) => !x.dup && x.name === name && x.kind === p.kind)).filter(Boolean)
    : Object.keys(IN).filter((id) => id !== home).flatMap((id) => inRegion(id, group, data)).filter((x) => x.kind === p.kind && !FAR.includes(x.name) && !continentsOf(x.name, x.kind).includes(home))
  const wrong = shuffled(others, key).slice(0, 3)
  if (wrong.length < 3) return null
  const ask = czech && p.kind === 'river' ? 'Která z těchto řek teče Českem?'
    : whichOf(p.kind, [p, ...wrong], czech ? 'v Česku' : IN[home][0], IN[home]?.[1])
  return choice(ask, p, wrong, key, p.kind === 'city' || p.kind === 'country' ? 'political' : 'terrain')
}

/** "In which state is this city or peak?", only where one state is beyond doubt. */
function stateQuestion(p, data, key) {
  const clear = p.kind === 'peak' ? ONE_STATE_PEAKS.includes(p.name) : p.kind === 'city' && !p.capital
  const state = clear && stateOf(p, data)
  const country = state && data.countries.find((c) => c.name === state)
  const region = country && (NEAREST[state] ?? regionOf('countries', state))
  if (!region || region === 'czech' || ARGUED.includes(state) || names(state, p.name) || names(p.name, state)) return null
  const wrong = shuffled(inRegion(region, 'countries', data).filter((c) => c.name !== state), key).slice(0, 3)
  return wrong.length < 3 ? null : choice(`Ve kterém státě ${p.kind === 'peak' ? 'stojí' : 'leží'} ${withNoun(p)}?`, country, wrong, key)
}

function heightOrder(peaks, key, seed) {
  const chosen = []
  for (const p of shuffled(peaks, key)) if (chosen.length < 4 && chosen.every((c) => Math.abs(c.height - p.height) >= 60)) chosen.push(p)
  if (chosen.length < 4) return null
  const items = chosen.sort((a, b) => b.height - a.height).map((p) => ({ text: p.name, note: `${p.height.toLocaleString('cs-CZ')} m`, lat: p.lat, lon: p.lon }))
  return orderQuestion('Seřaď hory od nejvyšší po nejnižší.', items, { from: 'nejvyšší', to: 'nejnižší', key: `${seed}|height` })
}

// Numbers are asked only about what a pupil may have heard a figure for.
const KNOWN = [
  'Mount Everest', 'K2', 'Kilimandžáro', 'Aconcagua', 'Mont Blanc', 'Sněžka', 'Praděd', 'Sahara', 'Gobi', 'Grónsko', 'Madagaskar', 'Bajkal',
  'Kaspické moře', 'Nil', 'Vltava', 'Labe', 'Praha', 'Brno', 'Ostrava', 'Plzeň', 'Tichý oceán', 'Atlantský oceán', 'Mariánský příkop', 'Rožmberk',
  'Rusko', 'Kanada', 'Vatikán', 'Indie', 'Čína', 'Spojené státy', 'Evropa', 'Asie', 'Afrika', 'Tokio', 'Mrtvé moře',
]

const once = (make) => {
  let made
  return () => (made === undefined ? (made = make()) : made)
}
const inTurn = (rows) => Array.from({ length: Math.max(0, ...rows.map((r) => r.length)) }, (_, i) => rows.map((r) => r[i]).filter(Boolean)).flat()

/** Candidates of each type as functions, so that only the ones tried get built. */
function candidates(choiceOf, data, seed, ctx) {
  const pool = subjects(choiceOf, data)
  const lists = listsFor(choiceOf)
  const { theme, region, level } = choiceOf
  const easy = level === 'easy'
  const key = `${seed}|${theme}|${region}|${level}`
  const mixed = (salt) => shuffled(pool, `${key}|${salt}`)
  // The capital flag goes where the capital is argued about, so that no explanation states it.
  const byState = capitals(data)
  const seats = new Set([...byState.values()].flat())
  const globe = mixed('globe').map((p) => () => fromPlace(p.capital && !seats.has(p) ? { ...p, capital: false } : p))

  // The harder level does not ask for the very first of a list.
  const record = shuffled(lists.flatMap((list) => (easy ? ['top'] : ['position', 'odd', 'value'])
    .flatMap((ask) => fromRecord(list, { ask, seed, count: 3 }))), `${key}|record`)
  const asked = mixed('capital').filter((p) => p.kind === 'country' && byState.get(p.name)?.length === 1)
    .map((c) => () => capitalQuestion(c, byState.get(c.name)[0], data, byState, `${key}|${c.name}`))
  const state = region === 'czech' ? [] : mixed('state').filter((p) => p.kind === 'city' || p.kind === 'peak').map((p) => () => stateQuestion(p, data, `${key}|${p.name}`))
  const continent = region === 'world' ? mixed('continent').map((p) => () => continentQuestion(p, `${key}|${p.name}`)) : []
  const which = region === 'world' ? [] : mixed('which').map((p) => () => whichQuestion(p, region, data, `${key}|${p.name}`))
  const choices = inTurn([record.filter((q) => q.type === 'choice').map((q) => () => q), asked, which, state, continent])

  const towns = pool.filter((p) => p.kind === 'city')
  const peaks = pool.filter((p) => p.kind === 'peak' && p.height)
  // Between well known cities only, on the harder level too.
  const known = towns.length ? subjects({ theme: 'states', region, level: 'easy' }, data).filter((p) => p.kind === 'city') : []
  const apart = shuffled(known, `${key}|distance`)
  const distances = Array.from({ length: Math.floor(apart.length / 2) }, (_, i) => () => {
    const q = distance(apart[2 * i], apart[2 * i + 1])
    return q.value >= 100 ? { ...q, map: 'political' } : null
  })
  const number = inTurn([record.filter((q) => q.type === 'number' && KNOWN.includes(bare(topics(q)[0] ?? ''))).map((q) => () => q), distances])

  const byPlace = [[towns, 'lat'], [towns, 'lon'], [peaks, 'lat']].map(([list, by]) => () => {
    for (let n = 0; n < 8; n++) {
      const q = orderPlaces(shuffled(list, `${key}|${by}|${n}`).slice(0, 4), by, { seed })
      if (q && q.items.length === 4) return q
    }
    return null
  })
  const order = shuffled([...lists.map((list) => () => orderFromRecord(list, { seed })), () => heightOrder(peaks, `${key}|height`, seed), ...byPlace], `${key}|orders`)

  // Only these can have a clue that fits them alone, and finding that out for the rest takes seconds.
  const ranked = new Set(records.filter((l) => l.ranked !== false || l.id.startsWith('continent') || l.id.startsWith('longest-rivers')).flatMap((l) => l.items.map((i) => bare(i.name))))
  const telling = mixed('clues').filter((p) => p.kind === 'country' || p.capital || ranked.has(p.name))
  const clues = telling.map((p) => () => cluesFor(p, { seed, data: { ...data, areas: ctx.areas, paths: ctx.paths } }))
  // Hemispheres are about the states of the whole world.
  const several = region === 'world' && (theme === 'states' || theme === 'mix')
    ? shuffled(HEMISPHERES, `${key}|several`).map((side) => () => fromHemisphere(side, { level, seed: `${key}|${side}`, data }))
    : []
  const all = { globe, choice: choices, several, number, order, clues }
  return Object.fromEntries(Object.entries(all).map(([type, list]) => [type, list.map(once)]))
}

const RIVERS = new Set(places.filter((p) => p.kind === 'river').map((p) => p.name))
const aboutRiver = (q) => q.target?.kind === 'river' || /řek[auy]|Řek/.test(q.text) || q.options?.every((o) => RIVERS.has(o.text))

const bare = (name) => name.replace(/ \([^)]*\)$/, '')
/** What a question is about: a later question may not have it for an answer. */
const topics = (q) => {
  if (q.target) return [q.target.name]
  if (q.type === 'several') return q.correct.map((i) => q.options[i].text)
  if (q.type === 'choice') return [q.options[q.correct].text]
  // A distance is between two places and names no one subject.
  if (q.type === 'number') return q.explain.includes(':') ? [q.explain.split(':')[0]] : []
  return []
}
const shown = (q) => [q.text, q.explain, ...(q.clues ?? []), ...(q.options ?? []).map((o) => o.text), ...(q.items ?? []).flatMap((i) => [i.text, i.note ?? ''])].join(' ')
const says = (text, name) => fold(text).includes(fold(bare(name))) || names(text, bare(name))

/** The places a question is about: what is to be found or named, and what is asked about. */
export function subjectsOf(q) {
  if (q.target) return [bare(q.target.name ?? '')]
  if (q.type === 'number') return (/mezi těmito místy: (.+) a (.+)\?$/.exec(q.text)?.slice(1) ?? topics(q)).map(bare)
  if (q.type === 'several') return topics(q)
  if (q.type !== 'choice') return []
  // The continent or state answered is not what such a question is about; the place in it is.
  const asked = /^(?:Na kterém světadílu|Ve kterém státě) (?:leží|teče|stojí) (?:(?:stát|město|hora|pohoří|řeka|jezero|poušť|ostrov|poloostrov) )?(.+)\?$/.exec(q.text)
  if (asked) return [bare(asked[1])]
  const state = /^Jaké je hlavní město (?:státu )?(.+)\?$/.exec(q.text)?.[1]
  const answer = bare(q.options[q.correct].text)
  return state ? [answer, Object.keys(OF).find((name) => OF[name] === state) ?? state] : [answer]
}

let wordings
/** The record list a question comes from, told by its wording. */
function listOf(q) {
  wordings ??= new Map(records.flatMap((list) => [
    ...ASKS.flatMap((ask) => fromRecord(list, { ask, count: 99 })), orderFromRecord(list),
  ].filter(Boolean).map((x) => [x.text, list.id])))
  return wordings.get(q.text)
}

const asks = (q) => q.type === 'choice' || q.type === 'number'
/** Whether two questions may not be in one set, whichever comes first. */
export function clash(a, b) {
  const about = subjectsOf(a)
  if (subjectsOf(b).some((name) => about.includes(name))) return true
  // Riddles and "find it" share their text by nature.
  if (!a.target && !b.target && a.text === b.text) return true
  // Putting a list in order answers what is asked about it, and the other way round.
  const [order, other] = a.type === 'order' ? [a, b] : [b, a]
  return order.type === 'order' && asks(other) && listOf(order) !== undefined && listOf(order) === listOf(other)
}

/** Whether `later` would be answered by having seen `earlier`. */
export function givesAway(earlier, later) {
  // Having read a state's name tells nothing about its hemisphere; asking about it twice is what `clash` refuses.
  if (later.type === 'several') return false
  const text = shown(earlier)
  // A riddle never names its answer, so the same subject has to be looked for apart from the text.
  const had = topics(earlier).map(bare)
  if (topics(later).some((name) => says(text, name) || had.includes(bare(name)))) return true
  // A number asks for a value of something; that something must be new.
  if (later.type === 'number') return topics(earlier).some((name) => says(later.text, name))
  if (later.type === 'order') return topics(earlier).some((name) => later.items.some((i) => bare(i.text) === bare(name)))
  return false
}

// Questions of one kind may share their text, so the subject is part of what tells them apart.
const fits = (q, before) => Boolean(q) && before.every((e) => !clash(e, q) && !givesAway(e, q))

// From the easiest kind to the hardest; a set is written in this order.
const TYPES = ['globe', 'choice', 'several', 'number', 'order', 'clues']

/** As many as can be had up to `count`, with the shares of the size that comes out. */
function fill(from, count, withClues) {
  let got = pick(from, count, withClues)
  while (got.length && got.length < count) {
    count = got.length
    got = pick(from, count, withClues)
  }
  return got
}

function pick(from, count, withClues) {
  const limit = { several: Math.floor(count / 10), order: Math.floor(count / 5), clues: withClues ? Math.floor(count / 5) : 0, number: Math.floor(count / 5) }
  const half = Math.ceil(count / 2)
  const taken = []
  const of = (type) => taken.filter((q) => q.type === type).length
  const next = { globe: 0, choice: 0, several: 0, number: 0, order: 0, clues: 0 }
  const take = (type) => {
    while (next[type] < from[type].length) {
      const q = from[type][next[type]++]()
      // Only the order the questions will be shown in matters: none may answer one that comes after it.
      const at = TYPES.indexOf(type)
      const before = taken.filter((e) => TYPES.indexOf(e.type) <= at)
      if (q && fits(q, before) && taken.every((e) => before.includes(e) || (!clash(e, q) && !givesAway(q, e)))) return taken.push(q)
    }
    return 0
  }
  // The rare kinds first, up to their share, then the two common ones in turn.
  for (const type of ['several', 'order', 'clues', 'number']) while (of(type) < limit[type] && taken.length < count && take(type));
  // From six questions on no kind makes up more than half.
  const cap = count >= 6 ? half : count
  let grew = true
  while (grew && taken.length < count) {
    grew = false
    for (const type of ['choice', 'globe']) if (taken.length < count && of(type) < cap && take(type)) grew = true
  }
  return taken.sort((a, b) => TYPES.indexOf(a.type) - TYPES.indexOf(b.type))
}

const counted = new WeakMap()
/** The most questions that can be made, up to 20; 0 when there are too few for a set. */
export function available(choice, { data }) {
  const key = `${choice.theme}|${choice.region}|${choice.level}`
  if (!counted.has(data)) counted.set(data, new Map())
  const known = counted.get(data)
  if (!known.has(key)) {
    const n = fill(candidates(choice, data, 1, {}), MOST, false).length
    known.set(key, n < 3 ? 0 : n)
  }
  return known.get(key)
}

const title = ({ theme, region }) => {
  const t = theme === 'mix' ? 'mix' : THEMES.find((x) => x.id === theme).name.toLocaleLowerCase('cs')
  return `${REGIONS.find((x) => x.id === region).name}: ${t}`
}

const river = (q) => (aboutRiver(q) ? { ...q, map: 'terrain' } : q)

export function composeSet({ theme, region, level, count = 10, seed = 1 }, { data, areas, paths }) {
  const choice = { theme, region, level }
  const most = available(choice, { data })
  if (!most) return null
  const want = Math.min(Math.max(1, count), most)
  let best = []
  // One draw can end short when its questions give each other away.
  for (let n = 0; n < 6 && best.length < want; n++) {
    // The later draws go without riddles: their neighbours and states can leave too little to ask.
    const got = fill(candidates(choice, data, n ? `${seed}:${n}` : seed, { areas, paths }), want, n < 3)
    if (got.length > best.length) best = got
  }
  return validateSet({ v: 1, title: title(choice), questions: best.map(river) }).set
}

/** One more question of the same choice, about nothing that `used` is about; null when there is none. */
export function another({ theme, region, level, seed = 1, used = [] }, { data, areas, paths }) {
  const from = candidates({ theme, region, level }, data, seed, { areas, paths })
  const of = (type) => used.filter((q) => q.type === type).length
  // The kinds there are fewest of go first.
  const kinds = shuffled(['globe', 'choice', 'order', 'clues'], `${seed}|${used.length}`).sort((a, b) => of(a) - of(b))
  // At most one "choose all" in ten questions; otherwise only when nothing else is left.
  if (of('several') < Math.floor((used.length + 1) / 10)) kinds.unshift('several')
  else kinds.push('several')
  for (const type of kinds)
    for (const make of from[type]) {
      const q = make()
      if (fits(q, used) && used.every((e) => !givesAway(q, e))) return validateSet({ v: 1, title: 'x', questions: [river(q)] }).set.questions[0]
    }
  return null
}
