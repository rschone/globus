import { h } from '../dom.js'
import { areaFill, dot, line } from '../globe.js'
import { areaOf, areaView, loadAreas } from '../areas.js'
import { fitView, riverPaths } from '../data.js'
import place from '../tools/place.js'
import { EARTH_RADIUS, destination, fold, formatPoint, km, parseCoords } from '../geo.js'
import { Combo, hint, placeIndex, searchPlaces } from '../combo.js'
import { maps } from '../maps.js'
import records, { matchLists } from '../records/index.js'
import { LIMITS, SEVERAL_HINT, blank, newId, shuffled, validateSet } from './model.js'
import { dropOption, reorderOptions } from './options.js'
import { asks, cluesFor, distance, fromPlace, fromPoint, fromRecord, orderFromRecord, orderPlaces, timeDifference } from './make.js'
import './build.css'

/** The ways to add a question. Two of them are the same type of the model. */
const KINDS = [
  { id: 'globe', type: 'globe', name: 'Najdi na glóbu', about: 'Místo podle názvu' },
  { id: 'coords', type: 'globe', name: 'Najdi souřadnice', about: 'Bod podle šířky a délky' },
  { id: 'choice', type: 'choice', name: 'Vyber z možností', about: '2 až 6 odpovědí' },
  { id: 'several', type: 'several', name: 'Vyber všechny správné', about: 'Víc správných odpovědí' },
  { id: 'number', type: 'number', name: 'Tipni číslo', about: 'Vzdálenost, čas, výška' },
  { id: 'order', type: 'order', name: 'Seřaď', about: '3 až 6 věcí do řady' },
  { id: 'clues', type: 'clues', name: 'Hádej podle nápověd', about: 'Od těžké po lehkou' },
]
const CLUE_TEXT = { globe: 'Kdo jsem? Najdi mě na glóbu.', choice: 'Kdo jsem?' }
const STEPS = [['přísně', 0.5], ['běžně', 1], ['mírně', 2]]
const ASKS = [['top', 'Co je první'], ['position', 'Co je na n-tém místě'], ['odd', 'Co tam nepatří']]
/** Which lists can fill a question of each type: asking for the value gives a number to guess. */
const CHOICE_LISTS = records.filter((l) => asks(l).some((a) => a !== 'value'))
const NUMBER_LISTS = records.filter((l) => asks(l).includes('value'))
const ORDER_LISTS = records.filter((l) => orderFromRecord(l, { seed: 1 }))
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
  reorderOptions(q, shuffled([...q.options.keys()], newId()))
}

/** The items of an ordering question as the teacher sees them: first to last. */
const inOrder = (q) => q.correct.map((i) => q.items[i])

/** Stores items given first to last in a mixed order, for the same reason. */
function mixOrder(q, ordered) {
  q.correct = shuffled([...ordered.keys()], newId())
  q.items = []
  ordered.forEach((item, k) => { q.items[q.correct[k]] = item })
}

/** Is the answer asked for by a point on the globe, or by picking an option? */
const onGlobe = (q) => q?.type === 'globe' || (q?.type === 'clues' && q.by === 'globe')
const byOptions = (q) => q?.type === 'choice' || q?.type === 'several' || (q?.type === 'clues' && q.by === 'choice')

// Words of a name that say only what kind of thing it is, so a clue may use them.
const GENERIC = new Set('hora hory reka more jezero ostrov ostrovy poloostrov pohori poust zaliv mys nizina vysocina planina plosina panev prulivy pruliv prikop ocean vodopad mesto stat severni jizni zapadni vychodni velka velky velke nova novy nove'.split(' '))
/** Whether a clue says the name of the answer, also in another Czech ending. */
function tells(clue, name) {
  const words = fold(clue).split(/[^a-z0-9]+/)
  return fold(name ?? '').split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !GENERIC.has(w)).some((w) => {
    const stem = w.length > 5 ? w.slice(0, -2) : w.length > 3 ? w.slice(0, -1) : w
    return words.some((x) => x.startsWith(stem) && x.length <= w.length + 3)
  })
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
    const t = onGlobe(q) && q.target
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
    // Options, items and clues are filled one by one, so a missing one is pointed out only when a text is erased.
    if (/^[oic]\d+$/.test(key) && value) return
    const field = /^k\d+$/.test(key) ? 'correct' : /^[or]\d+$/.test(key) ? 'options' : /^[in]\d+$/.test(key) ? 'items' : /^c\d+$/.test(key) ? 'clues' : key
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
    Object.assign(state, { open: i, fill: undefined, picking: false, place: null, quick: null, pair: null, list: null, failed: false, unsure: false, by: null, places: [], none: false })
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
    if (kind.type === 'several') q.correct = []
    if (kind.type === 'order') mixOrder(q, [{ text: '' }, { text: '' }, { text: '' }])
    if (kind.type === 'clues') { delete q.target; q.text = q.auto = CLUE_TEXT.globe }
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
      onGlobe(q) ? 'Názvy na glóbu mohou prozradit, kde to je.' : 'Názvy na glóbu mohou prozradit správnou odpověď.')
    const names = h('input', { type: 'checkbox', checked: !!q.names, 'data-key': 'names' })
    names.onchange = () => { q.names = names.checked; warning.hidden = !names.checked; changed() }

    const time = h('select', { id: 'q-seconds', 'data-key': 'seconds' },
      h('option', { value: '' }, 'Bez limitu'),
      ...[...new Set([...SECONDS, ...(q.seconds ? [q.seconds] : [])])].sort((a, b) => a - b).map((s) => h('option', { value: String(s) }, `${s} sekund`)))
    time.value = q.seconds ? String(q.seconds) : ''
    time.onchange = () => { q.seconds = time.value ? +time.value : null; changed() }

    const textField = h('div', { className: 'field' }, h('label', { htmlFor: 'q-text' }, 'Zadání pro žáky'), text, slot('text'))
    // Whatever fills in the text comes before it; what is written by hand comes after it.
    const parts = q.type === 'globe' ? [...globeFields(q), textField]
      : q.type === 'choice' ? [fillChoice(q), textField, answerFields(q)]
        : q.type === 'several' ? [textField, answerFields(q)]
        : q.type === 'number' ? (([fill, ...rest]) => [fill, textField, ...rest])(numberFields(q))
          : q.type === 'order' ? (([fill, ...rest]) => [fill, textField, ...rest])(orderFields(q, text))
            : [...clueFields(q), textField]

    return h('div', { className: 'build' },
      h('button', { type: 'button', className: 'back hint', textContent: '← Celá sada', onclick: () => go(null), 'data-key': 'back' }),
      h('h3', { tabIndex: -1 }, `Otázka ${i + 1}: ${kindName(q)}`),
      h('p', { className: 'error rest-errors', role: 'status', hidden: true }),
      ...parts,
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

  function fillChoice(q) {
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

    return fill
  }

  /** "Show it on the globe" of one option or item: folded until asked for. */
  function placeOf(q, o, i) {
    const placed = Number.isFinite(o.lat)
    const place = h('details', { className: 'place', open: state.place === i },
      h('summary', {}, placed ? `Na glóbu: ${formatPoint(o)}` : 'Ukázat na glóbu (nepovinné)'))
    const done = () => { state.place = null; save(); render() }
    if (place.open) place.append(...[
      search('Místo na glóbu', `op${i}`, (p) => { o.lat = p.lat; o.lon = p.lon; o.text ||= p.name; if (q.options) q.unmixed = true; done() }),
      tapButton(`tap${i}`, 'Vybrat klepnutím na glóbus', ({ lat, lon }) => { o.lat = Math.round(lat * 100) / 100; o.lon = Math.round(lon * 100) / 100; done() }),
      placed && h('button', { type: 'button', className: 'plain', textContent: 'Bez místa', onclick: () => { delete o.lat; delete o.lon; done() } }),
    ].filter(Boolean))
    place.querySelector('summary').onclick = (e) => { e.preventDefault(); state.place = state.place === i ? null : i; pick = null; render() }
    return place
  }

  /** The options with the right ones marked: one by a dot, or several by ticks for `several`. */
  function answerFields(q) {
    const many = q.type === 'several'
    const min = many ? LIMITS.minSeveral : LIMITS.minOptions
    const options = (q.options ??= Array.from({ length: min }, () => ({ text: '' })))
    q.correct ??= many ? [] : 0
    const rows = options.map((o, i) => {
      const input = h('input', { type: 'text', value: o.text ?? '', maxLength: LIMITS.option, 'aria-label': `Možnost ${i + 1}`, placeholder: `Možnost ${i + 1}`, 'data-key': `o${i}` })
      input.oninput = () => { o.text = input.value; q.unmixed = true; warnAll(q); changed() }
      const mark = h('input', {
        type: many ? 'checkbox' : 'radio', name: 'correct', checked: many ? q.correct.includes(i) : q.correct === i,
        'aria-label': `Možnost ${i + 1} je správná`, 'data-key': `${many ? 'k' : 'r'}${i}`,
      })
      mark.onchange = () => {
        if (!many) q.correct = i
        else {
          q.correct = [...q.correct.filter((x) => x !== i), ...(mark.checked ? [i] : [])].sort((a, b) => a - b)
          // Safari does not focus a tapped box, so `changed` would not see it.
          use(`k${i}`)
        }
        warnAll(q)
        changed()
      }
      return h('li', {},
        h('div', { className: 'option' }, h('label', { className: 'right', title: 'Správná odpověď' }, mark), input,
          h('button', {
            type: 'button', textContent: '✕', 'aria-label': `Odebrat možnost ${i + 1}`, disabled: options.length <= min, onclick: () => {
              dropOption(q, i)
              state.place = null
              pick = null
              save()
              render()
            },
          })),
        placeOf(q, o, i))
    })
    return h('fieldset', {}, h('legend', {}, 'Odpovědi'),
      h('p', { className: 'hint' }, many
        ? `Správné odpovědi zaškrtnout vlevo, aspoň jedna musí zůstat špatná. Žák uvidí pod zadáním: „${SEVERAL_HINT}“ Po odchodu z otázky se možnosti zamíchají.`
        : 'Správnou odpověď označit kolečkem vlevo. Po odchodu z otázky se možnosti zamíchají.'),
      h('ol', { className: 'options' }, ...rows),
      slot('options', 'correct'),
      options.length < 6 && h('button', { type: 'button', className: 'plain', textContent: 'Přidat možnost', onclick: () => { options.push({ text: '' }); q.unmixed = true; save(); render() }, 'data-key': 'add-option' }))
  }

  /** Up, down and remove of one row of a list that has at least `min` rows. */
  function rowButtons(what, i, n, min, move, drop) {
    const button = (text, label, disabled, onclick, key) => h('button', { type: 'button', textContent: text, 'aria-label': `${label} ${what} ${i + 1}`, disabled, onclick, 'data-key': key })
    return [
      button('↑', 'Posunout nahoru', i === 0, () => move(i - 1), `${what}-up${i}`),
      button('↓', 'Posunout dolů', i === n - 1, () => move(i + 1), `${what}-down${i}`),
      button('✕', 'Odebrat', n <= min, drop, `${what}-drop${i}`),
    ]
  }

  // ---------- order ----------

  function orderFields(q, text) {
    const n = q.correct.length
    const fill = (made) => {
      state.none = !made
      if (made) {
        take(q, made)
        state.places = []
        state.place = null
      }
      save()
      render()
    }
    const fromList = () => listPicker(ORDER_LISTS, q.rec?.list, (l) => {
      q.rec = { list: l.id, seed: 1 }
      fill(orderFromRecord(l, { seed: 1 }))
    })
    const again = () => {
      q.rec = { ...q.rec, seed: q.rec.seed + 1 }
      fill(orderFromRecord(records.find((l) => l.id === q.rec.list), { seed: q.rec.seed }))
    }
    const fromPlaces = () => {
      const places = (state.places ??= [])
      const make = (by) => h('button', { type: 'button', textContent: by === 'lat' ? 'Od severu k jihu' : 'Od západu k východu', disabled: places.length < 3, 'data-key': `by-${by}`, onclick: () => fill(orderPlaces(places, by, { seed: 1 })) })
      return h('div', { className: 'field' },
        places.length ? h('div', { className: 'chips' }, ...places.map((p, i) => h('button', {
          type: 'button', textContent: `${p.name} ✕`, 'aria-label': `Odebrat ${p.name}`, onclick: () => { places.splice(i, 1); state.none = false; render() },
        }))) : h('p', { className: 'hint' }, 'Vybrat 3 až 6 míst a pak směr.'),
        places.length < 6 && search('Přidat místo', 'order-place', (p) => {
          if (!places.some((x) => x.name === p.name && x.kind === p.kind)) places.push(p)
          state.none = false
          render()
          root.querySelector('[data-key="order-place"]')?.focus({ preventScroll: true })
        }),
        h('div', { className: 'chips' }, make('lat'), make('lon')))
    }
    const quick = [['record', 'Z rekordů'], ['places', 'Z míst na glóbu']]
    const head = h('div', { className: 'field' },
      h('b', {}, 'Vyplnit rychle'),
      h('div', { className: 'chips' }, ...quick.map(([id, name]) => h('button', {
        type: 'button', textContent: name, 'aria-pressed': state.quick === id, 'data-key': `quick-${id}`,
        onclick: () => { state.quick = state.quick === id ? null : id; state.picking = false; state.none = false; render() },
      }))),
      state.quick === 'record' && fromList(),
      state.quick === 'record' && q.rec && h('button', { type: 'button', className: 'plain', textContent: 'Jiné položky', onclick: again, 'data-key': 'other' }),
      state.quick === 'places' && fromPlaces(),
      state.none && h('p', { className: 'error', role: 'status' }, 'Z toho řadu sestavit nejde, hodnoty jsou moc blízko nebo nejisté. Zkusit jiný výběr.'))

    const end = (key, label, placeholder) => {
      const input = h('input', { type: 'text', id: `q-${key}`, value: q[key] ?? '', maxLength: LIMITS.end, placeholder, 'data-key': key })
      input.oninput = () => {
        q[key] = input.value
        const from = q.from?.trim()
        const to = q.to?.trim()
        if (from && to && (!q.text?.trim() || q.text === q.auto)) q.text = q.auto = text.value = `Seřaď od „${from}“ po „${to}“.`
        changed()
      }
      return h('div', { className: 'field' }, h('label', { htmlFor: input.id }, label), input, slot(key))
    }

    const change = (ordered) => {
      mixOrder(q, ordered)
      state.place = null
      pick = null
      save()
      render()
    }
    const rows = inOrder(q).map((item, k) => {
      const input = h('input', { type: 'text', value: item.text ?? '', maxLength: LIMITS.option, 'aria-label': `${k + 1}. položka`, placeholder: `${k + 1}. v pořadí`, 'data-key': `i${k}` })
      input.oninput = () => { item.text = input.value; changed() }
      const note = h('input', { type: 'text', value: item.note ?? '', maxLength: LIMITS.note, 'aria-label': `Údaj u ${k + 1}. položky`, placeholder: 'Údaj, třeba 6 671 km (nepovinné)', 'data-key': `n${k}` })
      note.oninput = () => { item.note = note.value; changed() }
      // Moving swaps places in `correct` only: where an item is stored still says nothing.
      const move = (to) => {
        ;[q.correct[k], q.correct[to]] = [q.correct[to], q.correct[k]]
        state.place = null
        save()
        render()
      }
      return h('li', {},
        h('div', { className: 'option' }, h('b', { className: 'rank' }, `${k + 1}.`), input),
        note,
        h('div', { className: 'moves' }, ...rowButtons('položku', k, n, 3, move, () => change(inOrder(q).filter((_, i) => i !== k)))),
        placeOf(q, item, k))
    })

    return [
      head,
      h('fieldset', {}, h('legend', {}, 'Položky ve správném pořadí'),
        h('p', { className: 'hint' }, 'Žákům se pomíchají. Údaj se ukáže až po odpovědi.'),
        end('from', 'Začátek řady (co je první)', 'nejdelší'),
        h('ol', { className: 'options' }, ...rows),
        end('to', 'Konec řady (co je poslední)', 'nejkratší'),
        slot('items', 'correct'),
        n < 6 && h('button', { type: 'button', className: 'plain', textContent: 'Přidat položku', onclick: () => change([...inOrder(q), { text: '' }]), 'data-key': 'add-item' })),
    ]
  }

  // ---------- clues ----------

  /** The name the pupil looks for: of the target, or of the right option. */
  const answerName = (q) => (q.by === 'globe' ? q.target?.name : q.options?.[q.correct]?.text)

  /** Warns under every clue that gives the answer away. */
  function warnAll(q) {
    if (q.type !== 'clues') return
    for (const el of root.querySelectorAll('[data-clue]')) el.hidden = !tells(q.clues[+el.dataset.clue] ?? '', answerName(q))
  }

  function clueFields(q) {
    const clues = (q.clues ??= ['', ''])
    const switchTo = (by) => {
      q.by = by
      if (!q.text?.trim() || q.text === q.auto) q.text = q.auto = CLUE_TEXT[by]
      if (by === 'choice') { q.options ??= [{ text: '' }, { text: '' }]; q.correct ??= 0 }
      else { q.full ??= 100; q.zero ??= 1000 }
      pick = null
      state.place = null
      save()
      render()
      look(q)
    }
    const how = h('div', { className: 'field', role: 'group', 'aria-label': 'Jak se odpovídá' },
      h('b', {}, 'Jak se odpovídá'),
      h('div', { className: 'chips' }, ...[['globe', 'Klepnutím na glóbus'], ['choice', 'Výběrem z možností']].map(([by, name]) =>
        h('button', { type: 'button', textContent: name, 'aria-pressed': q.by === by, 'data-key': `by-${by}`, onclick: () => switchTo(by) }))),
      slot('by'))

    let answer
    if (q.by === 'globe') {
      const t = q.target && Number.isFinite(q.target.lat) ? q.target : null
      tapTarget = ({ lat, lon }) => {
        const made = fromPoint(Math.round(lat * 100) / 100, Math.round(lon * 100) / 100)
        q.target = made.target
        q.full = made.full
        q.zero = made.zero
        q.base = [made.full, made.zero]
        save()
        render()
      }
      answer = [
        search('Správná odpověď', 'answer', (p) => {
          const made = fromPlace(p)
          take(q, { target: made.target, full: made.full, zero: made.zero, map: made.map })
          q.answer = p
          state.none = false
          save()
          render()
          look(q)
        }),
        h('p', { className: 'hint' }, 'Nebo klepnout na glóbus.'),
        h('p', { className: 'chosen', role: 'status' }, t ? `Cíl: ${t.name ?? formatPoint(t)}` : 'Cíl zatím není vybraný.'),
        slot('target'),
        tolerance(q, (v) => km(v), shapeOf(t)?.area ? 'Klepnutí dovnitř vyznačeného území má vždy plný počet bodů.' : '',
          shapeOf(t)?.area ? ' od okraje' : shapeOf(t)?.river ? ' od řeky' : ''),
      ]
    } else {
      answer = [
        search('Správná odpověď ze seznamu míst', 'answer', (p) => {
          const o = q.options[q.correct]
          Object.assign(o, { text: p.name, lat: p.lat, lon: p.lon })
          q.answer = p
          q.unmixed = true
          state.none = false
          save()
          render()
        }),
        answerFields(q),
      ]
    }

    const suggest = async () => {
      const name = answerName(q)?.trim()
      const known = q.answer?.name === name ? q.answer : index.find((p) => p.name === name && (q.by !== 'globe' || p.kind === q.target.kind))
      // cluesFor judges the shape of an area or the line of a river, not only the point.
      try {
        ;[areas, rivers] = await Promise.all([loadAreas(), riverPaths()])
      } catch (e) {
        console.error(e)
        if (current() !== q || !root.isConnected) return
        state.none = 'offline'
        return render()
      }
      if (current() !== q || !root.isConnected) return
      state.seed = (state.seed ?? 0) + 1
      const made = known && cluesFor(known, { seed: state.seed, data: { ...app.data, areas, paths: rivers } })
      state.none = made ? false : name ? 'none' : 'answer'
      if (made) {
        q.clues = [...made.clues]
        if (!q.explain || q.explain === q.autoExplain) q.explain = q.autoExplain = made.explain ?? ''
      }
      save()
      render()
    }
    const rows = clues.map((clue, i) => {
      const area = h('textarea', { rows: 2, value: clue, maxLength: LIMITS.clue, 'aria-label': `Nápověda ${i + 1}`, placeholder: i === 0 ? 'Nejtěžší nápověda' : i === clues.length - 1 ? 'Nejlehčí nápověda' : `Nápověda ${i + 1}`, 'data-key': `c${i}` })
      area.oninput = () => { q.clues[i] = area.value; warnAll(q); changed() }
      const move = (to) => {
        ;[q.clues[i], q.clues[to]] = [q.clues[to], q.clues[i]]
        save()
        render()
      }
      return h('li', {},
        h('div', { className: 'option' }, h('b', { className: 'rank' }, `${i + 1}.`), area),
        h('p', { className: 'warning', 'data-clue': i, hidden: !tells(clue, answerName(q)) }, 'Tahle nápověda prozrazuje název odpovědi.'),
        h('div', { className: 'moves' }, ...rowButtons('nápovědu', i, clues.length, 2, move, () => { q.clues.splice(i, 1); save(); render() })))
    })

    return [
      how,
      ...answer,
      h('fieldset', {}, h('legend', {}, 'Nápovědy od nejtěžší po nejlehčí'),
        h('p', { className: 'hint' }, 'Žák je odkrývá po jedné odshora. Za každou další je méně bodů.'),
        h('button', { type: 'button', textContent: 'Navrhnout nápovědy', onclick: suggest, 'data-key': 'suggest' }),
        state.none && h('p', { className: 'error', role: 'status' }, state.none === 'offline' ? 'Nápovědy se teď nepodařilo připravit. Zkontrolovat připojení k internetu a zkusit to znovu.' : state.none === 'answer' ? 'Nejdřív vybrat správnou odpověď.' : 'K tomuhle místu aplikace dost nápověd neví. Napsat je ručně.'),
        h('ol', { className: 'options' }, ...rows),
        slot('clues'),
        clues.length < 5 && h('button', { type: 'button', className: 'plain', textContent: 'Přidat nápovědu', onclick: () => { q.clues.push(''); save(); render() }, 'data-key': 'add-clue' })),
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
    const shape = onGlobe(q) ? shapeOf(q.target) : null
    if (onGlobe(q) && Number.isFinite(q.target?.lat)) marks.push({ ...q.target, name: q.target.name ?? 'cíl', ring: shape ? 0 : q.full })
    if (q?.type === 'order') inOrder(q).forEach((o, k) => { if (Number.isFinite(o.lat)) marks.push({ lat: o.lat, lon: o.lon, name: `${k + 1}. ${o.text}` }) })
    if (byOptions(q)) q.options?.forEach((o, i) => { if (Number.isFinite(o.lat)) marks.push({ lat: o.lat, lon: o.lon, name: o.text || `Možnost ${i + 1}` }) })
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
      } else if (onGlobe(q)) tapTarget?.(p)
    },
    draw,
    stop() {
      app.globe.setOverlay('tool')
      app.labels.pin('tool')
    },
  }
}
