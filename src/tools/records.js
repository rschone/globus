import { h } from '../dom.js'
import { dot } from '../globe.js'
import { fold, fromXYZ, toXYZ } from '../geo.js'
import records, { matchLists } from '../records/index.js'
import { borrowedMap, sizeLabel } from '../records/view.js'
import '../records.css'

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const RAD = Math.PI / 180

const amount = (item, unit) =>
  item.value == null ? '' : `${item.approx ? 'asi ' : ''}${item.value.toLocaleString('cs', { maximumFractionDigits: 2 })}${unit ? `${unit.startsWith('° ') ? '' : ' '}${unit}` : ''}`

const degreesBetween = (a, b) =>
  Math.acos(Math.min(1, Math.sin(a.lat * RAD) * Math.sin(b.lat * RAD) + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos((a.lon - b.lon) * RAD))) / RAD

export default {
  id: 'records',
  name: 'Rekordy',
  mount(el, app) {
    this.app = app
    this.list = null
    // A list of states is read on the map of states.
    this.map = borrowedMap('political', () => document.querySelector('[name=map]:checked').value, (id) => app.setMap(id))
    document.querySelector('#maps').addEventListener('change', () => this.map.chosen())
    this.input = h('input', { id: 'record-q', type: 'text', autocomplete: 'off', spellcheck: false, placeholder: 'nejhlubší jezero' })
    this.results = h('div', { className: 'records' })
    this.form = h('form', { className: 'search', role: 'search' },
      h('label', { htmlFor: 'record-q' }, 'Co hledáš?'),
      h('div', { className: 'combo' }, this.input, h('button', {}, 'Najít')))
    this.browse = h('div', { className: 'records' }, this.form, this.results)
    this.detail = h('div', { className: 'records', hidden: true })
    el.append(this.browse, this.detail)
    this.input.oninput = () => this.showResults()
    this.form.onsubmit = (e) => {
      e.preventDefault()
      const { lists, count } = matchLists(this.input.value, records)
      if (lists.length) this.open(lists[0].id, count)
      else this.showResults()
    }
    this.showResults()
    // Dots are sized for the zoom they were drawn at.
    app.globe.on('move', () => {
      if (app.tool === this && this.list && Math.abs(Math.log(app.globe.altitude / this.drawn)) > 0.3) this.draw(app.globe.altitude)
    })
  },
  enter() {
    if (!this.list) return
    this.map.need(this.list.states)
    this.syncNames(this.quiz)
    this.overview()
    if (this.wantFocus) {
      this.detail.querySelector('h3').focus({ preventScroll: true })
      this.app.reveal(this.detail)
    }
    this.wantFocus = false
  },
  exit() { this.syncNames(false); this.map.need(false); this.clear() },
  clear() { this.app.globe.setOverlay('tool'); this.app.labels.pin('tool') },
  /** A quiz hides the names on the map, which would give the answers away, and then puts the pupil's choice back. */
  syncNames(hide) {
    if (hide === (this.names !== undefined)) return
    const box = document.querySelector('#names')
    const checked = hide ? false : this.names
    this.names = hide ? box.checked : undefined
    box.checked = checked
    box.dispatchEvent(new Event('change'))
  },
  click(p) {
    if (!this.list) return
    const near = this.items().map((item, i) => [degreesBetween(p, item), i]).sort((a, b) => a[0] - b[0])[0]
    if (near && near[0] < Math.max(0.5, 8 * this.app.globe.altitude)) this.select(near[1])
  },

  showResults() {
    const text = this.input.value.trim()
    const button = (list, count) => h('button', { type: 'button', onclick: () => this.open(list.id, count) }, list.title)
    if (text) {
      const { lists, count } = matchLists(text, records)
      this.results.replaceChildren(lists.length
        ? h('div', { className: 'chips' }, ...lists.map((l) => button(l, count)))
        : h('p', { className: 'error', role: 'status' }, 'Takový žebříček tu nemám. Zkus to jinak, třeba „nejvyšší hora“ nebo „nejdelší řeky“. Když pole smažeš, uvidíš všechny.'))
      return
    }
    const groups = [...new Set(records.map((l) => l.group))]
    this.results.replaceChildren(...groups.flatMap((g) => [
      h('h3', {}, g),
      h('div', { className: 'chips' }, ...records.filter((l) => l.group === g).map((l) => button(l, null))),
    ]))
  },

  /** Also used by other tools: call before app.openTool('records'), or directly while this tab is open. */
  open(id, count = null) {
    const list = records.find((l) => l.id === id)
    if (!list) return
    const max = list.items.length
    this.syncNames(false)
    Object.assign(this, { list, selected: 0, quiz: false, revealed: new Set() })
    this.asked = list.ranked === false ? max : Math.min(max, count ?? 5)
    this.count = this.asked
    this.browse.hidden = true
    this.detail.hidden = false
    this.map.fresh()
    this.render()
    this.wantFocus = this.app.tool !== this
    if (this.wantFocus) return
    this.map.need(list.states)
    this.overview()
    this.detail.querySelector('h3').focus({ preventScroll: true })
    this.app.reveal(this.detail)
  },
  back() {
    const { title } = this.list
    this.list = null
    this.exit()
    this.detail.hidden = true
    this.browse.hidden = false
    const button = [...this.results.querySelectorAll('button')].find((b) => b.textContent === title)
    ;(button ?? this.input).focus()
  },
  items() { return this.list.items.slice(0, this.count) },
  mark(i) { return this.list.ranked === false ? (LETTERS[i] ?? String(i + 1)) : String(i + 1) },
  known(i) { return !this.quiz || this.revealed.has(i) },

  select(i, altitude) {
    this.selected = i
    this.render()
    this.draw(altitude ?? this.app.globe.altitude)
    if (altitude) this.fly(altitude)
    else this.detail.querySelector('.selected')?.scrollIntoView({ block: 'nearest' })
  },
  fly(altitude, { lat, lon } = this.items()[this.selected]) {
    this.app.globe.flyTo(Math.max(-80, Math.min(80, lat)), lon, altitude)
  },
  /** The middle of the shown places and the zoom that fits them all; null when they are spread too far. */
  fit() {
    const items = this.items()
    const sum = items.map((p) => toXYZ(p.lat, p.lon)).reduce((a, b) => a.map((v, i) => v + b[i]))
    const centre = fromXYZ(sum)
    const spread = Math.max(...items.map((p) => degreesBetween(centre, p)))
    if (!(spread < 60)) return null
    const distance = Math.cos(spread * RAD) + Math.sin(spread * RAD) / Math.tan(11 * RAD)
    const altitude = items.length === 1 ? 0.35 : (distance - 1) / (this.app.globe.home - 1)
    return { centre, altitude: Math.max(0.07, Math.min(1, altitude)) }
  },
  itemAltitude() { return Math.min(0.35, this.fit()?.altitude ?? 1) },
  overview() {
    const fit = this.fit()
    const altitude = fit?.altitude ?? 1
    this.draw(altitude)
    this.fly(altitude, fit?.centre)
  },
  draw(altitude) {
    const { globe, labels } = this.app
    const items = this.items()
    this.drawn = altitude
    const size = 0.0004 + 0.011 * altitude
    globe.setOverlay('tool', items.flatMap((p, i) => dot(p.lat, p.lon, i === this.selected ? '#ffb800' : '#d5172b', size)))
    // The selected marker goes first so that it stays exactly on its place.
    const order = [...items.keys()].sort((a, b) => (b === this.selected) - (a === this.selected))
    const chosen = items[this.selected]
    labels.pin('tool', [
      ...order.map((i) => ({ name: this.mark(i), lat: items[i].lat, lon: items[i].lon, kind: 'rank', on: i === this.selected, onClick: () => this.select(i) })),
      ...(this.known(this.selected) ? [{ name: chosen.name, lat: chosen.lat, lon: chosen.lon, anchor: 'side' }] : []),
    ])
  },

  render() {
    const { list } = this
    const max = list.items.length
    const focused = this.detail.contains(document.activeElement) ? document.activeElement.dataset?.key : null
    const chip = (key, text, pressed, onclick) => h('button', { type: 'button', textContent: text, onclick, 'data-key': key, 'aria-pressed': pressed })

    const sizes = list.ranked === false ? [] : [...new Set([1, Math.min(5, max), this.asked, max])].sort((a, b) => a - b)
    const counts = sizes.length > 1 && h('div', { className: 'chips', role: 'group', 'aria-label': 'Kolik jich ukázat' },
      ...sizes.map((n) => chip(`n${n}`, sizeLabel(n, list), n === this.count, () => {
        this.count = n
        if (this.selected >= n) this.selected = 0
        this.render()
        this.overview()
      })))

    const rows = this.items().map((item, i) => {
      const known = this.known(i)
      const value = amount(item, list.unit)
      const pick = h('button', { type: 'button', className: 'item', onclick: () => this.select(i, this.itemAltitude()), 'data-key': `i${i}`, 'aria-current': i === this.selected },
        h('b', {}, this.mark(i)),
        h('span', { className: 'name' }, known ? item.name : 'Co je to?'),
        known && value && h('span', { className: 'value' }, value),
        item.where && (known || !fold(item.where).includes(fold(item.name))) && h('span', { className: 'where' }, item.where),
        known && item.note && (item.value == null || i === this.selected) && h('span', { className: 'note' }, item.note))
      const reveal = !known && h('button', { type: 'button', className: 'reveal', 'data-key': `r${i}`, textContent: 'Ukaž odpověď', onclick: () => {
        this.revealed.add(i)
        this.select(i, this.itemAltitude())
        this.detail.querySelector(`[data-key="i${i}"]`).focus()
      } })
      return h('li', { className: i === this.selected ? 'selected' : '' }, pick, reveal)
    })

    this.detail.replaceChildren(...[
      h('button', { type: 'button', className: 'back hint', textContent: '← Všechny žebříčky', onclick: () => this.back(), 'data-key': 'back' }),
      h('h3', { tabIndex: -1 }, list.title),
      list.why && h('p', { className: 'hint' }, list.why),
      counts,
      h('div', { className: 'chips' }, chip('quiz', 'Zkoušení', this.quiz, () => {
        this.quiz = !this.quiz
        this.revealed.clear()
        this.syncNames(this.quiz)
        this.render()
        this.draw(this.app.globe.altitude)
      })),
      this.quiz && h('p', { className: 'hint' }, 'Tipni si, co je na glóbusu pod číslem, a pak si to zkontroluj. Názvy na mapě jsou teď schované.'),
      h('ol', { className: 'ranking' }, ...rows),
      !this.quiz && list.note && h('p', { className: 'hint' }, list.note),
      list.source && h('p', { className: 'source' }, 'Zdroj: ', h('a', { href: list.source, target: '_blank', rel: 'noopener', textContent: new URL(list.source).hostname })),
    ].filter(Boolean))
    if (focused) this.detail.querySelector(`[data-key="${focused}"]`)?.focus({ preventScroll: true })
  },
}
