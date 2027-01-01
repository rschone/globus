import { fold } from './geo.js'
import { KIND, places, stateOf } from './places.js'

/** What a suggestion says about itself: its kind, and its state where the name alone does not tell it apart. */
export const hint = (p) => `${p.capital ? 'hlavní město' : KIND[p.kind]}${p.where ? `, ${p.where}` : ''}`

/** Everything that can be searched by name. */
export function placeIndex(data) {
  const all = [...places.filter((p) => !p.dup), ...data.countries.map((c) => ({ name: c.name, lat: c.lat, lon: c.lon, kind: 'country', rank: 1 }))]
    .map((p) => ({ ...p, key: fold(p.name) }))
  const count = new Map()
  for (const p of all) count.set(p.key, (count.get(p.key) ?? 0) + 1)
  return all.map((p) => (count.get(p.key) > 1 && p.kind !== 'country' ? { ...p, where: p.capital ? stateOf(p, data) : data.country(p.lat, p.lon)?.name } : p))
}

export function searchPlaces(index, text) {
  const k = fold(text.trim())
  if (!k) return []
  const score = (p) => (p.key === k ? 0 : p.key.startsWith(k) ? 1 : p.key.split(/[\s(-]/).some((w) => w.startsWith(k)) ? 2 : p.key.includes(k) ? 3 : 9)
  return index.map((p) => [score(p), p]).filter(([s]) => s < 9).sort((a, b) => a[0] - b[0] || a[1].rank - b[1].rank || a[1].name.localeCompare(b[1].name, 'cs')).slice(0, 7).map(([, p]) => p)
}

/** Text input with suggestions. `find(text)` returns the items, `choose(item)` gets the clicked one. */
export class Combo {
  constructor(input, list, { find, choose, blur }) {
    Object.assign(this, { input, list, find, found: [], active: -1 })
    for (const [k, v] of Object.entries({ role: 'combobox', 'aria-expanded': false, 'aria-controls': list.id, 'aria-autocomplete': 'list', autocomplete: 'off', spellcheck: 'false' })) input.setAttribute(k, v)
    list.setAttribute('role', 'listbox')
    list.classList.add('hits')
    list.hidden = true
    input.addEventListener('input', () => this.suggest())
    input.addEventListener('keydown', (e) => this.key(e))
    input.addEventListener('blur', () => setTimeout(() => { this.close(); blur?.() }, 150))
    list.onpointerdown = (e) => {
      const i = e.target.closest('li')?.dataset.i
      if (i) { e.preventDefault(); choose(this.found[i]) }
    }
  }
  /** The suggestion highlighted with the arrow keys. */
  get picked() { return this.list.hidden ? undefined : this.found[this.active] }
  suggest() {
    this.active = -1
    this.found = this.find(this.input.value)
    this.list.innerHTML = this.found.map((p, i) => `<li role="option" id="${this.list.id}-${i}" data-i="${i}">${p.name}<small>${p.record ? 'žebříček' : hint(p)}</small></li>`).join('')
    this.list.hidden = !this.found.length
    this.input.setAttribute('aria-expanded', !this.list.hidden)
    this.input.removeAttribute('aria-activedescendant')
  }
  close() { this.list.hidden = true; this.input.setAttribute('aria-expanded', 'false') }
  key(e) {
    if (e.key === 'Escape') return this.close()
    if (this.list.hidden || !['ArrowDown', 'ArrowUp'].includes(e.key)) return
    e.preventDefault()
    const n = this.found.length
    this.active = (this.active + (e.key === 'ArrowDown' ? 1 : this.active < 0 ? 0 : -1) + n) % n
    ;[...this.list.children].forEach((li, i) => li.setAttribute('aria-selected', i === this.active))
    this.input.setAttribute('aria-activedescendant', `${this.list.id}-${this.active}`)
  }
}
