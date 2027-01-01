import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import settlements, { capitalNotes, capitals } from '../src/places/settlements.js'
import { places } from '../src/places.js'
import { makeData } from '../src/data.js'

const file = (n) => fs.readFileSync(new URL(`../public/data/${n}`, import.meta.url))
const json = (n) => JSON.parse(file(`${n}.json`))
const elevation = new Int16Array(new Uint8Array(file('elevation.bin')).buffer)
const coarse = makeData({ countries: json('countries'), lakes: [], rivers: [], timezones: [], elevation })
const detail = makeData({ countries: json('detail/countries'), lakes: [], rivers: [], timezones: [], elevation })
const country = (p) => (detail.country(p.lat, p.lon) ?? coarse.country(p.lat, p.lon))?.name

const added = settlements.city.map(([name, lat, lon, rank, extra = {}]) => ({ name, lat, lon, rank, ...extra }))
const base = places.filter((p) => p.kind === 'city' && !p.added)
const plain = (name) => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '')

// Capital of each sovereign state: UN members, Vatican, Kosovo and Taiwan. Israel's is disputed.
const CAPITALS = `Afghánistán:Kábul Albánie:Tirana Alžírsko:Alžír Andorra:Andorra_la_Vella Angola:Luanda Antigua_a_Barbuda:St._John's
Argentina:Buenos_Aires Arménie:Jerevan Austrálie:Canberra Ázerbájdžán:Baku Bahamy:Nassau Bahrajn:Manáma Bangladéš:Dháka Barbados:Bridgetown
Belgie:Brusel Belize:Belmopan Benin:Porto_Novo Bělorusko:Minsk Bhútán:Thimphu Bolívie:Sucre Bolívie:La_Paz Bosna_a_Hercegovina:Sarajevo
Botswana:Gaborone Brazílie:Brasília Brunej:Bandar_Seri_Begawan Bulharsko:Sofie Burkina_Faso:Ouagadougou Burundi:Gitega Čad:N'Djamena
Černá_Hora:Podgorica Česko:Praha Čína:Peking Dánsko:Kodaň Dominika:Roseau Dominikánská_republika:Santo_Domingo Džibutsko:Džibuti Egypt:Káhira
Ekvádor:Quito Eritrea:Asmara Estonsko:Tallinn Eswatini:Mbabane Etiopie:Addis_Abeba Fidži:Suva Filipíny:Manila Finsko:Helsinky Francie:Paříž
Gabon:Libreville Gambie:Banjul Ghana:Akkra Grenada:St._George's Gruzie:Tbilisi Guatemala:Guatemala Guinea:Konakry Guinea-Bissau:Bissau
Guyana:Georgetown Haiti:Port-au-Prince Honduras:Tegucigalpa Chile:Santiago_de_Chile Chorvatsko:Záhřeb Indie:Dillí Indonésie:Jakarta Irák:Bagdád
Írán:Teherán Irsko:Dublin Island:Reykjavík Itálie:Řím Izrael:Jeruzalém Jamajka:Kingston Japonsko:Tokio Jemen:Saná
Jihoafrická_republika:Pretorie Jižní_Korea:Soul Jižní_Súdán:Džuba Jordánsko:Ammán Kambodža:Phnompenh Kamerun:Yaoundé Kanada:Ottawa
Kapverdy:Praia Katar:Dauhá Kazachstán:Astana Keňa:Nairobi Kiribati:Tarawa Kolumbie:Bogotá Komory:Moroni Kongo:Brazzaville
Dem._rep._Kongo:Kinshasa Kosovo:Priština Kostarika:San_José Kuba:Havana Kuvajt:Kuvajt Kypr:Nikósie Kyrgyzstán:Biškek Laos:Vientiane
Lesotho:Maseru Libanon:Bejrút Libérie:Monrovia Libye:Tripolis Lichtenštejnsko:Vaduz Litva:Vilnius Lotyšsko:Riga Lucembursko:Lucemburk
Madagaskar:Antananarivo Maďarsko:Budapešť Malajsie:Kuala_Lumpur Malawi:Lilongwe Maledivy:Malé Mali:Bamako Malta:Valletta Maroko:Rabat
Marshallovy_ostrovy:Majuro Mauricius:Port_Louis Mauritánie:Nuakšott Mexiko:Mexico Mikronésie:Palikir Moldavsko:Kišiněv Monako:Monako
Mongolsko:Ulánbátar Mosambik:Maputo Myanmar:Neipyijto Namibie:Windhoek Nauru:Yaren Německo:Berlín Nepál:Káthmándú Niger:Niamey Nigérie:Abuja
Nikaragua:Managua Nizozemsko:Amsterdam Norsko:Oslo Nový_Zéland:Wellington Omán:Maskat Pákistán:Islámábád Palau:Ngerulmud Panama:Panamá
Papua-Nová_Guinea:Port_Moresby Paraguay:Asunción Peru:Lima Pobřeží_slonoviny:Yamoussoukro Polsko:Varšava Portugalsko:Lisabon Rakousko:Vídeň
Rovníková_Guinea:Ciudad_de_la_Paz Rumunsko:Bukurešť Rusko:Moskva Rwanda:Kigali Řecko:Atény Salvador:San_Salvador Samoa:Apia San_Marino:San_Marino
Saúdská_Arábie:Rijád Senegal:Dakar Severní_Korea:Pchjongjang Severní_Makedonie:Skopje Seychely:Victoria Sierra_Leone:Freetown Singapur:Singapur
Slovensko:Bratislava Slovinsko:Lublaň Somálsko:Mogadišo Spojené_arabské_emiráty:Abú_Zabí Spojené_království:Londýn Spojené_státy:Washington
Srbsko:Bělehrad Srí_Lanka:Kolombo Středoafrická_republika:Bangui Súdán:Chartúm Surinam:Paramaribo Svatá_Lucie:Castries
Svatý_Kryštof_a_Nevis:Basseterre Svatý_Tomáš_a_Princův_ostrov:São_Tomé Svatý_Vincenc_a_Grenadiny:Kingstown Sýrie:Damašek
Šalamounovy_ostrovy:Honiara Španělsko:Madrid Švédsko:Stockholm Švýcarsko:Bern Tádžikistán:Dušanbe Tanzanie:Dodoma Thajsko:Bangkok
Tchaj-wan:Tchaj-pej Togo:Lomé Tonga:Nuku'alofa Trinidad_a_Tobago:Port_of_Spain Tunisko:Tunis Turecko:Ankara Turkmenistán:Ašchabad Tuvalu:Funafuti
Uganda:Kampala Ukrajina:Kyjev Uruguay:Montevideo Uzbekistán:Taškent Vanuatu:Port_Vila Vatikán:Vatikán Venezuela:Caracas Vietnam:Hanoj
Východní_Timor:Dili Zambie:Lusaka Zimbabwe:Harare`.split(/\s+/).map((pair) => pair.split(':').map((s) => s.replaceAll('_', ' ')))

// In countries.json but not counted as sovereign states here.
const OTHER = ['Somaliland', 'Severní Kypr', 'Palestina', 'Západní Sahara', 'Cookovy ostrovy', 'Niue']

test('entries are valid', () => {
  assert.deepEqual(Object.keys(settlements), ['city'])
  for (const p of added) {
    assert.ok(Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180, p.name)
    assert.ok(Number.isInteger(p.rank) && p.rank >= 2 && p.rank <= 6, p.name)
    assert.ok(p.pop === undefined || (Number.isInteger(p.pop) && p.pop > 0), p.name)
  }
})

test('no city of places.js again, and no name twice', () => {
  const seen = new Set(base.map((p) => plain(p.name)))
  assert.deepEqual(added.filter((p) => seen.has(plain(p.name)) || !seen.add(plain(p.name))).map((p) => p.name), [])
  // The same spot under another spelling. The Vatican lies inside Rome, Brazzaville faces Kinshasa.
  const near = (a, b) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180)) < 0.05
  assert.deepEqual(added.filter((a) => !['Vatikán', 'Brazzaville'].includes(a.name) && base.some((b) => near(a, b))).map((p) => p.name), [])
})

test('capitals named for places.js exist there', () => {
  assert.deepEqual(capitals.filter((name) => !base.some((p) => p.name === name)), [])
})

test('every sovereign state has its capital, and every capital has a state', () => {
  const marked = new Set([...capitals, ...added.filter((p) => p.capital).map((p) => p.name)])
  assert.deepEqual(CAPITALS.filter(([, city]) => !marked.has(city)), [])
  // Taipei is marked although Czechia does not recognise Taiwan as a state.
  assert.deepEqual([...marked].filter((name) => !CAPITALS.some(([, city]) => city === name)), [])
  const states = new Set(CAPITALS.map(([state]) => state))
  const shapes = json('countries').map((c) => c.name)
  assert.ok(states.size >= 195, `${states.size} states`)
  assert.ok(shapes.filter((n) => states.has(n)).length > 180)
  assert.ok(OTHER.every((n) => !states.has(n)))
})

test('capital notes belong to capitals and have no em dash', () => {
  assert.deepEqual(Object.keys(capitalNotes).filter((name) => !capitals.includes(name)), [])
  for (const note of [...Object.values(capitalNotes), ...added.map((p) => p.note).filter(Boolean)]) assert.ok(!note.includes('\u2014'), note)
})

test('cities sit in the expected country', () => {
  const samples = {
    Rabat: 'Maroko', Abuja: 'Nigérie', Pretorie: 'Jihoafrická republika', Mogadišo: 'Somálsko', Dodoma: 'Tanzanie', Bamako: 'Mali',
    Guatemala: 'Guatemala', Islámábád: 'Pákistán', 'Kuala Lumpur': 'Malajsie', 'Port Moresby': 'Papua-Nová Guinea', Sucre: 'Bolívie',
    Gitega: 'Burundi', Sevastopol: 'Ukrajina', Kazaň: 'Rusko', Kaliningrad: 'Rusko', Terst: 'Itálie', Rijeka: 'Chorvatsko', Brest: 'Francie',
    Štětín: 'Polsko', Nitra: 'Slovensko', Győr: 'Maďarsko', Victoria: 'Seychely', Lhasa: 'Čína', Darwin: 'Austrálie', Nuuk: 'Grónsko',
    Iquitos: 'Peru', Timbuktu: 'Mali',
  }
  for (const [name, expected] of Object.entries(samples)) assert.equal(country(added.find((p) => p.name === name)), expected, name)
  for (const p of added.filter((p) => p.rank === 6)) assert.equal(country(p), 'Česko', p.name)
})
