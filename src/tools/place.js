import { dot, line, meridian, parallel } from '../globe.js'
import { POLAR, TROPIC, antipode, belt, formatLat, formatLon, formatPoint, km, kmFromEquator, parallelKm, parseCoords } from '../geo.js'
import { clock, formatOffset, offsetAt } from '../data.js'
import { Combo, placeIndex, searchPlaces } from '../combo.js'
import { KIND } from '../places.js'
import { LAT, LON } from './lines.js'
import records from './records.js'
import lists, { matchLists } from '../records/index.js'
import wiki from '../wiki.json' with { type: 'json' }

const ALTITUDE = { continent: 0.9, ocean: 1, country: 0.55, city: 0.3, peak: 0.3, point: 0.4 }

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
      if (e.target.dataset?.go === 'antipode') this.select({ ...antipode(app.place.lat, app.place.lon) }, 0.8)
    }
  },
  enter() { if (this.app.place) this.select(this.app.place); this.input.focus({ preventScroll: true }) },
  exit() { this.combo.close(); this.app.globe.setOverlay('tool'); this.app.labels.pin('tool') },
  click(p) { this.input.value = ''; this.fail(); this.select(p) },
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
      return this.select(c, 1, { lat: c.lat / 2, lon: c.lon - Math.max(-50, Math.min(50, c.lon / 2)) }) }
    const hit = this.combo.picked || searchPlaces(this.index, text)[0] || this.rankings(text)[0]
    if (!hit) return this.fail('Tohle místo neznám. Zkus jiný název, nebo zadej souřadnice.')
    this.choose(hit)
  },
  choose(p) {
    this.input.value = p.name
    this.combo.close()
    this.fail()
    if (!p.record) return this.select(p, ALTITUDE[p.kind] ?? 0.5)
    records.open(p.record, p.count)
    this.app.openTool('records')
  },
  select(p, altitude, view = p) {
    const { globe, labels, data } = this.app
    this.app.place = p
    const { lat, lon } = p
    const pole = Math.abs(lat) > 89.9
    globe.setOverlay('tool', [
      ...line(parallel(0), LAT, 1.5, { casing: false, dashed: true }),
      ...line(meridian(0), LON, 1.5, { casing: false, dashed: true }),
      ...(pole ? [] : [...line(parallel(lat), LAT, 1.5, { casing: false }), ...line(meridian(lon), LON, 1.5, { casing: false })]),
      ...(Math.abs(lat) > 0.1 ? line(meridian(lon, 0, lat), LAT, 5) : []),
      ...(Math.abs(lon) > 0.1 && !pole ? line(parallel(0, 0, lon), LON, 5) : []),
      ...dot(lat, lon, '#ffb800', 0.0006 + 0.014 * (altitude ?? globe.altitude)),
    ])
    labels.pin('tool', [
      { name: p.name ?? formatPoint(p), lat, lon, anchor: 'side' },
      ...(Math.abs(lat) > 12 ? [{ name: formatLat(lat), lat: lat / 2, lon, color: LAT }] : []),
      ...(Math.abs(lon) > 12 && !pole ? [{ name: formatLon(lon), lat: 0, lon: lon / 2, color: LON }] : []),
    ])
    if (altitude) globe.flyTo(Math.max(-80, Math.min(80, view.lat)), view.lon, altitude)
    this.describe(p, pole, data)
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
    const area = ['continent', 'ocean', 'sea', 'range', 'plain', 'desert', 'river', 'lake', 'country'].includes(p.kind)
    const country = data.country(lat, lon)?.name
    const elev = data.elevation(lat, lon)
    if (!['continent', 'ocean', 'country'].includes(p.kind)) add(area ? 'Stát v označeném bodě' : 'Stát', country ?? (area ? '' : 'žádný, jsi na moři'))
    if (p.height) add('Nadmořská výška', `${p.height.toLocaleString('cs')} m`)
    else if (!area) {
      const r = Math.round(elev / 10) * 10
      if (country || elev >= 0) add('Nadmořská výška', `asi ${r.toLocaleString('cs')} m`)
      else add('Hloubka moře', `asi ${(-r).toLocaleString('cs')} m`)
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
    this.open = this.card.querySelector('.ways')?.open ?? this.open
    this.card.hidden = false
    this.card.innerHTML = `<div class="title"><h3>${p.name ?? formatPoint(p)}${p.kind ? ` <small>${p.note || KIND[p.kind]}</small>` : ''}</h3>${title
      ? `<a href="https://cs.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(' ', '_'))}" target="_blank" rel="noopener" aria-label="wiki: ${title} na Wikipedii">wiki</a>` : ''}</div>
      <p class="coord" style="--c:${LAT}"><b>${formatLat(lat)}</b> ${Math.abs(lat) < 0.01 ? 'Leží přímo na rovníku.' : `${km(kmFromEquator(lat))} na ${lat > 0 ? 'sever' : 'jih'} od rovníku`}</p>
      ${pole ? '<p>Na pólu se sbíhají všechny poledníky, proto tu zeměpisná délka nemá smysl. Ať odsud vykročíš kamkoli, jdeš vždy na ' + (lat > 0 ? 'jih' : 'sever') + '.</p>' : `<p class="coord" style="--c:${LON}"><b>${formatLon(lon)}</b> ${Math.abs(lon) < 0.01 ? 'Leží přímo na nultém poledníku.' : Math.abs(lon) === 180 ? 'Přesně naproti nultému poledníku.' : `na ${lon > 0 ? 'východ' : 'západ'} od nultého poledníku`}</p>`}
      <dl>${rows.join('')}<dt>Na opačné straně Země</dt><dd>${data.country(anti.lat, anti.lon)?.name ?? 'moře'}</dd></dl>
      ${pole || ['continent', 'ocean'].includes(p.kind) ? '' : this.ways(lat)}
      <div class="chips"><button type="button" data-go="antipode">Přeletět na opačnou stranu</button></div>`
  },
}
