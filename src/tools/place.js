import { dot, line, meridian, parallel } from '../globe.js'
import { antipode, belt, fold, formatLat, formatLon, formatPoint, km, kmFromEquator, parseCoords } from '../geo.js'
import { clock, formatOffset, offsetAt } from '../data.js'
import { KIND, places } from '../places.js'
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
    const countries = app.data.countries.map((c) => ({ name: c.name, lat: c.lat, lon: c.lon, kind: 'country' }))
    this.index = [...places.filter((p) => !p.dup), ...countries].map((p) => ({ ...p, key: fold(p.name) }))
    el.innerHTML = `
      <form class="search" role="search">
        <label for="q">Název, nebo souřadnice</label>
        <div class="combo"><input id="q" type="text" autocomplete="off" spellcheck="false" placeholder="Nil nebo 50 s. š., 14 v. d."
          role="combobox" aria-expanded="false" aria-controls="hits" aria-autocomplete="list"><button>Najít</button>
          <ul id="hits" role="listbox" hidden></ul></div>
        <p class="error" role="alert" hidden></p>
      </form>
      <p class="hint">Nebo klikni na glóbus a zjistíš, co tam je.</p>
      <div class="card" aria-live="polite" hidden></div>`
    const q = (s) => el.querySelector(s)
    Object.assign(this, { input: q('#q'), hits: q('#hits'), error: q('.error'), card: q('.card') })
    this.input.oninput = () => this.suggest()
    this.input.onkeydown = (e) => this.key(e)
    this.input.onblur = () => setTimeout(() => this.close(), 150)
    this.hits.onpointerdown = (e) => {
      const i = e.target.closest('li')?.dataset.i
      if (i) { e.preventDefault(); this.choose(this.found[i]) }
    }
    q('form').onsubmit = (e) => { e.preventDefault(); this.submit() }
    this.card.onclick = (e) => {
      if (e.target.dataset?.go === 'directions') app.openTool('directions')
      if (e.target.dataset?.go === 'antipode') this.select({ ...antipode(app.place.lat, app.place.lon) }, 0.8)
    }
  },
  enter() { if (this.app.place) this.select(this.app.place); this.input.focus({ preventScroll: true }) },
  exit() { this.close(); this.app.globe.setOverlay('tool'); this.app.labels.pin('tool') },
  click(p) { this.input.value = ''; this.fail(); this.select(p) },
  search(text) {
    const k = fold(text.trim())
    if (!k) return []
    const score = (p) => (p.key === k ? 0 : p.key.startsWith(k) ? 1 : p.key.split(/[\s(-]/).some((w) => w.startsWith(k)) ? 2 : p.key.includes(k) ? 3 : 9)
    return this.index.map((p) => [score(p), p]).filter(([s]) => s < 9).sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name, 'cs')).slice(0, 7).map(([, p]) => p)
  },
  rankings(text) {
    const { lists: found, count } = matchLists(text, lists)
    return found.slice(0, 3).map((l) => ({ name: l.title, record: l.id, count }))
  },
  suggest() {
    this.fail()
    this.active = -1
    this.found = [...this.search(this.input.value), ...this.rankings(this.input.value)]
    this.hits.innerHTML = this.found.map((p, i) => `<li role="option" id="hit${i}" data-i="${i}">${p.name}<small>${p.record ? 'žebříček' : KIND[p.kind]}</small></li>`).join('')
    this.hits.hidden = !this.found.length
    this.input.setAttribute('aria-expanded', !this.hits.hidden)
    this.input.removeAttribute('aria-activedescendant')
  },
  close() { this.hits.hidden = true; this.input.setAttribute('aria-expanded', 'false') },
  key(e) {
    if (e.key === 'Escape') return this.close()
    if (this.hits.hidden || !['ArrowDown', 'ArrowUp'].includes(e.key)) return
    e.preventDefault()
    const n = this.found.length
    this.active = (this.active + (e.key === 'ArrowDown' ? 1 : this.active < 0 ? 0 : -1) + n) % n
    ;[...this.hits.children].forEach((li, i) => li.setAttribute('aria-selected', i === this.active))
    this.input.setAttribute('aria-activedescendant', `hit${this.active}`)
  },
  fail(text = '') { this.error.textContent = text; this.error.hidden = !text },
  submit() {
    const text = this.input.value
    if (!text.trim()) return this.fail('Napiš název místa nebo souřadnice.')
    const c = parseCoords(text)
    // "5 nejdelších řek" starts with a number but is not a pair of coordinates.
    if (c?.error && !this.rankings(text).length) return this.fail(c.error)
    if (c && !c.error) { this.close(); this.fail(); // From far enough, and from between the equator and the point, so that both arcs can be seen.
      return this.select(c, 1, { lat: c.lat / 2, lon: c.lon - Math.max(-50, Math.min(50, c.lon / 2)) }) }
    const hit = (!this.hits.hidden && this.found[this.active]) || this.search(text)[0] || this.rankings(text)[0]
    if (!hit) return this.fail('Tohle místo neznám. Zkus jiný název, nebo zadej souřadnice.')
    this.choose(hit)
  },
  choose(p) {
    this.input.value = p.name
    this.close()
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
    this.card.hidden = false
    this.card.innerHTML = `<h3>${p.name ?? formatPoint(p)}${p.kind ? ` <small>${p.note || KIND[p.kind]}</small>` : ''}</h3>
      ${title ? `<p class="wiki"><a href="https://cs.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(' ', '_'))}" target="_blank" rel="noopener">${title} na Wikipedii</a></p>` : ''}
      <p class="coord" style="--c:${LAT}"><b>${formatLat(lat)}</b> ${Math.abs(lat) < 0.01 ? 'Leží přímo na rovníku.' : `${km(kmFromEquator(lat))} na ${lat > 0 ? 'sever' : 'jih'} od rovníku`}</p>
      ${pole ? '<p>Na pólu se sbíhají všechny poledníky, proto tu zeměpisná délka nemá smysl.</p>' : `<p class="coord" style="--c:${LON}"><b>${formatLon(lon)}</b> ${Math.abs(lon) < 0.01 ? 'Leží přímo na nultém poledníku.' : Math.abs(lon) === 180 ? 'Přesně naproti nultému poledníku.' : `na ${lon > 0 ? 'východ' : 'západ'} od nultého poledníku`}</p>`}
      <dl>${rows.join('')}<dt>Na opačné straně Země</dt><dd>${data.country(anti.lat, anti.lon)?.name ?? 'moře'}</dd></dl>
      <div class="chips"><button type="button" data-go="directions">Světové strany odsud</button><button type="button" data-go="antipode">Přeletět na opačnou stranu</button></div>`
  },
}
