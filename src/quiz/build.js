import { h } from '../dom.js'
import { areaFill, dot, line } from '../globe.js'
import { areaOf, areaView, loadAreas } from '../areas.js'
import { fitView, riverPaths } from '../data.js'
import place from '../tools/place.js'
import { EARTH_RADIUS, destination, formatPoint, km, parseCoords } from '../geo.js'
import { Combo, hint, placeIndex, searchPlaces } from '../combo.js'
import { maps } from '../maps.js'
import records, { matchLists } from '../records/index.js'
import { LIMITS, blank, newId, shuffled, validateSet } from './model.js'
import { asks, distance, fromPlace, fromPoint, fromRecord, timeDifference } from './make.js'
import './build.css'

/** The four ways to add a question. Two of them are the same type of the model. */
const KINDS = [
  { id: 'globe', type: 'globe', name: 'Najdi na glóbu', about: 'Ukázat na glóbu místo podle názvu.' },
  { id: 'coords', type: 'globe', name: 'Najdi souřadnice', about: 'Ukázat bod podle zeměpisné šířky a délky.' },
  { id: 'choice', type: 'choice', name: 'Vyber z možností', about: 'Otázka a 2 až 6 odpovědí. Jdou vyplnit z rekordů.' },
  { id: 'number', type: 'number', name: 'Tipni číslo', about: 'Vzdálenost, čas, výška a jiná čísla.' },
]
const STEPS = [['přísně', 0.5], ['běžně', 1], ['mírně', 2]]
const ASKS = [['top', 'Co je první'], ['position', 'Co je na n-tém místě'], ['odd', 'Co tam nepatří']]
/** Which lists can fill a question of each type: asking for the value gives a number to guess. */
const CHOICE_LISTS = records.filter((l) => asks(l).some((a) => a !== 'value'))
const NUMBER_LISTS = records.filter((l) => asks(l).includes('value'))
const SECONDS = [10, 20, 30, 45, 60, 90, 120, 180, 300]
const SPOT = '#d6006e'

export const kindName = (q) => (q.type === 'globe' ? (q.ui === 'coords' ? 'Najdi souřadnice' : 'Najdi na glóbu') : KINDS.find((k) => k.type === q.type)?.name ?? 'Neznámý typ')

const round = (n) => (n >= 100 ? Math.round(n / 10) * 10 : n >= 10 ? Math.round(n) : Math.round(n * 10) / 10)
const decimal = (text) => {
  const t = text.trim().replace(/\s/g, '').replace(',', '.').replace('−', '-')
  return t && Number.isFinite(Number(t)) ? Number(t) : null
}
/** Stores the options in a mixed order. A player's screen gets their stored index, so that must tell nothing. */
function mix(q) {
  delete q.unmixed
  const order = shuffled([...q.options.keys()], newId())
  q.correct = order.indexOf(q.correct)
  q.options = order.map((i) => q.options[i])
}

/**
 * The teacher's editor of one draft `{ id, set, updated }`. It changes `draft.set` in place and calls `save()` after
 * every change. `onBack` leaves, `onTry(question)` plays one question, `onShare` and `onPlay` take the whole set.
 * `state` is kept by the caller so that trying a question comes back to the same place.
 */
export function mountBuilder(root, app, { draft, state, save, onBack, onTry, onShare, onPlay }) {
  const set = draft.set
  state.used ??= new Set()
  const index = placeIndex(app.data)
  let uid = 0
  let pick = null // what the next tap on the globe fills in
  let dragging = null
  let tapTarget = null // what a plain tap does in the open globe question

  const current = () => (state.open == null ? null : set.questions[state.open])

  let areas
  let rivers
  /** The area or the river's line of a named target, which points are then measured from; null for a point. */
  function shapeOf(t) {
    if (!t?.name || !t.kind) return null
    if (t.kind === 'river') return rivers?.[t.name] ? { river: rivers[t.name] } : null
    const area = areaOf(t, { ...app.data, areas })
    return area ? { area } : null
  }

  /** Loads the shape of the target, then draws the question again and turns the globe to it. */
  async function look(q) {
    const t = q?.type === 'globe' && q.target
    if (!t || !Number.isFinite(t.lat)) return
    const missing = t.name && (t.kind === 'river' ? !rivers : !areas && t.kind !== 'country')
    if (missing) {
      if (t.kind === 'river') rivers = await riverPaths().catch((e) => console.error(e))
      else areas = await loadAreas().catch((e) => console.error(e))
      if (current() !== q || q.target !== t || !root.isConnected) return
      render()
    }
    const shape = shapeOf(t)
    const view = shape?.area ? areaView(shape.area, place.frame.call({ app })) : shape ? fitView(shape.river.flat(), place.frame.call({ app })) : null
    if (view) app.globe.flyTo(view.lat, view.lon, view.altitude)
    else app.globe.flyTo(Math.max(-80, Math.min(80, t.lat)), t.lon, Math.min(0.8, Math.max(0.12, (q.zero || 1000) / 5000)))
  }

  function changed() {
    const key = document.activeElement?.dataset.key
    if (key) use(key, document.activeElement.value)
    save()
    errors()
  }

  /** A field of a fresh question, or of the set, complains only once it was used. */
  function use(key, value) {
    // Options are filled one by one, so a missing one is pointed out only when a text is erased.
    if (/^o\d+$/.test(key) && value) return
    const field = /^[or]\d+$/.test(key) ? 'options' : key
    state.used.add(`${current()?.id ?? ''}:${field}`)
  }

  /** A place in the form for the error of one field; `errors()` fills it. */
  const slot = (...fields) => h('p', { className: 'error', role: 'status', 'data-field': fields.join(' '), hidden: true })

  function errors() {
    const all = validateSet(set).errors
    const open = state.open
    let mine = all.filter((e) => (open == null ? e.index == null : e.index === open))
    // Nothing is red before the field was used, or before an attempt to play, share or leave.
    const quiet = open == null ? !draft.tried : current()?.fresh
    if (quiet) mine = mine.filter((e) => state.used.has(`${current()?.id ?? ''}:${String(e.field).split(/[.[]/)[0]}`))
    // The limits of a number come with the number, so they are not asked for before it.
    if (current()?.type === 'number' && current().value == null) mine = mine.filter((e) => e.field !== 'full' && e.field !== 'zero')
    const left = new Set(mine)
    for (const el of root.querySelectorAll('[data-field]')) {
      const fields = el.dataset.field.split(' ')
      const found = mine.filter((e) => left.has(e) && fields.includes(String(e.field).split(/[.[]/)[0]))
      found.forEach((e) => left.delete(e))
      el.textContent = found.map((e) => e.text).join(' ')
      el.hidden = !found.length
    }
    const rest = root.querySelector('.rest-errors')
    if (rest) {
      rest.textContent = [...left].map((e) => e.text).join(' ')
      rest.hidden = !left.size
    }
    if (open == null) {
      for (const el of root.querySelectorAll('[data-q]')) el.hidden = !all.some((e) => e.index === +el.dataset.q)
      const note = root.querySelector('.ready')
      if (note) note.hidden = !all.length
    }
  }

  function render() {
    const focus = root.contains(document.activeElement) ? document.activeElement.dataset.key : null
    root.replaceChildren(current() ? editor(current()) : overview())
    errors()
    draw()
    if (focus) root.querySelector(`[data-key="${focus}"]`)?.focus({ preventScroll: true })
  }

  /** Options written by hand are mixed once, when the teacher leaves the question. */
  function settle() {
    let any = false
    for (const q of set.questions) if (q.unmixed && q.options) { mix(q); any = true }
    if (any) save()
  }

  function go(i) {
    settle()
    if (current()?.fresh) { delete current().fresh; save() }
    Object.assign(state, { open: i, fill: undefined, picking: false, place: null, quick: null, pair: null, list: null, failed: false, unsure: false })
    pick = null
    render()
    const title = root.querySelector('h3')
    title?.focus({ preventScroll: true })
    title?.scrollIntoView({ block: 'nearest' })
    const q = current()
    if (q?.map) app.setMap(q.map)
    look(q)
  }

  // ---------- the whole set ----------

  function overview() {
    const title = h('input', { type: 'text', id: 'set-title', value: set.title ?? '', maxLength: LIMITS.title, placeholder: 'Řeky Evropy', 'data-key': 'title' })
    title.oninput = () => { set.title = title.value; changed() }
    const full = set.questions.length >= 40
    return h('div', { className: 'build' },
      h('button', { type: 'button', className: 'back hint', textContent: '← Moje sady', onclick: onBack, 'data-key': 'back' }),
      h('h3', { tabIndex: -1 }, 'Sada otázek'),
      h('div', { className: 'field' }, h('label', { htmlFor: 'set-title' }, 'Název sady'), title, slot('title')),
      set.questions.length ? list() : h('p', { className: 'hint' }, 'Zatím tu není žádná otázka. Přidat první:'),
      h('p', { className: 'error rest-errors', role: 'status', hidden: true }),
      slot('questions'),
      state.undo && undoBar(),
      h('section', { className: 'add' },
        h('h3', {}, 'Přidat otázku'),
        full ? h('p', { className: 'hint' }, 'Sada má 40 otázek, víc jich být nemůže.') : h('div', { className: 'kinds' }, ...KINDS.map((k) =>
          h('button', { type: 'button', onclick: () => add(k), 'data-key': `add-${k.id}` }, h('b', {}, k.name), h('span', {}, k.about))))),
      h('p', { className: 'hint ready', hidden: true }, 'Sada se ukládá, ale hrát a sdílet půjde až po opravě chyb.'),
      h('div', { className: 'actions' },
        h('button', { type: 'button', className: 'main', textContent: 'Hrát', onclick: () => attempt(onPlay), 'data-key': 'play' }),
        h('button', { type: 'button', textContent: 'Sdílet', onclick: () => attempt(onShare), 'data-key': 'share' })))
  }

  function attempt(go) {
    if (!validateSet(set).errors.length) return go()
    draft.tried = true
    save()
    errors()
    const shown = [...root.querySelectorAll('.error, .ready, [data-q]')].find((el) => !el.hidden)
    if (shown) app.reveal(shown)
  }

  function list() {
    const n = set.questions.length
    return h('ol', { className: 'questions' }, ...set.questions.map((q, i) => {
      const handle = h('span', { className: 'handle', title: 'Přetáhnout', 'aria-hidden': 'true', textContent: '⠿' })
      const move = (to, key) => h('button', {
        type: 'button', textContent: to < i ? '↑' : '↓', disabled: to < 0 || to >= n, 'data-key': `${key}-${q.id}`,
        'aria-label': `Posunout otázku ${i + 1} ${to < i ? 'nahoru' : 'dolů'}`, onclick: () => reorder(i, to),
      })
      const row = h('li', {},
        h('button', { type: 'button', className: 'open', onclick: () => go(i), 'data-key': `q-${q.id}` },
          h('small', {}, `${i + 1}. ${kindName(q)}`),
          h('span', {}, q.text?.trim() || 'Bez zadání'),
          h('em', { 'data-q': i, hidden: true }, 'Je potřeba opravit')),
        h('div', { className: 'tools' }, handle, move(i - 1, 'up'), move(i + 1, 'down'),
          h('button', { type: 'button', textContent: 'Smazat', 'aria-label': `Smazat otázku ${i + 1}`, onclick: () => remove(i) })))
      drag(handle, row, i)
      return row
    }))
  }

  /** Dragging by the handle, with mouse or finger. The buttons do the same for the keyboard. */
  function drag(handle, row, from) {
    handle.onpointerdown = (e) => {
      e.preventDefault()
      const rows = [...row.parentNode.children]
      handle.setPointerCapture(e.pointerId)
      dragging = { from, to: from }
      row.classList.add('dragged')
      handle.onpointermove = (m) => {
        row.style.translate = `0 ${m.clientY - e.clientY}px`
        const over = rows.filter((r) => r !== row).filter((r) => { const b = r.getBoundingClientRect(); return b.top + b.height / 2 < m.clientY }).length
        dragging.to = over
        rows.forEach((r, i) => {
          r.classList.toggle('drop-before', r !== row && i === (over < from ? over : -1))
          r.classList.toggle('drop-after', r !== row && i === (over > from ? over : -1))
        })
      }
      const end = (u) => {
        handle.onpointermove = handle.onpointerup = handle.onpointercancel = null
        const { to } = dragging
        dragging = null
        if (u.type === 'pointerup') reorder(from, to)
        else render()
      }
      handle.onpointerup = handle.onpointercancel = end
    }
  }

  function reorder(from, to) {
    if (to >= 0 && to < set.questions.length && to !== from) {
      set.questions.splice(to, 0, ...set.questions.splice(from, 1))
      state.undo = null
      save()
    }
    render()
  }

  function remove(i) {
    const [q] = set.questions.splice(i, 1)
    state.undo = { q, i }
    state.open = null
    save()
    render()
    root.querySelector('.undo button')?.focus({ preventScroll: true })
    app.reveal(root.querySelector('.undo'))
  }

  function undoBar() {
    return h('p', { className: 'undo', role: 'status' }, 'Otázka je smazaná.', h('button', {
      type: 'button', textContent: 'Vrátit zpět', onclick: () => {
        const { q, i } = state.undo
        set.questions.splice(Math.min(i, set.questions.length), 0, q)
        state.undo = null
        save()
        render()
      },
    }))
  }

  function add(kind) {
    const q = { ...blank(kind.type), fresh: true, ...(kind.id === 'coords' && { ui: 'coords' }) }
    while (set.questions.some((x) => x.id === q.id)) q.id = newId()
    // A blank question of the model is filled with zeros; here nothing is chosen until the teacher chooses it.
    if (kind.type === 'globe') delete q.target
    if (kind.type === 'number') { delete q.value; delete q.full; delete q.zero }
    set.questions.push(q)
    state.undo = null
    save()
    go(set.questions.length - 1)
  }

  // ---------- one question ----------

  function editor(q) {
    const i = state.open
    const text = h('textarea', { id: 'q-text', rows: 3, value: q.text ?? '', maxLength: 200, 'data-key': 'text' })
    text.oninput = () => { q.text = text.value; changed() }
    const explain = h('textarea', { id: 'q-explain', rows: 2, value: q.explain ?? '', maxLength: 300, 'data-key': 'explain' })
    explain.oninput = () => { q.explain = explain.value; changed() }

    const map = h('select', { id: 'q-map', 'data-key': 'map' },
      h('option', { value: '' }, 'Ta, která je zrovna vidět'),
      ...maps.map((m) => h('option', { value: m.id }, m.name)))
    map.value = q.map ?? ''
    map.onchange = () => { q.map = map.value || null; if (q.map) app.setMap(q.map); changed() }

    const warning = h('p', { className: 'warning', hidden: !q.names },
      q.type === 'globe' ? 'Názvy na glóbu mohou prozradit, kde to je.' : 'Názvy na glóbu mohou prozradit správnou odpověď.')
    const names = h('input', { type: 'checkbox', checked: !!q.names, 'data-key': 'names' })
    names.onchange = () => { q.names = names.checked; warning.hidden = !names.checked; changed() }

    const time = h('select', { id: 'q-seconds', 'data-key': 'seconds' },
      h('option', { value: '' }, 'Bez limitu'),
      ...[...new Set([...SECONDS, ...(q.seconds ? [q.seconds] : [])])].sort((a, b) => a - b).map((s) => h('option', { value: String(s) }, `${s} sekund`)))
    time.value = q.seconds ? String(q.seconds) : ''
    time.onchange = () => { q.seconds = time.value ? +time.value : null; changed() }

    const body = q.type === 'globe' ? globeFields(q) : q.type === 'choice' ? choiceFields(q) : q.type === 'number' ? numberFields(q) : []
    const textField = h('div', { className: 'field' }, h('label', { htmlFor: 'q-text' }, 'Zadání pro žáky'), text, slot('text'))

    return h('div', { className: 'build' },
      h('button', { type: 'button', className: 'back hint', textContent: '← Celá sada', onclick: () => go(null), 'data-key': 'back' }),
      h('h3', { tabIndex: -1 }, `Otázka ${i + 1}: ${kindName(q)}`),
      h('p', { className: 'error rest-errors', role: 'status', hidden: true }),
      // A target or a record fills in the text, so it comes after them; by hand it comes first.
      ...(q.type === 'globe' ? [...body, textField] : q.type === 'choice' ? [body[0], textField, ...body.slice(1)] : [...body.slice(0, 1), textField, ...body.slice(1)]),
      h('div', { className: 'field' }, h('label', { htmlFor: 'q-map' }, 'Mapa'), map, slot('map')),
      h('div', {}, h('label', { className: 'check' }, names, 'Nechat na glóbu názvy'), warning),
      h('div', { className: 'field' }, h('label', { htmlFor: 'q-explain' }, 'Vysvětlení po odpovědi (nepovinné)'), explain, slot('explain')),
      h('div', { className: 'field' }, h('label', { htmlFor: 'q-seconds' }, 'Čas na odpověď'), time, slot('seconds')),
      h('div', { className: 'actions' },
        h('button', { type: 'button', className: 'main', textContent: 'Vyzkoušet', onclick: () => tryOne(q), 'data-key': 'try' }),
        h('button', { type: 'button', textContent: 'Hotovo', onclick: () => go(null), 'data-key': 'done' }),
        h('button', { type: 'button', textContent: 'Smazat otázku', onclick: () => remove(i), 'data-key': 'remove' })))
  }

  function tryOne(q) {
    if (q.unmixed) mix(q)
    delete q.fresh
    save()
    render()
    const checked = validateSet({ v: 1, title: 'Zkouška otázky', questions: [q] })
    if (checked.errors.length) {
      errors()
      const shown = [...root.querySelectorAll('.error')].find((el) => !el.hidden)
      if (shown) app.reveal(shown)
      return
    }
    onTry(checked.set.questions[0])
  }

  /** Takes over what a generator made. A text, explanation or map the teacher chose stays. */
  function take(q, made) {
    const { id, type, text, map, names, explain, seconds, ...rest } = made
    Object.assign(q, rest)
    if (text != null && (!q.text?.trim() || q.text === q.auto)) q.text = q.auto = text
    if (!q.explain || q.explain === q.autoExplain) q.explain = q.autoExplain = explain ?? ''
    if (map && (!q.map || q.map === q.autoMap)) q.map = q.autoMap = map
    if (made.full != null) q.base = [made.full, made.zero]
  }

  // ---------- search for a place ----------

  /** Search field over all places of the app, the same one as in "Najdi místo". */
  function search(label, key, choose, value = '') {
    const n = ++uid
    const input = h('input', { type: 'text', id: `find-${n}`, value, placeholder: 'Nil, Praha, Alpy', 'data-key': key })
    const hits = h('ul', { id: `find-${n}-hits` })
    const none = h('p', { className: 'hint', hidden: true }, 'Takové místo tu není.')
    const use = (p) => { input.value = p.name; combo.close(); choose(p) }
    const combo = new Combo(input, hits, {
      find: (text) => {
        const found = searchPlaces(index, text)
        none.hidden = !!found.length || !text.trim()
        return found
      },
      choose: use,
    })
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return
      e.preventDefault()
      const p = combo.picked || searchPlaces(index, input.value)[0]
      if (p) use(p)
    })
    return h('div', { className: 'field' }, h('label', { htmlFor: input.id }, label), h('div', { className: 'combo' }, input, hits), none)
  }

  function tapButton(key, label, apply) {
    return h('button', {
      type: 'button', className: 'tap', textContent: pick?.key === key ? 'Teď klepnout na glóbus (zrušit)' : label, 'aria-pressed': pick?.key === key, 'data-key': key,
      onclick: () => { pick = pick?.key === key ? null : { key, apply }; render() },
    })
  }

  // ---------- globe ----------

  function globeFields(q) {
    const coords = q.ui === 'coords'
    const t = q.target && Number.isFinite(q.target.lat) ? q.target : null
    const setTarget = (made, target) => {
      take(q, made)
      if (target) q.target = target
      save()
      render()
      look(q)
    }
    /** A tapped point: in the coordinates task it writes the text, otherwise the teacher names it. */
    const point = ({ lat, lon }) => {
      const p = { lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100 }
      const made = fromPoint(p.lat, p.lon)
      if (!coords) {
        if (q.text === q.auto) q.text = q.auto = ''
        made.text = null
      }
      take(q, made)
      q.target = p
      save()
      render()
    }
    tapTarget = point

    const typed = () => {
      const input = h('input', { type: 'text', id: 'q-coords', placeholder: '50 s. š., 14 v. d.', 'data-key': 'coords' })
      const fail = h('p', { className: 'error', role: 'alert', hidden: true })
      const use = () => {
        const c = parseCoords(input.value)
        if (!c || c.error) {
          fail.textContent = c?.error ?? 'Napsat dvě čísla, třeba 50 s. š., 14 v. d.'
          fail.hidden = false
          return
        }
        const made = fromPoint(c.lat, c.lon)
        setTarget(made, { lat: c.lat, lon: c.lon })
      }
      input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); use() } }
      return h('div', { className: 'field' }, h('label', { htmlFor: 'q-coords' }, 'Souřadnice'),
        h('div', { className: 'combo' }, input, h('button', { type: 'button', textContent: 'Použít', onclick: use })), fail)
    }

    return [
      coords ? typed() : search('Které místo hledat', 'place', (p) => {
        setTarget(fromPlace(p))
      }),
      h('p', { className: 'hint' }, coords ? 'Nebo klepnout na glóbus.' : 'Nebo klepnout na glóbus a do zadání napsat, co má žák najít.'),
      h('p', { className: 'chosen', role: 'status' }, t ? `Cíl: ${t.name ?? formatPoint(t)}` : 'Cíl zatím není vybraný.'),
      slot('target'),
      tolerance(q, (v) => km(v), shapeOf(t)?.area ? 'Klepnutí dovnitř vyznačeného území má vždy plný počet bodů.' : '',
        shapeOf(t)?.area ? ' od okraje' : shapeOf(t)?.river ? ' od řeky' : ''),
    ]
  }

  function tolerance(q, show, note = '', from = '') {
    const base = q.base ?? (q.full != null ? (q.base = [q.full, q.zero]) : null)
    const lines = h('p', { className: 'hint' })
    const say = () => {
      lines.textContent = Number.isFinite(q.full) && Number.isFinite(q.zero)
        ? `${from ? `Všechny body do ${show(q.full)}${from}, žádný od ${show(q.zero)}${from}.` : `Všechny body do odchylky ${show(q.full)}, žádný od ${show(q.zero)}.`} Mezi tím body postupně ubývají.` : ''
    }
    const is = (f) => base && Math.abs(q.full - round(base[0] * f)) < 1e-9 && Math.abs(q.zero - round(base[1] * f)) < 1e-9
    const buttons = STEPS.map(([name, f]) => h('button', {
      type: 'button', textContent: name, disabled: !base, 'aria-pressed': is(f), 'data-key': `step-${name}`,
      onclick: () => { q.full = round(base[0] * f); q.zero = round(base[1] * f); save(); render() },
    }))
    const number = (key, label) => {
      const input = h('input', { type: 'text', inputMode: 'decimal', id: `q-${key}`, value: q[key] == null ? '' : String(q[key]).replace('.', ','), 'data-key': key })
      input.oninput = () => {
        q[key] = decimal(input.value)
        q.base = q.full != null && q.zero != null ? [q.full, q.zero] : q.base
        say()
        changed()
      }
      return h('div', { className: 'field' }, h('label', { htmlFor: input.id }, label), input)
    }
    const details = h('details', { open: !!state.details },
      h('summary', {}, 'Podrobnosti'),
      number('full', 'Všechny body do odchylky'),
      number('zero', 'Žádný bod od odchylky'))
    details.ontoggle = () => { state.details = details.open }
    say()
    return h('div', { className: 'field', role: 'group', 'aria-label': 'Jak přísně hodnotit' },
      h('b', {}, 'Jak přísně hodnotit'), h('div', { className: 'chips' }, ...buttons), lines,
      note && h('p', { className: 'hint' }, note), slot('full', 'zero'), details)
  }

  // ---------- record lists ----------

  /** The long list of record lists; once one is chosen, only its name until "Změnit". */
  function listPicker(lists, chosen, onPick) {
    const picked = lists.find((l) => l.id === chosen)
    if (picked && !state.picking)
      return h('div', { className: 'picked' }, h('b', {}, picked.title),
        h('button', { type: 'button', textContent: 'Změnit', 'data-key': 'change-list', onclick: () => { state.picking = true; render() } }))
    const input = h('input', { type: 'text', placeholder: 'nejdelší řeky', 'aria-label': 'Hledat žebříček', 'data-key': 'list-search' })
    const results = h('div', { className: 'picker' })
    const show = () => {
      const text = input.value.trim()
      const found = text ? matchLists(text, lists).lists : lists
      let group = ''
      results.replaceChildren(...(found.length ? found.flatMap((l) => {
        const head = !text && l.group !== group && h('b', {}, (group = l.group))
        return [head, h('button', { type: 'button', textContent: l.title, 'aria-pressed': l.id === chosen, onclick: () => { state.picking = false; onPick(l) }, 'data-key': `list-${l.id}` })].filter(Boolean)
      }) : [h('p', { className: 'hint' }, 'Takový žebříček tu není.')]))
    }
    input.oninput = show
    show()
    return h('div', { className: 'field' }, input, results)
  }

  // ---------- choice ----------

  function choiceFields(q) {
    const options = (q.options ??= [{ text: '' }, { text: '' }])
    const filled = options.some((o) => o.text?.trim())
    const list = records.find((x) => x.id === q.rec?.list)
    /** `other`: keep the question and draw other answers; otherwise the next question of this kind. */
    const generate = (other) => {
      const l = records.find((x) => x.id === q.rec.list)
      const all = fromRecord(l, { ask: q.rec.ask, options: 4, seed: q.rec.seed, count: 50 })
      const at = all.findIndex((m) => m.text === q.auto)
      const made = other ? all[at] ?? all[0] : all[(at + 1) % all.length]
      state.failed = !made
      if (made) {
        take(q, made)
        mix(q)
      }
      save()
      render()
    }
    const rec = q.rec
    const possible = list ? asks(list) : []
    const many = list && rec.ask && fromRecord(list, { ask: rec.ask, count: 50 }).length > 1
    const fill = h('details', { className: 'fill', open: state.fill ?? !filled },
      h('summary', {}, 'Vyplnit z rekordů'),
      listPicker(CHOICE_LISTS, rec?.list, (l) => {
        const can = asks(l).filter((a) => a !== 'value')
        q.rec = { list: l.id, ask: can.includes(rec?.ask) ? rec.ask : can[0], seed: 1 }
        state.fill = true
        generate()
        const box = root.querySelector('.fill')
        if (box) app.reveal(box)
      }),
      h('div', { className: 'chips', role: 'group', 'aria-label': 'Na co se ptát' }, ...ASKS.map(([ask, name]) => h('button', {
        type: 'button', textContent: name, 'aria-pressed': rec?.ask === ask, disabled: !possible.includes(ask), 'data-key': `ask-${ask}`,
        onclick: () => { q.rec = { ...rec, ask, seed: 1 }; generate() },
      }))),
      !list && h('p', { className: 'hint' }, 'Vybrat žebříček. Otázka a odpovědi se vyplní samy a jdou přepsat.'),
      state.failed && h('p', { className: 'error', role: 'status' }, 'Z tohoto žebříčku takovou otázku sestavit nejde.'),
      list && h('div', { className: 'chips' },
        h('button', { type: 'button', textContent: 'Jiné možnosti', onclick: () => { q.rec = { ...rec, seed: rec.seed + 1 }; generate(true) }, 'data-key': 'other' }),
        many && h('button', { type: 'button', textContent: 'Jiná otázka', onclick: () => generate(), 'data-key': 'next' })))
    fill.ontoggle = () => { state.fill = fill.open }

    const rows = options.map((o, i) => {
      const input = h('input', { type: 'text', value: o.text ?? '', maxLength: LIMITS.option, 'aria-label': `Možnost ${i + 1}`, placeholder: `Možnost ${i + 1}`, 'data-key': `o${i}` })
      input.oninput = () => { o.text = input.value; q.unmixed = true; changed() }
      const radio = h('input', { type: 'radio', name: 'correct', checked: q.correct === i, 'aria-label': `Možnost ${i + 1} je správná`, 'data-key': `r${i}` })
      radio.onchange = () => { q.correct = i; changed() }
      const placed = Number.isFinite(o.lat)
      const place = h('details', { className: 'place', open: state.place === i },
        h('summary', {}, placed ? `Na glóbu: ${formatPoint(o)}` : 'Ukázat na glóbu (nepovinné)'))
      const inside = () => [
        search('Místo této možnosti', `op${i}`, (p) => { o.lat = p.lat; o.lon = p.lon; o.text ||= p.name; q.unmixed = true; state.place = null; save(); render() }),
        tapButton(`tap${i}`, 'Vybrat klepnutím na glóbus', ({ lat, lon }) => { o.lat = Math.round(lat * 100) / 100; o.lon = Math.round(lon * 100) / 100; state.place = null; save(); render() }),
        placed && h('button', { type: 'button', className: 'plain', textContent: 'Bez místa', onclick: () => { delete o.lat; delete o.lon; save(); render() } }),
      ].filter(Boolean)
      if (place.open) place.append(...inside())
      place.querySelector('summary').onclick = (e) => { e.preventDefault(); state.place = state.place === i ? null : i; pick = null; render() }
      return h('li', {},
        h('div', { className: 'option' }, h('label', { className: 'right', title: 'Správná odpověď' }, radio), input,
          h('button', {
            type: 'button', textContent: '✕', 'aria-label': `Odebrat možnost ${i + 1}`, disabled: options.length <= 2, onclick: () => {
              options.splice(i, 1)
              if (q.correct === i) q.correct = 0
              else if (q.correct > i) q.correct--
              state.place = null
              pick = null
              save()
              render()
            },
          })),
        place)
    })

    return [
      fill,
      h('fieldset', {}, h('legend', {}, 'Odpovědi'),
        h('p', { className: 'hint' }, 'Správnou odpověď označit kolečkem vlevo. Po odchodu z otázky se možnosti zamíchají.'),
        h('ol', { className: 'options' }, ...rows),
        slot('options', 'correct'),
        options.length < 6 && h('button', { type: 'button', className: 'plain', textContent: 'Přidat možnost', onclick: () => { options.push({ text: '' }); q.unmixed = true; save(); render() }, 'data-key': 'add-option' })),
    ]
  }

  // ---------- number ----------

  function numberFields(q) {
    const value = h('input', { type: 'text', inputMode: 'decimal', id: 'q-value', value: q.value == null ? '' : String(q.value).replace('.', ','), 'data-key': 'value' })
    value.oninput = () => { q.value = decimal(value.value); changed() }
    // A value typed by hand gets limits from its size once the field is left.
    value.onchange = () => {
      if (q.value == null || q.base) return
      const size = Math.abs(q.value) || 10
      q.full = round(size * 0.05)
      q.zero = round(size * 0.3)
      save()
      render()
    }
    const unit = h('input', { type: 'text', id: 'q-unit', value: q.unit ?? '', maxLength: 20, placeholder: 'km, m, hodin', 'data-key': 'unit' })
    unit.oninput = () => { q.unit = unit.value; changed() }

    const show = (v) => `${v.toLocaleString('cs')}${q.unit ? ` ${q.unit}` : ''}`
    const apply = (made) => {
      take(q, made)
      state.quick = null
      save()
      render()
    }
    const two = (make) => {
      const pair = (state.pair ??= [])
      const choose = (i) => (p) => {
        pair[i] = p
        if (!pair[0] || !pair[1]) return
        const made = make(pair[0], pair[1], { data: app.data })
        state.unsure = !made
        if (made) { state.pair = null; apply(made) } else render()
      }
      return [search('První místo', 'pair0', choose(0), pair[0]?.name), search('Druhé místo', 'pair1', choose(1), pair[1]?.name),
        state.unsure && h('p', { className: 'error', role: 'status' }, 'U těchto míst nejde rozdíl času spolehlivě určit. Zkusit dvě města.')].filter(Boolean)
    }
    const fromList = () => {
      const l = NUMBER_LISTS.find((x) => x.id === state.list)
      return [
        listPicker(NUMBER_LISTS, state.list, (x) => { state.list = x.id; render(); app.reveal(root.querySelector('.picked')) }),
        l && h('div', { className: 'picker' }, ...fromRecord(l, { ask: 'value', count: 50 }).map((made) =>
          h('button', { type: 'button', textContent: made.text, onclick: () => apply(made) }))),
      ].filter(Boolean)
    }
    const quick = [['distance', 'Vzdálenost dvou míst'], ['time', 'Časový rozdíl dvou míst'], ['record', 'Hodnota z rekordu']]
    const fill = h('div', { className: 'field' },
      h('b', {}, 'Vyplnit rychle'),
      h('div', { className: 'chips' }, ...quick.map(([id, name]) => h('button', {
        type: 'button', textContent: name, 'aria-pressed': state.quick === id, 'data-key': `quick-${id}`,
        onclick: () => { state.quick = state.quick === id ? null : id; state.picking = false; state.pair = null; state.unsure = false; render() },
      }))),
      ...(state.quick === 'distance' ? two(distance) : state.quick === 'time' ? two(timeDifference) : state.quick === 'record' ? fromList() : []))

    return [
      fill,
      h('div', { className: 'pairs' },
        h('div', { className: 'field' }, h('label', { htmlFor: 'q-value' }, 'Správné číslo'), value),
        h('div', { className: 'field' }, h('label', { htmlFor: 'q-unit' }, 'Jednotka'), unit)),
      slot('value', 'unit'),
      tolerance(q, show),
    ]
  }

  // ---------- globe drawing and taps ----------

  function draw() {
    const { globe, labels } = app
    const q = current()
    const marks = []
    const shape = q?.type === 'globe' ? shapeOf(q.target) : null
    if (q?.type === 'globe' && Number.isFinite(q.target?.lat)) marks.push({ ...q.target, name: q.target.name ?? 'cíl', ring: shape ? 0 : q.full })
    if (q?.type === 'choice') q.options?.forEach((o, i) => { if (Number.isFinite(o.lat)) marks.push({ lat: o.lat, lon: o.lon, name: o.text || `Možnost ${i + 1}` }) })
    const size = 0.0006 + 0.012 * Math.min(1, globe.altitude)
    globe.setOverlay('tool', [
      ...(shape?.area ? areaFill(shape.area.polys, { color: SPOT }) : []),
      ...(shape?.river?.flatMap((l) => line(l.map(([x, y]) => [y, x]), SPOT, 4)) ?? []),
      ...marks.flatMap((m) => [
      ...dot(m.lat, m.lon, '#ffb800', size),
      ...(m.ring > 0 ? line(Array.from({ length: 73 }, (_, i) => destination(m.lat, m.lon, i * 5, ((m.ring / EARTH_RADIUS) * 180) / Math.PI)), SPOT, 2) : []),
    ])])
    labels.pin('tool', marks.map((m) => ({ name: m.name, lat: m.lat, lon: m.lon, anchor: 'side' })))
  }

  if (state.open == null) settle()
  render()
  look(current())

  return {
    click(p) {
      const q = current()
      if (pick) {
        const { apply } = pick
        pick = null
        apply(p)
      } else if (q?.type === 'globe') tapTarget?.(p)
    },
    draw,
    stop() {
      app.globe.setOverlay('tool')
      app.labels.pin('tool')
    },
  }
}
