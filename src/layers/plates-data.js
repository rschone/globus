import { toXYZ } from '../geo.js'

const main = (name, color, label, rank, arrows, spots = []) => ({ name, color, label, rank, arrows, spots })

/** The plates a school atlas names: label and arrow anchors are [lat, lon].
 * `spots` are further places for the name, used when the first one is out of sight or taken. */
export const MAIN = {
  AF: main('Africká', '#e8b48c', [17, 3], 1, [[-8, 14]], [[-5, 20], [22, 22], [-25, 22], [5, -15]]),
  AN: main('Antarktická', '#d9dde6', [-72, 100], 1, [[-70, -5]], [[-75, 0], [-72, -100], [-65, 60]]),
  AR: main('Arabská', '#d6a6bf', [25, 45], 2, [[19, 50]], [[21, 50]]),
  EU: main('Euroasijská', '#b9cf9b', [58, 80], 1, [[57, 35], [38, 98]], [[52, 30], [62, 110], [47, 0], [40, 90]]),
  PS: main('Filipínská', '#b5b9e8', [18, 134], 2, [[24, 134]], [[24, 130]]),
  IN: main('Indická', '#f3cd6f', [8, 75], 2, [[21, 78]], [[20, 78], [-2, 78]]),
  AU: main('Australská', '#eca79c', [-32, 118], 1, [[-24, 135]], [[-22, 135], [-35, 80], [-18, 160]]),
  NA: main('Severoamerická', '#c9b6dd', [55, -100], 1, [[43, -95]], [[45, -95], [65, -110], [30, -60], [70, -40], [55, -160]]),
  SA: main('Jihoamerická', '#efdf92', [-22, -45], 1, [[-6, -55]], [[-10, -55], [-35, -62], [-10, -25], [2, -60]]),
  PA: main('Pacifická', '#9fc6d8', [0, -160], 1, [[18, -150], [-30, -140]], [[25, -150], [-35, -140], [15, 175], [-10, -135], [40, -170]]),
  NZ: main('Nazca', '#a8d5bd', [-25, -92], 2, [[-14, -90]], [[-15, -90], [-30, -80], [-10, -100]]),
  CO: main('Kokosová', '#e6abd0', [9, -98], 3, [[11, -92]], [[5, -90], [12, -100]]),
  CA: main('Karibská', '#f0b49f', [15, -79], 3, [[15, -71]], [[14, -72], [17, -83]]),
  JF: main('Juan de Fuca', '#d8c3a4', [46, -128], 3, [[43.5, -127]]),
  SC: main('Scotia', '#b2c6e6', [-57.5, -52], 3, [[-56, -44]]),
  SO: main('Somálská', '#d3b183', [-18, 52], 2, [[4, 46]], [[-5, 50], [-30, 48], [5, 52]]),
}

/** Small plates are drawn as a paler shade of the main plate they are usually counted with. */
export const PARENT = {
  SU: 'EU', YA: 'EU', AM: 'EU', ON: 'EU', AT: 'EU', AS: 'EU', BU: 'EU', BS: 'EU', MS: 'EU', OK: 'NA', RI: 'NA',
  AP: 'SA', ND: 'SA', PM: 'CA', SW: 'SC', SL: 'AN', MA: 'PS', GP: 'NZ', EA: 'PA', JZ: 'PA', CL: 'PA', NB: 'PA', SB: 'PA', MN: 'PA',
  TI: 'AU', BH: 'AU', MO: 'AU', WL: 'AU', SS: 'AU', KE: 'AU', TO: 'AU', NI: 'AU', FT: 'AU', NH: 'AU', CR: 'AU', BR: 'AU',
}

const pale = (hex) => `#${[1, 3, 5].map((i) => Math.round((parseInt(hex.slice(i, i + 2), 16) + 255) / 2).toString(16).padStart(2, '0')).join('')}`
export const plateColor = (code) => MAIN[code]?.color ?? (MAIN[PARENT[code]] ? pale(MAIN[PARENT[code]].color) : '#e4e4dc')

// NNR-MORVEL56 (Argus, Gordon, DeMets 2011, table 1): pole latitude, longitude, degrees per million years.
// No-net-rotation frame. Africa is the paper's Nubia plate, Somalia its own.
const POLES = {
  AF: [47.68, -68.44, 0.292], AN: [65.42, -118.11, 0.25], AR: [48.88, -8.49, 0.559], EU: [48.85, -106.5, 0.223],
  PS: [-46.02, -31.36, 0.91], IN: [50.37, -3.29, 0.544], AU: [33.86, 37.94, 0.632], NA: [-4.85, -80.64, 0.209],
  SA: [-22.62, -112.83, 0.109], PA: [-63.58, 114.7, 0.651], NZ: [46.23, -101.06, 0.696], CO: [26.93, -124.31, 1.198],
  CA: [35.2, -92.62, 0.286], JF: [-38.31, 60.04, 0.951], SC: [22.52, -106.15, 0.146], SO: [49.95, -84.52, 0.339],
}

const KM_PER_DEG = 111.195

/** Velocity of a main plate at a point: speed in cm per year, bearing in degrees from north. */
export function motion(code, lat, lon) {
  const [plat, plon, rate] = POLES[code]
  const w = toXYZ(plat, plon)
  const r = toXYZ(lat, lon)
  const v = [w[1] * r[2] - w[2] * r[1], w[2] * r[0] - w[0] * r[2], w[0] * r[1] - w[1] * r[0]]
  const dot = (a) => v[0] * a[0] + v[1] * a[1] + v[2] * a[2]
  const north = dot(toXYZ(lat + 90, lon))
  const east = dot(toXYZ(0, lon + 90))
  // deg/Myr times km/deg is km per million years, which is mm per year.
  return { speed: (Math.hypot(north, east) * rate * KM_PER_DEG) / 10, bearing: ((Math.atan2(east, north) * 180) / Math.PI + 360) % 360 }
}

const volcano = (name, lat, lon, rank) => ({ name, lat, lon, rank, kind: 'volcano' })
export const VOLCANOES = [
  volcano('Etna', 37.75, 14.99, 1), volcano('Vesuv', 40.82, 14.43, 3), volcano('Stromboli', 38.79, 15.21, 3),
  volcano('Santorini', 36.4, 25.4, 3), volcano('Teide', 28.27, -16.64, 2), volcano('Hekla', 63.99, -19.67, 2),
  volcano('Eyjafjallajökull', 63.63, -19.62, 3), volcano('Kilimandžáro', -3.07, 37.35, 1), volcano('Nyiragongo', -1.52, 29.25, 2),
  volcano('Erebus', -77.53, 167.17, 2), volcano('Ključevská sopka', 56.06, 160.64, 2), volcano('Fudži', 35.36, 138.73, 1),
  volcano('Pinatubo', 15.14, 120.35, 2), volcano('Mayon', 13.26, 123.69, 3), volcano('Krakatoa', -6.1, 105.42, 1),
  volcano('Merapi', -7.54, 110.45, 3), volcano('Tambora', -8.25, 118.0, 2), volcano('Ruapehu', -39.28, 175.57, 2),
  volcano('Mauna Loa', 19.48, -155.61, 1), volcano('Kilauea', 19.41, -155.29, 3), volcano('Mount St. Helens', 46.2, -122.18, 2),
  volcano('Popocatépetl', 19.02, -98.62, 2), volcano('Cotopaxi', -0.68, -78.44, 2), volcano('Mont Pelée', 14.81, -61.17, 2),
  volcano('Yellowstone', 44.43, -110.67, 2),
]

const feature = (name, lat, lon, rank) => ({ name, lat, lon, rank, kind: 'feature' })
export const FEATURES = [
  feature('Ohnivý kruh', 47, 156, 1), feature('Ohnivý kruh', -33, -73, 1), feature('Středoatlantský hřbet', -17, -13.5, 1),
  feature('Mariánský příkop', 11.35, 142.5, 2), feature('zlom San Andreas', 35.9, -120.5, 2),
  feature('Východoafrický rift', -8, 33, 2), feature('Himálaj: srážka desek', 28.3, 85, 2),
]
