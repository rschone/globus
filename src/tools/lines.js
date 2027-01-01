import { line, meridian, parallel } from '../globe.js'
import { POLAR, TROPIC, formatLat, formatLon, km, kmFromEquator, normLon, parallelKm } from '../geo.js'

export const LAT = '#d5172b'
export const LON = '#6b1fb3'

const NAMED = {
  lat: [
    [0, 'Rovník', 'Dělí Zemi na severní a jižní polokouli. Je to nejdelší rovnoběžka.'],
    [TROPIC, 'Obratník Raka', 'Nejsevernější místo, kde Slunce může stát přímo nad hlavou. Stane se to kolem 21. června.'],
    [-TROPIC, 'Obratník Kozoroha', 'Nejjižnější místo, kde Slunce může stát přímo nad hlavou. Stane se to kolem 21. prosince.'],
    [POLAR, 'Severní polární kruh', 'Od něj na sever aspoň jeden den v roce Slunce nezapadne a aspoň jeden den nevyjde.'],
    [-POLAR, 'Jižní polární kruh', 'Od něj na jih aspoň jeden den v roce Slunce nezapadne a aspoň jeden den nevyjde.'],
    [50, '50. rovnoběžka', 'Prochází Prahou.'],
  ],
  lon: [
    [0, 'Nultý poledník', 'Prochází Greenwichem v Londýně. Odtud se počítá východní a západní délka.'],
    [15, '15. poledník', 'Prochází Jindřichovým Hradcem. Podle něj se řídí středoevropský čas.'],
    [180, '180. poledník', 'Přibližně podél něj vede datová hranice: na jejích dvou stranách je jiné datum.'],
  ],
}
const TEXT = {
  lat: { title: 'rovnoběžka', max: 90, plus: ['1', 's. š. (sever)'], minus: ['-1', 'j. š. (jih)'], about: 'Rovnoběžky jsou kružnice rovnoběžné s rovníkem, vedou od západu na východ. Určují <b>zeměpisnou šířku</b>: jak daleko na sever nebo na jih od rovníku jsi.' },
  lon: { title: 'poledník', max: 180, plus: ['1', 'v. d. (východ)'], minus: ['-1', 'z. d. (západ)'], about: 'Poledníky jsou půlkružnice od pólu k pólu, vedou od severu na jih. Určují <b>zeměpisnou délku</b>: jak daleko na východ nebo na západ od nultého poledníku jsi.' },
}

export default {
  id: 'lines',
  name: 'Poledníky a rovnoběžky',
  mount(el, app) {
    this.app = app
    this.value = { lat: 50, lon: 15 }
    el.innerHTML = `
      <div class="segments" role="radiogroup" aria-label="Co hledáš">
        <label style="--c:${LAT}"><input type="radio" name="axis" value="lat" checked><span>Rovnoběžka</span></label>
        <label style="--c:${LON}"><input type="radio" name="axis" value="lon"><span>Poledník</span></label>
      </div>
      <p class="about"></p>
      <div class="field"><label for="deg">Kolikátý stupeň?</label>
        <span class="degrees"><input id="deg" type="number" min="0" step="1" inputmode="decimal"><b>°</b><select aria-label="Polokoule"></select></span></div>
      <input type="range" aria-label="Posuň čáru" step="1">
      <p class="hint">Nebo klikni na glóbus a čára se tam přesune.</p>
      <h3>Důležité čáry</h3>
      <div class="chips"></div>
      <div class="card" aria-live="polite"></div>`
    const q = (s) => el.querySelector(s)
    Object.assign(this, { about: q('.about'), number: q('#deg'), side: q('select'), range: q('[type=range]'), chips: q('.chips'), card: q('.card') })
    for (const r of el.querySelectorAll('[name=axis]')) r.onchange = () => this.setAxis(r.value)
    const typed = (reveal) => {
      const v = Math.abs(parseFloat(this.number.value))
      if (Number.isFinite(v)) this.set(Math.min(v, TEXT[this.axis].max) * +this.side.value, { from: this.number, reveal })
    }
    this.number.oninput = () => typed()
    this.number.onchange = () => this.sync()
    this.number.onkeydown = (e) => { if (e.key === 'Enter') typed(true) }
    this.side.onchange = () => typed(true)
    this.range.oninput = () => this.set(+this.range.value, { fly: false })
    this.range.onchange = () => this.set(+this.range.value)
    this.chips.onclick = (e) => { if (e.target.dataset?.v) this.set(+e.target.dataset.v, { reveal: true }) }
    this.axis = 'lat'
  },
  enter() { this.setAxis(this.axis) },
  exit() { clearTimeout(this.timer); this.app.globe.setOverlay('tool'); this.app.labels.pin('tool') },
  click(p) { this.set(Math.round(p[this.axis]), { fly: false, reveal: true }) },
  setAxis(axis) {
    this.axis = axis
    const t = TEXT[axis]
    this.about.innerHTML = t.about
    this.number.max = t.max
    this.side.innerHTML = [t.plus, t.minus].map(([v, n]) => `<option value="${v}">${n}</option>`).join('')
    this.range.min = -t.max
    this.range.max = t.max
    this.range.style.setProperty('--c', axis === 'lat' ? LAT : LON)
    this.chips.innerHTML = NAMED[axis].map(([v, n]) => `<button type="button" data-v="${v}">${n}</button>`).join('')
    this.set(this.value[axis])
  },
  sync(except) {
    const v = this.value[this.axis]
    if (except !== this.number) this.number.value = +Math.abs(v).toFixed(2)
    if (v) this.side.value = v < 0 ? '-1' : '1'
    this.range.value = v
    for (const b of this.chips.children) b.setAttribute('aria-pressed', +b.dataset.v === v)
  },
  set(v, { fly = true, from, reveal = false } = {}) {
    if (this.axis === 'lon' && v === -180) v = 180
    this.value[this.axis] = v
    this.sync(from)
    const { globe, labels, data } = this.app
    const isLat = this.axis === 'lat'
    const named = NAMED[this.axis].find(([x]) => x === v)
    const title = isLat ? formatLat(v) : formatLon(v)
    const c = globe.center
    // The name of a line may stand anywhere along it; the labels pick the place that hides the least.
    if (isLat) {
      const anchor = c.lon
      globe.setOverlay('tool', [...line(parallel(v), LAT, 5), ...(v ? line(parallel(0), LAT, 2, { dashed: true, casing: false }) : [])])
      labels.pin('tool', [{ name: named?.[1] ?? title, lat: v, lon: anchor, color: LAT, slide: parallel(v, -180, 179.5) }, ...(Math.abs(v) > 8 ? [{ name: 'rovník', lat: 0, lon: anchor, kind: 'quiet', slide: parallel(0, -180, 179.5) }] : [])])
      if (fly) globe.flyTo(v * 0.75, c.lon)
    } else {
      const at = Math.max(-60, Math.min(60, c.lat + 12))
      globe.setOverlay('tool', [...line(meridian(v), LON, 5), ...(v ? line(meridian(0), LON, 2, { dashed: true, casing: false }) : [])])
      labels.pin('tool', [{ name: named?.[1] ?? title, lat: at, lon: v, color: LON, slide: meridian(v, -80, 80) }, ...(Math.abs(v) > 12 ? [{ name: 'nultý poledník', lat: at - 14, lon: 0, kind: 'quiet' }] : [])])
      if (fly) globe.flyTo(20, v)
    }
    const atPole = isLat && Math.abs(v) === 90
    const note = named?.[2] ?? (atPole ? 'Tady se rovnoběžka smrskla do jediného bodu: je to pól.' : '')
    const facts = isLat
      ? [['Délka celé kružnice', km(parallelKm(v))], ['Vzdálenost od rovníku', km(kmFromEquator(v))]]
      : [['Délka od pólu k pólu', km(20004)], ['Sluneční čas', this.solar(v)]]
    this.card.innerHTML = `<h3>${named?.[1] ?? title}${named ? ` <small>${title}</small>` : ''}</h3>${note ? `<p>${note}</p>` : ''}
      <dl>${facts.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}<dt>Prochází</dt><dd class="through">…</dd></dl>`
    clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      const list = atPole ? (v < 0 ? ['Antarktida'] : []) : isLat ? data.onParallel(v) : data.onMeridian(normLon(v))
      this.card.querySelector('.through').textContent = list.length ? list.join(', ') : 'jen mořem'
      // Only now has the card its full height.
      if (reveal) this.app.reveal(this.card)
    }, 180)
  },
  solar(v) {
    const min = Math.round(Math.abs(v) * 4)
    if (!min) return 'základ pro celý svět'
    const t = [Math.floor(min / 60) && `${Math.floor(min / 60)} h`, min % 60 && `${min % 60} min`].filter(Boolean).join(' ')
    if (Math.abs(v) === 180) return 'o 12 h jiný než na nultém poledníku'
    return `poledne je tu o ${t} ${v > 0 ? 'dřív' : 'později'} než na nultém poledníku`
  },
}
