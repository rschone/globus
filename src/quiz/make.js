// Question generators. No DOM, no three.js: Node tests and later a server import this.
import { standardOffset } from '../data.js'
import { POLAR, TROPIC, bbox, contains, fold, formatLat, formatLon, formatPoint } from '../geo.js'
import { areaOf } from '../areas.js'
import { places, stateOf } from '../places.js'
import { shapes as landShapes } from '../places/land.js'
import { shapes as waterShapes } from '../places/water.js'
import records from '../records/index.js'
import hemisphereStates from './hemispheres.js'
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

// Kept as lakes on the map, though they are not lakes.
const STILL = { Lipno: 'přehrada', 'Orlík': 'přehrada', Slapy: 'přehrada', 'Rožmberk': 'rybník', 'Máchovo jezero': 'rybník' }

/** "Find it on the globe" for a place of the app. */
export function fromPlace(place) {
  const { name, kind, lat, lon } = place
  const word = (kind === 'lake' && STILL[name]) || (KIND_WORD[kind] ?? 'místo')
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

/*
 * Ordering questions. Only lists whose values are apart enough are here: two items get into one question
 * when they differ by at least `gap` and one is at least `ratio` times the other. `skip` are disputed values.
 * Unranked lists, disputed rankings (seas, cities, waterfalls) and lists with too few clear steps are refused.
 */
const ORDERS = {
  'highest-mountains': { text: 'Seřaď hory od nejvyšší po nejnižší.', from: 'nejvyšší', to: 'nejnižší', gap: 60, known: ['Mount Everest', 'K2 (Čhogori)'] },
  'highest-mountains-czechia': { text: 'Seřaď české hory od nejvyšší po nejnižší.', from: 'nejvyšší', to: 'nejnižší', gap: 15, known: ['Sněžka', 'Praděd'] },
  'highest-volcanoes': { text: 'Seřaď sopky od nejvyšší po nejnižší podle nadmořské výšky.', from: 'nejvyšší', to: 'nejnižší', gap: 40 },
  'longest-ranges': { text: 'Seřaď pohoří od nejdelšího po nejkratší.', from: 'nejdelší', to: 'nejkratší', gap: 1000, known: ['Andy', 'Skalnaté hory'] },
  'largest-deserts': { text: 'Seřaď pouště od největší po nejmenší.', from: 'největší', to: 'nejmenší', ratio: 1.25, skip: ['Kalahari'], known: ['Sahara', 'Gobi', 'Arabská poušť'] },
  'largest-islands': { text: 'Seřaď ostrovy od největšího po nejmenší.', from: 'největší', to: 'nejmenší', ratio: 1.15, known: ['Grónsko', 'Madagaskar', 'Borneo'] },
  'lowest-places': { text: 'Seřaď místa od nejníže po nejvýše položené.', from: 'nejníže', to: 'nejvýše', gap: 15, known: ['Mrtvé moře (břeh)'] },
  'continents-by-area': { text: 'Seřaď světadíly od největšího po nejmenší.', from: 'největší', to: 'nejmenší', ratio: 1.15 },
  'deepest-lakes': { text: 'Seřaď jezera od nejhlubšího po nejmělčí.', from: 'nejhlubší', to: 'nejmělčí', ratio: 1.12, skip: ['Issyk-kul'], known: ['Bajkal', 'Kaspické moře', 'Tanganika'] },
  'largest-lakes': { text: 'Seřaď jezera od největšího po nejmenší.', from: 'největší', to: 'nejmenší', ratio: 1.12, known: ['Kaspické moře', 'Hořejší jezero', 'Viktoriino jezero'] },
  'river-discharge': { text: 'Seřaď řeky od nejvodnatější po nejméně vodnatou.', from: 'nejvodnatější', to: 'nejméně vodnatá', ratio: 1.2, known: ['Amazonka', 'Kongo'] },
  'czech-rivers': { text: 'Seřaď řeky od nejdelší po nejkratší podle délky na území Česka.', from: 'nejdelší', to: 'nejkratší', gap: 15, ratio: 1.08, known: ['Vltava', 'Labe', 'Morava'] },
  'czech-lakes': { text: 'Seřaď jezera od největšího po nejmenší.', from: 'největší', to: 'nejmenší', ratio: 1.2 },
  'czech-ponds': { text: 'Seřaď rybníky od největšího po nejmenší.', from: 'největší', to: 'nejmenší', ratio: 1.2, known: ['Rožmberk'] },
  'oceans-area': { text: 'Seřaď oceány od největšího po nejmenší.', from: 'největší', to: 'nejmenší', ratio: 1.15, known: ['Tichý oceán', 'Atlantský oceán', 'Indický oceán'] },
  'oceans-depth': { text: 'Seřaď oceány od nejhlubšího po nejmělčí podle jejich největší hloubky.', from: 'nejhlubší', to: 'nejmělčí', gap: 500, skip: ['Indický oceán'], known: ['Tichý oceán', 'Atlantský oceán'] },
  'deepest-trenches': { text: 'Seřaď oceánské příkopy od nejhlubšího po nejmělčí.', from: 'nejhlubší', to: 'nejmělčí', gap: 400, skip: ['Boninský příkop'], known: ['Mariánský příkop'] },
  'largest-countries': { text: 'Seřaď státy od největšího po nejmenší.', from: 'největší', to: 'nejmenší', ratio: 1.12, known: ['Rusko', 'Kanada', 'Brazílie'] },
  'smallest-countries': { text: 'Seřaď státy od nejmenšího po největší.', from: 'nejmenší', to: 'největší', ratio: 1.2, known: ['Vatikán', 'Monako'] },
  'populous-countries': { text: 'Seřaď státy od nejlidnatějšího po nejméně lidnatý.', from: 'nejlidnatější', to: 'nejméně lidnatý', ratio: 1.08, known: ['Indie', 'Čína', 'Spojené státy'] },
  'continents-population': { text: 'Seřaď světadíly od nejlidnatějšího po nejméně lidnatý.', from: 'nejlidnatější', to: 'nejméně lidnatý', ratio: 1.15 },
  'highest-capitals': { text: 'Seřaď hlavní města od nejvýše po nejníže položené.', from: 'nejvýše', to: 'nejníže', gap: 150, known: ['La Paz'] },
  'most-neighbours': { text: 'Seřaď státy od toho s nejvíce sousedy po ten s nejméně sousedy.', from: 'nejvíc sousedů', to: 'nejméně sousedů', gap: 1, known: ['Čína', 'Rusko', 'Brazílie'] },
  'czech-cities': { text: 'Seřaď města od největšího po nejmenší podle počtu obyvatel.', from: 'největší', to: 'nejmenší', ratio: 1.3, known: ['Praha', 'Brno', 'Ostrava'] },
}

/** An order question from items given first to last; they are stored mixed, never already in order. */
export function orderQuestion(text, sorted, { from, to, map = 'terrain', explain = '', key = text }) {
  const items = shuffled(sorted, key)
  if (items.every((x, i) => x === sorted[i])) items.push(items.shift())
  return { ...base('order', text, map, explain), items, correct: sorted.map((x) => items.indexOf(x)), from, to }
}

/** "Order these" from a record list, or null when the list has no three items safely apart. */
export function orderFromRecord(list, { count = 4, seed = 1 } = {}) {
  const o = ORDERS[list.id]
  const t = T[list.id]
  if (!o || !t) return null
  const key = `${seed}|${list.id}|order`
  const size = Math.min(6, Math.max(3, count))
  const apart = (a, b) => Math.abs(a.value - b.value) >= (o.gap ?? 0) &&
    Math.max(Math.abs(a.value), Math.abs(b.value)) >= Math.min(Math.abs(a.value), Math.abs(b.value)) * (o.ratio ?? 1)
  const pool = list.items.filter((i) => !o.skip?.includes(i.name))
  let best = []
  // A greedy pick can end short, so a few orders are tried; the well known items go first in each.
  for (let n = 0; n < 12 && best.length < size; n++) {
    const order = shuffled(pool, `${key}|${n}`)
    if (n < 6) order.sort((a, b) => Boolean(o.known?.includes(b.name)) - Boolean(o.known?.includes(a.name)))
    const got = []
    for (const item of order) if (got.length < size && got.every((g) => apart(g, item))) got.push(item)
    if (got.length > best.length) best = got
  }
  if (best.length < 3) return null
  // Lists are stored from rank 1.
  const sorted = [...best].sort((a, b) => list.items.indexOf(a) - list.items.indexOf(b))
    .map((item) => ({ text: itemText(t, item), note: amount(list, t, item), lat: item.lat, lon: item.lon }))
  return orderQuestion(o.text, sorted, { ...o, map: t.map, explain: t.year ? `Hodnoty: ${t.year}.` : '', key })
}

/**
 * Places from north to south (`lat`) or from west to east (`lon`). Null when fewer than 3 or more than 6,
 * when two are too close to tell, or when west to east would have to go across the 180th meridian.
 */
export function orderPlaces(list, by, { seed = 1 } = {}) {
  if (list.length < 3 || list.length > 6 || !['lat', 'lon'].includes(by)) return null
  const sorted = [...list].sort((a, b) => (by === 'lat' ? b.lat - a.lat : a.lon - b.lon))
  if (by === 'lon' && sorted.at(-1).lon - sorted[0].lon > 180) return null
  // The point of an area is only its middle, so areas have to be much further apart.
  const room = (p) => (SPOTS.includes(p.kind) ? 1 : 10)
  if (sorted.some((p, i) => i && Math.abs(p[by] - sorted[i - 1][by]) < Math.max(room(p), room(sorted[i - 1])))) return null
  const what = list.every((p) => p.kind === 'city') ? 'města' : list.every((p) => p.kind === 'peak') ? 'hory' : 'místa'
  const [text, from, to] = by === 'lat'
    ? [`Seřaď ${what} od severu k jihu.`, 'nejsevernější', 'nejjižnější']
    : [`Seřaď ${what} od západu k východu.`, 'nejzápadnější', 'nejvýchodnější']
  const items = sorted.map((p) => ({ text: label(p), note: by === 'lat' ? formatLat(p.lat) : formatLon(p.lon), lat: p.lat, lon: p.lon }))
  return orderQuestion(text, items, { from, to, key: `${seed}|${by}|${items.map((i) => i.text).join()}` })
}

/* Clues. */

const GENERIC = new Set('more jezero reka hora ostrov ostrovy poloostrov pohori poust mesto stat statu republika severni jizni vychodni zapadni nova novy velka velke velky svateho vodopad zaliv mount'.split(' '))
// s and z are taken as one, so that Brasília counts as naming Brazílie.
const roots = (text) => (fold(text).match(/[a-z0-9]+/g) ?? []).map((w) => w.replaceAll('z', 's'))
const GENERIC_ROOTS = new Set([...GENERIC].map((w) => w.replaceAll('z', 's')))

/** Whether the text says the name, or a word of it in another form. */
export function names(text, name) {
  const words = roots(text)
  return roots(name).filter((w) => w.length > 1 && !GENERIC_ROOTS.has(w)).some((n) => words.some((w) => w.startsWith(n.slice(0, 4))))
}

const bare = (name) => name.replace(/ \([^)]*\)$/, '')
const GROUP = {
  'populous-countries': { kind: 'country', many: 'pět nejlidnatějších států světa', nth: (o) => `Jsem ${o.m} stát světa.`, word: 'nejlidnatější' },
  'highest-mountains': { kind: 'peak', many: 'pět nejvyšších hor světa', nth: (o) => `Jsem ${o.f} hora světa.`, word: 'nejvyšší' },
  'highest-mountains-czechia': { kind: 'peak', many: 'pět nejvyšších hor Česka', nth: (o) => `Jsem ${o.f} hora Česka.`, word: 'nejvyšší' },
  'highest-volcanoes': { kind: 'peak', many: 'pět nejvyšších sopek světa', nth: (o) => `Jsem ${o.f} sopka světa.`, word: 'nejvyšší' },
  'longest-ranges': { kind: 'range', many: 'pět nejdelších pohoří na souši', nth: (o) => `Jsem ${o.n} pohoří na souši.`, word: 'nejdelší' },
  'largest-deserts': { kind: 'desert', many: 'pět největších pouští mimo polární kraje', nth: (o) => `Když nepočítáme polární pustiny, jsem ${o.f} poušť světa.`, word: 'největší' },
  'largest-islands': { kind: 'island', many: 'pět největších ostrovů světa', nth: (o) => `Jsem ${o.m} ostrov světa.`, word: 'největší' },
  'largest-peninsulas': { kind: 'peninsula', many: 'tři největší poloostrovy světa', nth: (o) => `Jsem ${o.m} poloostrov světa.`, word: 'největší' },
  'deepest-lakes': { kind: 'lake', many: 'pět nejhlubších jezer světa', nth: (o) => `Jsem ${o.n} jezero světa.`, word: 'nejhlubší' },
  'largest-lakes': { kind: 'lake', many: 'pět největších jezer světa', nth: (o) => `Podle rozlohy jsem ${o.n} jezero světa.`, word: 'největší' },
  'czech-rivers': { kind: 'river', many: 'pět nejdelších řek na území Česka', nth: (o) => `Na území Česka jsem ${o.f} řeka.`, word: 'nejdelší' },
  'largest-countries': { kind: 'country', many: 'pět největších států světa', nth: (o) => `Podle rozlohy jsem ${o.m} stát světa.`, word: 'největší' },
  'smallest-countries': { kind: 'country', many: 'pět nejmenších států světa', nth: (o) => `Podle rozlohy jsem ${o.m} stát světa.`, word: 'nejmenší' },
  'czech-cities': { kind: 'city', many: 'pět největších měst Česka', nth: (o) => `Podle počtu obyvatel jsem ${o.n} město v Česku.`, word: 'největší' },
}
const EACH = {
  'continent-summits': {
    kind: 'peak', says: {
      'Mount Everest': 'Jsem nejvyšší hora Asie.', Aconcagua: 'Jsem nejvyšší hora Jižní Ameriky.', Denali: 'Jsem nejvyšší hora Severní Ameriky.',
      'Kilimandžáro': 'Jsem nejvyšší hora Afriky.', 'Mount Vinson': 'Jsem nejvyšší hora Antarktidy.',
    },
  },
  'longest-rivers-continents': {
    kind: 'river', says: {
      Nil: 'Jsem nejdelší řeka Afriky.', 'Jang-c’-ťiang (Dlouhá řeka)': 'Jsem nejdelší řeka Asie.', Volha: 'Jsem nejdelší řeka Evropy.',
      Amazonka: 'Jsem nejdelší řeka Jižní Ameriky.', Murray: 'Jsem nejdelší řeka Austrálie.',
    },
  },
}

/** What the record lists say about a place: sentences that fit a group, and sentences that fit only it. */
function fromLists(place, lists) {
  const group = []
  const only = []
  for (const list of lists) {
    const each = EACH[list.id]
    const said = each?.kind === place.kind && Object.entries(each.says).find(([n]) => bare(n) === bare(place.name))
    // A continent record is put first, so that a world record stays the easier clue.
    if (said) only.unshift(said[1])
    const g = GROUP[list.id]
    const t = T[list.id]
    if (!g || g.kind !== place.kind) continue
    const rank = list.items.findIndex((i) => bare(i.name) === bare(place.name)) + 1
    if (!rank) continue
    group.push(`Patřím mezi ${g.many}.`)
    // Only the ranks that may be asked about are safe to state.
    const safe = rank === 1 ? t.top && !t.bad : t.pos?.includes(rank)
    const o = rank === 1 ? { m: g.word, f: g.word, n: g.word } : { m: `${ORD.m[rank]} ${g.word}`, f: `${ORD.f[rank]} ${g.word}`, n: `${ORD.n[rank]} ${g.word}` }
    if (safe) only.push(g.nth(o))
  }
  return { group, only }
}

const CONTINENTS = ['Evropa', 'Asie', 'Afrika', 'Severní Amerika', 'Jižní Amerika', 'Austrálie', 'Antarktida']
const IN = {
  Evropa: 'v Evropě', Asie: 'v Asii', Afrika: 'v Africe', 'Severní Amerika': 'v Severní Americe', 'Jižní Amerika': 'v Jižní Americe',
  'Austrálie': 'v Austrálii a Oceánii', Antarktida: 'v Antarktidě',
}
// On more than one continent, so that naming one would mislead.
const ACROSS = ['Rusko', 'Turecko', 'Kazachstán', 'Egypt', 'Ázerbájdžán', 'Gruzie', 'Indonésie']
const boxes = new WeakMap()
const continentOf = ({ lat, lon }, areas) => CONTINENTS.find((n) => {
  const polys = areas?.[`continent:${n}`]
  if (!polys) return false
  if (!boxes.has(polys)) boxes.set(polys, bbox(polys))
  return contains({ polys, box: boxes.get(polys) }, lat, lon)
})

/** Neighbours by land: countries whose borders share points. */
function neighbours(country, countries) {
  const own = new Set(country.polys.flat(2).map(pointKey))
  return countries.filter((c) => c.name !== country.name && !NOT_STATES.includes(c.name) && keysOf(c).filter((k) => own.has(k)).length > 1)
}
const pointKey = ([x, y]) => `${x},${y}`
const pointKeys = new WeakMap()
const keysOf = (c) => pointKeys.get(c) ?? pointKeys.set(c, c.polys.flat(2).map(pointKey)).get(c)

// Parts of the map that "the state ..." would be wrong for.
const NOT_STATES = [
  'Antarktida', 'ledovec Siačen', 'Grónsko', 'Západní Sahara', 'Hongkong', 'Macao', 'Portoriko', 'Falklandské ostrovy', 'Nová Kaledonie',
  'Francouzská Polynésie', 'Faerské ostrovy', 'Somaliland', 'Severní Kypr',
]

const extent = (ring) => {
  const xs = ring.map(([x]) => x)
  const ys = ring.map(([, y]) => y)
  return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys))
}

// The edge of these is not a real line, so a shape has to go well over before it counts.
const ROUGH = ['range', 'plain', 'desert', 'plateau', 'basin', 'peninsula', 'sea', 'ocean', 'strait', 'trench', 'seafloor']

/**
 * The whole shape of a place as separate lines of [lon, lat], or [] when the app has none. A river is its whole
 * course from `data.paths` (see `riverPaths` in data.js); its label point alone says nothing about the rest.
 */
function linesOf(place, data) {
  if (place.kind === 'river') {
    const course = data.paths?.[place.name]
    return course ? [course.flat()] : []
  }
  if (SPOTS.includes(place.kind)) return []
  return (areaOf(place, { lakes: [], ...data })?.polys ?? []).map((p) => p[0])
}

const LINES = [
  { at: 0, name: 'rovník' }, { at: 0, lon: true, name: 'nultý poledník' },
  { at: TROPIC, name: 'obratník Raka' }, { at: -TROPIC, name: 'obratník Kozoroha' },
  { at: POLAR, name: 'severní polární kruh' }, { at: -POLAR, name: 'jižní polární kruh' },
]

/** The equator, prime meridian, tropics and polar circles that one of the lines really goes across. */
function crossed(lines, margin) {
  return LINES.filter(({ at, lon }) => lines.some((line) => {
    const v = lon ? 0 : 1
    let [below, above, across] = [false, false, false]
    for (let i = 0; i < line.length; i++) {
      const d = line[i][v] - at
      if (d < -margin) below = true
      if (d > margin) above = true
      // A jump over the 180th meridian is not a way across the prime one.
      if (i && line[i - 1][v] - at <= 0 !== d <= 0 && Math.abs(line[i][0] - line[i - 1][0]) < 180) across = true
    }
    return below && above && (across || !lon)
  }))
}

/** The continent nearly all of the shape lies on, or of the point for a place without one. */
function continentFor(place, lines, data) {
  if (['ocean', 'sea', 'strait', 'trench', 'seafloor', 'continent'].includes(place.kind) || ACROSS.includes(place.name)) return null
  if (SPOTS.includes(place.kind)) return continentOf(place, data.areas)
  const all = lines.flat()
  const count = {}
  for (let i = 0; i < all.length; i += Math.max(1, Math.floor(all.length / 200))) {
    const found = continentOf({ lon: all[i][0], lat: all[i][1] }, data.areas)
    if (found) count[found] = (count[found] ?? 0) + 1
  }
  const [best] = Object.entries(count).sort((a, b) => b[1] - a[1])
  const total = Object.values(count).reduce((a, b) => a + b, 0)
  return best && best[1] >= 0.97 * total ? best[0] : null
}

// A sentence about the state under the label point. Seas get none: the point says nothing about their shores.
const STATE = {
  river: (s) => `Protékám státem ${s}.`,
  range: (s) => `Táhnu se státem ${s}.`,
  peak: (s) => `Stojím ve státě ${s}.`,
  lake: (s) => `Zasahuji do státu ${s}.`,
  desert: (s) => `Zasahuji do státu ${s}.`,
  plain: (s) => `Zasahuji do státu ${s}.`,
  plateau: (s) => `Zasahuji do státu ${s}.`,
  basin: (s) => `Zasahuji do státu ${s}.`,
  island: (s) => `Najdeš na mně území státu ${s}.`,
  peninsula: (s) => `Najdeš na mně území státu ${s}.`,
  waterfall: (s) => `Najdeš mě ve státě ${s}.`,
  cape: (s) => `Najdeš mě ve státě ${s}.`,
}
const LIE = { river: 'Teču', range: 'Táhnu se', peak: 'Stojím', desert: 'Rozkládám se', plain: 'Rozkládám se' }

// Lengths of these are argued about.
const NO_LENGTH = ['Amazonka', 'Nil', 'Andy']
function measured(place, lists) {
  if (place.kind === 'peak') return place.height ? `Měřím ${num(place.height)} m.` : null
  for (const id of ['longest-rivers', 'longest-rivers-continents', 'longest-ranges', 'czech-rivers']) {
    const item = lists.find((l) => l.id === id)?.items.find((i) => bare(i.name) === bare(place.name))
    if (!item || NO_LENGTH.includes(bare(item.name)) || (place.kind === 'range') !== (id === 'longest-ranges')) continue
    if (place.kind !== 'river' && place.kind !== 'range') continue
    const length = `${item.approx ? 'asi ' : ''}${num(item.value)} km`
    return id === 'czech-rivers' ? `Na území Česka měřím ${length}.` : `Měřím ${length}.`
  }
  return null
}

// More than one seat, or a capital that is argued about: none of them is asked or told.
export const ARGUED = ['Izrael', 'Palestina', 'Jihoafrická republika', 'Bolívie', 'Pobřeží slonoviny', 'Tanzanie', 'Srí Lanka', 'Benin', 'Burundi', 'Eswatini']

// Peaks that stand clearly inside one state. For any other, naming a state would take a side of a border.
export const ONE_STATE_PEAKS = [
  'Kilimandžáro', 'Aconcagua', 'Denali', 'Fudži', 'Etna', 'Vesuv', 'Olymp', 'Gerlachovský štít', 'Mount Kosciuszko', 'Mount Cook', 'Mount Kenya',
  'Elbrus', 'Ararat', 'Popocatépetl', 'Pico de Orizaba', 'Mount Logan', 'Chimborazo', 'Huascarán', 'Ključevskaja', 'Ras Dašen', 'Mauna Kea',
]

// Finding the state of every capital takes long, so it is done once for the map's countries.
const seats = new WeakMap()
export function capitals(data) {
  if (!seats.has(data.countries)) {
    const out = new Map()
    for (const p of places) {
      if (p.kind !== 'city' || !p.capital || p.dup) continue
      const state = stateOf(p, data)
      if (ARGUED.includes(state)) continue
      out.set(state, [...(out.get(state) ?? []), p])
    }
    seats.set(data.countries, out)
  }
  return seats.get(data.countries)
}
const capitalsOf = (state, data) => capitals(data).get(state) ?? []

const degrees = (value, plus, minus, what) => `Ležím přibližně na ${Math.abs(Math.round(value))}° ${value > 0 ? plus : minus} ${what}.`

/**
 * A draft of a clues question about a place or a country, hardest clue first, from the app's data only.
 * Null when there are not two true clues of which the last one points to this place alone.
 * `data` is the app data; `areas` in it (`loadAreas`) and `paths` (`riverPaths`) add clues about shapes.
 */
export function cluesFor(place, { seed = 1, data, lists = records } = {}) {
  if (!data) return null
  const { name, kind, lat, lon } = place
  const country = kind === 'country' ? data.countries.find((c) => c.name === name) : null
  if (kind === 'country' && !country) return null
  const { group, only } = fromLists(place, lists)
  const lines = linesOf(place, data)
  const clues = []
  // Coordinates only for what is a spot on the map.
  if (SPOTS.includes(kind)) {
    clues.push(Math.round(lat) ? degrees(lat, 'severní', 'jižní', 'šířky') : 'Ležím téměř na rovníku.')
    if (kind === 'city' && Math.round(lon) && Math.abs(Math.round(lon)) < 180) clues.push(degrees(lon, 'východní', 'západní', 'délky'))
  }
  const measure = measured(place, lists)
  if (measure) clues.push(measure)
  const through = kind === 'river' ? 'Protínám' : 'Prochází mnou'
  clues.push(...shuffled(crossed(lines, ROUGH.includes(kind) ? 1 : 0.3), `${seed}|${name}|lines`).slice(0, 2).map((l) => `${through} ${l.name}.`))
  // In a set about Czechia "in Europe" and "in the state Česko" say nothing.
  const home = kind !== 'country' && (inCzechia(lat, lon) || lists.some((l) => l.id === 'czech-rivers' && l.items.some((i) => kind === 'river' && i.name === name)))
  const continent = home ? null : continentFor(place, lines, data)
  if (continent) clues.push(`${LIE[kind] ?? 'Ležím'} ${IN[continent]}.`)
  const easy = []
  if (country) {
    const count = lists.find((l) => l.id === 'most-neighbours')?.items.find((i) => i.name === name && !i.approx)
    if (count) clues.push(`Po souši mám ${count.value} sousedů.`)
    clues.push(...group)
    // The best known neighbours of the largest part, so that an overseas border does not puzzle anyone.
    const largest = (c) => c.polys.reduce((a, b) => (extent(b[0]) > extent(a[0]) ? b : a))
    const known = neighbours({ ...country, polys: [largest(country)] }, data.countries)
      // A border of an overseas part, such as France in South America, would puzzle.
      .filter((n) => !names(n.name, name) && neighbours({ ...n, polys: [largest(n)] }, [{ ...country, polys: [largest(country)] }]).length)
      .sort((a, b) => a.rank - b.rank || extent(largest(b)[0]) - extent(largest(a)[0]))
      .slice(0, 2)
    if (known.length) clues.push(`Mezi mé sousedy patří ${known.map((n) => n.name).join(' a ')}.`)
    const capitals = capitalsOf(name, data)
    if (capitals.length) easy.push(`${capitals.length > 1 ? 'Jedno z mých hlavních měst' : 'Mé hlavní město'} je ${capitals[0].name}.`)
  } else {
    const state = data.country(lat, lon)?.name
    if (!home && state && !NOT_STATES.includes(state) && STATE[kind] && (kind !== 'peak' || ONE_STATE_PEAKS.includes(name))) clues.push(STATE[kind](state))
    clues.push(...group)
    if (kind === 'city' && place.capital) {
      const of = stateOf(place, data)
      // With two capitals the state does not tell which one is meant.
      if (of && capitalsOf(of, data).length === 1) easy.push(`Jsem hlavní město státu ${of}.`)
    }
  }
  const safe = (c) => !names(c, name)
  // The last clue has to fit this place alone, and may not be lost for saying its name.
  const last = [...only, ...easy].filter(safe).at(-1)
  if (!last) return null
  const all = [...clues, ...only, ...easy].filter((c) => safe(c) && c !== last)
  const picked = [...all.slice(-4), last]
  if (picked.length < 2) return null
  return {
    ...base('clues', 'Kdo jsem? Najdi mě na glóbu.', MAP_OF[kind] ?? 'terrain', ''),
    clues: picked, by: 'globe', target: { name, kind, lat, lon }, ...tolerance(place),
  }
}

// `verdict` is the mark in the data of a right option; every other mark on the same axis makes a wrong one.
const SIDES = {
  north: { axis: 'lat', verdict: 'n', line: 'equator', text: 'Které z těchto států leží celé na severní polokouli?', lead: 'Celé na severní polokouli' },
  south: { axis: 'lat', verdict: 's', line: 'equator', text: 'Které z těchto států leží celé na jižní polokouli?', lead: 'Celé na jižní polokouli' },
  east: { axis: 'lon', verdict: 'e', line: 'prime', text: 'Které z těchto států leží celé na východní polokouli?', lead: 'Celé na východní polokouli' },
  west: { axis: 'lon', verdict: 'w', line: 'prime', text: 'Které z těchto států leží celé na západní polokouli?', lead: 'Celé na západní polokouli' },
  equator: { axis: 'lat', verdict: 'x', line: 'equator', text: 'Kterými z těchto států prochází rovník?', lead: 'Na obou stranách rovníku' },
}
export const HEMISPHERES = Object.keys(SIDES)
const NOT = {
  lat: { n: 'jen severní polokoule', s: 'jen jižní polokoule', x: 'po obou stranách rovníku' },
  lon: { e: 'jen východní polokoule', w: 'jen západní polokoule', x: 'po obou stranách nultého poledníku' },
}

// Those wrong for the same reason are named together, the ones across the line first.
const reasons = (wrong, why) => [...new Set(wrong.map((x) => x.mark))].sort((a, b) => (b === 'x') - (a === 'x'))
  .map((mark) => `${wrong.filter((x) => x.mark === mark).map((x) => x.name).join(', ')} (${why[mark]})`).join('; ')

/** "Which of these states lie there?" with one to three right among four (easy) or five (hard); null without enough states. */
export function fromHemisphere(side, { level = 'easy', seed = 1, data } = {}) {
  const { axis, verdict, line, text, lead } = SIDES[side]
  const key = `${side}|${level}|${seed}`
  const states = shuffled(Object.entries(hemisphereStates), key)
    .filter(([, row]) => row[axis] && (level === 'hard' || row.level === 'easy'))
    .map(([name, row]) => ({ name, mark: row[axis], at: data.countries.find((c) => c.name === name) }))
    .filter((x) => x.at)
  const size = level === 'hard' ? 5 : 4
  const count = shuffled([1, 2, 3], `${key}|count`)[0]
  const right = states.filter((x) => x.mark === verdict).slice(0, count)
  const others = states.filter((x) => x.mark !== verdict)
  // A state across the line is the instructive wrong answer, so one of them is there when it can be.
  const across = others.find((x) => x.mark === 'x')
  const wrong = (across ? [across, ...others.filter((x) => x !== across)] : others).slice(0, size - right.length)
  if (!right.length || right.length + wrong.length < size) return null
  const options = shuffled([...right, ...wrong], `${key}|places`)
  return {
    id: newId(), type: 'several', text, map: 'political', names: false, seconds: null, line,
    options: options.map((x) => ({ text: x.name, lat: x.at.lat, lon: x.at.lon })),
    correct: options.flatMap((x, i) => (x.mark === verdict ? [i] : [])),
    explain: `${lead}: ${right.map((x) => x.name).join(', ')}. Špatně: ${reasons(wrong, NOT[axis])}.`,
  }
}
