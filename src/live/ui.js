// The way into a live game: sign-in, creating, joining and both lobbies. The running game is play.js.
import { loadAreas } from '../areas.js'
import { riverPaths } from '../data.js'
import { h } from '../dom.js'
import { readHash } from '../quiz/codec.js'
import { mountPlay } from '../quiz/play.js'
import { shapesFor } from '../quiz/reach.js'
import { api, connect, forget, saved } from './client.js'
import { CODE_LENGTH, ERRORS, NAME_MAX, PIN_LENGTH, REQUEST_DAYS, TEACHER_NAME_MAX, checkEmail, cleanName, cleanTeacherName, isPin, suggestEmail } from './protocol.js'
import './ui.css'

const base = () => (import.meta.env.VITE_LIVE_URL || `http://${location.hostname}:8787`).replace(/\/+$/, '')
const OFFLINE = 'Server hry neodpovídá. Zkontroluj internet a zkus to znovu.'
const said = (code) => (code === 'offline' ? OFFLINE : ERRORS[code] ?? ERRORS.server)
const GONE = { removed: 'Učitel tě ze hry odebral.', expired: 'Hra vypršela. Po 24 hodinách se maže.' }
const SECONDS = [['', 'Jako v sadě'], ['20', '20 s'], ['30', '30 s'], ['60', '60 s'], ['90', '90 s'], ['0', 'Bez limitu']]

/** The PIN of a `#hra=` address as typed there (it may be wrong), or null when the address has none. */
export const gameInAddress = () => /[#&]hra=([^&]*)/.exec(location.hash)?.[1] ?? null

/** The place this tab holds in a game, so that a reload comes back to it. */
export const heldPlace = () => saved()

/** The sign-in of this tab, for the screens outside a game. */
export const account = () => api(base())

const day = (at) => new Date(at).toLocaleDateString('cs')
const grouped = (key) => key.replace(/[^a-z0-9]/gi, '').match(/.{1,4}/g).join('-')

/**
 * `flow` is 'host' (with `set`), 'join' (with `pin` from a link, or without), 'resume', 'login' or 'teachers'.
 * `onExit` is called when the person is done with the game. `stop()` only leaves the screen.
 */
export function mountLive(root, app, { flow, set, pin, onOpen, onExit }) {
  const server = api(base())
  const place = saved()
  const box = h('div', { className: 'build live' })
  root.replaceChildren(box)

  let dead = false
  let conn = null
  let play = null
  let view = null
  let status = 'connecting'
  let hosting = false
  let offs = []
  // Loaded only by a host; without it the lobby still has the address and the PIN in words.
  let qr = null

  /** While somebody signs in, joins or looks after teachers, the screen is for that alone. */
  function cover(on) {
    document.body.classList.toggle('live-joining', on)
  }
  const done = () => { stop(); onExit?.() }
  function stop() {
    dead = true
    cover(false)
    offs.forEach((off) => off())
    play?.stop()
    play = null
    conn?.close()
  }
  /** Gives the place up and goes back. */
  const quit = () => { conn?.leave(); done() }

  /** Draws one step. The focus stays where it was, or goes to `first`. */
  function show(parts, { first, wide, join = false } = {}) {
    if (dead) return
    const entering = join && !document.body.classList.contains('live-joining')
    cover(join)
    // Once, so that a redraw of the lobby does not move what the child scrolled to.
    if (entering) box.closest('#panel').scrollTop = 0
    const active = box.contains(document.activeElement) ? document.activeElement.dataset.key : null
    box.className = `build live${wide ? ' live-screen' : ''}`
    box.replaceChildren(...parts.filter(Boolean))
    const kept = active && box.querySelector(`[data-key="${active}"]`)
    if (kept) return kept.focus({ preventScroll: true })
    box.querySelector(first ?? 'h3')?.focus({ preventScroll: true })
  }
  const heading = (text) => h('h3', { tabIndex: -1 }, text)
  const back = (text, onclick) => h('button', { type: 'button', className: 'back hint', textContent: `← ${text}`, onclick })
  const alert = (text) => text && h('p', { className: 'error', role: 'alert' }, text)
  const main = (text, props) => h('button', { type: 'submit', className: 'main wide', textContent: text, ...props })

  /** A form whose button is off while `send` runs; what `send` throws is said by `failed`. */
  function form(send, failed, ...parts) {
    const el = h('form', { noValidate: true }, ...parts.filter(Boolean))
    let busy = false
    el.onsubmit = async (e) => {
      e.preventDefault()
      if (busy) return
      busy = true
      const button = el.querySelector('[type=submit]')
      button.disabled = true
      try { await send() } catch (error) {
        if (!error.code) console.error(error)
        if (!dead) failed(error.code)
      }
      busy = false
      button.disabled = false
    }
    return el
  }
  function field(label, props, hint) {
    const input = h('input', { autocomplete: 'off', ...props, 'data-key': props.id })
    return [h('div', { className: 'field' }, h('label', { htmlFor: props.id }, label), input, hint && h('p', { className: 'hint' }, hint)), input]
  }

  // ---------- teacher ----------

  const leaving = () => back(set ? 'Zpět na sadu' : 'Úlohy', done)
  function signedIn() {
    if (flow === 'host') return optionsStep()
    if (flow === 'teachers' && server.role() === 'admin') return teachersStep()
    done()
  }

  function emailStep(note = '', address = '') {
    const [row, input] = field('E-mail', { id: 'live-email', type: 'email', autocomplete: 'email', value: address })
    show([
      leaving(),
      heading('Přihlášení učitele'),
      h('p', { className: 'hint' }, 'Živou hru můžou založit jen schválení učitelé. Žáci se nepřihlašují.'),
      alert(note),
      form(async () => {
        const mail = input.value.trim()
        if (!/^\S+@\S+\.\S+$/.test(mail)) return emailStep(ERRORS['bad-email'], mail)
        const { devCode, mode } = await server.start(mail)
        if (mode === 'key') return keyStep(mail)
        codeStep(mail, devCode)
      }, (code) => emailStep(said(code), input.value), row, main('Pokračovat')),
      h('p', { className: 'hint' }, 'Učíte a přístup ještě nemáte?'),
      h('button', { type: 'button', className: 'wide', textContent: 'Požádat o přístup', onclick: () => askStep({ email: input.value.trim() }) }),
    ], { first: 'input', join: true })
  }

  function askStep({ note = '', name = '', email = '' } = {}) {
    const [nameRow, who] = field('Jméno a příjmení', { id: 'ask-name', autocomplete: 'name', maxLength: TEACHER_NAME_MAX, value: name })
    const [mailRow, input] = field('E-mail', { id: 'ask-email', type: 'email', autocomplete: 'email', value: email })
    // A slip after the @ is offered, never forced.
    const hint = h('p', { className: 'hint', role: 'status' })
    const offer = () => {
      const better = suggestEmail(input.value)
      hint.replaceChildren(...(better
        ? ['Nemyslíte ', h('button', { type: 'button', className: 'live-meant', textContent: better, 'data-key': 'meant', onclick: () => { input.value = better; offer(); input.focus() } }), '?']
        : []))
    }
    input.addEventListener('change', offer)
    input.addEventListener('blur', offer)
    offer()
    const typed = () => ({ name: who.value, email: input.value })
    show([
      back('Přihlášení', () => emailStep('', input.value.trim())),
      heading('Žádost o přístup'),
      alert(note),
      form(async () => {
        const called = cleanTeacherName(who.value)
        if (!called) return askStep({ ...typed(), note: ERRORS['bad-teacher-name'] })
        const { email: mail, error } = checkEmail(input.value)
        if (error) return askStep({ ...typed(), note: ERRORS[error] })
        const sent = await server.askAccess(mail, called)
        asked(sent.mail)
      }, (code) => askStep({ ...typed(), note: said(code) }),
      nameRow, mailRow, hint,
      h('p', { className: 'hint' }, `Uloží se jméno, e-mail a datum žádosti a uvidí je jen správce. Neschválená žádost se do ${REQUEST_DAYS} dnů smaže.`),
      main('Odeslat žádost')),
    ], { first: 'input', join: true })
  }

  function asked(mail) {
    show([
      heading('Žádost je odeslaná'),
      h('p', { role: 'status' }, mail ? 'Až ji správce schválí, přijde klíč na e-mail.' : 'Až ji správce schválí, správce předá klíč.'),
      h('button', { type: 'button', className: 'main wide', textContent: set ? 'Zpět na sadu' : 'Zpět na Úlohy', onclick: done }),
    ], { join: true })
  }

  function codeStep(mail, devCode, note = '') {
    const [row, input] = field('Kód', { id: 'live-code', inputMode: 'numeric', maxLength: CODE_LENGTH, autocomplete: 'one-time-code' })
    show([
      back('Změnit e-mail', () => emailStep('', mail)),
      heading('Opsat kód'),
      // The server answers the same for an address it does not know, so nothing here may claim that a code left.
      h('p', {}, `Kód dostanou jen schválení učitelé. Adresa: ${mail}`),
      devCode && h('p', { className: 'warning' }, 'Zkušební provoz: e-mail se neposílá. Kód: ', h('b', { className: 'live-devcode' }, devCode)),
      !devCode && h('p', { className: 'warning' }, import.meta.env.DEV
        ? 'Zkušební provoz: e-mail se neposílá a tahle adresa pro něj není schválená.'
        : 'Když kód nepřijde, zkontroluj, jestli je adresa správně a schválená.'),
      alert(note),
      form(async () => {
        await server.verify(mail, input.value.replace(/\s/g, ''))
        signedIn()
      }, (code) => codeStep(mail, devCode, said(code)), row, main('Přihlásit')),
    ], { first: 'input', join: true })
  }

  /** For a server that sends no e-mail: everybody has an own key already. */
  function keyStep(mail, note = '') {
    const [row, input] = field('Klíč', { id: 'live-key', type: 'password', autocomplete: 'current-password', autocapitalize: 'none', spellcheck: false }, 'Opsat klíč přesně tak, jak je napsaný.')
    const reveal = h('input', { type: 'checkbox', 'data-key': 'live-reveal', onchange: () => { input.type = reveal.checked ? 'text' : 'password' } })
    show([
      back('Změnit e-mail', () => emailStep('', mail)),
      heading('Zadat klíč'),
      h('p', {}, `Klíč dává učitelům správce. Adresa: ${mail}`),
      alert(note),
      form(async () => {
        await server.verify(mail, input.value.trim())
        signedIn()
      }, (code) => keyStep(mail, code === 'bad-code' ? 'Klíč nebo adresa nesouhlasí.' : said(code)),
      // For the browser's password store, which files the key under the address.
      h('input', { type: 'email', autocomplete: 'username', value: mail, hidden: true }),
      row, h('label', { className: 'live-check' }, reveal, ' Ukázat klíč'), main('Přihlásit')),
    ], { first: 'input', join: true })
  }

  // ---------- the administrator ----------

  /** What a refused call leads to. */
  function refused(code, retry) {
    if (code === 'login') return emailStep(ERRORS.login)
    if (code === 'not-admin') return show([leaving(), heading('Učitelé'), alert(said(code))], { join: true })
    retry(said(code))
  }

  /** `asking` is the row whose button waits to be confirmed. */
  async function teachersStep({ list, waiting, note = '', news = '', mailText = '', typed = {}, asking = null } = {}) {
    if (!list) {
      show([leaving(), heading('Učitelé'), h('p', { role: 'status' }, 'Načítám…')], { join: true })
      try { [list, waiting] = await Promise.all([server.teachers(), server.requests()]) } catch (e) {
        if (dead) return
        return refused(e.code, (text) => show([
          leaving(), heading('Učitelé'), alert(text),
          h('button', { type: 'button', className: 'main wide', textContent: 'Zkusit znovu', onclick: () => teachersStep() }),
        ], { join: true }))
      }
      if (dead) return
    }
    const mail = server.mail()
    const redraw = (more) => teachersStep({ list, waiting, news, mailText, typed: { email: input.value, name: who.value, send: send.checked }, ...more })
    const [row, input] = field('E-mail učitele', { id: 'live-teacher', type: 'email', value: typed.email ?? '' })
    const [nameRow, who] = field('Jméno (nemusí být)', { id: 'live-teacher-name', maxLength: TEACHER_NAME_MAX, value: typed.name ?? '' })
    const send = h('input', { type: 'checkbox', checked: mail && (typed.send ?? true), 'data-key': 'live-send' })
    let busy = false
    const act = async (call) => {
      if (busy) return
      busy = true
      try { await call() } catch (e) {
        if (!dead) refused(e.code, (text) => teachersStep({ note: text }))
      }
    }
    const button = (text, item, onclick, props = {}) => h('button', { type: 'button', textContent: text, 'aria-label': `${text}: ${item.email}`, 'data-key': `${text}-${item.id}`, onclick, ...props })
    const no = (item) => button('Ne', item, () => redraw({ asking: null }))
    const confirm = (text, ...buttons) => h('div', { className: 'buttons', role: 'alert' }, h('span', {}, text), ...buttons)

    const request = (r) => h('li', {},
      h('b', {}, r.name), h('span', {}, r.email), h('small', {}, `Požádáno ${day(r.added)}`),
      asking?.id === r.id
        ? confirm('Zamítnout žádost? Údaje se smažou.',
          button('Ano, zamítnout', r, () => act(async () => {
            await server.refuse(r.id)
            if (!dead) teachersStep({ list, waiting: waiting.filter((x) => x.id !== r.id), news: 'Žádost je zamítnutá.' })
          }), { className: 'danger' }),
          no(r))
        : h('div', { className: 'buttons' },
          button('Schválit', r, () => act(async () => {
            const out = await server.approve(r.id)
            if (!dead) delivered(out, out.teacher.email, byAddress([...list, out.teacher]), waiting.filter((x) => x.id !== r.id))
          }), { className: 'main' }),
          button('Zamítnout', r, () => redraw({ asking: { id: r.id } }))))

    const renew = (t, byMail) => act(async () => {
      const out = await server.renewKey(t.id, { send: byMail })
      if (!dead) delivered(out, t.email, list, waiting)
    })
    const line = (t) => {
      const ask = asking?.id === t.id && asking.what
      return h('li', {},
        t.name && h('b', {}, t.name), h(t.name ? 'span' : 'b', {}, t.email),
        h('small', {}, `Přidáno ${day(t.added)} · ${t.seen ? `naposledy přihlášení ${day(t.seen)}` : 'zatím bez přihlášení'}`),
        !ask
          ? h('div', { className: 'buttons' },
            button('Nový klíč', t, () => redraw({ asking: { id: t.id, what: 'key' } })),
            button('Odebrat', t, () => redraw({ asking: { id: t.id, what: 'remove' } })))
          : ask === 'remove'
            ? confirm('Odebrat? Hry pak nepůjde zakládat.',
              button('Ano, odebrat', t, () => act(async () => {
                await server.removeTeacher(t.id)
                if (!dead) teachersStep({ list: list.filter((x) => x.id !== t.id), waiting })
              }), { className: 'danger' }),
              no(t))
            : confirm('Vytvořit nový klíč? Ten starý přestane platit.',
              mail && button('Ano, poslat e-mailem', t, () => renew(t, true), { className: 'main' }),
              button(mail ? 'Ano, ukázat klíč' : 'Ano, nový klíč', t, () => renew(t, false), { className: mail ? '' : 'main' }),
              no(t)))
    }
    show([
      leaving(),
      heading('Učitelé'),
      alert(note),
      news && h('p', { className: 'live-news', role: 'status' }, news),
      mailText && trialMail(mailText),
      waiting.length > 0 && h('h4', {}, `Čekající žádosti (${waiting.length})`),
      waiting.length > 0 && h('ul', { className: 'live-teachers', 'aria-label': 'Čekající žádosti' }, ...waiting.map(request)),
      h('h4', {}, 'Přidat učitele'),
      form(async () => {
        const address = input.value.trim()
        const { error } = checkEmail(address)
        if (error) return redraw({ note: ERRORS[error] })
        const name = who.value.trim()
        if (name && !cleanTeacherName(name)) return redraw({ note: ERRORS['bad-teacher-name'] })
        const out = await server.addTeacher(address, { name, send: send.checked })
        if (!dead) delivered(out, out.teacher.email, byAddress([...list, out.teacher]), waiting.filter((x) => x.email !== out.teacher.email))
      }, (code) => refused(code, (text) => redraw({ note: text })),
      row, nameRow, mail && h('label', { className: 'live-check' }, send, ' Poslat klíč e-mailem'), main('Přidat učitele')),
      h('h4', {}, 'Seznam učitelů'),
      list.length
        ? h('ul', { className: 'live-teachers', 'aria-label': 'Učitelé v seznamu' }, ...list.map(line))
        : h('p', { className: 'hint' }, 'V seznamu zatím nikdo není.'),
    ], { join: true })
    if (asking) box.querySelector(`[data-key="Ne-${CSS.escape(asking.id)}"]`)?.focus()
    if (news) box.closest('#panel').scrollTop = 0
  }

  const byAddress = (teachers) => teachers.sort((a, b) => a.email.localeCompare(b.email, 'cs'))
  /** Only a server on a developer's machine gives the text of the mail it did not send. */
  const trialMail = (text) => h('div', { className: 'field' },
    h('p', { className: 'warning' }, 'Zkušební provoz: e-mail se neposílá. Takhle by vypadal:'),
    h('textarea', { readOnly: true, rows: 9, value: text, 'aria-label': 'Text e-mailu' }))

  /** After a new key: it either went by e-mail, or is shown here. */
  function delivered(out, mail, list, waiting) {
    if (out.sent) return teachersStep({ list, waiting, news: `Klíč odešel na ${mail}.`, mailText: out.devMail })
    if (out.key === undefined) return teachersStep()
    const why = out.why === 'mail-failed' ? 'E-mail se nepodařilo odeslat. Klíč je potřeba předat jinak.'
      : out.why === 'mail-limit' ? `${ERRORS['mail-limit']} Klíč je potřeba předat jinak.`
      : out.why === 'mail-off' ? 'Posílání e-mailů není nastavené. Klíč je potřeba předat jinak.' : ''
    keyShown(mail, out.key, list, waiting, why)
  }

  /** The only time a key can be seen. */
  function keyShown(mail, raw, list, waiting, why) {
    const key = grouped(raw)
    const address = location.origin + location.pathname.replace(/index\.html$/, '')
    const text = `Glóbus: přihlášení pro učitele\n\n1. Otevřít ${address}\n2. Záložka Úlohy, úplně dole „Přihlášení pro učitele“.\n3. E-mail: ${mail}\n4. Klíč: ${key}\n\nKlíč je osobní, nepředávat ho dál.`
    const said = h('p', { role: 'status' })
    const message = h('textarea', { readOnly: true, rows: 9, value: text, 'aria-label': 'Zpráva pro učitele' })
    // Where copying is refused (a page without https), the text is selected to be copied by hand.
    const copy = (what, done) => {
      const byHand = () => { message.select(); said.textContent = 'Zkopírovat se to samo nepodařilo. Označený text zkopíruj ručně.' }
      if (!navigator.clipboard) return byHand()
      navigator.clipboard.writeText(what).then(() => { said.textContent = done }, byHand)
    }
    show([
      heading('Nový klíč'),
      alert(why),
      h('p', {}, mail),
      h('p', { className: 'live-secret' }, ...key.split('-').map((part) => h('span', {}, part))),
      h('p', { className: 'warning' }, 'Klíč se ukazuje jen teď. Předat ho jen tomuto učiteli, ne do společné zprávy.'),
      h('button', { type: 'button', className: 'wide', textContent: 'Zkopírovat klíč', onclick: () => copy(key, 'Klíč je zkopírovaný.') }),
      message,
      h('button', { type: 'button', className: 'wide', textContent: 'Zkopírovat celou zprávu', onclick: () => copy(text, 'Zpráva je zkopírovaná.') }),
      said,
      h('button', { type: 'button', className: 'main wide', textContent: 'Hotovo', onclick: () => teachersStep({ list, waiting }) }),
    ], { join: true })
  }

  function optionsStep(note = '', kept = { seconds: '', speed: false }) {
    const select = h('select', { id: 'live-seconds', 'data-key': 'live-seconds' }, ...SECONDS.map(([value, textContent]) => h('option', { value, textContent, selected: value === kept.seconds })))
    const speed = h('input', { type: 'checkbox', checked: kept.speed, 'data-key': 'live-speed' })
    const chosen = () => ({ seconds: select.value, speed: speed.checked })
    show([
      back('Zpět na sadu', done),
      heading(`Živá hra: ${set.title}`),
      alert(note),
      form(async () => {
        // The server has no map data: it gets the shapes of the places asked for.
        const [areas, rivers] = await Promise.all([loadAreas(), riverPaths()]).catch(() => { throw Object.assign(new Error('shapes'), { code: 'shapes' }) })
        const { seconds } = chosen()
        const made = await server.create(undefined, {
          set,
          shapes: shapesFor(set, { ...app.data, areas }, rivers),
          options: { speed: speed.checked, seconds: seconds === '' ? null : Number(seconds) },
        })
        if (!dead) open(made.pin, { type: 'host' }, true)
      }, (code) => {
        if (code === 'login') return emailStep(ERRORS.login)
        optionsStep(code === 'shapes' ? 'Mapy se nepodařilo stáhnout. Zkontrolovat připojení a zkusit to znovu.' : said(code), chosen())
      },
      h('div', { className: 'field' }, h('label', { htmlFor: 'live-seconds' }, 'Čas na otázku'), select),
      h('label', { className: 'live-check' }, speed, ' Víc bodů za rychlou odpověď'),
      h('p', { className: 'hint' }, 'Výsledky se neukládají. Zmizí, když se hra zavře, nejpozději za 24 hodin.'),
      main('Založit hru')),
      h('button', { type: 'button', className: 'plain', textContent: 'Odhlásit', onclick: () => { server.signOut(); emailStep() } }),
    ])
  }

  // ---------- joining ----------

  function pinStep(note = '', typed = '') {
    const [row, input] = field('PIN hry', { id: 'live-pin', inputMode: 'numeric', maxLength: PIN_LENGTH + 2, value: typed }, 'Šest čísel z tabule.')
    const go = async () => {
      const value = input.value.replace(/\s/g, '')
      if (!isPin(value)) return pinStep(ERRORS['bad-pin'], value)
      await server.exists(value)
      nameStep(value)
    }
    const el = form(go, (code) => pinStep(said(code), input.value), row, main('Pokračovat'))
    show([back('Úlohy', done), heading('Připojit se ke hře'), alert(note), el], { first: 'input', join: true })
    return el
  }

  function nameStep(game, note = '', typed = '') {
    const [row, input] = field('Jméno ve hře', { id: 'live-name', maxLength: NAME_MAX, value: typed }, 'Stačí přezdívka.')
    show([
      back('Jiný PIN', () => pinStep('', game)),
      heading(`Hra ${game}`),
      alert(note),
      form(async () => {
        const name = cleanName(input.value)
        if (!name) return nameStep(game, ERRORS['bad-name'], input.value)
        open(game, { type: 'join', name }, false)
      }, (code) => nameStep(game, said(code), input.value), row, main('Připojit se')),
    ], { first: 'input', join: true })
  }

  // ---------- a game this screen is in ----------

  function open(game, hello, asHost) {
    hosting = asHost
    view = null
    if (asHost) import('./qr.js').then((made) => {
      qr = made
      if (!dead && !play && view?.phase === 'lobby') lobby(game)
    }, (e) => console.error(e))
    onOpen?.()
    // From here the tab's place leads back after a reload; a `#hra=` or `#uloha=` kept from a link would lead elsewhere.
    if (gameInAddress() !== null || readHash(location)) history.replaceState(null, '', location.pathname + location.search)
    conn = connect(base(), game, hello)
    offs = [
      conn.onStatus((next, code) => {
        status = next
        if (next === 'closed') return closed(game, code)
        if (!play) lobby(game)
      }),
      conn.subscribe((next) => {
        view = next
        if (play) return
        if (view.phase === 'lobby') return lobby(game)
        cover(false)
        const holder = h('div', {})
        root.replaceChildren(holder)
        play = mountPlay(holder, app, { mode: hosting ? 'live-host' : 'live-player', channel: conn, playerId: conn.me?.id, pin: game, onExit: quit })
      }),
    ]
  }

  function closed(game, reason) {
    // A running game says itself why it is over.
    if (reason === 'closed' || play) return
    offs.forEach((off) => off())
    offs = []
    forget()
    conn = null
    if (!hosting && (reason === 'bad-name' || reason === 'full')) return nameStep(game, said(reason))
    show([
      heading(reason === 'removed' ? 'Konec hry' : 'Hra neběží'),
      h('p', { role: 'alert' }, GONE[reason] ?? said(reason)),
      !hosting && h('button', { type: 'button', className: 'main wide', textContent: 'Zadat PIN', onclick: () => pinStep() }),
      h('button', { type: 'button', className: 'wide', textContent: 'Na Úlohy', onclick: done }),
    ], { join: !hosting })
  }

  function lobby(game) {
    const line = status === 'open' ? null
      : h('p', { className: 'hint', role: 'status' }, view ? 'Spojení vypadlo, zkouším to znovu…' : status === 'lost' ? `${OFFLINE} Zkouším to znovu…` : 'Připojuji se…')
    if (!view) return show([heading(`Hra ${game}`), line, h('button', { type: 'button', className: 'wide', textContent: 'Zrušit', onclick: quit, 'data-key': 'cancel' })], { join: !hosting })
    if (!hosting) {
      const me = view.players.find((p) => p.id === conn.me?.id)
      return show([
        heading('Jsi ve hře'),
        h('p', { className: 'live-me' }, me?.name ?? conn.me?.name ?? ''),
        h('p', { role: 'status' }, 'Čekej, až hra začne.'),
        line,
        h('button', { type: 'button', className: 'plain', textContent: 'Odejít ze hry', onclick: quit, 'data-key': 'leave' }),
      ], { join: true })
    }
    const online = new Set(view.online ?? [])
    const n = view.players.length
    const local = ['localhost', '127.0.0.1'].includes(location.hostname)
    show([
      heading(view.title),
      h('div', { className: 'live-way' },
        qr?.reachable() && qr.qrCode(game),
        h('div', {},
          h('p', { className: 'live-how' }, qr?.reachable() && 'Naskenujte kód, nebo otevřete ', !qr?.reachable() && 'Otevřete ', h('b', {}, location.host + location.pathname.replace(/\/(index\.html)?$/, '')), ', záložku Úlohy a „Připojit se ke hře“.'),
          h('p', { className: 'live-pin', 'aria-label': `PIN ${game.split('').join(' ')}` }, `${game.slice(0, 3)} ${game.slice(3)}`))),
      local && h('p', { className: 'warning' }, 'Telefony se na tuhle adresu nedostanou. Otevřít aplikaci přes adresu počítače v síti.'),
      h('p', { className: 'live-count', role: 'status' }, `Ve hře: ${n}`),
      h('ul', { className: 'live-names', 'aria-label': 'Hráči' }, ...view.players.map((p) => h('li', { className: online.has(p.id) ? '' : 'away' },
        h('span', {}, p.name),
        !online.has(p.id) && h('small', {}, 'odpojeno'),
        h('button', { type: 'button', textContent: '✕', 'aria-label': `Odebrat: ${p.name}`, 'data-key': `drop-${p.id}`, onclick: () => conn.send({ type: 'leave', id: p.id }) })))),
      line,
      h('div', { className: 'live-actions' },
        h('button', { type: 'button', className: 'main', textContent: 'Začít', disabled: !n || status !== 'open', onclick: () => conn.send({ type: 'start' }), 'data-key': 'start' }),
        h('button', { type: 'button', textContent: 'Zrušit hru', onclick: () => { conn.send({ type: 'close' }); quit() }, 'data-key': 'cancel' })),
    ], { wide: true })
  }

  // ---------- the first screen ----------

  const mine = place && (flow === 'resume' || (flow === 'join' && place.role === 'player' && place.pin === pin))
  if (mine) open(place.pin, place.role === 'host' ? { type: 'host' } : null, place.role === 'host')
  else if (flow === 'host') server.token() ? optionsStep() : emailStep()
  else if (flow === 'teachers') server.token() ? signedIn() : emailStep()
  else if (flow === 'login') server.token() ? queueMicrotask(() => { if (!dead) done() }) : emailStep()
  else if (flow === 'join' && pin) {
    const el = pinStep(isPin(pin) ? '' : ERRORS['bad-pin'], isPin(pin) ? pin : '')
    if (isPin(pin)) el.requestSubmit()
  } else if (flow === 'join') pinStep()
  else queueMicrotask(() => { if (!dead) done() })

  return { stop }
}
