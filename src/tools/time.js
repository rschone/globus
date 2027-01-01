import './time.css'
import { dot, line, meridian, parallel } from '../globe.js'
import { formatLon, formatPoint, fromXYZ, parseCoords, toXYZ } from '../geo.js'
import { formatOffset } from '../data.js'
import { Combo, placeIndex, searchPlaces } from '../combo.js'
import { addHours, notes, periods, placeTime, season, sunUp, toInstant, wall } from '../timediff.js'

const COLOR = { a: '#b3400a', b: '#0b5cab' }
const PAIRS = [['Praha', 'New York'], ['Praha', 'Tokio'], ['Praha', 'Dillí'], ['Praha', 'Sydney'], ['Praha', 'Reykjavík'], ['Honolulu', 'Kiribati']]

const pad = (n) => String(n).padStart(2, '0')
const time = (min) => `${Math.floor(min / 60)}:${pad(min % 60)}`
const minutes = (d) => d.getUTCHours() * 60 + d.getUTCMinutes()
const day = (d) => `${d.getUTCDate()}.\u00a0${d.getUTCMonth() + 1}.`
const weekday = (d) => d.toLocaleDateString('cs', { weekday: 'long', timeZone: 'UTC' })
const count = (n, one, few, many) => `${n} ${n === 1 ? one : n > 1 && n < 5 ? few : many}`
/** 5.5 → "5 hodin 30 minut", in the case that follows "o". */
const duration = (h) => {
  const all = Math.round(Math.abs(h) * 60)
  return [Math.floor(all / 60) && count(Math.floor(all / 60), 'hodinu', 'hodiny', 'hodin'), all % 60 && count(all % 60, 'minutu', 'minuty', 'minut')].filter(Boolean).join(' ')
}
const signed = (h) => (h < 0 ? `(${formatOffset(h)})` : formatOffset(h).replace('+', ''))
const mark = (k) => `<span class="mark" style="--c:${COLOR[k]}">${k.toUpperCase()}</span>`
const odd = (text) => `<p class="odd">${text}</p>`

export default {
  id: 'time',
  name: 'Časový rozdíl',
  mount(el, app) {
    this.app = app
    this.index = placeIndex(app.data).filter((p) => !['continent', 'ocean'].includes(p.kind))
    this.when = null
    this.next = 'b'
    const spot = (k, name) => `<div class="spot" data-k="${k}" style="--c:${COLOR[k]}"><label for="time-${k}" aria-label="${name}">${k.toUpperCase()}</label>
      <div class="combo"><input id="time-${k}" type="text" placeholder="Město, stát nebo souřadnice"><ul id="time-hits-${k}"></ul></div></div>`
    el.innerHTML = `
      <p>Vyber dvě místa a uvidíš, o kolik se liší jejich hodiny a jak se to spočítá.</p>
      <form class="time-form">${spot('a', 'První místo')}${spot('b', 'Druhé místo')}
        <p class="error" role="alert" hidden></p><button hidden></button></form>
      <p class="hint"></p>
      <div class="card"></div>
      <div class="chips"><button type="button" data-do="swap">Prohodit A a B</button><button type="button" data-do="map">Ukázat časová pásma</button></div>
      <h3>Kdy to má být? <small>podle hodin v místě A</small></h3>
      <div class="when"><input type="date" aria-label="Datum v místě A"><input type="time" aria-label="Čas v místě A"></div>
      <div class="chips"><button type="button" data-when="now">Právě teď</button><button type="button" data-when="0">V lednu v poledne</button><button type="button" data-when="6">V červenci v poledne</button></div>
      <h3>Vyzkoušej</h3>
      <div class="chips">${PAIRS.map(([a, b], i) => `<button type="button" data-pair="${i}">${a} a ${b}</button>`).join('')}</div>
      <h3>Jak se to spočítá</h3>
      <p>Země se otočí o 360° za 24 hodin, za hodinu tedy o 15°. Proto se svět dělí na pásma po 15° a jejich čas se udává jako posun od základního času UTC, který platí na nultém poledníku.</p>
      <p class="hint">Na glóbusu: každý dílek na rovníku mezi A a B je 15°, tedy hodina otáčení.</p>
      <ol class="steps"></ol>`
    const q = (s) => el.querySelector(s)
    Object.assign(this, { el, error: q('.error'), hint: q('.hint'), date: q('[type=date]'), hour: q('[type=time]'), card: q('.card'), steps: q('.steps'), input: { a: q('#time-a'), b: q('#time-b') } })
    this.combos = Object.fromEntries(['a', 'b'].map((k) => {
      this.input[k].onfocus = () => { this.aim(k); this.input[k].select() }
      return [k, new Combo(this.input[k], q(`#time-hits-${k}`), {
        find: (text) => { this.fail(); return searchPlaces(this.index, text) },
        choose: (p) => this.set(k, p),
        blur: () => { if (this.error.hidden && document.activeElement !== this.input[k]) this.input[k].value = this.label(k) },
      })]
    }))
    q('form').onsubmit = (e) => { e.preventDefault(); this.submit() }
    // The range is what the bundled zones hold for: they are merged by the rules valid from now on.
    const year = new Date().getFullYear()
    this.date.min = `${year}-01-01`
    this.date.max = `${year + 1}-12-31`
    this.date.onchange = this.hour.onchange = () => {
      if (!this.date.value || !this.hour.value || !this.date.checkValidity()) return this.show()
      this.when = new Date(`${this.date.value}T${this.hour.value.slice(0, 5)}Z`)
      this.show()
    }
    el.onclick = (e) => {
      const d = e.target.closest('button')?.dataset
      if (!d) return
      if (d.do === 'swap') { [this.a, this.b] = [this.b, this.a]; if (this.when) this.when = wall(this.t.b.tz, this.now.date); this.place() }
      if (d.do === 'map') document.querySelector('[name=map][value=time]').click()
      if (d.pair) { [this.a, this.b] = PAIRS[d.pair].map((n) => this.find(n)); this.place() }
      if (d.when) { this.when = d.when === 'now' ? null : new Date(Date.UTC(new Date().getFullYear(), +d.when, 15, 12)); this.show() }
      if (d.at) { this.when = new Date(+d.at); this.show() }
      if (d.do !== 'map') app.reveal(this.card)
    }
    ;[this.a, this.b] = PAIRS[0].map((n) => this.find(n))
  },
  enter() {
    this.place()
    this.timer = setInterval(() => { if (!this.when && this.shown !== Math.floor(Date.now() / 60e3)) this.show() }, 2000)
  },
  exit() {
    clearInterval(this.timer)
    for (const c of Object.values(this.combos)) c.close()
    this.app.globe.setOverlay('tool')
    this.app.labels.pin('tool')
  },
  click(p) { this.set(this.next, p, false) },
  find(name) { return searchPlaces(this.index, name)[0] },
  label(k) { return this[k].name ?? formatPoint(this[k]) },
  fail(text = '') { this.error.textContent = text; this.error.hidden = !text },
  aim(k) {
    this.next = k
    for (const s of this.el.querySelectorAll('.spot')) s.classList.toggle('active', s.dataset.k === k)
    this.hint.textContent = `Nebo klikni na glóbus a nastavíš místo ${k.toUpperCase()}.`
  },
  submit() {
    const k = document.activeElement === this.input.a ? 'a' : document.activeElement === this.input.b ? 'b' : this.next
    const text = this.input[k].value
    const c = parseCoords(text)
    if (c?.error) return this.fail(c.error)
    const p = c ?? this.combos[k].picked ?? searchPlaces(this.index, text)[0]
    if (!p) return this.fail('Tohle místo neznám. Zkus jiný název, nebo zadej souřadnice.')
    this.set(k, p)
  },
  set(k, p, fly = true) {
    this[k] = p
    this.combos[k].close()
    this.aim(k === 'a' ? 'b' : 'a')
    this.place(fly)
    this.app.reveal(this.card)
  },
  /** After a change of places: inputs, globe, result. */
  place(fly = true) {
    this.fail()
    for (const k of ['a', 'b']) this.input[k].value = this.label(k)
    this.aim(this.next)
    const { globe } = this.app
    const { a, b } = this
    const span = b.lon - a.lon
    const ticks = Array.from({ length: Math.floor(Math.abs(span) / 15) }, (_, i) => a.lon + Math.sign(span) * 15 * (i + 1))
    globe.setOverlay('tool', [
      ...(Math.abs(span) > 1 ? line(parallel(0, a.lon, b.lon), '#14263d', 4) : []),
      ...ticks.flatMap((lon) => line(meridian(lon, -3, 3), '#14263d', 4)),
      ...['a', 'b'].flatMap((k) => [...(Math.abs(this[k].lat) > 89.9 ? [] : line(meridian(this[k].lon), COLOR[k], 3)), ...dot(this[k].lat, this[k].lon, COLOR[k], 0.014)]),
    ])
    if (fly) {
      const [p, r] = [toXYZ(a.lat, a.lon), toXYZ(b.lat, b.lon)]
      const mid = p.map((v, i) => v + r[i])
      const to = Math.hypot(...mid) > 0.3 ? fromXYZ(mid) : a
      globe.flyTo(Math.max(-60, Math.min(60, to.lat)), to.lon, 1)
    }
    this.show()
  },
  show() {
    const { a, b } = this
    const { data, labels } = this.app
    this.shown = Math.floor(Date.now() / 60e3)
    const zoneA = placeTime(data, a, new Date()).tz
    this.now = this.when ? toInstant(zoneA, this.when) : { date: new Date(), odd: null }
    const { date } = this.now
    this.t = { a: placeTime(data, a, date), b: placeTime(data, b, date) }
    const local = { a: wall(this.t.a.tz, date), b: wall(this.t.b.tz, date) }
    const diff = this.t.b.offset - this.t.a.offset
    this.date.value = local.a.toISOString().slice(0, 10)
    this.hour.value = local.a.toISOString().slice(11, 16)
    const name = { a: this.label('a'), b: this.label('b') }
    for (const c of this.el.querySelectorAll('[data-when]')) c.setAttribute('aria-pressed', c.dataset.when === 'now' ? !this.when : +new Date(Date.UTC(new Date().getFullYear(), +c.dataset.when, 15, 12)) === +(this.when ?? 0))

    const span = b.lon - a.lon
    labels.pin('tool', [
      ...['a', 'b'].map((k) => ({ name: `${name[k]} ${time(minutes(local[k]))}`, lat: this[k].lat, lon: this[k].lon, color: COLOR[k], anchor: 'side' })),
      ...(Math.abs(span) >= 30 ? [{ name: `${Math.round(Math.abs(span))}° : 15 ≈ ${(Math.abs(span) / 15).toLocaleString('cs', { maximumFractionDigits: 1 })} h`, lat: 0, lon: a.lon + span / 2, above: true }] : []),
    ])

    const answer = diff ? `${name.b}: o ${duration(diff)} ${diff > 0 ? 'více' : 'méně'} než ${name.a}` : `${name.a} a ${name.b} mají na hodinách stejný čas`
    this.card.innerHTML = `<p class="answer" aria-live="polite">${answer}</p><div class="faces">${['a', 'b'].map((k) => {
      const up = sunUp(this[k].lat, this[k].lon, date)
      return `<div>${face(minutes(local[k]), up, COLOR[k])}<b>${time(minutes(local[k]))}</b><span>${weekday(local[k])} ${day(local[k])}</span><span>${up ? '☀ Slunce svítí' : '☾ je tma'}</span><span><strong>${name[k]}</strong></span></div>`
    }).join('')}</div>${this.now.odd ? odd(this.now.odd === 'gap'
      ? 'Čas, který máš zadaný, ten den v místě A vůbec nenastane: při přechodu na letní čas se přeskočí. Počítám s časem po přeskočení.'
      : 'Čas, který máš zadaný, nastane ten den v místě A dvakrát, protože se hodiny vracejí na zimní čas. Počítám s prvním z nich.') : ''}`
    this.steps.innerHTML = [this.chain('a', name, local, date), this.chain('b', name, local, date), this.subtract(diff, name), this.convert(diff, local), this.year(local, name)].map((s) => `<li>${s}</li>`).join('')
  },
  /** One place, step by step from its meridian to its offset from UTC on the chosen day. */
  chain(k, name, local, date) {
    const t = this.t[k]
    const p = this[k]
    const rows = [this.byMeridian(p, t), this.agreed(p, t), this.season(k, local), this.clocks(k, local)]
    const utc = wall('Etc/GMT', date)
    const shift = Math.round((Date.UTC(local[k].getUTCFullYear(), local[k].getUTCMonth(), local[k].getUTCDate()) - Date.UTC(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate())) / 864e5)
    const add = (h) => `${h < 0 ? '−' : '+'} ${formatOffset(Math.abs(h)).replace('+', '')}`
    return `<h3>${mark(k)} ${name[k]}: jak daleko je od UTC?</h3>
      <ol class="chain" style="--c:${COLOR[k]}">${rows.map(([title, text, value]) => `<li><div class="row"><strong>${title}</strong>${value ? `<b>${value}</b>` : ''}</div>${text}</li>`).join('')}</ol>
      <div class="total" style="--c:${COLOR[k]}"><span>pásmo ${formatOffset(t.standard)} ${add(t.summer)} za ${t.summer ? 'letní' : t.changes.length ? 'zimní' : 'stálý'} čas</span><b>= UTC ${formatOffset(t.offset)}</b></div>
      <p>${t.offset ? `Základní čas UTC je teď ${time(minutes(utc))}. Tady je o ${duration(t.offset)} ${t.offset > 0 ? 'více' : 'méně'}, tedy <strong>${time(minutes(local[k]))}</strong>${shift ? ` ${shift > 0 ? 'následujícího' : 'předchozího'} dne` : ''}.` : `Je tu přesně základní čas UTC: <strong>${time(minutes(local[k]))}</strong>.`}</p>`.replace('UTC je teď', this.when ? 'UTC je v tu chvíli' : 'UTC je teď')
  },
  byMeridian(p, t) {
    if (t.byMeridian === null) return ['Poledník', '<p>Na pólu se sbíhají všechny poledníky, takže podle nich čas určit nejde. Počítáme rovnou s dohodnutým časem.</p>', '']
    const exact = (Math.abs(p.lon) / 15).toLocaleString('cs', { maximumFractionDigits: 2 })
    const side = Math.abs(p.lon) < 0.01 ? 'Leží na nultém poledníku' : !t.byMeridian ? 'Leží blízko nultého poledníku, proto 0' : p.lon > 0 ? 'Leží na východ od nultého poledníku, Slunce tu vychází dřív, proto +' : 'Leží na západ od nultého poledníku, Slunce tu vychází později, proto −'
    return ['Poledník', `<p>${formatLon(p.lon)} : 15 ≈ ${exact}, zaokrouhlíme na celé číslo. ${side}.</p>`, formatOffset(t.byMeridian)]
  },
  agreed(p, t) {
    const off = t.byMeridian === null ? 0 : t.standard - t.byMeridian
    const text = [
      !off ? (t.sea ? 'Na moři se čas řídí jen poledníky, nic se nemění.' : t.byMeridian === null ? '' : 'Dohodnuté pásmo souhlasí s poledníkem, nic se nemění.')
        : Math.abs(off) > 12 ? `Datová hranice je tu posunutá: je tu ${off > 0 ? 'o den víc' : 'o den méně'} než podle poledníku${Math.abs(off) === 24 ? ', ale hodiny ukazují totéž' : ''}.`
          : `Pásma se drží hranic států, ne přesně poledníků. Tady se dohodli na čase o ${duration(off)} ${off > 0 ? 'vyšším' : 'nižším'}, než vychází podle poledníku.`,
      t.standard % 1 ? 'Většina světa má posun na celé hodiny, tady ne.' : '',
    ].filter(Boolean).join(' ')
    return ['Skutečné pásmo', `${text ? `<p>${text}</p>` : ''}${notes(t).map(odd).join('')}${p.kind === 'country' && this.zones(p) > 1 ? odd('Tento stát má na svém území víc různých časů. Počítám s místem, které je označené na glóbusu.') : ''}`, formatOffset(t.standard)]
  },
  season(k, local) {
    const { lat } = this[k]
    const now = season(lat, local[k])
    const half = Math.abs(lat) < 0.01 ? 'Leží přímo na rovníku' : `Leží na ${lat > 0 ? 'severní' : 'jižní'} polokouli`
    if (!now) return ['Polokoule a roční období', `<p>${half}, v tropech. Den je tu celý rok skoro stejně dlouhý a léto a zima jako u nás tu nejsou.</p>`, '']
    const why = { léto: 'Tahle polokoule je teď přikloněná ke Slunci a dny jsou dlouhé.', zima: 'Tahle polokoule je teď odkloněná od Slunce a dny jsou krátké.', jaro: 'Dny se prodlužují.', podzim: 'Dny se zkracují.' }[now]
    const other = k === 'b' && season(this.a.lat, local.a)
    return ['Polokoule a roční období', `<p>${half}. ${day(local[k])} je tu <strong>${now}</strong>. ${why}</p>${other && other !== now && lat * this.a.lat < 0 ? odd(`V místě A je ve stejnou chvíli ${other}. Na severní a jižní polokouli jsou roční období opačně.`) : ''}`, now]
  },
  clocks(k, local) {
    const t = this.t[k]
    const now = season(this[k].lat, local[k])
    const title = 'Letní, nebo zimní čas?'
    if (!t.changes.length) return [title, `<p>${t.sea ? 'Na moři' : 'Tady'} se hodiny na léto neposouvají${now ? `, takže ${now} na čase nic nemění` : ''}. Celý rok platí stejný čas.</p>`, '+ 0 h']
    const start = t.changes.find((c) => c.to > c.from)
    const end = t.changes.find((c) => c.to < c.from)
    const on = (c) => day(wall(t.tz, c.at))
    const range = !start || !end ? `V roce ${local[k].getUTCFullYear()} se tu hodiny mění.`
      : start.at < end.at ? `Letní čas tu v roce ${local[k].getUTCFullYear()} platí od ${on(start)} do ${on(end)}`.replace(/\.$/, '') + '.'
        : `Letní čas tu v roce ${local[k].getUTCFullYear()} platí od začátku roku do ${on(end)} a pak znovu od ${on(start)}`.replace(/\.$/, '') + '.'
    if (t.summer) return [title, `<p>${range} Datum ${day(local[k])} do té doby patří${now && now !== 'léto' ? `, i když je ${now}` : ''}. Hodiny jsou proto o ${duration(t.summer)} ${t.summer > 0 ? 'napřed, aby bylo večer déle světlo' : 'pozadu'}.</p>`, `${t.summer > 0 ? '+' : '−'} ${formatOffset(Math.abs(t.summer)).slice(1)} h`]
    return [title, `<p>${range} Datum ${day(local[k])} do té doby nepatří${now === 'léto' ? ', i když je léto' : ''}. Platí proto zimní čas a k pásmu nic nepřičítáme.</p>`, '+ 0 h']
  },
  /** Number of different standard times in a country, from a grid of points. */
  zones(p) {
    const c = this.app.data.countries.find((x) => x.name === p.name)
    if (!c) return 1
    // Outlines of countries and zones differ slightly along borders, so a stray point is not another time.
    if (!c.zones) {
      const [w, s, e, n] = c.box
      const found = {}
      let all = 0
      for (let i = 0.5; i < 24; i++) for (let j = 0.5; j < 24; j++) {
        const [lat, lon] = [s + ((n - s) * i) / 24, w + ((e - w) * j) / 24]
        if (this.app.data.country(lat, lon) !== c) continue
        const o = this.app.data.zone(lat, lon)?.offset
        found[o] = (found[o] ?? 0) + 1
        all++
      }
      c.zones = Object.values(found).filter((n) => n > all * 0.03).length
    }
    return c.zones
  },
  subtract(diff, name) {
    const [a, b] = [this.t.a.offset, this.t.b.offset]
    return `<h3>Rozdíl: B minus A</h3>
      <p>Teď už známe posun obou míst od UTC. Odečteme je: ${name.b} je UTC ${formatOffset(b)}, ${name.a} je UTC ${formatOffset(a)}.</p>
      <p class="big">${formatOffset(b)} − ${signed(a)} = ${formatOffset(diff)}</p>
      ${hops(a, b)}
      <p>${diff ? `Na číselné ose je to z A do B ${duration(diff).replace('hodinu', 'hodina').replace('minutu', 'minuta')} ${diff > 0 ? 'doprava' : 'doleva'}. ${name[diff > 0 ? 'b' : 'a']} je na ose víc vpravo, a proto tam mají na hodinách víc.` : 'Obě místa jsou na stejném bodě číselné osy, takže rozdíl je nula.'}</p>`
  },
  convert(diff, local) {
    const from = minutes(local.a)
    const { total, days, minutes: to } = addHours(from, diff)
    const step = `${time(from)} ${diff < 0 ? '−' : '+'} ${diff ? formatOffset(Math.abs(diff)).slice(1).replace(/^(\d+)$/, '$1:00') : '0:00'} = `
    const plain = total < 0 ? `−${time(-total)}` : time(total)
    return `<h3>Přepočet hodin</h3>
      <p class="big">${step}${plain}${days ? ` → ${time(to)}` : ''}</p>
      <p>${days < 0 ? `Vyšlo méně než 0, takže přičteme ${-days * 24} hodin a vrátíme se v kalendáři o ${days === -1 ? 'den' : `${-days} dny`} zpět.`
        : days > 0 ? `Vyšlo 24 hodin nebo víc, takže odečteme ${days * 24} hodin a v kalendáři se posuneme o ${days === 1 ? 'den' : `${days} dny`} dopředu.`
          : 'Nepřešli jsme přes půlnoc, takže datum je na obou místech stejné.'} V místě B je tedy <strong>${weekday(local.b)} ${day(local.b)}, ${time(to)}</strong>.</p>`
  },
  year(local, name) {
    const year = local.a.getUTCFullYear()
    const { a, b } = this.t
    const list = periods(a.tz, b.tz, year)
    if (list.length === 1) return `<h3>Mění se rozdíl během roku?</h3><p>Ne, v roce ${year} je pořád stejný. ${a.changes.length ? 'Obě místa posouvají hodiny ve stejný den.' : 'Ani na jednom místě se hodiny neposouvají.'}</p>`
    const at = (i) => wall(a.tz, list[i].from)
    // The day before a change still has the old difference until the change itself.
    const until = (i) => (i + 1 < list.length ? new Date(+at(i + 1) - 864e5) : new Date(Date.UTC(year, 11, 31)))
    const now = list.findLastIndex((p) => p.from <= this.now.date)
    const why = !a.changes.length || !b.changes.length ? 'Hodiny posouvá jen jedno z míst.' : 'Obě místa posouvají hodiny, ale ne ve stejný den.'
    return `<h3>Mění se rozdíl během roku?</h3><p>Ano. ${why} Klepni na období a výpočet se přepočítá.</p>
      <ul class="year">${list.map((p, i) => {
        const first = i ? at(i) : new Date(Date.UTC(year, 0, 1))
        const middle = new Date((+first + +until(i)) / 2)
        middle.setUTCHours(12, 0, 0, 0)
        return `<li><button type="button" data-at="${+middle}" aria-pressed="${i === Math.max(0, now)}"><span>${day(first)} až ${day(until(i))}</span><b>${p.diff ? `${formatOffset(p.diff)} h` : 'stejný čas'}</b></button></li>`
      }).join('')}</ul><p class="hint">Znaménko + znamená, že ${name.b} má na hodinách víc. V den změny záleží i na hodině.</p>`
  },
}

function face(min, up, color) {
  const hand = (turn, r, w) => `<line x1="50" y1="50" x2="${50 + r * Math.sin(turn * 2 * Math.PI)}" y2="${50 - r * Math.cos(turn * 2 * Math.PI)}" stroke="${up ? '#14263d' : '#fff'}" stroke-width="${w}" stroke-linecap="round"/>`
  const marks = Array.from({ length: 12 }, (_, i) => `<line x1="50" y1="9" x2="50" y2="${i % 3 ? 14 : 19}" transform="rotate(${i * 30} 50 50)" stroke="${up ? '#14263d' : '#fff'}" stroke-width="2.5"/>`).join('')
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" fill="${up ? '#fff3c4' : '#1d3557'}" stroke="${color}" stroke-width="6"/>${marks}${hand(min / 720, 24, 6)}${hand((min % 60) / 60, 35, 4)}</svg>`
}

/** Number line of UTC offsets with one arc per hour from A to B. */
function hops(a, b) {
  const x = (h) => 14 + (h + 12) * 11.2
  const dir = Math.sign(b - a)
  let arcs = ''
  for (let h = a; dir && (b - h) * dir > 1e-6;) {
    const to = Math.abs(b - h) < 1 ? b : h + dir
    arcs += `<path d="M${x(h)} 40Q${(x(h) + x(to)) / 2} 22 ${x(to)} 40" fill="none" stroke="#14263d" stroke-width="2"/>`
    h = to
  }
  const ticks = Array.from({ length: 27 }, (_, i) => i - 12).map((h) => `<line x1="${x(h)}" x2="${x(h)}" y1="40" y2="${h % 3 ? 45 : 49}" stroke="#4d6078"/>${h % 3 ? '' : `<text x="${x(h)}" y="62">${formatOffset(h)}</text>`}`).join('')
  const pin = (h, k, dy) => `<circle cx="${x(h)}" cy="40" r="6" fill="${COLOR[k]}" stroke="#fff" stroke-width="1.5"/><text x="${x(h) + dy}" y="15" style="fill:${COLOR[k]};font-size:14px;font-weight:800">${k.toUpperCase()}</text>`
  const near = Math.abs(b - a) < 1.5 ? 7 : 0
  return `<svg class="hops" viewBox="0 0 320 68" role="img" aria-label="Číselná osa posunů od UTC: A je na ${formatOffset(a)}, B je na ${formatOffset(b)}"><line x1="8" x2="312" y1="40" y2="40" stroke="#4d6078" stroke-width="2"/>${ticks}${arcs}${pin(a, 'a', dir < 0 ? near : -near)}${pin(b, 'b', dir < 0 ? -near : near)}</svg>`
}
