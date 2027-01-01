// "Přidat do úlohy" on the card of a found place. The card is rebuilt for every place, and so is this.
import { loadAreas } from '../areas.js'
import { riverPaths } from '../data.js'
import { h } from '../dom.js'
import { openDraft } from '../tools/tasks.js'
import { addQuestion, dropQuestion, store, titleOf } from './drafts.js'
import { cluesFor, fromPlace, fromPoint } from './make.js'
import './add.css'

/** The set used last, preselected for the rest of the visit. */
let last = null
let uid = 0

const button = (text, onclick, props = {}) => h('button', { type: 'button', textContent: text, onclick, ...props })
const round = (v) => Math.round(v * 100) / 100

/** The same kind of question about the same spot. */
const sameTask = (a, b) => a.type === b.type && a.by === b.by && Boolean(a.target && b.target)
  && (b.target.name ? a.target.name === b.target.name && a.target.kind === b.target.kind
    : !a.target.name && a.target.lat === b.target.lat && a.target.lon === b.target.lon)

export function mountAdd(el, app, place, { data }) {
  const n = ++uid
  let form
  const open = button('Přidat do úlohy', () => {
    if (!form) {
      form = build()
      el.append(form)
    } else form.hidden = !form.hidden
    open.setAttribute('aria-expanded', !form.hidden)
    if (!form.hidden) app.reveal(form)
  }, { className: 'add-open', 'aria-expanded': 'false' })
  el.className = 'add'
  el.replaceChildren(open)

  function build() {
    const questions = { globe: place.name ? fromPlace(place) : fromPoint(round(place.lat), round(place.lon)) }
    const kind = h('div', {})
    const line = (text) => kind.replaceChildren(h('p', {}, 'Otázka: ', h('b', {}, text)))
    const select = h('select', { id: `add-set-${n}` })
    const submit = h('button', { type: 'submit', className: 'add-main', textContent: 'Přidat' })
    const status = h('div', { className: 'add-status', tabIndex: -1, hidden: true })
    const chosen = () => questions[kind.querySelector('input:checked')?.value ?? 'globe']

    function fill(wanted) {
      const drafts = [...store.read()].sort((a, b) => (b.updated ?? 0) - (a.updated ?? 0))
      select.replaceChildren(
        ...drafts.map((d) => h('option', { value: d.id, textContent: `${titleOf(d.set)} (${d.set.questions.length})` })),
        h('option', { value: '', textContent: '+ Nová sada' }))
      select.value = wanted === '' || drafts.some((d) => d.id === wanted) ? wanted : drafts[0]?.id ?? ''
    }

    function say(text, ...actions) {
      status.replaceChildren(h('p', {}, text), h('div', { className: 'add-row' }, ...actions))
      status.hidden = false
      status.focus({ preventScroll: true })
      app.reveal(status)
    }
    const openButton = (id) => button('Otevřít sadu', () => {
      if (!openDraft(id)) return say('Tahle sada už neexistuje.')
      document.querySelector('#tool-tasks h3')?.focus({ preventScroll: true })
    })

    function undo({ draft, question }) {
      dropQuestion(draft.id, question.id)
      const left = store.get(draft.id)
      last = left ? draft.id : null
      fill(left ? draft.id : '')
      if (left) say(`Vráceno. V sadě „${titleOf(left.set)}“ tahle otázka není.`, openButton(left.id))
      else say('Vráceno. Nová sada se neuložila.')
    }

    function add() {
      const question = chosen()
      const id = select.value || null
      const old = id && store.get(id)
      if (old && old.set.questions.some((q) => sameTask(q, question))) {
        last = id
        return say(`V sadě „${titleOf(old.set)}“ už tahle otázka je.`, openButton(id))
      }
      const result = addQuestion(id, question)
      if (result.error === 'full') return say('V téhle sadě už je 40 otázek, víc se nevejde. Vyber jinou sadu nebo novou.')
      if (result.error === 'gone') {
        fill('')
        return say('Tahle sada už neexistuje. Vyber jinou nebo novou.')
      }
      if (result.error) return say('Tuhle otázku se nepodařilo vytvořit.')
      last = result.draft.id
      fill(last)
      say(`Přidáno do sady „${titleOf(result.draft.set)}“.${store.broken ? ' Tento prohlížeč ale nedovolí sady ukládat, po zavření stránky se ztratí.' : ''}`,
        button('Vzít zpět', () => undo(result)), openButton(result.draft.id))
    }

    /** Clues need the shapes, which are loaded only now; without them there are fewer clues. */
    async function offerClues() {
      submit.disabled = true
      kind.replaceChildren(h('p', {}, 'Chystám otázku…'))
      const [areas, paths] = await Promise.all([loadAreas(), riverPaths()].map((p) => p.catch((e) => console.error(e))))
      const clues = cluesFor(place, { data: { ...data, areas, paths } })
      submit.disabled = false
      if (!clues) return line('Najdi na glóbu')
      questions.clues = clues
      const radio = (value, text, checked) => h('label', {}, h('input', { type: 'radio', name: `add-kind-${n}`, value, checked }), text)
      kind.replaceChildren(h('fieldset', {}, h('legend', {}, 'Druh otázky'), radio('globe', 'Najdi na glóbu', true), radio('clues', 'Hádej podle nápověd', false)))
      app.reveal(form)
    }

    fill(last)
    if (place.name) offerClues()
    else line('Najdi souřadnice')
    return h('form', { className: 'add-form', onsubmit: (e) => { e.preventDefault(); add() } },
      kind, h('label', { htmlFor: select.id }, 'Do sady'), select, submit, status)
  }
}
