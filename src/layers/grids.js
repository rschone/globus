import './grids.css'
import { compact } from '../device.js'
import { borders, colorRow, named, pathOf, water } from '../paint.js'

const SEA = '#dbe9f2'
const EMPTY = '#e3e3e0'
// From the lowest class up; the bounds are in scripts/build-atlas.py.
const TEMPERATURE = [['#5b2a86', 'pod −30 °C'], ['#3c4fa8', '−30 až −20 °C'], ['#4a8fd0', '−20 až −10 °C'], ['#a5d4ec', '−10 až 0 °C'], ['#dcebb4', '0 až 10 °C'], ['#f8d568', '10 až 20 °C'], ['#f0913c', '20 až 30 °C'], ['#c2301f', 'nad 30 °C']]
const RAIN = [['#f2d7a0', 'pod 100 mm'], ['#f5ecb8', '100–250 mm'], ['#cfe6a8', '250–500 mm'], ['#86c98e', '500–1 000 mm'], ['#3b9db0', '1 000–2 000 mm'], ['#1d4f91', 'nad 2 000 mm']]
const PEOPLE = [['#f7f2df', 'méně než 1'], ['#fbdc9a', '1 až 10'], ['#f7ae5c', '10 až 50'], ['#e76f3c', '50 až 200'], ['#b62f3a', '200 až 1 000'], ['#5f1237', 'více než 1 000']]

const url = (f) => `${import.meta.env.BASE_URL}data/atlas/${f}`
const pictures = new Map()
let cities

/** Turns a picture of class numbers into a picture in the map's colours. */
async function picture(name, scale) {
  const ready = pictures.get(name)
  if (ready) {
    // Used last, dropped last: the shown map has to stay, its zoomed part is drawn again later.
    pictures.delete(name)
    pictures.set(name, ready)
    return
  }
  const r = await fetch(url(`${name}.png`))
  if (!r.ok) throw new Error(`${name}.png: ${r.status}`)
  const img = await createImageBitmap(await r.blob())
  const canvas = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height })
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(img, 0, 0)
  img.close()
  const px = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const words = new Uint32Array(px.data.buffer)
  const rgba = new Uint32Array(256)
  scale.forEach(([c], i) => { const n = parseInt(c.slice(1), 16); rgba[i] = 0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16) })
  for (let i = 0; i < words.length; i++) words[i] = rgba[words[i] & 255]
  ctx.putImageData(px, 0, 0)
  pictures.set(name, canvas)
  // One is tens of megabytes of memory, so only the last few stay.
  for (const key of pictures.keys()) { if (pictures.size <= (compact() ? 2 : 3)) break; pictures.delete(key) }
}

function paint(ctx, W, H, data, name) {
  ctx.fillStyle = SEA
  ctx.fillRect(0, 0, W, H)
  ctx.save()
  ctx.clip(pathOf(data.countries, W, H), 'evenodd')
  ctx.fillStyle = EMPTY
  ctx.fillRect(0, 0, W, H)
  ctx.drawImage(pictures.get(name), 0, 0, W, H)
  ctx.restore()
  water(ctx, W, H, data, SEA, { maxRank: -1 })
  borders(ctx, W, H, data, '#14263d73', 1.6)
}

async function loadCities() {
  if (cities) return
  const r = await fetch(url('cities.json'))
  if (!r.ok) throw new Error(`cities.json: ${r.status}`)
  cities = await r.json()
}
/** Cities carry their value; one without a value is left out, as it has nothing to say on this map. */
const cityValues = (text) => named().flatMap((p) => {
  if (p.kind !== 'city') return [p]
  const value = cities[p.name] && text(cities[p.name])
  return value ? [{ ...p, name: `${p.name} ${value}` }] : []
})
const degrees = (v) => v === null ? null : `${v < 0 ? '−' : ''}${Math.abs(v)} °C`
const columns = (scale, empty) => {
  const rows = empty ? [...scale, [EMPTY, empty]] : scale
  const half = Math.ceil(rows.length / 2)
  return `<div class="legend-cols">${colorRow(rows.slice(0, half))}${colorRow(rows.slice(half))}</div>`
}

const MONTHS = { january: 'Leden', july: 'Červenec' }
let month = 'january' // what is drawn; its picture is loaded
let wanted = month

export const temperature = {
  id: 'temperature', name: 'Teplota', group: 'climate', swatch: 'linear-gradient(#4a8fd0 25%,#dcebb4 25% 50%,#f8d568 50% 70%,#f0913c 70%)',
  async load() {
    const next = wanted
    try {
      await Promise.all([picture(next, TEMPERATURE), loadCities()])
      if (next === wanted) month = next
    } catch (e) {
      if (next === wanted) wanted = month
      throw e
    }
  },
  draw: (ctx, W, H, data) => paint(ctx, W, H, data, month),
  names: ['cities'],
  labels: () => cityValues(([january, july]) => degrees(month === 'january' ? january : july)),
  text: 'Průměrná teplota vzduchu za celý měsíc, ve dne i v noci. Přepni měsíc a sleduj, jak se teplo stěhuje mezi polokoulemi. Jsou to průměry z let 1961–1990, dnes je tepleji.',
  legend: () => columns(TEMPERATURE, 'bez údajů'),
  // On the stage and not in the legend, which starts folded on small screens.
  mount(app) {
    const bar = app.globe.stage.querySelector('#mapbar')
    bar.className = 'months'
    bar.setAttribute('role', 'radiogroup')
    bar.setAttribute('aria-label', 'Měsíc')
    bar.innerHTML = Object.entries(MONTHS).map(([id, name]) => `<label><input type="radio" name="month" value="${id}" ${id === month ? 'checked' : ''}><span>${name}</span></label>`).join('')
    for (const r of bar.querySelectorAll('input')) r.onchange = async () => {
      wanted = r.value
      await app.redraw()
      for (const other of bar.querySelectorAll('input')) other.checked = other.value === wanted
    }
    bar.hidden = false
  },
  unmount(app) {
    const bar = app.globe.stage.querySelector('#mapbar')
    bar.hidden = true
    bar.replaceChildren()
    for (const a of ['class', 'role', 'aria-label']) bar.removeAttribute(a)
  },
}

export const rain = {
  id: 'rain', name: 'Srážky', group: 'climate', swatch: 'linear-gradient(135deg,#f2d7a0 30%,#86c98e 30% 60%,#1d4f91 60%)',
  load: () => Promise.all([picture('rain', RAIN), loadCities()]),
  draw: (ctx, W, H, data) => paint(ctx, W, H, data, 'rain'),
  names: ['cities'],
  labels: () => cityValues(([, , mm]) => mm === null ? null : `${mm.toLocaleString('cs')} mm`),
  text: 'Kolik deště a roztátého sněhu spadne za celý rok. 500 mm znamená, že by voda stála půl metru vysoko, kdyby se nevsákla, neodtekla ani nevypařila. Jsou to průměry z let 1961–1990.',
  legend: () => columns(RAIN, 'bez údajů'),
}

export const people = {
  id: 'people', name: 'Hustota zalidnění', group: 'people', swatch: 'radial-gradient(circle at 60% 45%,#5f1237 18%,#e76f3c 20% 42%,#fbdc9a 44%)',
  load: () => picture('people', PEOPLE),
  draw: (ctx, W, H, data) => paint(ctx, W, H, data, 'people'),
  names: ['cities'],
  labels: () => named(),
  text: 'Kolik lidí žije průměrně na jednom čtverečním kilometru. Nejvíc jich je v nížinách, u řek a na pobřeží, nejméně v pouštích, v horách a v mrazu. Odhad pro rok 2020.',
  legend: () => `<p class="key-title">Lidí na 1 km²</p>${columns(PEOPLE)}`,
}
