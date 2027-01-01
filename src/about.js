import './about.css'

/** Names shown under "Autoři"; the section stays hidden while the list is empty. */
export const AUTHORS = ['Denisa a Rudolf Schöneckerovi']

const BASE = import.meta.env?.BASE_URL ?? '/'
const a = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`
const escape = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)

const CCBY = a('https://creativecommons.org/licenses/by/4.0/deed.cs', 'CC BY 4.0')
const ODBL = a('https://opendatacommons.org/licenses/odbl/1-0/', 'ODbL 1.0')

// Each entry: [what it is used for, the source and its licence]. Required notices keep their original wording.
const SOURCES = [
  ['Státy, jezera, řeky, ledovce', `${a('https://www.naturalearthdata.com/about/terms-of-use/', 'Natural Earth')}, volné dílo (public domain).`],
  ['Řeky, které v Natural Earth chybí nebo nejsou celé', `data © ${a('https://www.openstreetmap.org/copyright', 'přispěvatelé OpenStreetMap')}, licence ${ODBL}. Jsou to třeba Jizera, Berounka, Otava nebo Tisa.
    Soubory s řekami jsme z OpenStreetMap a Natural Earth spojili, zjednodušili a nabízíme je dál pod stejnou licencí: ${a(`${BASE}data/rivers.json`, 'přehledný')}, ${a(`${BASE}data/detail/rivers.json`, 'podrobný')} a ${a(`${BASE}data/river-paths.json`, 'celé toky')}.`],
  ['Názvy a údaje o místech', `${a('https://www.naturalearthdata.com/about/terms-of-use/', 'Natural Earth')}, volné dílo (public domain), a ${a('https://www.wikidata.org/wiki/Wikidata:Licensing', 'Wikidata')}, licence CC0.`],
  ['Časová pásma', `${a('https://github.com/evansiroky/timezone-boundary-builder', 'timezone-boundary-builder')}, data © ${a('https://www.openstreetmap.org/copyright', 'přispěvatelé OpenStreetMap')}, licence ${ODBL}.
    <span lang="en">Contains information from timezone-boundary-builder, which is made available here under the Open Database License (ODbL).</span>
    Data jsme zjednodušili a nabízíme je dál pod stejnou licencí: ${a(`${BASE}data/timezones.json`, 'přehledná')} a ${a(`${BASE}data/detail/timezones.json`, 'podrobná verze')}.`],
  ['Výšky hor a hloubky moří', `${a('https://registry.opendata.aws/terrain-tiles/', 'Terrain Tiles')} (Mapzen, AWS), přepočítané na barvy a stínování. ${a('https://github.com/tilezen/joerd/blob/master/docs/attribution.md', 'Podmínky jednotlivých zdrojů')}:
    <ul lang="en">${[
      'ArcticDEM terrain data DEM(s) were created from DigitalGlobe, Inc., imagery and funded under National Science Foundation awards 1043681, 1559691, and 1542736',
      'Australia terrain data © Commonwealth of Australia (Geoscience Australia) 2017',
      'Austria terrain data © offene Daten Österreichs – Digitales Geländemodell (DGM) Österreich',
      'Canada terrain data contains information licensed under the Open Government Licence – Canada',
      'Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers',
      'Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration',
      'Mexico terrain data source: INEGI, Continental relief, 2016',
      'New Zealand terrain data Copyright 2011 Crown copyright (c) Land Information New Zealand and the New Zealand Government (All rights reserved)',
      'Norway terrain data © Kartverket',
      'United Kingdom terrain data © Environment Agency copyright and/or database right 2015. All rights reserved',
      'United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey',
    ].map((t) => `<li>${t}</li>`).join('')}</ul>`],
  ['Snímek z vesmíru', `Blue Marble: Next Generation, Reto Stöckli, ${a('https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/', 'NASA Earth Observatory')}. ${a('https://www.nasa.gov/nasa-brand-center/images-and-media/', 'Podmínky NASA')}. NASA tuto aplikaci nijak nepodporuje ani neschvaluje.`],
  ['Hranice litosférických desek', `Peter Bird, model PB2002 (2003); data ${a('https://github.com/fraxen/tectonicplates', 'Hugo Ahlenius, Nordpil')}, licence ${a('https://opendatacommons.org/licenses/by/1-0/', 'ODC-By 1.0')}, upraveno.
    <span lang="en">Contains information from the PB2002 plate boundaries dataset which is made available under the ODC Attribution License.</span>`],
  ['Pohyb desek', `Model NNR-MORVEL56: ${a('https://doi.org/10.1029/2011GC003751', 'Argus, Gordon, DeMets (2011)')}.`],
  ['Teplota a srážky', `CRU CL 2.0, ${a('https://crudata.uea.ac.uk/cru/data/hrg/', 'Climatic Research Unit, University of East Anglia')}; ${a('https://doi.org/10.3354/cr021001', 'New, Lister, Hulme, Makin (2002)')}, licence ${ODBL}. Průměry z let 1961 až 1990.
    Data jsme zjednodušili a nabízíme je dál pod stejnou licencí: ${[['january.png', 'leden'], ['july.png', 'červenec'], ['rain.png', 'srážky'], ['cities.json', 'města']].map(([f, t]) => a(`${BASE}data/atlas/${f}`, t)).join(', ')}.`],
  ['Přírodní krajiny', `${a('https://ecoregions.appspot.com/', 'Ecoregions 2017')}, RESOLVE; ${a('https://doi.org/10.1093/biosci/bix014', 'Dinerstein a kol. (2017)')}, licence ${CCBY}, zjednodušeno do 12 skupin.`],
  ['Hustota zalidnění', `${a('https://doi.org/10.5258/SOTON/WP00647', 'WorldPop a CIESIN, Columbia University (2018)')}, odhad pro rok 2020, licence ${CCBY}, přepočítáno na hustotu.`],
  ['Zemětřesení', `Earthquake catalog courtesy of the ${a('https://earthquake.usgs.gov/', 'U.S. Geological Survey')}.`],
  ['Sopky', `NOAA NCEI, ${a('https://doi.org/10.7289/V5JW8BSH', 'Global Volcano Locations Database')}.`],
  ['Noční světla', `Black Marble 2016, ${a('https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/', 'NASA Earth Observatory')}.`],
  ['Písmo', `Atkinson Hyperlegible Next, ${a(`${BASE}licences/atkinson-hyperlegible-next.txt`, 'licence SIL OFL 1.1')}.`],
  ['Kreslení glóbu', `${a('https://threejs.org', 'three.js')}, ${a(`${BASE}licences/three.txt`, 'licence MIT')}.`],
  ['QR kód živé hry', `${a('https://github.com/davidje13/lean-qr', 'lean-qr')} (David Evans), ${a(`${BASE}licences/lean-qr.txt`, 'licence MIT')}.`],
  ['Odkazy a část rekordů', `${a('https://cs.wikipedia.org', 'Wikipedie')}, texty pod licencí ${a('https://creativecommons.org/licenses/by-sa/4.0/deed.cs', 'CC BY-SA 4.0')}.`],
]

const html = () => `
  <form method="dialog"><button autofocus>Zavřít</button></form>
  <h2 id="about-title">O aplikaci</h2>
  <p>Glóbus pomáhá dětem základních škol objevovat Zemi: světové strany, poledníky a rovnoběžky, mapy i rekordy. Hodí se na hodinu zeměpisu s projektorem i na procvičování doma.</p>
  ${AUTHORS.length ? `<h3>Autoři</h3><ul>${AUTHORS.map((n) => `<li>${escape(n)}</li>`).join('')}</ul>` : ''}
  <h3>Nápady a návrhy</h3>
  <p>Budeme rádi za každý nápad nebo návrh na zlepšení. Napsat nám ho můžete na ${a('https://github.com/rschone/globus/issues', 'stránce s návrhy')} (je potřeba účet na GitHubu). Tam najdete i ${a('https://github.com/rschone/globus', 'celý projekt glóbu')}.</p>
  <h3>Zdroje map a dat</h3>
  <dl>${SOURCES.map(([use, source]) => `<dt>${use}</dt><dd>${source}</dd>`).join('')}</dl>
  <h3>Šipky na mapě desek</h3>
  <p>Šipky ukazují pohyb vůči celému povrchu Země: kdybychom pohyby všech desek sečetli, povrch jako celek se neotáčí.</p>
  <h3>Čísla v rekordech</h3>
  <p>Různé zdroje se v číslech mohou lišit. Záleží na tom, jak a kdy se měřilo a co se ještě počítá. Zdroj je vždy uvedený u žebříčku.</p>`

/** The button opens the dialog; closing it (button or Esc) returns the focus to the button. */
export function mountAbout(button) {
  const dialog = document.createElement('dialog')
  dialog.id = 'about'
  dialog.setAttribute('aria-labelledby', 'about-title')
  dialog.innerHTML = html()
  dialog.onclose = () => button.focus()
  document.body.append(dialog)
  button.onclick = () => { dialog.showModal(); dialog.scrollTop = 0 }
}
