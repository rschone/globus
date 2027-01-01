// Ready sets. Own wording; places come from the app's lists, so a hit on their area can be checked.
import { places } from '../places.js'
import { tolerance } from './make.js'

const q = (type, text, explain, rest, map = 'terrain') => ({ type, text, map, names: false, explain, seconds: null, ...rest })

/** "Find a place of the app." `at` gives a state, which is not in the list of places. */
function find(kind, name, text, explain, map, at) {
  const p = at ? { name, kind, ...at } : places.find((x) => x.kind === kind && x.name === name && !x.dup)
  return q('globe', text, explain, { target: { name, kind, lat: p.lat, lon: p.lon }, ...tolerance(p) }, map)
}
const point = (lat, lon, text, explain, full = 150, zero = 2000) => q('globe', text, explain, { target: { lat, lon }, full, zero })
/** The first option is the right one; `at` says where it goes among the others. */
function pick(text, [right, ...wrong], at, explain, map) {
  const options = wrong.map((o) => (typeof o === 'string' ? { text: o } : o))
  options.splice(at, 0, typeof right === 'string' ? { text: right } : right)
  return q('choice', text, explain, { options, correct: at }, map)
}
const guess = (text, value, unit, full, zero, explain, map) => q('number', text, explain, { value, unit, full, zero }, map)
const spot = (text, lat, lon) => ({ text, lat, lon })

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
    guess('O kolik stupňů se Země otočí za jednu hodinu?', 15, '°', 0, 5, '360° za 24 hodin je 15° za hodinu.'),
    pick('Které město leží nejblíž místu 34° j. š., 18° v. d.?', [spot('Kapské Město', -33.925, 18.424), spot('Buenos Aires', -34.604, -58.382), spot('Sydney', -33.869, 151.209), spot('Santiago de Chile', -33.449, -70.669)], 0,
      'Všechna čtyři města leží podobně daleko na jih, liší se zeměpisnou délkou.', 'political'),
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
  ]),
  set('evr', 'Evropa: hory a řeky', [
    find('range', 'Alpy', 'Najdi na glóbu Alpy.', 'Alpy se táhnou od Středozemního moře ve Francii až k Vídni.'),
    find('range', 'Pyreneje', 'Najdi na glóbu Pyreneje.', 'Pyreneje leží mezi Španělskem a Francií.'),
    find('range', 'Karpaty', 'Najdi na glóbu Karpaty.', 'Karpaty tvoří oblouk od Vídně a Bratislavy až po Srbsko.'),
    find('range', 'Ural', 'Najdi na glóbu pohoří Ural.', 'Po Uralu se obvykle vede hranice Evropy a Asie.'),
    pick('Která řeka je nejdelší v Evropě?', ['Volha', 'Dunaj', 'Rýn', 'Labe'], 2, 'Volha měří asi 3 534 km.', 'water'),
    pick('Do kterého moře teče Dunaj?', ['Do Černého moře', 'Do Severního moře', 'Do Baltského moře', 'Do Jaderského moře'], 1,
      'Dunaj končí deltou v Černém moři.', 'water'),
    pick('Kterým z těchto hlavních měst Dunaj neprotéká?', ['Praha', 'Vídeň', 'Bratislava', 'Budapešť'], 3,
      'Prahou protéká Vltava. Dunaj teče Vídní, Bratislavou, Budapeští i Bělehradem.', 'water'),
    pick('Kam se vlévá Rýn?', ['Do Severního moře', 'Do Středozemního moře', 'Do Černého moře', 'Do Baltského moře'], 0,
      'Rýn ústí do Severního moře v Nizozemsku.', 'water'),
    guess('Kolik metrů nad mořem měří Mont Blanc?', 4808, 'm', 50, 1000, 'Mont Blanc měří 4 808 m.'),
  ]),
  set('cz', 'Česko', [
    find('peak', 'Sněžka', 'Najdi na glóbu Sněžku.', 'Sněžka v Krkonoších měří 1 603 m.'),
    find('peak', 'Praděd', 'Najdi na glóbu Praděd.', 'Praděd v Hrubém Jeseníku je nejvyšší hora Moravy.'),
    find('range', 'Šumava', 'Najdi na glóbu Šumavu.', 'Šumava leží na jihozápadě Česka.'),
    find('city', 'Brno', 'Najdi na glóbu Brno.', 'Brno je druhé největší město Česka.', 'political'),
    pick('Která řeka je na území Česka nejdelší?', ['Vltava', 'Labe', 'Morava', 'Ohře'], 1, 'Vltava měří 430 km.', 'water'),
    pick('Který rybník je v Česku největší?', ['Rožmberk', 'Bezdrev', 'Dvořiště', 'Velký Tisý'], 2, 'Rožmberk na Třeboňsku má asi 647 ha.', 'water'),
    pick('U které obce leží nejzápadnější bod Česka?', ['Krásná u Aše', 'Lobendava', 'Bukovec', 'Vyšší Brod'], 3,
      'Nejzápadnější bod leží v obci Krásná u Aše.', 'political'),
    guess('Kolik krajů má Česko, když počítáš i Prahu?', 14, 'krajů', 0, 3, 'Česko má 14 krajů.', 'political'),
    pick('Které přírodní jezero je v Česku největší?', ['Černé jezero', 'Čertovo jezero', 'Plešné jezero', 'Prášilské jezero'], 1,
      'Černé jezero na Šumavě má 18,43 ha.', 'water'),
  ]),
  set('rek', 'Rekordy světa', [
    find('peak', 'Mount Everest', 'Najdi na glóbu nejvyšší horu světa.', 'Mount Everest měří 8 849 m.'),
    pick('Která řeka má největší průtok na světě?', ['Amazonka', 'Kongo', 'Nil', 'Volha'], 2,
      'Amazonka má průtok asi 209 000 m³ za sekundu.', 'water'),
    find('lake', 'Bajkal', 'Najdi na glóbu nejhlubší jezero světa.', 'Bajkal je hluboký 1 642 m.', 'water'),
    find('island', 'Grónsko', 'Najdi na glóbu největší ostrov světa.', 'Grónsko má asi 2,2 milionu km².'),
    find('trench', 'Mariánský příkop', 'Najdi na glóbu nejhlubší oceánský příkop.', 'Mariánský příkop je hluboký asi 10 994 m.', 'water'),
    pick('Která poušť je největší, když nepočítáme polární pustiny?', ['Sahara', 'Arabská poušť', 'Gobi', 'Kalahari'], 2,
      'Sahara má asi 9,1 milionu km².'),
    pick('Který stát je nejmenší na světě?', ['Vatikán', 'Monako', 'Nauru', 'San Marino'], 1, 'Vatikán má jen 0,44 km².', 'political'),
    pick('Který stát měl podle odhadu OSN pro rok 2026 nejvíc obyvatel?', ['Indie', 'Čína', 'Spojené státy', 'Indonésie'], 3,
      'Indie měla podle odhadu asi 1 477 milionů obyvatel a Čínu předstihla v roce 2023.', 'political'),
    pick('Který oceán je největší?', ['Tichý oceán', 'Atlantský oceán', 'Indický oceán', 'Jižní oceán'], 0,
      'Tichý oceán má asi 169 milionů km².', 'water'),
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
    pick('Tři z nich jsou pouště. Co mezi ně nepatří?', ['Amazonská nížina', 'Gobi', 'Kalahari', 'Namib'], 2,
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
]

export default samples
