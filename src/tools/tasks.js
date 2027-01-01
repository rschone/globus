import { h } from '../dom.js'
import { mountBuilder, kindName } from '../quiz/build.js'
import { decode, linkOf, readHash } from '../quiz/codec.js'
import { newId, validateSet } from '../quiz/model.js'
import { mountPlay } from '../quiz/play.js'
import '../quiz/build.css'
import { samples } from '../quiz/samples.js'

const STORE = 'globus-sets'
const count = (n) => `${n} ${n === 1 ? 'otázka' : n >= 2 && n <= 4 ? 'otázky' : 'otázek'}`
const copy = (x) => JSON.parse(JSON.stringify(x))
const titleOf = (set) => set.title?.trim() || 'Sada bez názvu'

const isDraft = (d) => typeof d?.id === 'string' && Array.isArray(d.set?.questions) && d.set.questions.every((q) => q && typeof q === 'object')

/** The teacher's drafts, kept in this browser. `memory` holds them for this visit when storage is blocked. */
const store = {
  memory: [],
  broken: false,
  read() {
    if (this.broken) return this.memory
    let text
    try { text = localStorage.getItem(STORE) } catch { this.broken = true; return this.memory }
    try {
      const list = JSON.parse(text ?? '[]')
      if (Array.isArray(list)) return list.filter(isDraft)
    } catch { /* below */ }
    // Something unreadable is put aside, never written over.
    try { localStorage.setItem(`${STORE}-damaged`, text) } catch { this.broken = true }
    return []
  },
  /** Reads again before writing, so that a set made in another window is not lost. */
  change(edit) {
    const list = edit(this.read())
    this.memory = list
    try {
      localStorage.setItem(STORE, JSON.stringify(list))
      this.broken = false
    } catch { this.broken = true }
  },
  get(id) { return this.read().find((d) => d.id === id) },
  save(draft) {
    draft.updated = Date.now()
    this.change((list) => (list.some((d) => d.id === draft.id) ? list.map((d) => (d.id === draft.id ? draft : d)) : [draft, ...list]))
  },
  remove(id) { this.change((list) => list.filter((d) => d.id !== id)) },
}

export default {
  id: 'tasks',
  name: 'Úlohy',
  mount(el, app) {
    this.app = app
    this.root = el
    this.view = { name: 'home' }
    window.addEventListener('hashchange', () => this.openLink())
    this.openLink()
  },
  enter() { this.render() },
  exit() { this.leave() },
  click(p) { this.builder?.click(p) },

  /** Ends whatever draws on the globe or runs. */
  leave() {
    this.builder?.stop()
    this.builder = null
    this.play?.stop()
    this.play = null
  },

  show(view) {
    this.leave()
    this.view = view
    if (this.app.tool !== this) return
    this.render()
    const title = this.root.querySelector('h3')
    title?.focus({ preventScroll: true })
    this.root.closest('#panel').scrollTop = 0
  },

  /** A set that arrived in the address. It is shown before anything of it is played. */
  async openLink() {
    const text = readHash(location)
    if (!text) return
    const token = (this.token = Symbol())
    const ready = this.root.isConnected && this.app.tool
    this.show({ name: 'loading' })
    if (ready && this.app.tool !== this) this.app.openTool(this.id)
    const { set, errors } = await decode(text)
    if (token !== this.token) return
    this.show(set ? { name: 'set', set, from: 'link' } : { name: 'bad', why: errors[0]?.text })
  },
  /** Takes the set of a link out of the address, so that a reload does not bring it back. */
  dropLink() {
    this.token = null
    if (readHash(location)) history.replaceState(null, '', location.pathname + location.search)
  },
  home() {
    this.dropLink()
    this.show({ name: 'home' })
  },

  render() {
    const { view } = this
    if (view.name === 'playing') return
    if (view.name === 'build') return this.build()
    const parts = { home: () => this.homeView(), set: () => this.setView(view), share: () => this.shareView(view), bad: () => this.badView(view), loading: () => [h('p', { role: 'status' }, 'Otevírám úlohu…')] }[view.name]()
    this.root.replaceChildren(h('div', { className: 'build' }, ...parts))
  },

  back(text, onclick) { return h('button', { type: 'button', className: 'back hint', textContent: `← ${text}`, onclick }) },
  heading(text) { return h('h3', { tabIndex: -1 }, text) },

  // ---------- home ----------

  homeView() {
    const drafts = store.read()
    const undo = this.deleted && h('p', { className: 'undo', role: 'status' }, `Sada „${titleOf(this.deleted.set)}“ je smazaná.`,
      h('button', { type: 'button', textContent: 'Vrátit zpět', onclick: () => { store.save(this.deleted); this.deleted = null; this.render() } }))
    return [
      this.heading('Hotové sady'),
      h('ul', { className: 'sets' }, ...samples.map((set) => h('li', { className: 'ready-set' },
        h('b', {}, set.title), h('small', {}, count(set.questions.length)),
        h('div', { className: 'buttons' },
          h('button', { type: 'button', className: 'main', textContent: 'Hrát', 'aria-label': `Hrát: ${set.title}`, onclick: () => this.show({ name: 'set', set: copy(set), from: 'sample' }) }),
          h('button', { type: 'button', textContent: 'Upravit kopii', 'aria-label': `Upravit kopii: ${set.title}`, onclick: () => this.copyOf(set) }))))),
      this.heading('Moje sady'),
      undo,
      store.broken && h('p', { className: 'error' }, 'Tento prohlížeč nedovolí sady ukládat. Po zavření stránky se ztratí.'),
      drafts.length ? h('ul', { className: 'sets' }, ...drafts.map((d) => this.draftRow(d))) : h('p', { className: 'hint' }, 'Vlastní sady zůstávají jen v tomto prohlížeči.'),
      h('button', { type: 'button', className: 'wide', textContent: 'Nová sada', onclick: () => this.edit({ id: newId(), set: { v: 1, title: '', questions: [] } }, true) }),
    ]
  },

  /** An own set made from a ready one, opened for changes at once. */
  copyOf(set) {
    const draft = { id: newId(), set: { ...copy(set), title: `${set.title} (kopie)`.slice(0, 100) } }
    store.save(draft)
    this.edit(draft, true)
  },

  draftRow(d) {
    const { set, errors } = validateSet(d.set)
    const name = titleOf(d.set)
    const button = (text, onclick, props = {}) => h('button', { type: 'button', textContent: text, 'aria-label': `${text}: ${name}`, onclick, ...props })
    const asking = this.asking === d.id
    return h('li', {},
      h('b', {}, name), h('small', {}, count(d.set.questions.length)),
      errors.length ? h('small', { className: 'fix' }, 'Před hraním a sdílením je potřeba opravit chyby.') : '',
      asking
        ? h('div', { className: 'buttons', role: 'alert' }, h('span', {}, 'Opravdu smazat?'),
          button('Ano, smazat', () => { this.deleted = d; this.asking = null; store.remove(d.id); this.render() }, { className: 'danger' }),
          button('Ne', () => { this.asking = null; this.render() }))
        : h('div', { className: 'buttons' },
          button('Hrát', () => this.show({ name: 'set', set, from: 'draft' }), { className: 'main', disabled: !set }),
          button('Upravit', () => this.edit(d, true)),
          button('Sdílet', () => this.show({ name: 'share', set }), { disabled: !set }),
          button('Kopie', () => { store.save({ id: newId(), set: { ...copy(d.set), title: `${name} (kopie)`.slice(0, 100) } }); this.render() }),
          button('Smazat', () => { this.asking = d.id; this.render() })))
  },

  // ---------- builder ----------

  edit(draft, fresh) {
    if (fresh) this.builderState = { open: null }
    this.deleted = null
    this.asking = null
    this.show({ name: 'build', id: draft.id, draft })
  },

  build() {
    this.builder?.stop()
    // The stored draft wins: it may have been written since this view was made.
    const draft = store.get(this.view.id) ?? this.view.draft
    const untouched = () => !draft.set.title && !draft.set.questions.length
    const root = h('div', {})
    this.root.replaceChildren(
      h('p', { className: 'error', hidden: !store.broken }, 'Sady se v tomto prohlížeči nedaří ukládat.'),
      root)
    const checked = () => validateSet(draft.set).set
    this.builder = mountBuilder(root, this.app, {
      draft,
      state: this.builderState,
      save: () => {
        if (untouched()) store.remove(draft.id)
        else store.save(draft)
        this.root.firstChild.hidden = !store.broken
      },
      onBack: () => this.home(),
      onTry: (question) => this.start({ set: { v: 1, title: 'Zkouška otázky', questions: [question] }, mode: 'solo', done: this.view }),
      onShare: () => { const set = checked(); if (set) this.show({ name: 'share', set, done: this.view }) },
      onPlay: () => { const set = checked(); if (set) this.show({ name: 'set', set, from: 'draft', done: this.view }) },
    })
  },

  // ---------- one set: start screen ----------

  /** The way back from a set or from sharing it. */
  previous(view) {
    return view.done ? this.back('Zpět k úpravám', () => this.show(view.done)) : this.back('Úlohy', () => this.home())
  },

  setView(view) {
    const { set, from } = view
    const saved = from !== 'draft' && store.read().some((d) => JSON.stringify(validateSet(d.set).set) === JSON.stringify(set))
    return [
      this.previous(view),
      this.heading(set.title),
      h('p', {}, count(set.questions.length)),
      // The list of kinds tells a pupil what is coming without giving anything away.
      h('p', { className: 'hint' }, [...new Set(set.questions.map(kindName))].join(', ')),
      h('button', { type: 'button', className: 'main wide', textContent: from === 'link' ? 'Začít' : 'Hrát sám', onclick: () => this.start({ set, mode: 'solo', done: view }) }),
      h('button', { type: 'button', className: 'wide', textContent: 'Na projektoru v týmech', onclick: () => this.start({ set, mode: 'teams', done: view }) }),
      from !== 'draft' && h('button', {
        type: 'button', className: 'plain', disabled: saved, textContent: saved ? 'Uloženo v mých sadách' : 'Uložit do mých sad',
        onclick: () => { store.save({ id: newId(), set: copy(set) }); this.render() },
      }),
    ]
  },

  badView({ why }) {
    return [
      this.heading('Tuhle úlohu se nepodařilo otevřít'),
      h('p', {}, why ?? 'Odkaz je poškozený.'),
      h('p', { className: 'hint' }, 'Zkus si nechat poslat odkaz znovu. Když je úloha z novější verze aplikace, obnov stránku.'),
      h('button', { type: 'button', className: 'main wide', textContent: 'Na Úlohy', onclick: () => this.home() }),
    ]
  },

  // ---------- sharing ----------

  shareView(view) {
    const field = h('textarea', { readOnly: true, rows: 4, 'aria-label': 'Odkaz na sadu', hidden: true })
    const said = h('p', { role: 'status' })
    const button = h('button', { type: 'button', className: 'main wide', textContent: 'Zkopírovat odkaz', disabled: true })
    const fallback = () => {
      field.hidden = false
      field.select()
      said.textContent = 'Zkopírovat se to samo nepodařilo. Odkaz je v poli níže: označit ho celý a zkopírovat.'
      this.app.reveal(field)
    }
    // Made before the tap: Safari allows copying only straight from it.
    linkOf(view.set).then((link) => {
      field.value = link
      button.disabled = false
      button.onclick = () => {
        if (!navigator.clipboard) return fallback()
        navigator.clipboard.writeText(link).then(() => { said.textContent = 'Odkaz je zkopírovaný.' }, fallback)
      }
    }, (e) => { console.error(e); said.textContent = 'Odkaz se nepodařilo vytvořit.' })
    // A live game will be a second way to use the set, here beside the link.
    return [
      this.previous(view),
      this.heading(`Sdílet: ${view.set.title}`),
      h('p', {}, 'Kdo otevře odkaz, může sadu hrát.'),
      button, said, field,
      h('p', { className: 'hint' }, 'Celá sada je zapsaná v odkazu. Na žádný server se nic neukládá. Po úpravě sady je potřeba poslat nový odkaz.'),
      h('p', { className: 'hint' }, 'Šikovný žák si z odkazu dokáže přečíst i správné odpovědi. Na známky se proto nehodí.'),
    ]
  },

  // ---------- playing ----------

  /** The panel belongs to the game until it calls back; in teams the game first asks for their names itself. */
  start({ set, mode, done }) {
    const checked = validateSet(set).set
    if (!checked) return
    this.show({ name: 'playing' })
    const root = h('div', {})
    this.root.replaceChildren(root)
    this.play = mountPlay(root, this.app, { set: checked, mode, onExit: () => this.show(done) })
  },
}
