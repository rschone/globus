import { areaFill, dot, line, meridian, parallel } from '../globe.js'
import { areaOf, areaView, loadAreas } from '../areas.js'
import { POLAR, TROPIC, antipode, belt, formatLat, formatLon, formatPoint, km, kmFromEquator, parallelKm, parseCoords } from '../geo.js'
import { clock, fitView, formatOffset, offsetAt, riverPaths } from '../data.js'
import { Combo, placeIndex, searchPlaces } from '../combo.js'
import { KIND, stateOf } from '../places.js'
import { mountAdd } from '../quiz/add.js'
import { LAT, LON } from './lines.js'
import records from './records.js'
import lists, { matchLists } from '../records/index.js'
import wiki from '../wiki.json' with { type: 'json' }

const ALTITUDE = { continent: 0.9, ocean: 1, country: 0.55, city: 0.3, peak: 0.3, point: 0.4, plateau: 0.45, basin: 0.45, island: 0.3, peninsula: 0.4, cape: 0.3, strait: 0.3, trench: 0.6, seafloor: 0.8, waterfall: 0.2 }
/** Kinds too large for one point to stand for them. */
const WIDE = new Set(['continent', 'ocean', 'sea', 'range', 'plain', 'desert', 'river', 'lake', 'country', 'plateau', 'basin', 'island', 'peninsula', 'strait', 'trench', 'seafloor'])
const HEIGHT = { peak: 'Nadmořská výška', city: 'Nadmořská výška', lake: 'Nadmořská výška', waterfall: 'Výška vodopádu' }
const RIVER = '#d6006e'
/** Kinds shown as a filled shape, when there is one. */
const AREAS = new Set(['continent', 'ocean', 'sea', 'lake', 'range', 'plain', 'desert', 'country', 'plateau', 'basin', 'island', 'peninsula', 'strait', 'trench', 'seafloor'])
const marker = (p, altitude) => dot(p.lat, p.lon, '#ffb800', 0.0006 + 0.014 * altitude)

export default {
  id: 'place',
  name: 'Najdi místo',
  mount(el, app) {
    this.app = app
    this.index = placeIndex(app.data)
    el.innerHTML = `
      <form class="search" role="search">
        <label for="q">Název, nebo souřadnice</label>
        <div class="combo"><input id="q" type="text" placeholder="Nil nebo 50 s. š., 14 v. d."><button>Najít</button>
          <ul id="hits"></ul></div>
        <p class="error" role="alert" hidden></p>
      </form>
      <p class="hint">Nebo klikni na glóbus a zjistíš, co tam je.</p>
      <div class="card" aria-live="polite" hidden></div>`
    const q = (s) => el.querySelector(s)
    Object.assign(this, { input: q('#q'), error: q('.error'), card: q('.card') })
    this.combo = new Combo(this.input, q('#hits'), {
      find: (text) => { this.fail(); return [...searchPlaces(this.index, text), ...this.rankings(text)] },
      choose: (p) => this.choose(p),
    })
    q('form').onsubmit = (e) => { e.preventDefault(); this.submit() }
    this.card.onclick = (e) => {
      if (e.target.dataset?.go !== 'antipode') return
      this.select({ ...antipode(app.place.lat, app.place.lon) }, 0.8)
      this.reveal()
    }
  },
  enter() { if (this.app.place) this.select(this.app.place); this.input.focus({ preventScroll: true }) },
  exit() { this.token = null; this.combo.close(); this.app.globe.setOverlay('tool'); this.app.labels.pin('tool') },
  click(p) { this.input.value = ''; this.fail(); this.select({ ...p, clicked: true }); this.reveal() },
  reveal() { this.app.reveal?.(this.card) },
  rankings(text) {
    const { lists: found, count } = matchLists(text, lists)
    return found.slice(0, 3).map((l) => ({ name: l.title, record: l.id, count }))
  },
  fail(text = '') { this.error.textContent = text; this.error.hidden = !text },
  submit() {
    const text = this.input.value
    if (!text.trim()) return this.fail('Napiš název místa nebo souřadnice.')
    const c = parseCoords(text)
    // "5 nejdelších řek" starts with a number but is not a pair of coordinates.
    if (c?.error && !this.rankings(text).length) return this.fail(c.error)
    if (c && !c.error) { this.combo.close(); this.fail(); // From far enough, and from between the equator and the point, so that both arcs can be seen.
      this.select(c, 1, { lat: c.lat / 2, lon: c.lon - Math.max(-50, Math.min(50, c.lon / 2)) })
      return this.reveal() }
    const hit = this.combo.picked || searchPlaces(this.index, text)[0] || this.rankings(text)[0]
    if (!hit) return this.fail('Tohle místo neznám. Zkus jiný název, nebo zadej souřadnice.')
    this.choose(hit)
  },
  choose(p) {
    this.input.value = p.name
    this.combo.close()
    this.fail()
    if (!p.record) {
      this.select(p, ALTITUDE[p.kind] ?? 0.5)
      return this.reveal()
    }
    records.open(p.record, p.count)
    this.app.openTool('records')
  },
  select(p, altitude, view = p) {
    this.app.place = p
    this.token = Symbol()
    if (p.kind === 'river') this.river(p, altitude)
    else if (AREAS.has(p.kind)) this.area(p, altitude)
    else this.mark(p, altitude, view)
    this.describe(p, Math.abs(p.lat) > 89.9, this.app.data)
  },
  /** A river shows its whole course; without one it is marked like any other place. */
  async river(p, altitude) {
    const { globe, labels } = this.app
    const token = this.token
    globe.setOverlay('tool')
    labels.pin('tool')
    const lines = await riverPaths().then((all) => all[p.name], (e) => console.error(e))
    if (token !== this.token) return
    if (!lines) return this.mark(p, altitude, p)
    const points = lines.flat()
    const wide = Math.cos((p.lat * Math.PI) / 180)
    const off = ([lon, lat]) => Math.hypot((lon - p.lon) * wide, lat - p.lat)
    const [lon, lat] = points.reduce((a, b) => (off(b) < off(a) ? b : a))
    const view = altitude && fitView(points, this.frame())
    globe.setOverlay('tool', [
      ...lines.flatMap((l) => line(l.map(([x, y]) => [y, x]), RIVER, 4)),
      ...marker({ lat, lon }, view?.altitude ?? globe.altitude),
    ])
    labels.pin('tool', [{ name: p.name, lat, lon, anchor: 'side' }])
    if (view) globe.flyTo(view.lat, view.lon, view.altitude)
  },
  /** A continent, country, sea and so on is filled; without a shape it is marked like any other place. */
  async area(p, altitude) {
    const { globe, labels, data } = this.app
    const token = this.token
    globe.setOverlay('tool')
    labels.pin('tool')
    // Countries are in the app data already, so they need no download.
    const areas = p.kind === 'country' ? undefined : await loadAreas().catch((e) => console.error(e))
    if (token !== this.token) return
    const area = areaOf(p, { ...data, areas })
    if (!area) return this.mark(p, altitude, p)
    const view = altitude && areaView(area, this.frame())
    globe.setOverlay('tool', [...areaFill(area.polys), ...marker(p, view?.altitude ?? globe.altitude)])
    labels.pin('tool', [{ name: p.name, lat: p.lat, lon: p.lon, anchor: 'side' }])
    if (area.approx) this.card.querySelector('.title').insertAdjacentHTML('afterend', '<p>Vybarvená oblast je přibližná, příroda nemá ostré hranice.</p>')
    if (view) globe.flyTo(view.lat, view.lon, view.altitude)
  },
  /** The parts of the stage that the legend and the buttons leave free. */
  frame() {
    const { stage, camera, home, minAltitude } = this.app.globe
    const [W, H] = [stage.clientWidth, stage.clientHeight]
    const edge = Math.min(48, W * 0.08)
    const origin = stage.getBoundingClientRect()
    const rose = stage.querySelector('#rose')?.getBoundingClientRect()
    // A wide stage has the buttons and the rose at the right; a narrow one has them along the top.
    const narrow = W < 600
    const top = narrow && rose?.width ? rose.bottom - origin.top + 4 : 72
    const right = narrow ? W - edge : Math.min(W - 64, rose?.width ? rose.left - origin.left - 8 : W)
    const bottom = H - Math.min(64, H * 0.12)
    const legend = stage.querySelector('#legend')?.getBoundingClientRect()
    const boxes = legend?.width
      ? [[edge, top, Math.min(right, legend.left - origin.left - 12), bottom], [edge, top, right, Math.min(bottom, legend.top - origin.top - 12)]]
      : [[edge, top, right, bottom]]
    const usable = boxes.filter(([l, t, r, b]) => r - l > 120 && b - t > 120)
    return { height: H, cx: W / 2 - (camera.view?.offsetX ?? 0), cy: H / 2, boxes: usable.length ? usable : [[edge, top, right, bottom]], home, fov: camera.fov, minAltitude }
  },
  mark(p, altitude, view) {
    const { globe, labels, data } = this.app
    const { lat, lon } = p
    const pole = Math.abs(lat) > 89.9
    const state = p.clicked && data.country(lat, lon)
    globe.setOverlay('tool', [
      ...(state ? areaFill(state.polys) : []),
      ...line(parallel(0), LAT, 1.5, { casing: false, dashed: true }),
      ...line(meridian(0), LON, 1.5, { casing: false, dashed: true }),
      ...(pole ? [] : [...line(parallel(lat), LAT, 1.5, { casing: false }), ...line(meridian(lon), LON, 1.5, { casing: false })]),
      ...(Math.abs(lat) > 0.1 ? line(meridian(lon, 0, lat), LAT, 5) : []),
      ...(Math.abs(lon) > 0.1 && !pole ? line(parallel(0, 0, lon), LON, 5) : []),
      ...marker(p, altitude ?? globe.altitude),
    ])
    labels.pin('tool', [
      { name: p.name ?? formatPoint(p), lat, lon, anchor: 'side' },
      ...(Math.abs(lat) > 12 ? [{ name: formatLat(lat), lat: lat / 2, lon, color: LAT }] : []),
      ...(Math.abs(lon) > 12 && !pole ? [{ name: formatLon(lon), lat: 0, lon: lon / 2, color: LON }] : []),
    ])
    if (altitude) globe.flyTo(Math.max(-80, Math.min(80, view.lat)), view.lon, altitude)
  },
  /** Where the cardinal directions lead from here. */
  ways(lat) {
    const quarter = kmFromEquator(90)
    const from = Math.sign(lat) * kmFromEquator(lat)
    const south = lat > 0 ? 'od jihu' : 'od severu'
    const sun = Math.abs(lat) > POLAR ? `${south}, za polární noci ale vůbec nevyjde` : Math.abs(lat) > TROPIC ? `vždy ${south}` : 'část roku od severu, část roku od jihu'
    return `<details class="ways" ${this.open ? 'open' : ''}><summary>Kam dojdeš odsud</summary><dl>
      <dt>Pořád na sever</dt><dd>za ${km(quarter - from)} na severní pól</dd>
      <dt>Pořád na jih</dt><dd>za ${km(quarter + from)} na jižní pól</dd>
      <dt>Pořád na východ nebo na západ</dt><dd>po ${km(parallelKm(lat))} jsi zpátky</dd>
      <dt>Slunce v poledne svítí</dt><dd>${sun}</dd></dl></details>`
  },
  describe(p, pole, data) {
    const { lat, lon } = p
    const rows = []
    const add = (a, b) => b && rows.push(`<dt>${a}</dt><dd>${b}</dd>`)
    const area = WIDE.has(p.kind)
    const country = data.country(lat, lon)?.name
    const elev = data.elevation(lat, lon)
    // A city or a cape by the sea can fall just off the coarse coast; it is not "at sea" for that.
    const ashore = ['city', 'cape', 'waterfall', 'peak', 'island'].includes(p.kind)
    if (p.capital) add('Hlavní město státu', stateOf(p, data))
    else if (!['continent', 'ocean', 'country'].includes(p.kind)) add(area ? 'Stát v označeném bodě' : 'Stát', country ?? (area || ashore ? '' : 'žádný, jsi na moři'))
    if (p.height) add(HEIGHT[p.kind] ?? 'Nejvyšší bod', `${p.height.toLocaleString('cs')} m`)
    if (p.depth) add(p.kind === 'lake' ? 'Největší hloubka' : 'Hloubka', `${p.depth.toLocaleString('cs')} m`)
    if (p.pop) add('Obyvatel', `asi ${p.pop.toLocaleString('cs')}`)
    if (!p.height && !p.depth && !area) {
      const r = Math.round(elev / 10) * 10
      if (country || elev >= 0) add('Nadmořská výška', `asi ${r.toLocaleString('cs')} m`)
      else if (!ashore) add('Hloubka moře', `asi ${(-r).toLocaleString('cs')} m`)
    }
    if (!pole && !['continent', 'ocean', 'country'].includes(p.kind)) {
      const { tz } = data.zone(lat, lon)
      add('Právě teď je tu', `${clock(tz)} (UTC ${formatOffset(offsetAt(tz, new Date()))})`)
    }
    add('Podnebný pás', p.kind === 'continent' || p.kind === 'ocean' ? '' : belt(lat))
    const hemi = [Math.abs(lat) > 0.01 && (lat > 0 ? 'severní' : 'jižní'), !pole && Math.abs(lon) > 0.01 && Math.abs(lon) < 180 && (lon > 0 ? 'východní' : 'západní')].filter(Boolean)
    if (!['continent', 'ocean'].includes(p.kind)) add('Polokoule', hemi.join(' a '))
    const anti = antipode(lat, lon)
    const title = wiki[`${p.kind}:${p.name}`]
    // A few places of places.js have a note that stands for the kind; any other note gets its own paragraph.
    const short = p.note && !p.added && p.kind !== 'city' ? p.note : ''
    this.open = this.card.querySelector('.ways')?.open ?? this.open
    this.card.hidden = false
    this.card.innerHTML = `<div class="title"><h3>${p.name ?? formatPoint(p)}${p.kind ? ` <small>${short || (p.capital ? 'hlavní město' : KIND[p.kind])}</small>` : ''}</h3>${title
      ? `<a href="https://cs.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(' ', '_'))}" target="_blank" rel="noopener" aria-label="wiki: ${title} na Wikipedii">wiki</a>` : ''}</div>
      ${AREAS.has(p.kind) ? '<p>Souřadnice patří místu se žlutou tečkou.</p>' : ''}
      <p class="coord" style="--c:${LAT}"><b>${formatLat(lat)}</b> ${Math.abs(lat) < 0.01 ? 'Leží přímo na rovníku.' : `${km(kmFromEquator(lat))} na ${lat > 0 ? 'sever' : 'jih'} od rovníku`}</p>
      ${pole ? '<p>Na pólu se sbíhají všechny poledníky, proto tu zeměpisná délka nemá smysl. Ať odsud vykročíš kamkoli, jdeš vždy na ' + (lat > 0 ? 'jih' : 'sever') + '.</p>' : `<p class="coord" style="--c:${LON}"><b>${formatLon(lon)}</b> ${Math.abs(lon) < 0.01 ? 'Leží přímo na nultém poledníku.' : Math.abs(lon) === 180 ? 'Přesně naproti nultému poledníku.' : `na ${lon > 0 ? 'východ' : 'západ'} od nultého poledníku`}</p>`}
      <dl>${rows.join('')}<dt>Na opačné straně Země</dt><dd>${data.country(anti.lat, anti.lon)?.name ?? 'moře'}</dd></dl>
      ${pole || ['continent', 'ocean'].includes(p.kind) ? '' : this.ways(lat)}
      <div class="chips"><button type="button" data-go="antipode">Přeletět na opačnou stranu</button></div>`
    if (p.note && !short) this.card.querySelector('.title').after(Object.assign(document.createElement('p'), { textContent: p.note }))
    const slot = document.createElement('div')
    this.card.append(slot)
    mountAdd(slot, this.app, p, { data })
  },
}
