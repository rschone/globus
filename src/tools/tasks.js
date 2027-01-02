import { loadAreas } from '../areas.js'
import { riverPaths } from '../data.js'
import { h } from '../dom.js'
import { formatPoint } from '../geo.js'
import { account, gameInAddress, heldPlace, mountLive } from '../live/ui.js'
import { mountBuilder, kindName } from '../quiz/build.js'
import { rightTexts } from '../quiz/options.js'
import { decode, linkOf, readHash } from '../quiz/codec.js'
import { LEVELS, REGIONS, THEMES, another, available, composeSet } from '../quiz/compose.js'
import { store, titleOf } from '../quiz/drafts.js'
import { newId, validateSet } from '../quiz/model.js'
import { mountPlay } from '../quiz/play.js'
import '../quiz/build.css'
import { samples } from '../quiz/samples.js'

const count = (n) => `${n} ${n === 1 ? 'otázka' : n >= 2 && n <= 4 ? 'otázky' : 'otázek'}`
const copy = (x) => JSON.parse(JSON.stringify(x))
// Written so that a build without a game server drops the whole live game.
const LIVE = import.meta.env.DEV || !!import.meta.env.VITE_LIVE_URL
const COUNTS = [5, 10, 15, 20]
const newSeed = () => Math.floor(Math.random() * 1e9)

/** The right answer in words, for the teacher's preview. */
function answerOf(q) {
  if (q.type === 'order') return q.correct.map((i, k) => `${k + 1}. ${q.items[i].text}`).join(', ')
  if (q.type === 'number') return `${q.value.toLocaleString('cs')} ${q.unit}`.trim()
  if (q.options) return rightTexts(q).join(', ')
  return q.target.name ?? formatPoint(q.target)
}

const tasks = {
  id: 'tasks',
  name: 'Úlohy',
  mount(el, app) {
    this.app = app
    this.root = el
    this.view = { name: 'home' }
    window.addEventListener('hashchange', () => this.fromAddress())
    this.fromAddress()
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
    this.live?.stop()
    this.live = null
  },
  /** Whether the app should start on this tab: a link, or a game this tab is in. */
  wants() { return Boolean(readHash(location)) || this.view.name === 'live' },

  /** What the address asks for, else the live game a reload left. */
  fromAddress() {
    if (LIVE) {
      const pin = gameInAddress()
      if (pin !== null) return this.goLive({ flow: 'join', pin })
      if (!this.app.tool && !readHash(location) && heldPlace()) return this.goLive({ flow: 'resume' })
    }
    this.openLink()
  },
  goLive(live) {
    this.token = null
    this.show({ name: 'live', ...live })
    if (this.app.tool && this.app.tool !== this) this.app.openTool(this.id)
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
    if (readHash(location) || (LIVE && gameInAddress() !== null)) history.replaceState(null, '', location.pathname + location.search)
  },
  home() {
    this.dropLink()
    this.show({ name: 'home' })
  },

  render() {
    const { view } = this
    if (view.name === 'playing') return
    if (view.name === 'build') return this.build()
    if (LIVE && view.name === 'live') {
      const { flow, set, pin, done } = view
      // Once in a game, coming back to the tab returns to it.
      this.live ??= mountLive(this.root, this.app, { flow, set, pin, onOpen: () => { this.view = { name: 'live', flow: 'resume', done } }, onExit: () => (done ? this.show(done) : this.home()) })
      return
    }
    const parts = { home: () => this.homeView(), set: () => this.setView(view), compose: () => this.composeView(), preview: () => this.previewView(), share: () => this.shareView(view), bad: () => this.badView(view), loading: () => [h('p', { role: 'status' }, 'Otevírám úlohu…')] }[view.name]()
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
      LIVE && h('button', { type: 'button', className: 'main wide', textContent: 'Připojit se ke hře', onclick: () => this.goLive({ flow: 'join' }) }),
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
      h('div', { className: 'start' },
        h('button', { type: 'button', textContent: 'Nová sada', onclick: () => this.edit({ id: newId(), set: { v: 1, title: '', questions: [] } }, true) }),
        h('button', { type: 'button', textContent: 'Sestavit sadu', onclick: () => this.show({ name: 'compose' }) })),
      this.signInRow(),
    ]
  },

  /** For the grown-ups, below everything a child comes for. */
  signInRow() {
    if (!LIVE) return null
    const server = account()
    const role = server.role()
    const go = (flow) => () => this.goLive({ flow, done: this.view })
    if (!role) return h('div', { className: 'account' }, h('button', { type: 'button', className: 'plain', textContent: 'Přihlášení pro učitele', onclick: go('login') }))
    // Once per visit of the home screen: a removed teacher must not go on looking signed in.
    if (this.asked !== this.view) {
      const view = (this.asked = this.view)
      const before = this.waiting
      server.me()
        .then(async () => { this.waiting = server.role() === 'admin' ? (await server.requests()).length : 0 })
        .catch(() => {})
        .then(() => { if (this.view === view && this.app.tool === this && (server.role() !== role || this.waiting !== before)) this.render() })
    }
    return h('div', { className: 'account' },
      h('p', { className: 'hint' }, `Přihlášení: ${role === 'admin' ? 'správce' : 'učitel'}`),
      h('div', { className: 'buttons' },
        role === 'admin' && h('button', { type: 'button', textContent: this.waiting ? `Učitelé (${this.waiting})` : 'Učitelé', onclick: go('teachers') }),
        h('button', { type: 'button', textContent: 'Odhlásit', onclick: () => { server.signOut(); this.render() } })))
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

  // ---------- a set put together by the app ----------

  composeView() {
    const choice = (this.choice ??= { theme: THEMES[0].id, region: REGIONS[0].id, level: LEVELS[0].id, count: 10 })
    const data = this.app.data
    const most = available(choice, { data })
    const fits = Math.min(choice.count, most)
    const set = (key, value) => {
      choice[key] = value
      this.note = ''
      const focus = document.activeElement?.dataset.key
      this.render()
      this.root.querySelector(`[data-key="${focus}"]`)?.focus({ preventScroll: true })
    }
    const select = (key, label, list) => h('div', { className: 'field' },
      h('label', { htmlFor: `compose-${key}` }, label),
      h('select', { id: `compose-${key}`, 'data-key': key, onchange: (e) => set(key, e.target.value) }, ...list.map((x) => {
        const none = x.id !== choice[key] && !available({ ...choice, [key]: x.id }, { data })
        return h('option', { value: x.id, selected: x.id === choice[key], disabled: none }, none ? `${x.name} (bez otázek)` : x.name)
      })))
    const chips = (key, label, list) => h('div', { className: 'field', role: 'group', 'aria-label': label },
      h('b', {}, label),
      h('div', { className: 'chips' }, ...list.map(([value, name]) => h('button', {
        type: 'button', textContent: name, 'aria-pressed': choice[key] === value, 'data-key': `${key}-${value}`, onclick: () => set(key, value),
      }))))
    return [
      this.back('Úlohy', () => this.home()),
      this.heading('Sestavit sadu'),
      h('p', { className: 'hint' }, 'Aplikace vybere otázky sama. Před uložením se ukážou a dají se vyměnit.'),
      select('theme', 'Téma', THEMES),
      select('region', 'Oblast', REGIONS),
      chips('level', 'Obtížnost', LEVELS.map((l) => [l.id, l.name])),
      chips('count', 'Počet otázek', COUNTS.map((n) => [n, String(n)])),
      h('p', { className: 'hint', role: 'status' }, !most ? 'Pro tuhle volbu otázky nejsou. Zkusit jiné téma nebo oblast.'
        : most < choice.count ? `Pro tuhle volbu jde sestavit nejvýš ${count(most)}.` : ''),
      this.note && h('p', { className: 'error', role: 'alert' }, this.note),
      h('button', {
        type: 'button', className: 'main wide', disabled: !most || this.composing, 'data-key': 'compose',
        textContent: this.composing ? 'Sestavuji…' : most && most < choice.count ? `Sestavit ${count(fits)}` : 'Sestavit',
        onclick: () => this.compose(),
      }),
    ]
  },

  /** The shapes are fetched only now; without them the set comes out with fewer kinds of clues. */
  async compose() {
    const choice = { ...this.choice, seed: newSeed() }
    choice.count = Math.min(choice.count, available(choice, { data: this.app.data }))
    const from = this.view
    this.composing = true
    this.note = ''
    this.render()
    const [areas, paths] = (await Promise.allSettled([loadAreas(), riverPaths()])).map((r) => r.value)
    this.composing = false
    if (this.view !== from) return
    const ctx = { data: this.app.data, areas, paths }
    let set = null
    try { set = composeSet(choice, ctx) } catch (e) { console.error(e) }
    if (!set) {
      this.note = 'Sadu se nepodařilo sestavit. Zkusit jinou volbu.'
      return this.render()
    }
    this.composed = { set, choice, ctx, dropped: [], swaps: 0, note: '' }
    this.show({ name: 'preview' })
  },

  /** One question of the preview for another of the same choice. */
  swap(i) {
    const made = this.composed
    const { set, choice, ctx } = made
    const next = (used) => another({ ...choice, seed: choice.seed + ++made.swaps, used }, ctx)
    // What was swapped out before does not come back while there is anything else.
    const q = next([...set.questions, ...made.dropped]) ?? next(set.questions)
    if (q) {
      made.dropped.push(set.questions[i])
      set.questions[i] = q
    }
    made.note = q ? `Otázka ${i + 1} je vyměněná.` : 'Jiná otázka pro tuhle volbu už není.'
    this.redraw(`swap${i}`)
  },

  /** Draws the view again where it is and keeps the focus on the same control. */
  redraw(key) {
    this.render()
    this.root.querySelector(`[data-key="${key}"]`)?.focus({ preventScroll: true })
  },

  previewView() {
    const { set, note, dropped } = this.composed
    const view = this.view
    const again = () => this.show({ name: 'compose' })
    return [
      this.back('Změnit volbu', again),
      this.heading(set.title),
      h('p', { className: 'warning' }, 'Jsou tu i správné odpovědi. Neukazovat na projektoru. Sada zatím není uložená.'),
      h('p', { className: 'hint', role: 'status' }, note),
      h('ol', { className: 'preview' }, ...set.questions.map((q, i) => h('li', {},
        h('small', {}, `${i + 1}. ${kindName(q)}`),
        h('b', {}, q.text),
        q.clues && h('details', {}, h('summary', {}, 'Nápovědy'), h('ol', {}, ...q.clues.map((c) => h('li', {}, c)))),
        h('p', {}, `Správně: ${answerOf(q)}`),
        h('div', { className: 'buttons' },
          h('button', { type: 'button', textContent: 'Vyměnit', 'aria-label': `Vyměnit otázku ${i + 1}`, 'data-key': `swap${i}`, onclick: () => this.swap(i) }),
          h('button', {
            type: 'button', textContent: 'Odebrat', 'aria-label': `Odebrat otázku ${i + 1}`, 'data-key': `drop${i}`, disabled: set.questions.length < 2, onclick: () => {
              dropped.push(...set.questions.splice(i, 1))
              this.composed.note = `Odebráno, zbývá ${count(set.questions.length)}.`
              this.redraw(`swap${Math.min(i, set.questions.length - 1)}`)
            },
          }))))),
      h('button', {
        type: 'button', className: 'main wide', textContent: 'Uložit a upravit', onclick: () => {
          const draft = { id: newId(), set: copy(set) }
          store.save(draft)
          this.edit(draft, true)
        },
      }),
      h('button', { type: 'button', className: 'wide', textContent: 'Hrát', onclick: () => this.show({ name: 'set', set: copy(set), from: 'composed', done: view }) }),
      h('button', { type: 'button', className: 'plain', textContent: this.composing ? 'Sestavuji…' : 'Sestavit jinak', disabled: this.composing, onclick: () => this.compose() }),
    ]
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

  /** Opens the tab with one own set in the builder, over whatever is shown. False when there is no such set. */
  openDraft(id) {
    const draft = store.get(id)
    if (!draft) return false
    this.dropLink()
    this.leave()
    this.builderState = { open: null }
    this.deleted = null
    this.asking = null
    this.view = { name: 'build', id, draft }
    if (this.app.tool === this) this.render()
    else this.app.openTool(this.id)
    return true
  },

  // ---------- one set: start screen ----------

  /** The way back from a set or from sharing it. */
  previous(view) {
    return view.done ? this.back(view.done.name === 'preview' ? 'Zpět na otázky' : 'Zpět k úpravám', () => this.show(view.done)) : this.back('Úlohy', () => this.home())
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
      LIVE && h('button', { type: 'button', className: 'wide', textContent: 'Živá hra', onclick: () => this.goLive({ flow: 'host', set, done: view }) }),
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

export default tasks
export const openDraft = (id) => tasks.openDraft(id)
