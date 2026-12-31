import { arrowHead, dot, line, meridian } from '../globe.js'
import { destination, formatPoint, km, kmFromEquator, normLon, parallelKm } from '../geo.js'

const NORTH = '#d5172b'
const OTHER = '#14263d'
const START = { lat: 50.088, lon: 14.42, name: 'Praha', kind: 'city' }
const SPOTS = [START, { lat: -33.869, lon: 151.209, name: 'Sydney', kind: 'city' }, { lat: 0, lon: 37, name: 'Rovník v Keni' }, { lat: 90, lon: 0, name: 'Severní pól', kind: 'point' }, { lat: -90, lon: 0, name: 'Jižní pól', kind: 'point' }]

export default {
  id: 'directions',
  name: 'Světové strany',
  mount(el, app) {
    this.app = app
    el.innerHTML = `
      <p>Sever je vždy směrem k severnímu pólu, jih k jižnímu. Když se díváš na sever, máš východ po pravé ruce a západ po levé.</p>
      <h3>Kde stojíš?</h3>
      <p class="hint">Klikni kamkoli na glóbus, nebo vyber:</p>
      <div class="chips">${SPOTS.map((s, i) => `<button type="button" data-i="${i}">${s.name}</button>`).join('')}</div>
      <label class="check"><input type="checkbox" checked> Ukázat i vedlejší světové strany</label>
      <div class="card" aria-live="polite"></div>`
    this.card = el.querySelector('.card')
    this.minor = el.querySelector('input')
    this.minor.onchange = () => this.draw()
    el.querySelector('.chips').onclick = (e) => {
      const s = SPOTS[e.target.dataset?.i]
      if (s) this.select(s, true)
    }
    app.globe.on('move', () => {
      if (app.tool === this && Math.abs(Math.log(this.size / this.wanted())) > 0.12) this.draw()
    })
  },
  wanted() { return Math.max(0.6, Math.min(24, 26 * this.app.globe.altitude)) },
  enter() { this.select(this.app.place ?? START, true) },
  exit() { this.app.globe.setOverlay('tool'); this.app.labels.pin('tool') },
  click(p) { this.select(p) },
  select(p, fly) {
    this.app.place = p
    // A polar spot stays in view only when the globe is not zoomed in too far.
    const { globe } = this.app
    if (fly) globe.flyTo(Math.max(-80, Math.min(80, p.lat)), p.lon, Math.abs(p.lat) > 72 ? Math.max(globe.altitude, 0.5) : globe.altitude)
    this.draw()
    this.explain()
  },
  draw() {
    const { lat, lon } = this.app.place
    const L = (this.size = this.wanted())
    const width = 5
    const head = L * 0.0037
    const objects = [...dot(lat, lon, '#ffb800', L * 0.0011)]
    // Keeps map labels out from under the dot.
    const labels = [{ name: '', lat, lon, kind: 'hole' }]
    const arrow = (points, color, name, text) => {
      objects.push(...line(points, color, width), ...arrowHead(points.at(-2), points.at(-1), color, head))
      labels.push({ name: text ?? name, lat: points.label[0], lon: points.label[1], kind: 'compass', color })
    }
    const pole = Math.abs(lat) > 89.9
    if (pole) {
      const s = Math.sign(lat)
      for (const l of [0, 90, 180, -90]) {
        const pts = meridian(l, s * 90, s * (90 - L))
        pts.label = [s * (90 - L * 1.33), l]
        arrow(pts, s > 0 ? OTHER : NORTH, s > 0 ? 'J' : 'S')
      }
    } else {
      const nEnd = Math.min(89.9, lat + L)
      const sEnd = Math.max(-89.9, lat - L)
      objects.push(...line(meridian(lon, lat, 90), NORTH, 2, { dashed: true, casing: false }))
      const north = meridian(lon, lat, nEnd)
      north.label = lat + L * 1.33 > 90 ? [180 - lat - L * 1.33, normLon(lon + 180)] : [lat + L * 1.33, lon]
      const south = meridian(lon, lat, sEnd)
      south.label = lat - L * 1.33 < -90 ? [-180 - lat + L * 1.33, normLon(lon + 180)] : [lat - L * 1.33, lon]
      arrow(north, NORTH, 'S')
      arrow(south, OTHER, 'J')
      const span = Math.min(110, L / Math.cos((lat * Math.PI) / 180))
      for (const [dir, name] of [[1, 'V'], [-1, 'Z']]) {
        const pts = Array.from({ length: 25 }, (_, i) => [lat, lon + (dir * span * i) / 24])
        pts.label = [lat, lon + dir * span * 1.3]
        arrow(pts, OTHER, name)
      }
      if (this.minor.checked)
        for (const [b, name] of [[45, 'SV'], [135, 'JV'], [225, 'JZ'], [315, 'SZ']]) {
          const pts = Array.from({ length: 9 }, (_, i) => destination(lat, lon, b, (L * 0.55 * i) / 8))
          objects.push(...line(pts, OTHER, 2))
          const [a, o] = destination(lat, lon, b, L * 0.72)
          labels.push({ name, lat: a, lon: o, kind: 'compass-minor' })
        }
    }
    this.app.globe.setOverlay('tool', objects)
    this.app.labels.pin('tool', labels)
  },
  explain() {
    const p = this.app.place
    const { lat } = p
    const where = p.name ? `${p.name} <small>${formatPoint(p)}</small>` : formatPoint(p)
    let text
    if (Math.abs(lat) > 89.9)
      text = lat > 0
        ? '<p>Stojíš na severním pólu. Ať vykročíš kamkoli, jdeš <b>na jih</b>. Sever, východ ani západ tu nejsou.</p>'
        : '<p>Stojíš na jižním pólu. Ať vykročíš kamkoli, jdeš <b>na sever</b>. Jih, východ ani západ tu nejsou.</p>'
    else {
      const sun = lat > 66.56 ? 'Když tu v poledne svítí Slunce, je to <b>od jihu</b>. Za polární noci ale vůbec nevyjde.' : lat < -66.56 ? 'Když tu v poledne svítí Slunce, je to <b>od severu</b>. Za polární noci ale vůbec nevyjde.' : lat > 23.44 ? 'V pravé poledne tu Slunce svítí vždy <b>od jihu</b>.' : lat < -23.44 ? 'V pravé poledne tu Slunce svítí vždy <b>od severu</b>, opačně než u nás.' : 'Jsi mezi obratníky: v poledne tu Slunce svítí část roku od severu a část roku od jihu.'
      const quarter = 90 * 111.195
      text = `<dl>
        <dt>Pořád na sever</dt><dd>za ${km(quarter - Math.sign(lat) * kmFromEquator(lat))} dojdeš na severní pól</dd>
        <dt>Pořád na jih</dt><dd>za ${km(quarter + Math.sign(lat) * kmFromEquator(lat))} dojdeš na jižní pól</dd>
        <dt>Pořád na východ nebo západ</dt><dd>obejdeš Zemi a po ${km(parallelKm(lat))} jsi zpátky</dd></dl><p>${sun}</p>`
    }
    this.card.innerHTML = `<h3>${where}</h3>${text}`
  },
}
