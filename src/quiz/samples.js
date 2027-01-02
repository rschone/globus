// Ready sets. Own wording; places come from the app's lists, so a hit on their area can be checked.
import { places } from '../places.js'
import { POLAR, TROPIC, formatLat, formatLon } from '../geo.js'
import { orderQuestion, tolerance } from './make.js'

const q = (type, text, explain, rest, map = 'terrain') => ({ type, text, map, names: false, explain, seconds: null, ...rest })

/** "Find a place of the app." `at` gives a state, which is not in the list of places. */
function find(kind, name, text, explain, map, at) {
  const p = at ? { name, kind, ...at } : places.find((x) => x.kind === kind && x.name === name && !x.dup)
  return q('globe', text, explain, { target: { name, kind, lat: p.lat, lon: p.lon }, ...tolerance(p) }, map)
}
const point = (lat, lon, text, explain, full = 150, zero = 2000) => q('globe', text, explain, { target: { lat, lon }, full, zero })
/** The first option is the right one; `at` says where it goes among the others. */
function pick(text, [right, ...wrong], at, explain, map, rest) {
  const options = wrong.map((o) => (typeof o === 'string' ? { text: o } : o))
  options.splice(at, 0, typeof right === 'string' ? { text: right } : right)
  return q('choice', text, explain, { options, correct: at, ...rest }, map)
}
/** Options that name a place carry its point, so that the map shows where it is. */
const opt = (kind) => (name) => {
  const p = places.find((x) => x.kind === kind && x.name === name && !x.dup)
  return spot(name, p.lat, p.lon)
}
const [city, lake, desert, plain, sea, ocean] = ['city', 'lake', 'desert', 'plain', 'sea', 'ocean'].map(opt)
// A point about the middle of the course; the label point of a river may lie near one end.
const MIDDLE = { Dunaj: [47.8, 18.75], Labe: [50.77, 14.2], Volha: [55.75, 49.1], Niger: [13.5, 2.1] }
const river = (name) => (MIDDLE[name] ? spot(name, ...MIDDLE[name]) : opt('river')(name))
// States and the smaller Czech places are not in the app's list of places.
const state = (name, lat, lon) => spot(name, lat, lon)
const guess = (text, value, unit, full, zero, explain, map) => q('number', text, explain, { value, unit, full, zero }, map)
const spot = (text, lat, lon) => ({ text, lat, lon })

/** `items` are [text, note, lat?, lon?] from first to last. */
function order(text, from, to, items, explain, map) {
  const { id, ...question } = orderQuestion(text, items.map(([t, note, lat, lon]) => ({ text: t, ...(note && { note }), ...(lat !== undefined && { lat, lon }) })), { from, to, map, explain })
  return question
}
const spotOf = (kind, name) => places.find((x) => x.kind === kind && x.name === name && !x.dup)
const where = (kind, name, note) => {
  const p = spotOf(kind, name)
  return [name, note(p), p.lat, p.lon]
}
const height = (p) => `${p.height.toLocaleString('cs-CZ')} m`
/** "Who am I?" answered on the globe or by a choice; clues go from the hardest to the easiest. */
const whoGlobe = (kind, name, clues, fact, map, at) => {
  const { target, full, zero } = find(kind, name, '', '', map, at)
  return q('clues', 'Kdo jsem? Najdi mě na glóbu.', fact, { clues, by: 'globe', target, full, zero }, map)
}
const whoPick = (answers, at, clues, fact, map) => {
  const { options, correct } = pick('', answers, at, '', map)
  return q('clues', 'Kdo jsem? Vyber z možností.', fact, { clues, by: 'choice', options, correct }, map)
}

// One view for every question, so that where the globe starts hints at nothing.
const CZECHIA = { lat: 49.8, lon: 15.5, altitude: 0.08 }
const inCzechia = (x) => ({ ...x, view: CZECHIA, borders: true })

/** "Choose all that are right"; `options` are [name, lat, lon, right]. */
const several = (text, options, explain, line, map = 'political') => q('several', text, explain, {
  options: options.map(([name, lat, lon]) => spot(name, lat, lon)),
  correct: options.flatMap((o, i) => (o[3] ? [i] : [])),
  ...(line && { line }),
}, map)

const set = (id, title, questions) => ({ v: 1, title, questions: questions.map((x, i) => ({ id: `${id}${i + 1}`, ...x })) })

export const samples = [
  set('pol', 'Poledníky a rovnoběžky', [
    pick('Jak se jmenuje rovnoběžka 0°?', ['Rovník', 'Obratník Raka', 'Severní polární kruh', 'Datová hranice'], 1,
      'Rovník dělí Zemi na severní a jižní polokouli.'),
    pick('Kterým místem prochází nultý poledník?', [spot('Greenwich v Londýně', 51.478, 0), spot('Paříž', 48.857, 2.352), spot('Řím', 41.903, 12.496), spot('Berlín', 52.52, 13.405)], 2,
      'Nultý poledník prochází hvězdárnou v Greenwichi.', 'political'),
    pick('Odkud a kam vede každý poledník?', ['Od severního pólu k jižnímu', 'Kolem Země od západu na východ', 'Od rovníku k obratníku', 'Od nultého poledníku k datové hranici'], 3,
      'Poledníky spojují severní a jižní pól.'),
    guess('Na kolika stupních severní šířky leží obratník Raka? Stačí celé stupně.', 23, '°', 1, 6,
      'Obratník Raka leží na 23,44° severní šířky.'),
    point(0, 0, 'Najdi na glóbu bod, kde se rovník protíná s nultým poledníkem.', 'Ten bod leží v Atlantském oceánu u západní Afriky.', 200, 2000),
    point(30, 31, 'Najdi na glóbu místo o souřadnicích 30° s. š., 31° v. d.', 'Je to v Egyptě u Káhiry.'),
    pick('Které z těchto měst leží na jižní polokouli?', [spot('Lima', -12.046, -77.043), spot('Káhira', 30.044, 31.236), spot('Tokio', 35.677, 139.65), spot('Madrid', 40.417, -3.704)], 2,
      'Lima leží asi na 12° jižní šířky.', 'political'),
    guess('O kolik stupňů se Země otočí kolem své osy za jednu hodinu?', 15, '°', 0, 5, '360° za 24 hodin je 15° za hodinu.'),
    pick('Které město leží nejblíž místu 34° j. š., 18° v. d.?', [spot('Kapské Město', -33.925, 18.424), spot('Buenos Aires', -34.604, -58.382), spot('Sydney', -33.869, 151.209), spot('Santiago de Chile', -33.449, -70.669)], 0,
      'Všechna čtyři města leží podobně daleko na jih, liší se zeměpisnou délkou.', 'political'),
    order('Seřaď rovnoběžky od severu k jihu.', 'nejsevernější', 'nejjižnější', [
      ['Severní polární kruh', formatLat(POLAR)], ['Obratník Raka', formatLat(TROPIC)], ['Rovník', formatLat(0)], ['Obratník Kozoroha', formatLat(-TROPIC)],
    ], 'Obratníky i polární kruhy leží na obou polokoulích stejně daleko od rovníku.'),
  ]),
  set('afr', 'Afrika: slepá mapa', [
    find('desert', 'Sahara', 'Najdi na glóbu Saharu.', 'Sahara je největší horká poušť světa v severní Africe.'),
    find('island', 'Madagaskar', 'Najdi na glóbu Madagaskar.', 'Madagaskar je velký ostrov u jihovýchodní Afriky.'),
    find('lake', 'Viktoriino jezero', 'Najdi na glóbu Viktoriino jezero.', 'Viktoriino jezero je největší jezero Afriky.', 'water'),
    find('peak', 'Kilimandžáro', 'Najdi na glóbu Kilimandžáro.', 'Kilimandžáro je nejvyšší hora Afriky, měří 5 895 m.'),
    find('peninsula', 'Somálský poloostrov', 'Najdi na glóbu Somálský poloostrov.', 'Somálský poloostrov vybíhá na východě Afriky do Arabského moře.'),
    find('range', 'Atlas', 'Najdi na glóbu pohoří Atlas.', 'Atlas leží na severozápadě Afriky.'),
    find('country', 'Egypt', 'Najdi na glóbu Egypt.', 'Egypt leží na severovýchodě Afriky.', 'political', { lat: 26.5, lon: 29.8, rank: 2 }),
    find('sea', 'Guinejský záliv', 'Najdi na glóbu Guinejský záliv.', 'Guinejský záliv je u západního pobřeží Afriky.', 'water'),
    find('cape', 'Mys Dobré naděje', 'Najdi na glóbu Mys Dobré naděje.', 'Mys Dobré naděje leží na jihu Afriky.'),
    order('Seřaď města od severu k jihu.', 'nejsevernější', 'nejjižnější', ['Káhira', 'Dakar', 'Nairobi', 'Kapské Město'].map((n) => where('city', n, (p) => formatLat(p.lat))),
      '', 'political'),
  ]),
  set('evr', 'Evropa: hory a řeky', [
    find('range', 'Alpy', 'Najdi na glóbu Alpy.', 'Alpy se táhnou od Středozemního moře ve Francii až k Vídni.'),
    find('range', 'Pyreneje', 'Najdi na glóbu Pyreneje.', 'Pyreneje leží mezi Španělskem a Francií.'),
    find('range', 'Karpaty', 'Najdi na glóbu Karpaty.', 'Karpaty tvoří oblouk od Vídně a Bratislavy až po Srbsko.'),
    find('range', 'Ural', 'Najdi na glóbu pohoří Ural.', 'Po Uralu se obvykle vede hranice Evropy a Asie.'),
    pick('Která řeka je nejdelší v Evropě?', [river('Volha'), river('Dunaj'), river('Rýn'), river('Labe')], 2, 'Volha měří asi 3 534 km.', 'terrain'),
    pick('Do kterého moře teče Dunaj?', ['Do Černého moře', 'Do Severního moře', 'Do Baltského moře', 'Do Jaderského moře'], 1,
      'Dunaj končí deltou v Černém moři.', 'terrain', { show: { river: 'Dunaj' } }),
    pick('Kterým z těchto hlavních měst Dunaj neprotéká?', ['Praha', 'Vídeň', 'Bratislava', 'Budapešť'].map(city), 3,
      'Prahou protéká Vltava. Dunaj teče Vídní, Bratislavou, Budapeští i Bělehradem.', 'terrain'),
    pick('Kam se vlévá Rýn?', ['Do Severního moře', 'Do Středozemního moře', 'Do Černého moře', 'Do Baltského moře'], 0,
      'Rýn ústí do Severního moře v Nizozemsku.', 'terrain', { show: { river: 'Rýn' } }),
    guess('Kolik metrů nad mořem měří Mont Blanc?', 4808, 'm', 50, 1000, 'Mont Blanc měří 4 808 m.'),
    order('Seřaď hory od nejvyšší po nejnižší.', 'nejvyšší', 'nejnižší', [
      where('peak', 'Grossglockner', height), where('peak', 'Etna', height), where('peak', 'Gerlachovský štít', height), where('peak', 'Sněžka', height),
    ], ''),
  ]),
  set('cz', 'Česko', [
    inCzechia(find('peak', 'Sněžka', 'Najdi na glóbu Sněžku.', 'Sněžka v Krkonoších měří 1 603 m.')),
    inCzechia(find('peak', 'Praděd', 'Najdi na glóbu Praděd.', 'Praděd v Hrubém Jeseníku je nejvyšší hora Moravy.')),
    inCzechia(find('range', 'Šumava', 'Najdi na glóbu Šumavu.', 'Šumava leží na jihozápadě Česka.')),
    inCzechia(find('city', 'Brno', 'Najdi na glóbu Brno.', 'Brno je druhé největší město Česka.', 'political')),
    inCzechia(pick('Která řeka je na území Česka nejdelší?', [river('Vltava'), river('Labe'), river('Morava'), river('Ohře')], 1, 'Vltava měří 430 km.', 'terrain')),
    inCzechia(pick('Který rybník je v Česku největší?', [lake('Rožmberk'), spot('Bezdrev', 49.0505, 14.3848), spot('Dvořiště', 49.065, 14.6631), spot('Velký Tisý', 49.0625, 14.7153)], 2, 'Rožmberk na Třeboňsku má asi 647 ha.', 'water')),
    inCzechia(pick('U které obce leží nejzápadnější bod Česka?', [spot('Krásná u Aše', 50.2525, 12.0906), spot('Lobendava', 51.0556, 14.3147), spot('Bukovec', 49.5503, 18.8589), spot('Vyšší Brod', 48.5525, 14.3331)], 3,
      'Nejzápadnější bod leží v obci Krásná u Aše.', 'political')),
    guess('Kolik krajů má Česko, když počítáš i Prahu?', 14, 'krajů', 0, 3, 'Česko má 14 krajů.', 'political'),
    inCzechia(pick('Které přírodní jezero je v Česku největší?', [spot('Černé jezero', 49.1792, 13.1825), spot('Čertovo jezero', 49.165, 13.1978), spot('Plešné jezero', 48.7764, 13.8653), spot('Prášilské jezero', 49.0756, 13.4)], 1,
      'Černé jezero na Šumavě má 18,43 ha.', 'water')),
    inCzechia(order('Seřaď města od západu k východu.', 'nejzápadnější', 'nejvýchodnější', ['Plzeň', 'Praha', 'Brno', 'Ostrava'].map((n) => where('city', n, (p) => formatLon(p.lon))),
      'Plzeň leží na západě Čech, Ostrava na severovýchodě Česka.', 'political')),
  ]),
  set('rek', 'Rekordy světa', [
    find('peak', 'Mount Everest', 'Najdi na glóbu nejvyšší horu světa.', 'Mount Everest měří 8 849 m.'),
    pick('Která řeka má největší průtok na světě?', [river('Amazonka'), river('Kongo'), river('Nil'), river('Volha')], 2,
      'Amazonka má průtok asi 209 000 m³ za sekundu.', 'terrain'),
    find('lake', 'Bajkal', 'Najdi na glóbu nejhlubší jezero světa.', 'Bajkal je hluboký 1 642 m.', 'water'),
    find('island', 'Grónsko', 'Najdi na glóbu největší ostrov světa.', 'Grónsko má asi 2,2 milionu km².'),
    find('trench', 'Mariánský příkop', 'Najdi na glóbu nejhlubší oceánský příkop.', 'Mariánský příkop je hluboký asi 10 994 m.', 'water'),
    pick('Která poušť je největší, když nepočítáme polární pustiny?', ['Sahara', 'Arabská poušť', 'Gobi', 'Kalahari'].map(desert), 2,
      'Sahara má asi 9,1 milionu km².'),
    pick('Který stát je nejmenší na světě?', [state('Vatikán', 41.9, 12.5), state('Monako', 43.7, 7.4), state('Nauru', -0.5, 166.9), state('San Marino', 43.9, 12.4)], 1, 'Vatikán má jen 0,44 km².', 'political'),
    pick('Který stát měl podle odhadu OSN pro rok 2026 nejvíc obyvatel?', [state('Indie', 22.7, 79.4), state('Čína', 32.5, 106.3), state('Spojené státy', 39.5, -97.5), state('Indonésie', -1, 101.9)], 3,
      'Indie měla podle odhadu asi 1 477 milionů obyvatel a Čínu předstihla v roce 2023.', 'political'),
    pick('Který oceán je největší?', ['Tichý oceán', 'Atlantský oceán', 'Indický oceán', 'Jižní oceán'].map(ocean), 0,
      'Tichý oceán má asi 169 milionů km².', 'water'),
    order('Seřaď světadíly od největšího po nejmenší.', 'největší', 'nejmenší', [
      ['Asie', 'asi 44,6 milionu km²'], ['Afrika', 'asi 30,3 milionu km²'], ['Antarktida', 'asi 14 milionů km²'], ['Evropa', 'asi 10,5 milionu km²'],
    ], '', 'political'),
  ]),
  set('oly', 'Zeměpisná dílna pro 6. a 7. třídu', [
    point(-25, 60, 'Loď hlásí polohu 25° j. š., 60° v. d. Ukaž, kde je.', 'Loď pluje v Indickém oceánu.', 200, 2000),
    pick('Které město leží přibližně na 60° s. š., 30° v. d.?', [spot('Petrohrad', 59.939, 30.316), spot('Oslo', 59.914, 10.752), spot('Káhira', 30.044, 31.236), spot('Anchorage', 61.218, -149.9)], 1,
      'Petrohrad leží u 60. rovnoběžky a 30. poledníku. Káhira má čísla prohozená.', 'political'),
    guess('V Praze je v zimě 12:00. Kolik hodin je v tu chvíli v Tokiu? Napiš jen hodinu.', 20, 'h', 0, 1,
      'Tokio je v zimě o 8 hodin napřed před Prahou.', 'time'),
    guess('Dvě místa mají místní sluneční čas o 3 hodiny odlišný. O kolik stupňů zeměpisné délky jsou od sebe?', 45, '°', 0, 15,
      'Jedna hodina odpovídá 15°, tři hodiny 45°.'),
    find('island', 'Madagaskar', 'Jsem velký ostrov u jihovýchodní Afriky a lemuři původně žili jen u mě. Najdi mě.', 'Je to Madagaskar.'),
    pick('Tři z nich jsou pouště. Co mezi ně nepatří?', [plain('Amazonská nížina'), ...['Gobi', 'Kalahari', 'Namib'].map(desert)], 2,
      'Amazonská nížina je vlhká a porostlá deštným lesem.'),
    pick('Které pořadí světadílů podle rozlohy od největšího je správné?', ['Asie, Afrika, Severní Amerika', 'Afrika, Asie, Severní Amerika', 'Asie, Severní Amerika, Afrika', 'Severní Amerika, Asie, Afrika'], 3,
      'Asie má asi 44,6, Afrika 30,3 a Severní Amerika 24,7 milionu km².', 'political'),
    guess('Mapa má měřítko 1 : 100 000. Kolik kilometrů ve skutečnosti je 5 cm na mapě?', 5, 'km', 0, 2,
      '1 cm na mapě je 1 km, 5 cm je tedy 5 km.'),
    guess('Dvě místa leží na stejném poledníku a dělí je 10° zeměpisné šířky. Kolik kilometrů to přibližně je?', 1110, 'km', 30, 400,
      'Jeden stupeň šířky je asi 111 km.'),
    pick('Které z těchto měst leží nejblíž k rovníku?', [spot('Quito', -0.18, -78.467), spot('Bangkok', 13.756, 100.502), spot('Lima', -12.046, -77.043), spot('Káhira', 30.044, 31.236)], 2,
      'Quito leží skoro přesně na rovníku.', 'political'),
  ]),
  set('kdo', 'Kdo jsem? Hádej podle nápověd', [
    whoGlobe('country', 'Egypt', [
      'Prochází mnou obratník Raka i 30. poledník východní délky.', 'Mezi mé sousedy patří Libye a Súdán.', 'U mého hlavního města stojí slavné pyramidy v Gíze.', 'Moje hlavní město je Káhira.',
    ], 'Přes Egypt vede Suezský průplav, zkratka pro lodě mezi Evropou a Asií.', 'political', { lat: 26.5, lon: 29.8, rank: 2 }),
    whoPick([river('Dunaj'), river('Rýn'), river('Labe'), river('Volha')], 2, [
      'Pramením v pohoří Schwarzwald v Německu.', 'Ústím do Černého moře.', 'Protékám čtyřmi hlavními městy.', 'Na mých březích leží Vídeň, Bratislava a Budapešť.',
    ], 'Dunaj je po Volze druhá nejdelší řeka Evropy.', 'terrain'),
    whoGlobe('peak', 'Kilimandžáro', [
      'Jsem sopka a nejvyšší hora svého světadílu a ležím kousek na jih od rovníku.', 'Měřím 5 895 m.', 'Stojím ve státě Tanzanie.', 'Tyčím se nad africkou savanou a na vrcholu mám ledovce.',
    ], 'Kilimandžáro tvoří tři sopečné kužely a nejvyšší z nich, Kibo, je spící sopka.'),
    whoPick(['Středozemní moře', 'Černé moře', 'Rudé moře', 'Karibské moře'].map(sea), 1, [
      'Leží ve mně Sicílie a Kréta.', 'S Atlantským oceánem mě spojuje Gibraltarský průliv.', 'Omývám břehy Evropy, Asie i Afriky.',
    ], 'Voda ve Středozemním moři je na východě slanější než na západě.', 'water'),
    whoPick(['Londýn', 'Paříž', 'Dublin', 'Berlín'].map(city), 3, [
      'Prochází mnou nultý poledník.', 'Protéká mnou Temže.', 'Jsem hlavní město Spojeného království.',
    ], 'Londýnské metro je nejstarší na světě, první úsek se otevřel v roce 1863.', 'political'),
    whoGlobe('country', 'Brazílie', [
      'Jsem největší stát svého světadílu a prochází mnou rovník.', 'V Jižní Americe sousedím se všemi státy kromě Chile a Ekvádoru.', 'Mluví se u mě portugalsky.', 'Teče mnou Amazonka a leží u mě Rio de Janeiro.',
    ], 'Rozlohou je Brazílie pátý největší stát světa.', 'political', { lat: -10, lon: -52, rank: 1 }),
    whoPick([river('Nil'), river('Niger'), river('Kongo'), river('Zambezi')], 2, [
      'Teču hlavně od jihu k severu.', 'Vlévám se do Středozemního moře.', 'Na svém dolním toku protékám Egyptem kolem Káhiry.',
    ], 'Pravidelné záplavy Nilu přinášely úrodné bahno, díky kterému vyrostla civilizace starého Egypta.', 'terrain'),
    whoGlobe('city', 'Tokio', [
      'Jsem hlavní město ostrovního státu v Tichém oceánu a ležím přibližně na 36° severní šířky.', 'Jsem na ostrově Honšú.', 'Můj stát se jmenuje Japonsko.',
    ], 'Tokio se dříve jmenovalo Edo.', 'political'),
    whoGlobe('island', 'Grónsko', [
      'Jsem ostrov a asi čtyři pětiny mého území pokrývá led, místy silný přes tři kilometry.', 'Patřím k Dánskému království, ale ležím u Severní Ameriky.',
      'Moje hlavní město se jmenuje Nuuk.', 'Jsem největší ostrov světa.',
    ], 'Lidé tu žijí hlavně na pobřeží, nejvíc na jihozápadě.'),
    whoPick([lake('Bajkal'), lake('Tanganika'), lake('Viktoriino jezero'), lake('Hořejší jezero')], 1, [
      'Vytéká ze mě jediná řeka, Angara.', 'Žije ve mně tuleň, který nikde jinde na světě není.', 'Ležím na Sibiři.', 'Jsem nejhlubší jezero světa.',
    ], 'V Bajkalu je asi pětina tekuté sladké vody na povrchu Země.', 'water'),
  ]),
  set('pul', 'Polokoule', [
    pick('Která čára dělí Zemi na severní a jižní polokouli?', ['Rovník', 'Nultý poledník', 'Obratník Raka', 'Severní polární kruh'], 2,
      'Zapamatuj si: nahoru od rovníku je sever, dolů jih.'),
    pick('Který poledník dělí spolu se 180. poledníkem Zemi na východní a západní polokouli?', ['Nultý poledník', '30. poledník v. d.', '90. poledník v. d.', '90. poledník z. d.'], 1,
      'Nultý poledník prochází Greenwichem v Londýně.'),
    several('Které z těchto států leží celé na severní polokouli?', [
      ['Brazílie', -12.1, -49.6, false], ['Japonsko', 36.1, 138.4, true], ['Austrálie', -24.1, 134, false], ['Kanada', 60.3, -101.9, true], ['Madagaskar', -18.6, 46.7, false],
    ], 'Japonsko i Kanada leží celé na sever od rovníku. Brazílií rovník prochází, leží tedy na obou polokoulích.', 'equator'),
    several('Které z těchto států leží celé na jižní polokouli?', [
      ['Austrálie', -24.1, 134, true], ['Egypt', 26.2, 29.4, false], ['Argentina', -33.5, -64.2, true], ['Indonésie', -1, 101.9, false], ['Madagaskar', -18.6, 46.7, true],
    ], 'Austrálie, Argentina i Madagaskar leží celé na jih od rovníku. Indonésií rovník prochází, leží tedy na obou polokoulích.', 'equator'),
    several('Které z těchto států leží celé na východní polokouli?', [
      ['Indie', 22.7, 79.4, true], ['Kanada', 60.3, -101.9, false], ['Francie', 46.7, 2.6, false], ['Čína', 32.5, 106.3, true], ['Austrálie', -24.1, 134, true],
    ], 'Indie, Čína i Austrálie leží celé na východ od nultého poledníku. Francií nultý poledník prochází, leží tedy na obou polokoulích.', 'prime'),
    several('Které z těchto států leží celé na západní polokouli?', [
      ['Španělsko', 40.1, -3.5, false], ['Mexiko', 23.9, -102.3, true], ['Egypt', 26.2, 29.4, false], ['Argentina', -33.5, -64.2, true], ['Japonsko', 36.1, 138.4, false],
    ], 'Mexiko i Argentina leží celé na západ od nultého poledníku. Španělskem nultý poledník prochází, leží tedy na obou polokoulích.', 'prime'),
    several('Kterými z těchto světadílů prochází rovník?', [
      ['Evropa', 50, 15, false], ['Afrika', 5, 20, true], ['Jižní Amerika', -15, -60, true], ['Severní Amerika', 45, -100, false], ['Antarktida', -79.8, 35.9, false],
    ], 'Rovník prochází Afrikou a Jižní Amerikou. Severní Amerika leží celá na sever od něj.', 'equator'),
    point(0, 180, 'Ukaž na glóbu místo, kde rovník protíná 180. poledník.', 'Ten bod leží v Tichém oceánu, na opačné straně Země než Guinejský záliv.', 300, 3000),
    guess('Kolik stupňů zeměpisné šířky je od rovníku k severnímu pólu?', 90, '°', 0, 30, 'Zeměpisná šířka se počítá od 0° na rovníku k pólům.'),
    order('Seřaď státy od severu k jihu.', 'nejsevernější', 'nejjižnější', [
      ['Švédsko', '', 65.9, 19], ['Egypt', '', 26.2, 29.4], ['Keňa', '', 0.5, 37.9], ['Madagaskar', '', -18.6, 46.7],
    ], '', 'political'),
  ]),
  set('ves', 'Vesmír', [
    pick('Proč se na Zemi střídá den a noc?', ['Země se otáčí kolem své osy', 'Slunce obíhá kolem Země', 'Měsíc zakrývá Slunce', 'Země obíhá kolem Slunce'], 1,
      'Slunce svítí vždy jen na polovinu Země a ta se otáčí.'),
    pick('V Praze je poledne. Ve kterém z těchto měst už je večer?', [spot('Tokio', 35.677, 139.65), spot('New York', 40.713, -74.006), spot('Londýn', 51.507, -0.128), spot('Káhira', 30.044, 31.236)], 2,
      'Tokio leží daleko na východě, Slunce tam zapadá mnohem dřív než u nás.', 'political'),
    pick('Co hlavně způsobuje střídání ročních období?', ['Sklon zemské osy', 'Vzdálenost od Slunce', 'Přitažlivost Měsíce', 'Rychlost otáčení Země'], 2,
      'Léto je u nás, když je severní polokoule přikloněná ke Slunci.'),
    pick('Kdy je Země Slunci nejblíž?', ['Začátkem ledna', 'Začátkem dubna', 'Začátkem července', 'Začátkem října'], 0,
      'Je to v naší zimě. Teplo tedy nedělá vzdálenost.'),
    guess('O kolik stupňů je nakloněná zemská osa? Stačí celé stupně.', 23, '°', 1, 8, 'Sklon je asi 23,4°.'),
    pick('Kolem kterého data je u nás den nejdelší?', ['21. června', '20. března', '23. září', '21. prosince'], 3,
      'Říká se tomu letní slunovrat.'),
    several('Na kterých z těchto míst Slunce v červnu někdy vůbec nezapadne?', [
      ['Tromsø', 69.65, 18.956, true], ['Praha', 50.088, 14.42, false], ['Longyearbyen', 78.223, 15.647, true], ['Káhira', 30.044, 31.236, false], ['Singapur', 1.29, 103.85, false],
    ], 'Polární den je jen za polárním kruhem, jako v Tromsø a Longyearbyenu. Ostatní místa leží jižněji.'),
    point(90, 0, 'Ukaž na glóbu nejsevernější bod Země.', 'Na severním pólu trvá den asi půl roku a noc také.', 500, 3000),
    guess('Kolik hodin trvá den na rovníku? Stačí celé hodiny.', 12, 'h', 0, 3, 'Na rovníku jsou den i noc celý rok skoro stejně dlouhé.'),
    order('Seřaď města podle délky dne 21. června od nejdelšího po nejkratší.', 'nejdelší den', 'nejkratší den', [
      ['Stockholm', 'asi 18 hodin', 59.329, 18.069], ['Praha', 'asi 16 hodin', 50.088, 14.42], ['Káhira', 'asi 14 hodin', 30.044, 31.236], ['Singapur', 'asi 12 hodin', 1.29, 103.85],
    ], 'Čím dál od rovníku na sever, tím je v červnu den delší.'),
  ]),
]

export default samples
