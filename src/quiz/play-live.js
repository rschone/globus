// The two screens of a live game: the projector and a child's own device. They have views only, never a state.
import { h } from '../dom.js'
import { pinTag } from '../live/qr.js'
import { dot } from '../globe.js'
import { formatPoint } from '../geo.js'
import { SEVERAL_HINT, answerType, parseNumber, points } from './model.js'
import { amountText, averageText, liveLeft, outOf, pinText, plural, podium, pointsText, tally } from './play-logic.js'

const LOST = 'Spojení se přerušilo, připojuji znovu…'
const GONE = {
  removed: 'Učitel tě ze hry odebral.',
  ended: 'Hra už skončila.',
  expired: 'Tahle hra už neexistuje.',
  'bad-key': 'Do této hry se už nejde vrátit.',
  'bad-pin': 'Tahle hra už neexistuje.',
  full: 'Hra je už plná.',
}

const button = (text, onclick, props = {}) => h('button', { type: 'button', textContent: text, onclick, ...props })

/** `k` is what play.js lends: the pieces of the screens and the globe. Returns { tick, stop }. */
export function liveScreens(k) {
  const { mode, channel, ui, screen, status, show } = k
  const host = mode === 'live-host'
  let v = null
  let offset = 0
  let dead = false
  /** The question and phase on the globe, and what the panel was drawn from. */
  let at = ''
  let drawn = ''
  let loaded = false
  /** The answer on its way, until the next question. */
  let sent = null
  let closed = null
  let leaving = false
  let playersOpen = false

  const line = h('p', { className: 'qp-line', role: 'status', hidden: true })
  k.box.prepend(line)
  const say = (text) => { line.textContent = text; line.hidden = !text }

  const me = () => channel.me?.id ?? k.playerId
  const send = (event) => {
    const taken = channel.send(event) !== false
    if (!taken) say(LOST)
    return taken
  }

  function leave() {
    if (!closed) {
      if (host || v?.phase === 'done') channel.close()
      else channel.leave()
    }
    k.quit()
  }

  /** Asks once: a child would lose the place, a teacher would end the game for everybody. */
  function exit() {
    const yes = host ? () => { leaving = false; send({ type: 'end' }) } : leave
    const ask = (on) => { leaving = on; draw(true); screen.querySelector(`[data-key="${on ? 'stay' : 'leave'}"]`)?.focus() }
    if (!leaving) return button(host ? 'Ukončit hru' : 'Odejít', () => ask(true), { className: 'qp-quit', 'data-key': 'leave' })
    return h('span', { className: 'qp-sure', role: 'group', 'aria-label': host ? 'Ukončit hru pro všechny?' : 'Opravdu odejít ze hry?' },
      h('b', {}, host ? 'Ukončit pro všechny?' : 'Opravdu odejít?'),
      button('Ano', yes, { className: 'qp-quit' }),
      button('Ne', () => ask(false), { className: 'qp-quit', 'data-key': 'stay' }))
  }

  const head = (done) => k.top(host ? h('span', {}, `Otázka ${v.index + 1} z ${v.total} · `, pinTag(k.pin, pinText(k.pin))) : `Otázka ${v.index + 1} z ${v.total}`, done, v.total, exit())

  /* ---------------- a child's screen ---------------- */

  /** What was sent from here, or what the server holds after a reload. */
  const mine = () => v.mine ?? (sent?.question === v.question?.id ? sent.answer : null)

  function answer(question, value) {
    sent = { question, answer: value }
    send({ type: 'answer', question, answer: value, at: Date.now() + offset })
    k.shrinkGlobe(false)
    draw()
    k.focusHeading()
  }

  function inWords(q, a) {
    if (a.chosen) return `Tvoje volba: ${a.chosen.map((i) => q.options.find((o) => o.i === i)?.text ?? '').join(', ')}`
    if (a.option !== undefined) return `Tvoje volba: ${q.options.find((o) => o.i === a.option)?.text ?? ''}`
    if (a.value !== undefined) return `Tvůj odhad: ${amountText(a.value, q.unit)}`
    if (a.order) return `Tvoje pořadí: ${a.order.map((i, pos) => `${pos + 1}. ${q.items.find((x) => x.i === i)?.text ?? ''}`).join(', ')}`
    return `Tvoje značka: ${formatPoint(a)}`
  }

  const worth = () => `Teď za správnou odpověď nejvýš ${points({ score: 1 }, { clues: { used: v.clues.texts.length, total: v.clues.total } }).toLocaleString('cs')} bodů.`

  function playerQuestion() {
    const q = v.question
    const given = mine()
    const clues = q.type === 'clues' ? [k.clueList(v.clues.texts), !given && h('p', { className: 'qp-hint' }, worth())] : []
    if (given) {
      k.forget()
      return [
        head(v.index), k.heading(v), k.clock(v),
        h('div', { className: 'qp-result miss' }, h('strong', { tabIndex: -1, 'data-focus': '' }, '✓ Odesláno, čekej na ostatní.'), h('p', {}, inWords(q, given))),
        ...clues,
      ]
    }
    return [head(v.index), k.heading(v), k.clock(v), ...clues, ...k.playerAsk(v, (a) => answer(q.id, a))]
  }

  // A child is told of nobody else, so the only row is the child's own.
  const ownRow = () => v.standings.find((r) => r.id === me())
  // A place among children with no points says nothing.
  const rank = (row) => (row.points > 0 ? `Jsi na ${row.place}. místě.` : 'Zatím nemáš žádné body.')

  function playerResult() {
    const row = ownRow()
    return [
      head(v.index + 1), k.heading(v),
      row && h('p', { className: 'qp-rank' }, h('b', {}, rank(row)), row.points > 0 ? ` Celkem ${pointsText(row.points)}.` : null),
      ...k.playerReveal(v, v.answers[me()]),
      h('p', { className: 'qp-hint' }, v.index + 1 < v.total ? 'Další otázku spustí učitel.' : 'Učitel teď ukáže konečné pořadí.'),
    ]
  }

  function playerDone() {
    const row = ownRow()
    const missed = v.summary.filter((r) => r.wrong.length || r.missing.length)
    const scored = row?.points > 0
    const praised = scored && row.place <= 3
    status.textContent = [`Konec hry.`, scored && rank(row), row && `${averageText(row.average)}.`].filter(Boolean).join(' ')
    return [
      k.top(v.title, v.total, v.total, button('Zavřít', leave, { className: 'qp-quit' })),
      h('h2', { className: 'qp-question', tabIndex: -1, 'data-focus': '' }, praised ? `Skvělé, jsi na ${row.place}. místě!` : 'Konec hry'),
      scored && h('p', { className: 'qp-big' }, pointsText(row.points)),
      row && h('p', { className: 'qp-average' }, averageText(row.average)),
      scored && h('p', {}, praised ? `Správně ${row.correct} z ${v.total}.` : `${rank(row)} Správně ${row.correct} z ${v.total}.`),
      row && !scored && h('p', {}, 'Tentokrát bez bodů. Příště to vyjde líp.'),
      missed.length ? h('h3', {}, 'Tohle si zopakuj') : null,
      missed.length ? h('ul', { className: 'qp-mistakes' }, ...missed.map((r) => h('li', {}, h('p', {}, r.question.text), h('p', {}, 'Správně: ', h('b', {}, k.truth(r.question)))))) : null,
    ]
  }

  /* ---------------- the projector ---------------- */

  function hostQuestion() {
    const q = v.question
    const by = answerType(q)
    const away = v.online ? v.players.filter((p) => !v.online.includes(p.id)).length : 0
    const answered = v.players.filter((p) => v.answered.includes(p.id)).length
    return [
      head(v.index), k.heading(v), k.clock(v), k.cluesAsk(v),
      by === 'several' && h('p', { className: 'qp-hint' }, SEVERAL_HINT),
      (by === 'choice' || by === 'several') && k.tiles(v, { display: true }),
      by === 'order' && h('div', { className: 'qp-order' },
        h('p', { className: 'qp-end' }, `▲ ${q.from}`),
        h('ul', { className: 'qp-shown' }, ...q.items.map((x) => h('li', {}, x.text))),
        h('p', { className: 'qp-end' }, `▼ ${q.to}`)),
      h('p', { className: 'qp-answered' }, `Odpovědělo ${outOf(answered, v.players.length)}`),
      away ? h('p', { className: 'qp-hint' }, `Bez spojení: ${away}`) : null,
      h('div', { className: 'qp-actions' }, button('Ukázat odpověď', () => send({ type: 'reveal' }), { className: 'qp-main', 'data-key': 'reveal' })),
    ]
  }

  const best = (rows, average = false) => h('ol', { className: 'qp-standings' }, ...rows.map((r) => h('li', {},
    h('span', { className: 'qp-place' }, `${r.place}.`),
    h('span', { className: 'qp-name' }, r.name),
    h('b', {}, pointsText(r.points)),
    average && h('span', { className: 'qp-average' }, averageText(r.average)))))

  /** Every child, so that a name that must not be on the wall can be taken out. */
  function roster() {
    const el = h('details', { className: 'qp-roster', open: playersOpen },
      h('summary', { 'data-key': 'roster' }, `Hráči (${v.players.length})`),
      h('ul', {}, ...v.players.map((p) => h('li', {}, h('span', { className: 'qp-name' }, p.name),
        button('Odebrat', () => send({ type: 'leave', id: p.id }), { className: 'qp-second', 'data-key': `r${p.id}`, 'aria-label': `Odebrat ze hry: ${p.name}` })))))
    el.ontoggle = () => { playersOpen = el.open }
    return el
  }

  function hostResult() {
    const q = v.solution
    const by = answerType(q)
    const given = v.players.map((p) => v.answers[p.id]).filter(Boolean)
    const { right, partly, wrong, none } = tally(v.players, v.answers)
    const counts = [`Správně: ${right}`, partly && `zčásti: ${partly}`, `jinak: ${wrong}`, none && `bez odpovědi: ${none}`].filter(Boolean).join(', ')
    status.textContent = `Správně je: ${k.truth(q)}. ${counts}.`
    return [
      head(v.index + 1), k.heading(v),
      by === 'order' ? k.orderResult(q, { count: (pos, i) => `✓ ${outOf(given.filter((a) => a.answer.order[pos] === i).length, v.players.length)}` })
        : by === 'choice' || by === 'several' ? k.tiles(v, { solution: q, count: (i) => `${given.filter((a) => a.answer.option === i || a.answer.chosen?.includes(i)).length}×` })
          : h('p', { className: 'qp-truth' }, 'Správně: ', h('b', {}, k.truth(q))),
      h('p', { className: 'qp-answered' }, `${counts}.`),
      q.type === 'clues' && k.clueList(q.clues),
      q.explain && h('p', { className: 'qp-explain' }, q.explain),
      v.standings.some((r) => r.points > 0) ? h('h3', {}, 'Nejlepší') : null,
      v.standings.some((r) => r.points > 0) ? best(v.standings.filter((r) => r.points > 0).slice(0, 5)) : null,
      roster(),
      h('div', { className: 'qp-actions' }, button(v.index + 1 < v.total ? 'Další otázka' : 'Konečné pořadí', () => send({ type: 'next' }), { className: 'qp-main', 'data-key': 'next' })),
    ]
  }

  function hostDone() {
    const steps = podium(v.standings)
    const rest = steps.length ? v.standings.filter((r) => r.place > 3 || !(r.points > 0)) : []
    status.textContent = steps.length ? `Konec hry. ${steps.map((s) => `${s.place}. ${s.rows.map((r) => r.name).join(', ')}`).join('. ')}.` : 'Konec hry. Tentokrát nikdo nezískal body.'
    const close = () => { send({ type: 'close' }); channel.close(); k.quit() }
    return [
      k.top(v.title, v.total, v.total, h('span', {})),
      h('h2', { className: 'qp-question', tabIndex: -1, 'data-focus': '' }, steps.length ? 'Stupně vítězů' : 'Tentokrát nikdo nezískal body.'),
      steps.length && h('ol', { className: 'qp-podium' }, ...steps.map((s) => h('li', { className: `p${s.place}` },
        h('b', { className: 'qp-step' }, `${s.place}.`),
        h('span', { className: 'qp-name' }, s.rows.map((r) => r.name).join(', ')),
        h('span', { className: 'qp-score' }, h('b', {}, pointsText(s.rows[0].points)),
          // Equal points may come with different averages: a teacher's correction counts in one of them only.
          h('span', { className: 'qp-average' }, [...new Set(s.rows.map((r) => averageText(r.average)))].join(', ')))))),
      rest.length ? h('details', { className: 'qp-roster' }, h('summary', { 'data-key': 'rest' }, `Další místa (${rest.length})`), best(rest, true)) : null,
      h('h3', {}, 'Otázky'),
      h('ul', { className: 'qp-mistakes' }, ...v.summary.map((r) => {
        const n = r.right.length + r.wrong.length + r.missing.length
        return h('li', {}, h('p', {}, r.question.text), h('p', {}, 'Správně: ', h('b', {}, k.truth(r.question))),
          h('p', {}, `Bez chyby ${outOf(r.right.length, n)} ${plural(n, 'hráče', 'hráčů', 'hráčů')}.`))
      })),
      h('p', { className: 'qp-hint' }, 'Výsledky se neukládají. Zmizí, když hru zavřeš, nejpozději za 24 hodin.'),
      h('div', { className: 'qp-actions' }, button('Zavřít hru', close, { className: 'qp-main' })),
    ]
  }

  /* ---------------- the game ---------------- */

  function gone() {
    k.asked(null)
    k.forget()
    k.clearGlobe()
    k.shrinkGlobe(false)
    document.body.classList.remove('qp-ask', 'qp-asking')
    say('')
    const text = host && closed === 'removed' ? 'Hra už skončila.' : GONE[closed] ?? 'Ze hry jsi venku.'
    status.textContent = text
    show(h('h2', { className: 'qp-question', tabIndex: -1, 'data-focus': '' }, text), button('Zpět', k.quit, { className: 'qp-main' }))
    k.focusHeading()
  }

  function lobby() {
    return [
      k.top(host ? `PIN ${pinText(k.pin)}` : 'Živá hra', 0, 0, host ? h('span', {}) : exit()),
      h('h2', { className: 'qp-question', tabIndex: -1, 'data-focus': '' }, host ? `Hráčů: ${v.players.length}` : `Jsi ve hře${channel.me?.name ? `, ${channel.me.name}` : ''}.`),
      !host && h('p', {}, 'Čekej, až hra začne.'),
      host && h('div', { className: 'qp-actions' }, button('Začít', () => send({ type: 'start' }), { className: 'qp-main' })),
    ]
  }

  /** Draws the panel. A child's is left alone while nothing on it changes: it may hold a number half typed. */
  function draw(force = false) {
    if (!v || dead || closed) return
    const row = !host && v.standings?.find((r) => r.id === me())
    const signature = [v.phase, v.index, v.question?.id, v.phase === 'question' && Boolean(mine()), v.clues?.texts.length, row?.points, row?.place].join('|')
    if (!force && !host && signature === drawn) return
    drawn = signature
    k.asked({ phase: v.phase, question: v.question, sent: !host && v.phase === 'question' && Boolean(mine()) })
    const active = document.activeElement?.closest?.('.qp') ? document.activeElement.dataset.key : null
    const screens = { lobby, question: host ? hostQuestion : playerQuestion, reveal: host ? hostResult : playerResult, done: host ? hostDone : playerDone }
    show(...screens[v.phase]())
    if (active) screen.querySelector(`[data-key="${active}"]`)?.focus({ preventScroll: true })
    tick()
  }

  /** What the globe does when the game moves on. */
  function turn() {
    const q = v.question
    if (v.phase === 'question') {
      if (sent?.question !== q.id) sent = null
      k.onQuestion(q, v.commonView)
      const a = mine()
      if (!host && a?.lat !== undefined) k.globe.setOverlay('quiz', dot(a.lat, a.lon, '#1257a6', 0.022))
      if (host || a) k.shrinkGlobe(false)
    } else if (v.phase === 'reveal') {
      // After a reload the question was never shown here.
      k.setMap(q.map)
      k.setNames(!!q.names)
      const tips = Object.entries(v.answers).filter(([id]) => host || id === me()).map(([id, a]) => ({ id, ...a }))
      k.onReveal(v.solution, q.options, tips, { crowd: host })
    } else {
      document.body.classList.remove('qp-ask', 'qp-asking')
      k.shrinkGlobe(false)
      k.foldLegend(false)
      ui.token = null
      k.clearGlobe()
      if (v.phase === 'done') k.globe.flyTo(30, 15, 1)
    }
  }

  function apply() {
    // The verdict of a tap needs the shapes.
    if (v.phase === 'reveal' && !loaded) return
    const next = `${v.phase}:${v.index}:${v.question?.id ?? ''}`
    const changed = next !== at
    const clues = screen.querySelectorAll('.qp-clues li').length
    at = next
    if (changed) {
      leaving = false
      k.asked({ phase: v.phase, question: v.question })
      // The globe of a question is set up first, as its answer may have to be put on it; a result is measured after its text.
      if (v.phase === 'question') { turn(); draw(true) } else { draw(true); turn() }
      k.focusHeading()
      return
    }
    // The server may hold an answer this screen did not know of.
    if (!host && v.phase === 'question' && mine()) k.shrinkGlobe(false)
    draw()
    const now = screen.querySelectorAll('.qp-clues li')
    if (v.phase === 'question' && now.length > clues) status.textContent = now[now.length - 1].textContent
  }

  function tick() {
    if (!v || v.phase !== 'question' || closed) return
    const ms = liveLeft(v.endsAt, Date.now(), offset)
    if (ms === null) return
    const q = v.question
    const left = Math.min(q.seconds ?? Infinity, Math.ceil(ms / 1000))
    const el = screen.querySelector('.qp-clock')
    if (el) {
      el.querySelector('progress').value = left
      el.querySelector('span').textContent = left ? `Zbývá ${left} s` : 'Čas vypršel'
    }
    // The server closes the question on time: what is ready has to leave a moment before.
    if (host || ms > 900 || mine() || !at.startsWith('question:')) return
    const by = answerType(q)
    const value = parseNumber(ui.number)
    const ready = by === 'several' ? ui.chosen.length > 0 && { chosen: [...ui.chosen].sort((a, b) => a - b) } : by === 'globe' ? ui.pin : by === 'order' ? ui.order && { order: ui.order } : by === 'number' && value !== null ? { value } : null
    if (ready) answer(q.id, ready)
  }

  const offView = channel.subscribe((next, meta) => {
    if (dead || closed) return
    v = next
    offset = meta?.offset ?? 0
    apply()
  })
  const offStatus = channel.onStatus?.((now, code) => {
    if (dead) return
    if (now === 'closed') {
      if (code === 'closed' || closed) return
      closed = code
      // The final results outlive the game that the teacher closes.
      if (v?.phase === 'done') say('')
      else gone()
    } else if (now === 'lost') say(LOST)
    else if (now === 'open') say('')
  })
  k.ready.then(() => {
    loaded = true
    if (!dead && !closed && v?.phase === 'reveal') apply()
  })
  if (!v) show(h('p', {}, 'Připojuji se ke hře…'))

  return {
    tick,
    stop() {
      dead = true
      offView?.()
      offStatus?.()
      line.remove()
    },
  }
}
