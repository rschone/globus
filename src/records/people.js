const PEOPLE = 'Státy a města'
const EXTREMES = 'Podnebí a krajní body'
const WIKI = 'https://en.wikipedia.org/wiki/'
const OWID = 'https://ourworldindata.org/grapher/population-regions-with-projections'
const WMO = 'https://wmo.int/sites/default/files/2025-07/Table_Records_25Jul2025.pdf'

const item = (name, lat, lon, value, where, note = '', extra = {}) => ({ name, lat, lon, value, where, note, ...extra })
const estimate = { approx: true }

export default [
  {
    id: 'largest-countries', states: true, group: PEOPLE, title: 'Největší státy světa', unit: 'km²',
    keywords: ['nejvetsi stat', 'nejvetsi zeme', 'rozloha'],
    note: 'Čína a USA jsou skoro stejně velké. Podle toho, jak se počítají vodní plochy, si někdy vymění 3. a 4. místo.',
    source: WIKI + 'List_of_countries_and_dependencies_by_area',
    items: [
      item('Rusko', 62, 95, 17098246, 'Evropa a Asie'),
      item('Kanada', 60, -105, 9984670, 'Severní Amerika'),
      item('Čína', 35, 103, 9596960, 'Asie'),
      item('Spojené státy', 39, -98, 9525067, 'Severní Amerika'),
      item('Brazílie', -10, -52, 8510346, 'Jižní Amerika'),
    ],
  },
  {
    id: 'smallest-countries', states: true, group: PEOPLE, title: 'Nejmenší státy světa', unit: 'km²',
    keywords: ['nejmensi stat', 'nejmensi zeme', 'trpaslici staty', 'rozloha'],
    note: '',
    source: WIKI + 'List_of_countries_and_dependencies_by_area',
    items: [
      item('Vatikán', 41.903, 12.453, 0.44, 'Evropa'),
      item('Monako', 43.736, 7.421, 2, 'Evropa'),
      item('Nauru', -0.527, 166.93, 21, 'Oceánie'),
      item('Tuvalu', -8.52, 179.198, 26, 'Oceánie'),
      item('San Marino', 43.94, 12.458, 61, 'Evropa'),
    ],
  },
  {
    id: 'populous-countries', states: true, group: PEOPLE, title: 'Nejlidnatější státy světa', unit: 'obyvatel',
    keywords: ['nejlidnatejsi stat', 'nejvic obyvatel', 'pocet obyvatel', 'populace'],
    note: 'Odhad OSN pro rok 2026. Indie předstihla Čínu v roce 2023.',
    source: OWID,
    items: [
      item('Indie', 22, 79, 1477000000, 'Asie', '', estimate),
      item('Čína', 35, 103, 1413000000, 'Asie', '', estimate),
      item('Spojené státy', 39, -98, 349000000, 'Severní Amerika', '', estimate),
      item('Indonésie', -7.3, 110, 288000000, 'Asie', '', estimate),
      item('Pákistán', 30, 70, 259000000, 'Asie', '', estimate),
    ],
  },
  {
    id: 'continents-population', complete: true, group: PEOPLE, title: 'Světadíly podle počtu obyvatel', unit: 'obyvatel',
    keywords: ['svetadil', 'kontinent', 'nejlidnatejsi svetadil', 'pocet obyvatel'],
    note: 'Odhad pro rok 2026 podle dat OSN. Na Antarktidě nikdo trvale nežije.',
    source: OWID,
    items: [
      item('Asie', 45, 90, 4862000000, 'Asie', '', estimate),
      item('Afrika', 5, 20, 1584000000, 'Afrika', '', estimate),
      item('Evropa', 50, 20, 745000000, 'Evropa', 'Včetně celého Ruska.', estimate),
      item('Severní Amerika', 45, -100, 621000000, 'Severní Amerika', 'Včetně Střední Ameriky a Karibiku.', estimate),
      item('Jižní Amerika', -15, -60, 440000000, 'Jižní Amerika', '', estimate),
      item('Austrálie a Oceánie', -25, 134, 47000000, 'Austrálie a Oceánie', '', estimate),
    ],
  },
  {
    id: 'largest-cities', group: PEOPLE, title: 'Největší města světa', unit: 'obyvatel',
    keywords: ['nejvetsi mesto', 'nejlidnatejsi mesto', 'velkomesto', 'aglomerace'],
    note: 'Celé souvislé městské oblasti (aglomerace) v roce 2025 podle OSN (World Urbanization Prospects 2025). Jiné zdroje počítají jinak, a proto mívají jiné pořadí.',
    source: 'https://www.destatis.de/EN/Themes/Countries-Regions/International-Statistics/Data-Topic/Population-Labour-Social-Issues/DemographyMigration/UrbanPopulation.html',
    items: [
      item('Jakarta', -6.2, 106.83, 41900000, 'Indonésie', '', estimate),
      item('Dháka', 23.78, 90.4, 36600000, 'Bangladéš', '', estimate),
      item('Tokio', 35.68, 139.7, 33400000, 'Japonsko', '', estimate),
      item('Dillí', 28.61, 77.21, 30200000, 'Indie', '', estimate),
      item('Šanghaj', 31.23, 121.47, 29600000, 'Čína', '', estimate),
    ],
  },
  {
    id: 'highest-capitals', group: PEOPLE, title: 'Nejvýše položená hlavní města', unit: 'm n. m.',
    keywords: ['nejvyse polozene hlavni mesto', 'nadmorska vyska', 'la paz', 'sucre', 'quito'],
    note: 'Bolívie má dvě hlavní města: vláda sídlí v La Pazu, ale ústavním hlavním městem je Sucre. Proto se někdy za nejvýše položené hlavní město označuje Quito. Výšky se v různých zdrojích trochu liší.',
    source: WIKI + 'List_of_capital_cities_by_elevation',
    items: [
      item('La Paz', -16.5, -68.13, 3640, 'Bolívie', 'Sídlo vlády.', estimate),
      item('Quito', -0.22, -78.51, 2850, 'Ekvádor', '', estimate),
      item('Sucre', -19.04, -65.26, 2790, 'Bolívie', 'Ústavní hlavní město.', estimate),
      item('Bogotá', 4.71, -74.07, 2625, 'Kolumbie', '', estimate),
      item('Addis Abeba', 9.02, 38.75, 2355, 'Etiopie', '', estimate),
    ],
  },
  {
    id: 'northernmost-capitals', group: PEOPLE, title: 'Nejsevernější hlavní města', unit: '° s. š.',
    keywords: ['nejsevernejsi hlavni mesto', 'reykjavik'],
    note: 'Jen hlavní města nezávislých států. Nuuk v Grónsku leží ještě o kousek severněji, ale Grónsko patří k Dánsku.',
    source: WIKI + 'List_of_national_capitals_by_latitude',
    items: [
      item('Reykjavík', 64.15, -21.94, 64.15, 'Island'),
      item('Helsinki', 60.17, 24.94, 60.17, 'Finsko'),
      item('Oslo', 59.91, 10.75, 59.91, 'Norsko'),
      item('Tallinn', 59.44, 24.75, 59.44, 'Estonsko'),
      item('Stockholm', 59.33, 18.07, 59.33, 'Švédsko'),
    ],
  },
  {
    id: 'southernmost-capitals', group: PEOPLE, title: 'Nejjižnější hlavní města', unit: '° j. š.',
    keywords: ['nejjiznejsi hlavni mesto', 'wellington'],
    note: 'Jen hlavní města nezávislých států.',
    source: WIKI + 'List_of_national_capitals_by_latitude',
    items: [
      item('Wellington', -41.28, 174.78, 41.28, 'Nový Zéland'),
      item('Canberra', -35.3, 149.13, 35.3, 'Austrálie'),
      item('Montevideo', -34.88, -56.18, 34.88, 'Uruguay'),
      item('Buenos Aires', -34.6, -58.42, 34.6, 'Argentina'),
      item('Kapské Město', -33.92, 18.42, 33.92, 'Jihoafrická republika', 'Jedno ze tří hlavních měst, sídlo parlamentu.'),
    ],
  },
  {
    id: 'most-neighbours', states: true, group: PEOPLE, title: 'Státy s nejvíce sousedy', unit: 'sousedů',
    keywords: ['nejvic sousedu', 'sousedni staty', 'hranice'],
    note: 'Počítají se sousedé po souši.',
    source: WIKI + 'List_of_countries_and_territories_by_number_of_land_borders',
    items: [
      item('Čína', 35, 103, 14, 'Asie'),
      item('Rusko', 62, 95, 14, 'Evropa a Asie'),
      item('Brazílie', -10, -52, 10, 'Jižní Amerika', 'Jedním ze sousedů je Francie díky Francouzské Guyaně.'),
      item('Dem. rep. Kongo', -3, 23, 9, 'Afrika'),
      item('Německo', 51, 10, 9, 'Evropa'),
    ],
  },
  {
    id: 'czech-cities', group: PEOPLE, title: 'Největší města Česka', unit: 'obyvatel',
    keywords: ['nejvetsi mesto ceska', 'nejvetsi ceska mesta', 'ceske mesto'],
    note: 'Počet obyvatel k 1. 1. 2026 podle Českého statistického úřadu.',
    source: 'https://csu.gov.cz/docs/107508/a67fcabd-0ad7-4182-c846-26d7e7a7a180/32019926009.pdf?version=1.0',
    items: [
      item('Praha', 50.08, 14.43, 1407084, 'Česko'),
      item('Brno', 49.195, 16.608, 404296, 'Česko'),
      item('Ostrava', 49.835, 18.29, 280853, 'Česko'),
      item('Plzeň', 49.747, 13.377, 187863, 'Česko'),
      item('Liberec', 50.767, 15.056, 108214, 'Česko'),
    ],
  },
  {
    id: 'temperature-records', group: EXTREMES, title: 'Nejvyšší a nejnižší teplota vzduchu', unit: '°C', ranked: false,
    keywords: ['nejteplejsi misto', 'nejchladnejsi misto', 'nejvyssi teplota', 'nejnizsi teplota', 'rekord', 'mraz', 'horko'],
    note: 'Rekordy uznané Světovou meteorologickou organizací (WMO).',
    source: WMO,
    items: [
      item('Údolí smrti (Furnace Creek)', 36.45, -116.85, 56.7, 'Spojené státy', 'Nejvyšší teplota, 10. 7. 1913. Někteří vědci o tomto starém měření pochybují.'),
      item('Stanice Vostok', -77.53, 106.67, -89.2, 'Antarktida', 'Nejnižší teplota, 21. 7. 1983.'),
    ],
  },
  {
    id: 'driest-places', group: EXTREMES, title: 'Nejsušší místa', unit: 'mm za rok', ranked: false,
    keywords: ['nejsussi misto', 'sucho', 'srazky', 'poust', 'atacama'],
    note: 'Průměrné roční srážky na místech, kde se měří. Suchá údolí v Antarktidě mohou být ještě sušší.',
    source: WIKI + 'List_of_weather_records',
    items: [
      item('Quillagua (poušť Atacama)', -21.65, -69.53, 0.5, 'Chile', '', estimate),
      item('Arica (poušť Atacama)', -18.48, -70.31, 0.76, 'Chile', 'Údaj z Guinnessovy knihy rekordů.', estimate),
    ],
  },
  {
    id: 'wettest-places', group: EXTREMES, title: 'Nejdeštivější místa', unit: 'mm', ranked: false,
    keywords: ['nejdestivejsi misto', 'nejvlhci misto', 'srazky', 'dest', 'mawsynram', 'cerapundzi'],
    note: 'Průměry pocházejí z různých období, a tak se nedají přesně porovnat. Ve škole se nejčastěji uvádí Čerápuňdží nebo Mawsynram.',
    source: WIKI + 'List_of_weather_records',
    items: [
      item('Mawsynram', 25.3, 91.58, 11872, 'Indie', 'Průměr za rok.', estimate),
      item('López de Micay', 3.06, -77.25, 13466, 'Kolumbie', 'Průměr za rok v letech 1980 až 2011.', estimate),
      item('Čerápuňdží', 25.27, 91.73, 26470, 'Indie', 'Nejvíc za 12 měsíců: od srpna 1860 do července 1861 (rekord WMO).'),
    ],
  },
  {
    id: 'czech-extreme-points', group: EXTREMES, title: 'Krajní body Česka', unit: '', ranked: false,
    keywords: ['krajni body ceska', 'nejsevernejsi bod', 'nejjiznejsi bod', 'nejzapadnejsi bod', 'nejvychodnejsi bod'],
    note: '',
    source: WIKI + 'Extreme_points_of_the_Czech_Republic',
    items: [
      item('Nejsevernější bod', 51.0556, 14.3147, null, 'Lobendava (část Severní)', '51°03′ s. š., 14°19′ v. d.'),
      item('Nejjižnější bod', 48.5525, 14.3331, null, 'Vyšší Brod (u Studánek)', '48°33′ s. š., 14°20′ v. d.'),
      item('Nejzápadnější bod', 50.2525, 12.0906, null, 'Krásná u Aše', '50°15′ s. š., 12°05′ v. d.'),
      item('Nejvýchodnější bod', 49.5503, 18.8589, null, 'Bukovec', '49°33′ s. š., 18°52′ v. d.'),
    ],
  },
  {
    id: 'europe-extreme-points', group: EXTREMES, title: 'Krajní body pevninské Evropy', unit: '', ranked: false,
    keywords: ['krajni body evropy', 'nordkinn', 'tarifa', 'cabo da roca', 'ural'],
    note: 'Jen pevnina bez ostrovů. Východní hranice Evropy je dohodnutá, a proto se nejvýchodnější bod v různých zdrojích liší.',
    source: WIKI + 'Extreme_points_of_Europe',
    items: [
      item('Mys Nordkinn (nejsevernější)', 71.134, 27.655, null, 'Norsko', '71°08′ s. š., 27°39′ v. d.'),
      item('Mys Tarifa (nejjižnější)', 36.001, -5.609, null, 'Španělsko', '36°00′ s. š., 5°37′ z. d.'),
      item('Mys Roca (nejzápadnější)', 38.781, -9.499, null, 'Portugalsko', '38°47′ s. š., 9°30′ z. d.'),
      item('Polární Ural (nejvýchodnější)', 67.723, 66.232, null, 'Rusko', 'Asi 67°43′ s. š., 66°14′ v. d.'),
    ],
  },
]
