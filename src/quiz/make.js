// Question generators. No DOM, no three.js: Node tests and later a server import this.
import { standardOffset } from '../data.js'
import { formatPoint } from '../geo.js'
import { places } from '../places.js'
import { shapes as landShapes } from '../places/land.js'
import { shapes as waterShapes } from '../places/water.js'
import { newId, shuffled } from './model.js'

const num = (v) => v.toLocaleString('cs-CZ', { maximumFractionDigits: 2 }).replace('-', '−')
const stop = (text) => (text.endsWith('.') ? text : `${text}.`)
const ORD = {
  m: ['', '', 'druhý', 'třetí', 'čtvrtý', 'pátý', 'šestý', 'sedmý'],
  f: ['', '', 'druhá', 'třetí', 'čtvrtá', 'pátá', 'šestá', 'sedmá'],
  n: ['', '', 'druhé', 'třetí', 'čtvrté', 'páté', 'šesté', 'sedmé'],
}
const abs = (full, zero) => () => [full, zero]
const rel = (full, zero) => (v) => [+(v * full).toPrecision(2), +(v * zero).toPrecision(2)]
const has = (name) => (name === 'Spojené státy' ? 'mají' : 'má')
/** A value in bigger units, so that a pupil does not have to type millions. */
const scaled = (by) => (v) => +(v / by).toPrecision(v / by < 10 ? 2 : 3)
const same = (v) => v

/*
 * One entry per record list. A kind that is missing here is refused for that list.
 *   top      text; `bad` are items that must not appear as a wrong option
 *   tops     { item name: text } where each item answers its own question
 *   pos      ranks that can be asked without a tie or a dispute; `nth(ordinal)` is the text
 *   value    text for one item; `skip` are items whose value is disputed
 *   odd      text; `core` leading items are safe members, `out` are clearly not in the list: [kind, name]
 *   gap      smallest difference from the right value that a wrong option must have
 */
const T = {
  'highest-mountains': {
    map: 'terrain', gap: 20, top: 'Která hora je nejvyšší na světě?',
    pos: [2, 3, 4, 5], nth: (o) => `Která hora je ${o.f} nejvyšší na světě?`,
    value: (n) => `Kolik metrů nad mořem měří ${n}?`, tol: abs(50, 1000),
    odd: 'Která z těchto hor nepatří mezi pět nejvyšších na světě?', out: [['peak', 'Annapurna'], ['peak', 'Nanga Parbat']],
  },
  'continent-summits': {
    map: 'terrain',
    tops: {
      'Mount Everest': 'Která hora je nejvyšší v Asii?', Aconcagua: 'Která hora je nejvyšší v Jižní Americe?',
      Denali: 'Která hora je nejvyšší v Severní Americe?', 'Kilimandžáro': 'Která hora je nejvyšší v Africe?', 'Mount Vinson': 'Která hora je nejvyšší v Antarktidě?',
    },
    value: (n) => `Kolik metrů nad mořem měří ${n}?`, tol: abs(50, 1000),
    topOut: {
      'Mount Everest': [['peak', 'K2'], ['peak', 'Kančendženga'], ['peak', 'Annapurna']],
      Aconcagua: [['peak', 'Ojos del Salado'], ['peak', 'Huascarán'], ['peak', 'Chimborazo']],
      Denali: [['peak', 'Mount Logan'], ['peak', 'Pico de Orizaba'], ['peak', 'Popocatépetl']],
      'Kilimandžáro': [['peak', 'Mount Kenya'], ['peak', 'Margherita (Mount Stanley)'], ['peak', 'Ras Dašen']],
    },
  },
  'highest-mountains-czechia': {
    map: 'terrain', gap: 5, top: 'Která hora je nejvyšší v Česku?',
    pos: [4, 5], nth: (o) => `Která hora je v Česku ${o.f} nejvyšší? Vedlejší vrcholy nepočítej.`,
    value: (n) => `Kolik metrů nad mořem měří ${n}?`, tol: abs(10, 200),
    odd: 'Která z těchto hor nepatří mezi pět nejvyšších v Česku?', out: [['peak', 'Králický Sněžník'], ['peak', 'Plechý'], ['peak', 'Lysá hora']],
  },
  'highest-volcanoes': {
    map: 'terrain', gap: 20, top: 'Která sopka má největší nadmořskou výšku na světě?',
    pos: [2, 5], nth: (o) => `Která sopka je na světě ${o.f} nejvyšší podle nadmořské výšky?`,
    value: (n) => `Kolik metrů nad mořem měří sopka ${n}?`, tol: abs(100, 1500),
    odd: 'Která z těchto sopek nepatří mezi pět nejvyšších na světě?', out: [['peak', 'Chimborazo'], ['peak', 'Cotopaxi'], ['peak', 'Pico de Orizaba'], ['peak', 'Elbrus']],
  },
  'longest-ranges': {
    map: 'terrain', gap: 500, top: 'Které pohoří na souši je nejdelší na světě?',
    pos: [2], nth: (o) => `Které pohoří na souši je na světě ${o.n} nejdelší?`,
    value: (n) => `Kolik kilometrů měří na délku ${n}?`, skip: ['Andy'], tol: rel(0.1, 0.5),
    odd: 'Které z těchto pohoří nepatří mezi pět nejdelších na světě?', core: 2, out: [['range', 'Karpaty'], ['range', 'Alpy'], ['range', 'Kavkaz']],
  },
  'largest-deserts': {
    map: 'terrain', gap: 200000, top: 'Která poušť je největší na světě, když nepočítáme polární pustiny?',
    pos: [2, 3], nth: (o) => `Která poušť je na světě ${o.f} největší, když nepočítáme polární pustiny?`,
    value: (n) => `Kolik milionů km² měří ${n}?`, unit: 'mil. km²', by: 1e6, tol: rel(0.15, 0.6),
    odd: 'Která z těchto pouští nepatří mezi pět největších (bez polárních)?', core: 4, out: [['desert', 'Karakum'], ['desert', 'Taklamakan'], ['desert', 'Thár']],
  },
  'largest-islands': {
    map: 'terrain', gap: 30000, top: 'Který ostrov je největší na světě?',
    pos: [2, 3, 4, 5], nth: (o) => `Který ostrov je na světě ${o.m} největší?`,
    value: (n) => `Kolik tisíc km² měří ${n}?`, unit: 'tis. km²', by: 1000, tol: rel(0.1, 0.5),
    odd: 'Který z těchto ostrovů nepatří mezi pět největších na světě?', out: [['island', 'Honšú'], ['island', 'Velká Británie']],
  },
  'largest-peninsulas': {
    map: 'terrain', gap: 500000, top: 'Který poloostrov je největší na světě?',
    value: (n) => `Kolik milionů km² měří ${n}?`, unit: 'mil. km²', by: 1e6, tol: rel(0.15, 0.6),
    odd: 'Který z těchto poloostrovů nepatří mezi tři největší na světě?', out: [['peninsula', 'Labrador'], ['peninsula', 'Skandinávský poloostrov'], ['peninsula', 'Pyrenejský poloostrov']],
  },
  'lowest-places': {
    map: 'terrain', gap: 15, top: 'Které místo na souši leží nejníže?',
    pos: [2, 5], nth: (o) => `Které místo na souši leží ${o.n} nejníže?`,
    value: (n) => `Kolik metrů pod hladinou moře leží toto místo: ${n}?`, unit: 'm pod hladinou moře', by: -1, tol: abs(20, 150),
  },
  'continents-by-area': {
    map: 'political', gap: 1e6, top: 'Který světadíl je největší?',
    pos: [2, 3, 4, 5, 6, 7], nth: (o) => `Který světadíl je ${o.m} největší podle rozlohy?`,
    value: (n) => `Kolik milionů km² měří světadíl ${n}?`, unit: 'mil. km²', by: 1e6, tol: rel(0.1, 0.5),
  },
  'deepest-lakes': {
    map: 'water', gap: 50, top: 'Které jezero je nejhlubší na světě?',
    pos: [2, 3], nth: (o) => `Které jezero je na světě ${o.n} nejhlubší?`,
    value: (n) => `Jakou největší hloubku v metrech má ${n}?`, skip: ['Tanganika'], tol: abs(40, 500),
    odd: 'Které z těchto jezer nepatří mezi pět nejhlubších na světě?', core: 3, out: [['lake', 'Toba'], ['lake', 'Hořejší jezero'], ['lake', 'Titicaca']],
  },
  'largest-lakes': {
    map: 'water', gap: 1500, top: 'Které jezero je největší na světě?',
    pos: [2, 3], nth: (o) => `Které jezero je na světě ${o.n} největší? Michiganské a Huronské jezero počítej zvlášť.`,
    value: (n) => `Kolik tisíc km² měří ${n}?`, unit: 'tis. km²', by: 1000, tol: rel(0.1, 0.5),
    odd: 'Které z těchto jezer nepatří mezi pět největších na světě?', out: [['lake', 'Tanganika'], ['lake', 'Bajkal'], ['lake', 'Velké Medvědí jezero']],
  },
  'longest-rivers': {
    map: 'water', gap: 100, top: 'Která řeka se v českých školách obvykle uvádí jako nejdelší na světě?', bad: ['Amazonka'],
    value: (n) => `Kolik kilometrů měří ${n}?`, skip: ['Amazonka'], tol: rel(0.05, 0.4),
    odd: 'Která z těchto řek nepatří mezi pět nejdelších na světě?', core: 4, out: [['river', 'Kongo'], ['river', 'Lena'], ['river', 'Mekong']],
  },
  'longest-rivers-continents': {
    map: 'water',
    tops: {
      Nil: 'Která řeka je nejdelší v Africe?', 'Jang-c’-ťiang (Dlouhá řeka)': 'Která řeka je nejdelší v Asii?', Volha: 'Která řeka je nejdelší v Evropě?',
      'Mississippi s Missouri': 'Která řeka je nejdelší v Severní Americe?', Amazonka: 'Která řeka je nejdelší v Jižní Americe?',
      Murray: 'Která řeka je nejdelší v Austrálii?', Onyx: 'Která řeka je nejdelší v Antarktidě?',
    },
    bad: ['Onyx'],
    // Darling is left out: with its tributaries it is sometimes counted as longer than Murray.
    topOut: {
      Nil: [['river', 'Kongo'], ['river', 'Niger'], ['river', 'Zambezi']],
      'Jang-c’-ťiang (Dlouhá řeka)': [['river', 'Mekong'], ['river', 'Ganga'], ['river', 'Indus']],
      Volha: [['river', 'Dunaj'], ['river', 'Dněpr'], ['river', 'Don']],
      'Mississippi s Missouri': [['river', 'Mackenzie'], ['river', 'Yukon'], ['river', 'Rio Grande']],
      Amazonka: [['river', 'Paraná'], ['river', 'Orinoko'], ['river', 'São Francisco']],
      Murray: [['river', 'Murrumbidgee']],
    },
    value: (n) => `Kolik kilometrů měří ${n}?`, skip: ['Amazonka'], tol: rel(0.08, 0.5),
  },
  'river-discharge': {
    map: 'water', gap: 2000, top: 'Která řeka má největší průtok na světě?',
    pos: [2], nth: (o) => `Která řeka má na světě ${o.m} největší průtok?`,
    value: (n) => `Kolik tisíc m³ vody za sekundu přivádí do moře řeka ${n}?`, unit: 'tis. m³/s', by: 1000, tol: rel(0.2, 0.7),
    odd: 'Která z těchto řek nepatří mezi čtyři nejvodnatější na světě?', out: [['river', 'Paraná'], ['river', 'Mississippi'], ['river', 'Jenisej']],
  },
  'czech-rivers': {
    map: 'water', gap: 15, top: 'Která řeka je nejdelší na území Česka?',
    pos: [2, 3, 4, 5], nth: (o) => `Která řeka je na území Česka ${o.f} nejdelší?`,
    value: (n) => `Kolik kilometrů měří ${n} na území Česka?`, tol: abs(20, 150),
    odd: 'Která z těchto řek nepatří mezi pět nejdelších na území Česka?', out: [['river', 'Svratka'], ['river', 'Odra']],
  },
  'czech-lakes': {
    map: 'water', gap: 0.5, top: 'Které přírodní jezero je v Česku největší?',
    pos: [2, 3, 4, 5], nth: (o) => `Které přírodní jezero je v Česku ${o.n} největší?`,
    value: (n) => `Kolik hektarů měří ${n}?`, tol: rel(0.15, 0.8),
    odd: 'Které z těchto jmen nepatří mezi pět největších přírodních jezer v Česku?', out: [['lake', 'Rožmberk'], ['lake', 'Lipno'], ['lake', 'Orlík']], why: (n) => `${n} vytvořil člověk, není to přírodní jezero.`,
  },
  'czech-ponds': {
    map: 'water', gap: 30, top: 'Který rybník je v Česku největší?',
    value: (n) => `Kolik hektarů měří rybník ${n.replace(' rybník', '')}?`, tol: rel(0.1, 0.5),
    odd: 'Které z těchto jmen nepatří mezi pět největších rybníků v Česku?', out: [['lake', 'Lipno'], ['lake', 'Slapy']], why: (n) => `${n} je přehradní nádrž, ne rybník.`, 
  },
  'highest-waterfalls': {
    map: 'terrain', gap: 20, top: 'Který vodopád se obvykle uvádí jako nejvyšší na světě?', bad: ['Vodopád Tugela'],
    value: (n) => `Kolik metrů je vysoký ${n}?`, only: ['Angelův vodopád (Salto Ángel)'], tol: abs(30, 300),
  },
  'oceans-area': {
    map: 'water', gap: 3e6, top: 'Který oceán je největší?',
    pos: [2, 3, 4, 5], nth: (o) => `Který oceán je ${o.m} největší podle rozlohy?`,
    value: (n) => `Kolik milionů km² měří ${n}?`, unit: 'mil. km²', by: 1e6, tol: rel(0.1, 0.5),
  },
  'oceans-depth': {
    map: 'water', gap: 200, top: 'Ve kterém oceánu je nejhlubší místo na Zemi?',
    pos: [2, 5], nth: (o) => `Který oceán má ${o.f.replace(/á$/, 'ou')} největší hloubku?`,
    value: (n) => `Jak hluboký je ${n} v nejhlubším místě? Odpověz v metrech.`, tol: abs(200, 1500),
  },
  'deepest-trenches': {
    map: 'water', gap: 200, top: 'Který oceánský příkop je nejhlubší?',
    pos: [2, 3], nth: (o) => `Který oceánský příkop je ${o.m} nejhlubší?`,
    value: (n) => `Jakou hloubku v metrech má ${n}?`, tol: abs(200, 1500),
    odd: 'Který z těchto příkopů nepatří mezi pět nejhlubších?', out: [['trench', 'Portorický příkop'], ['trench', 'Jávský příkop']],
  },
  'largest-seas': {
    map: 'water', gap: 500000, top: 'Které moře se uvádí jako největší na světě? Kaspické a Sargasové moře nepočítáme.',
    value: (n) => `Kolik milionů km² měří ${n}?`, unit: 'mil. km²', by: 1e6, tol: rel(0.15, 0.6),
    odd: 'Které z těchto moří nepatří mezi pět největších na světě?', core: 3, out: [['sea', 'Beringovo moře'], ['sea', 'Ochotské moře'], ['sea', 'Japonské moře']],
  },
  'largest-countries': {
    map: 'political', gap: 300000, top: 'Který stát je největší na světě?',
    pos: [2, 5], nth: (o) => `Který stát je na světě ${o.m} největší podle rozlohy?`,
    value: (n) => `Kolik milionů km² ${has(n)} ${n}?`, unit: 'mil. km²', by: 1e6, tol: rel(0.08, 0.4),
    odd: 'Který z těchto států nepatří mezi pět největších na světě?', out: [['country', 'Austrálie'], ['country', 'Indie']],
  },
  'smallest-countries': {
    map: 'political', gap: 0.5, top: 'Který stát je nejmenší na světě?',
    pos: [2, 3, 4, 5], nth: (o) => `Který stát je na světě ${o.m} nejmenší podle rozlohy?`,
    value: (n) => `Kolik km² má stát ${n}?`, tol: rel(0.15, 1),
    odd: 'Který z těchto států nepatří mezi pět nejmenších na světě?', out: [['country', 'Lichtenštejnsko'], ['country', 'Maledivy'], ['country', 'Malta']],
  },
  'populous-countries': {
    map: 'political', gap: 2e7, year: 'odhad OSN pro rok 2026',
    top: 'Který stát měl podle odhadu OSN pro rok 2026 nejvíc obyvatel?',
    pos: [2, 3, 4, 5], nth: (o) => `Který stát byl podle odhadu OSN pro rok 2026 ${o.m} nejlidnatější?`,
    value: (n) => `Kolik milionů obyvatel ${has(n)} ${n}? Jde o odhad OSN pro rok 2026.`, unit: 'mil. obyvatel', by: 1e6, tol: rel(0.08, 0.5),
    odd: 'Který z těchto států nepatřil v roce 2026 mezi pět nejlidnatějších?', out: [['country', 'Brazílie'], ['country', 'Bangladéš']],
  },
  'continents-population': {
    map: 'political', gap: 3e7, year: 'odhad pro rok 2026 podle dat OSN',
    top: 'Na kterém světadílu žije nejvíc lidí?',
    pos: [2, 3, 4, 5, 6], nth: (o) => `Který světadíl je ${o.m} nejlidnatější?`,
    value: (n) => `Kolik milionů lidí žije na světadílu ${n}? Jde o odhad pro rok 2026.`, unit: 'mil. obyvatel', by: 1e6, tol: rel(0.1, 0.6),
  },
  'largest-cities': {
    map: 'political', gap: 3e6, year: 'OSN, rok 2025',
    top: 'Která městská oblast byla podle OSN v roce 2025 největší na světě?', bad: ['Tokio'],
    value: (n) => `Kolik milionů obyvatel měla v roce 2025 podle OSN městská oblast ${n}?`, unit: 'mil. obyvatel', by: 1e6, tol: rel(0.1, 0.6),
    odd: 'Které z těchto měst nepatřilo v roce 2025 podle OSN mezi pět největších?', out: [['city', 'Káhira'], ['city', 'Kanton'], ['city', 'Manila']],
  },
  'highest-capitals': {
    map: 'terrain', gap: 300, top: 'Které hlavní město leží nejvýš, když počítáme i sídlo vlády?',
    value: (n) => `V jaké nadmořské výšce v metrech leží ${n}?`, unit: 'm n. m.', tol: abs(150, 1500),
    odd: 'Které z těchto hlavních měst neleží mezi nejvýše položenými na světě?', core: 4, out: [['city', 'Mexico'], ['city', 'Nairobi']],
  },
  'northernmost-capitals': {
    map: 'political', gap: 1, top: 'Které hlavní město nezávislého státu leží nejseverněji?',
    value: (n) => `Na kolikátém stupni severní šířky leží ${n}?`, unit: '° s. š.', tol: abs(1, 10),
    odd: 'Které z těchto měst nepatří mezi pět nejsevernějších hlavních měst?', out: [['city', 'Riga'], ['city', 'Moskva'], ['city', 'Kodaň']],
  },
  'southernmost-capitals': {
    map: 'political', gap: 1, top: 'Které hlavní město nezávislého státu leží nejjižněji?',
    value: (n) => `Na kolikátém stupni jižní šířky leží ${n}?`, unit: '° j. š.', tol: abs(1, 10),
    odd: 'Které z těchto hlavních měst nepatří mezi pět nejjižnějších?', out: [['city', 'Santiago de Chile'], ['city', 'Pretoria']],
  },
  'most-neighbours': {
    map: 'political', gap: 1, top: 'Který z těchto států sousedí po souši s největším počtem států?', bad: ['Rusko'],
    value: (n) => `S kolika státy sousedí po souši ${n}?`, unit: 'států', tol: abs(0, 4),
    odd: 'Který z těchto států má po souši nejméně sousedů?', core: 5, why: (n) => `${n} ${has(n)} po souši méně sousedů než ostatní nabízené státy, ty jich mají aspoň 9.`, out: [['country', 'Rakousko']],
  },
  'czech-cities': {
    map: 'political', gap: 5000, year: 'stav k 1. 1. 2026', top: 'Které město v Česku má nejvíc obyvatel?',
    pos: [2, 3, 4], nth: (o) => `Které město je v Česku ${o.n} největší podle počtu obyvatel?`,
    value: (n) => `Kolik tisíc obyvatel mělo město ${n} k 1. 1. 2026?`, unit: 'tis. obyvatel', by: 1000, tol: rel(0.07, 0.5),
    odd: 'Které z těchto měst nepatří mezi pět největších v Česku?', core: 4, out: [['city', 'České Budějovice'], ['city', 'Hradec Králové']],
  },
  'temperature-records': {
    map: 'terrain',
    tops: {
      'Stanice Vostok': 'Kde se naměřila nejnižší teplota vzduchu na Zemi?',
      'Údolí smrti (Furnace Creek)': 'Kde se podle Světové meteorologické organizace naměřila nejvyšší teplota vzduchu?',
    },
    topOut: { 'Stanice Vostok': [['point', 'Severní pól'], ['island', 'Grónsko'], ['peak', 'Mount Everest']], 'Údolí smrti (Furnace Creek)': [['desert', 'Sahara'], ['desert', 'Atacama'], ['desert', 'Gobi']] },
    values: {
      'Stanice Vostok': 'Jaká rekordně nízká teplota ve °C se naměřila na stanici Vostok v Antarktidě?',
      'Údolí smrti (Furnace Creek)': 'Jaká rekordně vysoká teplota ve °C se naměřila v Údolí smrti v USA?',
    },
    value: () => null, tol: abs(2, 20),
  },
  'driest-places': {
    map: 'terrain', tops: { 'Arica (poušť Atacama)': 'Ve které poušti leží nejsušší měřená místa mimo Antarktidu?' },
    topOut: { 'Arica (poušť Atacama)': [['desert', 'Sahara'], ['desert', 'Gobi'], ['desert', 'Kalahari']] }, answerAs: 'Atacama',
  },
  'wettest-places': {
    map: 'terrain', tops: { 'Čerápuňdží': 'Kde spadlo nejvíc srážek za 12 měsíců?' },
    topOut: { 'Čerápuňdží': [['city', 'Manaus'], ['city', 'Singapur'], ['city', 'Londýn']] },
    values: { 'Čerápuňdží': 'Kolik milimetrů srážek spadlo v Čerápuňdží za rekordních 12 měsíců v letech 1860 a 1861?' },
    value: () => null, tol: rel(0.15, 0.6),
  },
  'czech-extreme-points': {
    map: 'political', answerWhere: true,
    tops: {
      'Nejsevernější bod': 'U které obce leží nejsevernější bod Česka?', 'Nejjižnější bod': 'U které obce leží nejjižnější bod Česka?',
      'Nejzápadnější bod': 'U které obce leží nejzápadnější bod Česka?', 'Nejvýchodnější bod': 'U které obce leží nejvýchodnější bod Česka?',
    },
  },
  'europe-extreme-points': {
    map: 'political',
    tops: {
      'Mys Nordkinn (nejsevernější)': 'Který bod je nejsevernější na pevnině Evropy?',
      'Mys Tarifa (nejjižnější)': 'Který bod je nejjižnější na pevnině Evropy?',
      'Mys Roca (nejzápadnější)': 'Který bod je nejzápadnější na pevnině Evropy?',
    },
  },
}

const spotOf = (kind, name) => places.find((p) => p.kind === kind && p.name === name && !p.dup)
const option = (text, at) => (at ? { text, lat: at.lat, lon: at.lon } : { text })
const base = (type, text, map, explain) => ({ id: newId(), type, text, map, names: false, explain, seconds: null })

// The seed alone would put the right option at the same place in every question.
const choice = (t, text, answer, wrong, explain, key) => {
  const options = shuffled([answer, ...wrong], `${key}|${text}|${answer.text}`)
  return { ...base('choice', text, t.map, explain), options, correct: options.indexOf(answer) }
}

const amount = (list, t, item) => `${item.approx ? 'asi ' : ''}${num(item.value)}${list.unit.startsWith('° ') || !list.unit ? '' : ' '}${list.unit}`
/** One sentence with the value and, where known, its year. */
const about = (list, t, item) => {
  const label = item.name.replace(/ \(nej[^)]*\)$/, '')
  if (item.value === null) return stop(`${label}: ${item.where}`)
  // The coordinate lists give the latitude as the value, the sign is in the unit.
  return `${label}: ${amount(list, t, item)}${t.year ? ` (${t.year})` : item.where && !label.includes(item.where) ? ` (${item.where.replace(/ \((.*)\)$/, ', $1')})` : ''}.`.replace(/\.\.$/, '.')
}

const NTH = { 3: ['trojky', 'Třetí'], 4: ['čtyřky', 'Čtvrtá'], 5: ['pětky', 'Pátá'] }
/** Why a name is not among the top ones: its own value where the app has it, and the value of the last place. */
function beyond(list, t, [kind, name]) {
  const at = spotOf(kind, name)
  const own = kind === 'peak' && at?.height ? ` (${num(at.height)} m)`
    : list.unit.startsWith('° ') && at ? ` (${num(+Math.abs(at.lat).toFixed(2))}${list.unit})` : ''
  const last = list.items.at(-1)
  const [group, place] = NTH[list.items.length]
  return stop(`${shown(name)}${own} do první ${group} nepatří. ${place} příčka: ${last.name}, ${amount(list, t, last)}`)
}

const itemText = (t, item) => (t.answerWhere ? item.where : t.answerAs ?? item.name.replace(/ \(nej[^)]*\)$/, ''))
const itemOption = (t, item) => option(itemText(t, item), item)
// The city has the same name in Czech as the state has in many languages.
const shown = (name) => (name === 'Mexico' ? 'Mexico (město)' : name)
const outOption = ([kind, name]) => option(shown(name), spotOf(kind, name))

function* build(list, t, ask, count, seed) {
  const { items } = list
  const key = `${seed}|${list.id}|${ask}`
  const apart = (a, b) => !t.gap || Math.abs(a.value - b.value) >= t.gap
  const pick = (answer, pool, extra = [], first = []) => {
    const own = shuffled(pool.filter((i) => i !== answer && !t.bad?.includes(i.name) && apart(i, answer)), seed).map((i) => itemOption(t, i))
    return [...first, ...own, ...extra].slice(0, count - 1)
  }
  if (ask === 'top') {
    if (t.tops) {
      for (const item of items) {
        if (!t.tops[item.name]) continue
        const outs = t.topOut?.[item.name]
        const wrong = pick(item, items, [], outs ? shuffled(outs, `${key}|${item.name}`).map(outOption) : [])
        yield choice(t, t.tops[item.name], itemOption(t, item), wrong, about(list, t, item), key)
      }
    } else if (t.top) {
      // A top with too few items in its list is filled up with names that are clearly smaller.
      const wrong = pick(items[0], items, shuffled(t.out ?? [], seed).map(outOption))
      yield choice(t, t.top, itemOption(t, items[0]), wrong, about(list, t, items[0]), key)
    }
  }
  if (ask === 'position')
    for (const rank of t.pos ?? []) {
      const item = items[rank - 1]
      const o = { m: ORD.m[rank], f: ORD.f[rank], n: ORD.n[rank] }
      const wrong = pick(item, items)
      if (wrong.length >= 2) yield choice(t, t.nth(o), itemOption(t, item), wrong, about(list, t, item), key)
    }
  if (ask === 'value' && t.value)
    for (const item of items) {
      if (t.skip?.includes(item.name) || (t.only && !t.only.includes(item.name))) continue
      const text = t.values ? t.values[item.name] : t.value(item.name.replace(/ \(břeh\)$/, ''))
      if (!text) continue
      const value = t.by ? (t.by < 0 ? -item.value : scaled(t.by)(item.value)) : same(item.value)
      const [full, zero] = t.tol(Math.abs(value))
      yield { ...base('number', text, t.map, about(list, t, item)), value, unit: t.unit ?? list.unit, full, zero }
    }
  if (ask === 'odd' && t.odd) {
    const members = shuffled(items.slice(0, t.core ?? items.length), key).slice(0, count - 1)
    for (const out of shuffled(t.out, seed))
      yield choice(t, t.odd, outOption(out), members.map((i) => itemOption(t, i)), t.why?.(out[1]) ?? beyond(list, t, out), key)
  }
}

export const ASKS = ['top', 'value', 'position', 'odd']

/**
 * Questions of one kind from a record list, in an order set by the seed, at most `count`.
 * An empty array means the list is not suitable for that kind.
 */
export function fromRecord(list, { ask = 'top', options = 4, seed = 1, count = 1 } = {}) {
  const t = T[list.id]
  if (!t) return []
  return shuffled([...build(list, t, ask, Math.min(6, Math.max(2, options)), seed)], seed).slice(0, count)
}

/** The kinds of question a list is suitable for. */
export const asks = (list) => ASKS.filter((ask) => fromRecord(list, { ask }).length)

const inCzechia = (lat, lon) => lat > 48.5 && lat < 51.1 && lon > 12 && lon < 18.9

const AREA_KINDS = ['continent', 'ocean', 'sea', 'lake', 'range', 'plain', 'desert', 'country', 'plateau', 'basin', 'island', 'peninsula', 'strait', 'trench', 'seafloor']
// Older places of the app that have no shape; the added ones name theirs in `shapes`.
const SHAPELESS = new Set([
  'sea:Beringův průliv', 'trench:Mariánský příkop',
  // Named in `shapes`, but the sources have nothing to draw.
  'sea:Moře Scotia', 'strait:Drakeův průliv', 'strait:Luzonský průliv',
  ...['Krkonoše', 'Tatry', 'Jeseníky', 'Beskydy', 'Orlické hory', 'Českomoravská vrchovina', 'Jizerské hory', 'Český les', 'Bílé Karpaty', 'Brdy'].map((n) => `range:${n}`),
  ...['Východoevropská rovina', 'Severoněmecká nížina', 'Pádská nížina', 'Polabí', 'Hornomoravský úval', 'Dolnomoravský úval', 'Třeboňská pánev'].map((n) => `plain:${n}`),
])

// Added places whose shape comes from a country or from the lakes of the map, so `shapes` does not name them.
const ELSEWHERE = new Set(['island:Bermudy', 'island:Svatá Helena', 'island:Cookovy ostrovy', 'island:Pitcairnovy ostrovy', 'lake:Aralské jezero', 'lake:Skadarské jezero'])

/** Whether a hit is measured to an area's edge or a river's line, not to one point. */
export function hasShape({ name, kind, added }) {
  if (kind === 'river' || kind === 'country') return true
  if (!AREA_KINDS.includes(kind)) return false
  const key = `${kind}:${name}`
  return !SHAPELESS.has(key) && (!added || ELSEWHERE.has(key) || Boolean(landShapes[kind]?.[name] ?? waterShapes[kind]?.[name]))
}

/** Default tolerances in km: `full` off still gives all points, `zero` gives none. */
export function tolerance(place) {
  const { kind, lat, lon, rank = 1 } = place
  const home = kind !== 'country' && inCzechia(lat, lon)
  // From an edge or a line the distance is much shorter than from a middle, so the limits are tight.
  if (hasShape(place)) {
    if (kind === 'continent' || kind === 'ocean') return { full: 100, zero: 1000 }
    if (home) return { full: 15, zero: 150 }
    if (kind === 'river') return rank >= 4 ? { full: 50, zero: 600 } : { full: 100, zero: 800 }
    return { full: 50, zero: 800 }
  }
  if (home) return kind === 'range' ? { full: 40, zero: 250 } : { full: 20, zero: 200 }
  if (kind === 'trench') return { full: 300, zero: 2000 }
  return { full: 100, zero: 1500 }
}

const KIND_WORD = {
  continent: 'světadíl', ocean: 'oceán', sea: 'moře', river: 'řeka', lake: 'jezero', range: 'pohoří', plain: 'nížina', desert: 'poušť',
  peak: 'hora', city: 'město', point: 'místo', country: 'stát', plateau: 'plošina', basin: 'pánev', island: 'ostrov',
  peninsula: 'poloostrov', cape: 'mys', strait: 'průliv', trench: 'příkop', seafloor: 'dno oceánu', waterfall: 'vodopád',
}
const MAP_OF = { country: 'political', city: 'political', lake: 'water', sea: 'water', ocean: 'water', strait: 'water' }
const label = (p) => p.name ?? formatPoint(p)
const namesakes = (p) => places.some((q) => q.name === p.name && q.kind !== p.kind && !q.dup)

/** "Find it on the globe" for a place of the app. */
export function fromPlace(place) {
  const { name, kind, lat, lon } = place
  const word = KIND_WORD[kind] ?? 'místo'
  const tell = ['river', 'lake'].includes(kind) || namesakes(place)
  const text = `Najdi na glóbu: ${name}${tell && !name.toLowerCase().includes(word) ? ` (${word})` : ''}`
  // Coordinates say something about a point only; a river or an area has them just for its dot.
  const height = place.height ? ` a měří ${num(place.height)} m` : ''
  const explain = SPOTS.includes(kind) ? `${name} je ${place.capital ? 'hlavní město' : word} na souřadnicích ${formatPoint(place)}${height}`.replace(/\.?$/, '.')
    : place.where ? `${name} je ${word}, ${place.where}.` : ''
  return {
    ...base('globe', text, MAP_OF[kind] ?? 'terrain', explain),
    target: { name, kind, lat, lon }, ...tolerance(place),
  }
}

/** "Find the point with these coordinates." */
export function fromPoint(lat, lon) {
  const at = formatPoint({ lat, lon })
  return {
    ...base('globe', `Najdi na glóbu místo o souřadnicích ${at}`, 'terrain', stop(`Hledané místo leží na ${at}`)),
    target: { lat, lon }, full: 100, zero: 2000,
  }
}

const RAD = Math.PI / 180
const kmBetween = (a, b) =>
  6371 * 2 * Math.asin(Math.sqrt(Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2))

/** How far apart two places are, along the surface. */
export function distance(a, b) {
  const km = kmBetween(a, b)
  const value = km < 100 ? Math.round(km) : km < 1000 ? Math.round(km / 10) * 10 : Math.round(km / 100) * 100
  return {
    ...base('number', `Kolik kilometrů je to vzdušnou čarou mezi těmito místy: ${label(a)} a ${label(b)}?`, 'terrain', `Vzdušnou čarou je to asi ${num(value)} km.`),
    value, unit: 'km', full: Math.max(1, Math.round(value * 0.1)), zero: Math.max(5, Math.round(value * 0.5)),
  }
}

// Places where "the time without summer time" has no single answer.
const UNSURE = /^(Antarctica\/|Africa\/(Casablanca|El_Aaiun))/
const SPOTS = ['city', 'peak', 'point', 'cape', 'waterfall', undefined]

/**
 * The difference of standard times of two spots, in hours. A place needs `tz`, or `data` with `zone(lat, lon)`.
 * Null when the answer would be unsure: a whole area, no time zone, a pole, Antarctica, Morocco.
 */
export function timeDifference(a, b, { data, year = 2027 } = {}) {
  const offsets = [a, b].map((p) => {
    const tz = p.tz ?? data?.zone(p.lat, p.lon)?.tz
    const morocco = ['Maroko', 'Západní Sahara'].includes(data?.country?.(p.lat, p.lon)?.name)
    return SPOTS.includes(p.kind) && tz && !morocco && !UNSURE.test(tz) && Math.abs(p.lat) < 80 ? standardOffset(tz, year) : null
  })
  if (offsets.includes(null)) return null
  const value = Math.abs(offsets[1] - offsets[0])
  const utc = (h) => `UTC${h < 0 ? '−' : '+'}${num(Math.abs(h))}`
  return {
    ...base('number', `O kolik hodin se liší čas na těchto místech: ${label(a)} a ${label(b)}? Počítej bez letního času.`, 'time',
      `${label(a)} má bez letního času ${utc(offsets[0])}, ${label(b)} ${utc(offsets[1])}.`),
    value, unit: 'h', full: 0, zero: 1,
  }
}
