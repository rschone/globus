import test from 'node:test'
import assert from 'node:assert/strict'
import { blank, commonView, validateSet } from '../src/quiz/model.js'
import { MODES, STATE_VERSION, allAnswered, create, deadline, reduce, standings, summary, view } from '../src/quiz/session.js'
import { localChannel } from '../src/quiz/channel.js'

const set = validateSet({ v: 1, title: 'Sada', questions: [
  { id: 'c', type: 'choice', text: 'Která?', options: [{ text: 'ano', lat: 1, lon: 2 }, { text: 'ne' }, { text: 'možná' }], correct: 0, explain: 'tajné', seconds: 30 },
  { id: 'g', type: 'globe', text: 'Kde?', target: { name: 'Sahara', kind: 'desert', lat: 23, lon: 13 }, full: 100, zero: 1000 },
] }).set
const players = [{ id: 'a', name: 'Áňa' }, { id: 'b', name: 'Bob' }]
const NOW = 1_000_000
const ctx = { inside: () => true, now: NOW }
const run = (state, ...events) => events.reduce((s, e) => reduce(s, e, ctx), state)
const game = (mode = 'teams', more) => create({ set, mode, players, seed: 5, ...more })
const answer = (player, option, question = 'c') => ({ type: 'answer', player, question, answer: { option }, at: NOW })
// A live game stores options and items in its own order: these find the ones the test means.
const where = (state, id, list, i) => {
  const from = [...set.questions, ...newer.questions].find((q) => q.id === id)[list][i].text
  return state.set.questions.find((q) => q.id === id)[list].findIndex((o) => o.text === from)
}
const pick = (state, player, option, question = 'c') => answer(player, where(state, question, 'options', option), question)
const start = { type: 'start' }
const reveal = { type: 'reveal' }
const next = { type: 'next' }
const frozen = (x) => {
  if (x && typeof x === 'object') { Object.values(x).forEach(frozen); Object.freeze(x) }
  return x
}

test('a whole game in each mode, without mutation, as plain JSON', () => {
  for (const mode of MODES) {
    let s = frozen(game(mode))
    const events = [start, pick(s, 'a', 0), pick(s, 'b', 1), reveal, next,
      { type: 'answer', player: 'a', question: 'g', answer: { lat: 20, lon: 0 } }, reveal, next]
    for (const e of events) {
      s = frozen(reduce(s, e, ctx))
      assert.deepEqual(JSON.parse(JSON.stringify(s)), s)
    }
    assert.equal(s.phase, 'done')
    assert.deepEqual(standings(s).map((r) => [r.id, r.points, r.correct, r.place]), [['a', 200, 2, 1], ['b', 0, 0, 2]])
    assert.deepEqual(summary(s).map((r) => [r.question.id, r.right, r.wrong.map((w) => w.player), r.missing]),
      [['c', ['a'], ['b'], []], ['g', ['a'], [], ['b']]])
  }
})

test('solo without players gets one', () => {
  assert.deepEqual(create({ set }).players, [{ id: 'solo', name: '' }])
  assert.deepEqual(create({ set, mode: 'live' }).players, [])
})

test('join twice, join late, refuse a bad player', () => {
  const join = (id) => ({ type: 'join', player: { id, name: id } })
  let s = run(game('live'), join('x'), join('x'))
  assert.equal(s.players.length, 3)
  for (const player of [null, {}, { id: '__proto__' }, { id: 5 }]) assert.equal(reduce(s, { type: 'join', player }, ctx), s)
  s = run(s, start, join('late'), pick(s, 'late', 0), reveal)
  assert.equal(standings(s)[0].id, 'late')
  assert.equal(run(game(), join('x')).players[2].name, 'x')
})

test('the last answer before reveal counts, later ones are ignored', () => {
  const s = run(game(), start, answer('a', 1), answer('a', 0), reveal)
  assert.equal(s.answers.c.a.answer.option, 0)
  assert.equal(reduce(s, answer('a', 2), ctx), s)
  assert.equal(reduce(s, reveal, ctx), s)
})

test('answers that do not belong are ignored', () => {
  const s = run(game(), start, reveal, next)
  for (const e of [answer('a', 0, 'c'), answer('zzz', 0, 'g'), answer('a', 0, 'g'), { type: 'answer', player: 'a', question: 'g' }, { type: 'nonsense' }, { type: 'toString' }, null, undefined, start])
    assert.equal(reduce(s, e, ctx), s)
  const lobby = game()
  for (const e of [answer('a', 0), reveal, next, { type: 'adjust', player: 'a', by: 5 }]) assert.equal(reduce(lobby, e, ctx), lobby)
  assert.equal(reduce(run(game(), start), next, ctx).phase, 'question')
})

test('only the usable fields of an answer are kept', () => {
  const s = run(game(), start, { type: 'answer', player: 'a', question: 'c', answer: { option: 0, result: { score: 9 } } })
  assert.deepEqual(s.answers.c.a.answer, { option: 0 })
})

test('a player leaving mid-question drops out, and can come back', () => {
  let s = game('live')
  s = run(s, start, pick(s, 'b', 0), { type: 'leave', id: 'b' })
  assert.deepEqual(view(s, 'host').players.map((p) => p.id), ['a'])
  assert.equal(reduce(s, pick(s, 'b', 1), ctx), s)
  assert.deepEqual(view(s, 'host').answered, [])
  assert.equal(reduce(s, { type: 'leave', id: 'b' }, ctx), s)
  assert.deepEqual(standings(run(s, reveal)).map((r) => r.id), ['a'])
  s = run(s, { type: 'join', player: players[1] }, reveal)
  assert.equal(standings(s)[0].points, 100)
  assert.equal(run(game('live'), { type: 'leave', id: 'b' }).players.length, 1)
})

test('next past the end is done, and done stays', () => {
  const s = run(game(), start, reveal, next, reveal, next)
  assert.equal(s.phase, 'done')
  for (const e of [next, reveal, start, { type: 'end' }]) assert.equal(reduce(s, e, ctx), s)
})

test('end in the middle of a question does not give it away', () => {
  const s = run(game(), start, answer('a', 0), { type: 'end' })
  assert.deepEqual(summary(s), [])
  assert.equal(standings(s)[0].points, 0)
  assert.doesNotMatch(JSON.stringify(view(s, 'host')), /tajné|solution":\{/)
})

test('adjust moves points', () => {
  const s = run(game(), start, { type: 'adjust', player: 'b', by: 210 }, { type: 'adjust', player: 'b', by: -10 })
  assert.deepEqual(standings(s)[0], { id: 'b', name: 'Bob', points: 200, correct: 0, answered: 0, average: 0, place: 1 })
  for (const by of [NaN, Infinity, '5', 0]) assert.equal(reduce(s, { type: 'adjust', player: 'b', by }, ctx), s)
  assert.equal(reduce(s, { type: 'adjust', player: 'zzz', by: 1 }, ctx), s)
})

test('host time decides: speed points, and late answers in a live game', () => {
  const at = (state, ms) => reduce(state, { ...pick(state, 'a', 0), at: 0 }, { ...ctx, now: NOW + ms })
  const fast = run(game('live', { speed: true }), start)
  assert.equal(at(fast, 15000).answers.c.a.points, 75)
  assert.equal(at(fast, 30500).answers.c.a.points, 50)
  assert.equal(at(fast, 32000), fast)
  const teams = run(game('teams'), start)
  assert.equal(at(teams, 90000).answers.c.a.points, 100)
})

const keys = (x, out = []) => {
  if (x && typeof x === 'object')
    for (const [k, v] of Object.entries(x)) { out.push(k); keys(v, out) }
  return out
}

test('before reveal no view says anything about the answer', () => {
  let s = game('live')
  s = run(s, start, pick(s, 'a', 0), pick(s, 'b', 1))
  for (const [role, id] of [['player', 'a'], ['player', 'b'], ['host'], ['player']]) {
    const { commonView: _, ...v } = view(s, role, id)
    const seen = role === 'host' ? ['a', 'b'] : id ? [id] : []
    assert.deepEqual(v.answered, seen)
    assert.deepEqual(v.players.map((p) => p.id), seen.length ? seen : [])
    for (const key of keys(v)) assert.ok(!['correct', 'value', 'explain', 'full', 'zero', 'lat', 'lon', 'target', 'result', 'points', 'score'].includes(key), key)
    assert.doesNotMatch(JSON.stringify(v), /tajné/)
    assert.deepEqual([v.solution, v.answers, v.standings, v.summary], [null, null, null, null])
  }
  assert.deepEqual(view(s, 'player', 'a').mine, pick(s, 'a', 0).answer)
  assert.equal(view(s, 'player', 'zzz').mine, null)
  assert.equal(view(s, 'host').mine, null)
  assert.equal(view(s, 'host').endsAt, NOW + 30000)
})

test('after reveal a player sees the solution and only their own answer', () => {
  let s = game('live')
  s = run(s, start, pick(s, 'a', 0), pick(s, 'b', 1), reveal)
  const { solution } = view(s, 'player', 'b')
  assert.equal(solution.options[solution.correct].text, 'ano')
  assert.deepEqual(view(s, 'player', 'b').standings.map((r) => [r.id, r.place]), [['b', 2]])
  assert.deepEqual(Object.keys(view(s, 'player', 'b').answers), ['b'])
  assert.deepEqual(Object.keys(view(s, 'host').answers), ['a', 'b'])
  const end = run(s, { type: 'end' })
  assert.deepEqual(view(end, 'player', 'b').summary[0].wrong.map((w) => w.player), ['b'])
  assert.deepEqual(view(end, 'player', 'b').summary[0].right, [])
  const v = view(s, 'host')
  v.solution.options[0].text = 'x'
  assert.notEqual(s.set.questions[0].options[0].text, 'x')
})

test('a lobby view has no question', () => {
  const v = view(game(), 'player', 'a')
  assert.deepEqual([v.phase, v.question, v.answered, v.total], ['lobby', null, [], 2])
})

test('the local channel sends states to listeners in order', () => {
  const channel = localChannel(game(), { inside: () => true, now: () => NOW })
  const seen = []
  channel.subscribe((s) => { if (s.phase === 'question') channel.send(reveal) })
  const off = channel.subscribe((s) => seen.push(s.phase))
  channel.send(start)
  channel.send({ type: 'nonsense' })
  assert.deepEqual(seen, ['lobby', 'question', 'reveal'])
  off()
  channel.send(next)
  channel.close()
  assert.equal(seen.length, 3)
})

const TEXTS = ['stopa první', 'stopa druhá', 'stopa třetí']
const newer = validateSet({ v: 1, title: 'Nové', questions: [
  { id: 'k', type: 'clues', text: 'Co to je?', by: 'choice', clues: TEXTS, options: [{ text: 'Nil' }, { text: 'Labe' }], correct: 0 },
  { id: 'o', type: 'order', text: 'Seřaď.', from: 'sever', to: 'jih', items: [{ text: 'a', note: 'údaj', lat: 3, lon: 4 }, { text: 'b' }, { text: 'c' }], correct: [2, 0, 1] },
  { id: 'kg', type: 'clues', text: 'Kde to je?', by: 'globe', clues: TEXTS.slice(0, 2), target: { lat: 1, lon: 1 }, full: 10, zero: 20 },
] }).set
const clue = { type: 'clue' }
const newGame = (mode = 'teams', more) => create({ set: newer, mode, players, seed: 5, ...more })
const strings = (x, out = []) => {
  if (typeof x === 'string') out.push(x)
  else if (x && typeof x === 'object') for (const v of Object.values(x)) strings(v, out)
  return out
}

test('a game with the new types in each mode stays plain JSON', () => {
  for (const mode of MODES) {
    let s = frozen(newGame(mode))
    const order = [2, 0, 1].map((i) => where(s, 'o', 'items', i))
    for (const e of [start, clue, pick(s, 'a', 0, 'k'), reveal, next, { type: 'answer', player: 'a', question: 'o', answer: { order } }, reveal, next,
      { type: 'answer', player: 'b', question: 'kg', answer: { lat: 1, lon: 1 } }, reveal, next]) {
      s = frozen(reduce(s, e, ctx))
      assert.deepEqual(JSON.parse(JSON.stringify(s)), s)
    }
    assert.equal(s.phase, 'done')
    assert.deepEqual(standings(s).map((r) => [r.id, r.points]), [['a', 175], ['b', 100]])
  }
})

test('the clue event works only in a question with a clue left', () => {
  const lobby = newGame()
  assert.equal(reduce(lobby, clue, ctx), lobby)
  let s = run(lobby, start)
  assert.equal(s.clues.k, 1)
  s = run(s, clue, clue)
  assert.equal(s.clues.k, 3)
  assert.equal(reduce(s, clue, ctx), s)
  s = run(s, reveal)
  assert.equal(reduce(s, clue, ctx), s)
  s = run(s, next)
  assert.equal(reduce(s, clue, ctx), s)
  s = run(s, { type: 'end' })
  assert.equal(reduce(s, clue, ctx), s)
})

test('an answer keeps the clue count of its own moment', () => {
  let s = run(newGame(), start, answer('a', 0, 'k'), answer('b', 0, 'k'))
  assert.equal(s.answers.k.a.points, 100)
  s = run(s, clue, clue)
  assert.equal(s.answers.k.a.clues, 1)
  s = run(s, answer('a', 0, 'k'), reveal)
  assert.deepEqual([s.answers.k.a.clues, s.answers.k.a.points, s.answers.k.b.clues, s.answers.k.b.points], [3, 50, 1, 100])
  const timed = run(newGame('live', { speed: true, seconds: 30 }), start, clue, clue)
  const slow = reduce(timed, pick(timed, 'a', 0, 'k'), { ...ctx, now: NOW + 30000 })
  assert.equal(slow.answers.k.a.points, 25)
})

test('covered clues, notes and places are in no view before the reveal', () => {
  let s = run(newGame('live'), start)
  for (let used = 1; used <= 3; used++) {
    for (const [role, id] of [['host'], ['player', 'a']]) {
      const v = view(s, role, id)
      assert.deepEqual(v.clues, { texts: TEXTS.slice(0, used), total: 3 })
      for (const text of TEXTS.slice(used)) assert.ok(!strings(v).some((x) => x.includes(text)), text)
    }
    s = run(s, clue)
  }
  const shown = view(run(newGame(), start, reveal), 'host')
  assert.deepEqual(shown.solution.clues, TEXTS)
  assert.deepEqual(shown.clues.texts, TEXTS.slice(0, 1))
  const ordering = run(newGame(), start, reveal, next)
  for (const role of ['host', 'player']) {
    const { commonView: _, ...v } = view(ordering, role, 'a')
    assert.equal(v.clues, null)
    for (const key of keys(v)) assert.ok(!['note', 'lat', 'lon', 'correct'].includes(key), key)
    assert.ok(!strings(v).includes('údaj'))
  }
  const ended = view(run(newGame(), start, { type: 'end' }), 'host')
  assert.ok(!strings(ended).some((x) => x.startsWith('stopa')))
})

test('a run saved before clues existed goes on, and a saved count comes back', () => {
  const { clues, ...old } = run(game(), start)
  const s = run(old, answer('a', 0), reveal, next, clue)
  assert.equal(s.phase, 'question')
  assert.equal(s.answers.c.a.points, 100)
  assert.equal('clues' in s.answers.c.a, false)
  const { clues: none, ...bare } = run(newGame(), start)
  assert.equal(view(bare, 'host').clues.texts.length, 1)
  assert.equal(reduce(bare, clue, ctx).clues.k, 2)
  const saved = JSON.parse(JSON.stringify(run(newGame(), start, clue)))
  assert.equal(view(saved, 'host').clues.texts.length, 2)
})

const join = (id, name = id) => ({ type: 'join', player: { id, name } })

test('a live game stores options and items in an order that says nothing', () => {
  const places = new Set()
  const solved = new Set()
  for (let n = 0; n < 200; n++) {
    const s = create({ set, mode: 'live' })
    const q = s.set.questions[0]
    assert.equal(q.options[q.correct].text, 'ano')
    assert.equal(q.options.find((o) => o.text === 'ano').lat, 1)
    places.add(q.correct)
    const o = create({ set: newer, mode: 'live' }).set.questions[1]
    assert.deepEqual(o.correct.map((i) => o.items[i].text), ['c', 'a', 'b'])
    solved.add(o.correct.join(''))
  }
  assert.equal(places.size, 3)
  assert.equal(solved.size, 6)
  assert.deepEqual(game('teams').set, set)
  assert.deepEqual(game('solo').set, set)
  assert.equal(set.questions[0].correct, 0)
})

test('the time of every question can be set for one game', () => {
  const seconds = (more) => create({ set, ...more }).set.questions.map((q) => q.seconds)
  assert.deepEqual(seconds({}), [30, null])
  assert.deepEqual(seconds({ seconds: null }), [30, null])
  assert.deepEqual(seconds({ seconds: 60 }), [60, 60])
  assert.deepEqual(seconds({ seconds: 0 }), [null, null])
  for (const bad of [5, 301, 20.5, '20', NaN, -1]) assert.deepEqual(seconds({ seconds: bad }), [30, null], String(bad))
})

test('late joiners are not missing earlier questions, and nobody joins a finished game', () => {
  let s = run(game('live'), start, reveal, join('mid'), next, join('second'), reveal)
  assert.deepEqual(summary(s).map((r) => r.missing), [['a', 'b'], ['a', 'b', 'mid', 'second']])
  s = run(s, { type: 'end' })
  assert.equal(reduce(s, join('after'), ctx), s)
})

test('a removed player leaves the counts, the reveal and the summary', () => {
  let s = game('live')
  s = run(s, start, pick(s, 'a', 0), pick(s, 'b', 1), { type: 'leave', id: 'b' }, reveal)
  assert.deepEqual(Object.keys(view(s, 'host').answers), ['a'])
  assert.deepEqual(summary(s)[0].wrong, [])
  assert.deepEqual(view(s, 'player', 'b').players, [])
})

test('a live game holds 100 players, not counting those removed', () => {
  let s = create({ set, mode: 'live' })
  for (let i = 0; i < 100; i++) s = reduce(s, join(`p${i}`), ctx)
  assert.equal(reduce(s, join('over'), ctx), s)
  s = run(s, { type: 'leave', id: 'p0' }, join('over'))
  assert.equal(s.players.length, 100)
})

test('everyone connected has answered', () => {
  let s = game('live')
  assert.equal(allAnswered(s, ['a']), false)
  s = run(s, start)
  assert.equal(allAnswered(s, []), false)
  assert.equal(allAnswered(s, ['nobody']), false)
  s = run(s, pick(s, 'a', 0))
  assert.equal(allAnswered(s, ['a']), true)
  assert.equal(allAnswered(s, new Set(['a', 'nobody'])), true)
  assert.equal(allAnswered(s, ['a', 'b']), false)
  assert.equal(allAnswered(run(s, { type: 'leave', id: 'b' }), ['a', 'b']), true)
  assert.equal(allAnswered(run(s, reveal), ['a']), false)
})

test('the deadline is the time limit and the grace, and answers in the grace still count', () => {
  assert.equal(deadline(game('live')), null)
  const s = run(game('live'), start)
  assert.equal(deadline(s), NOW + 31000)
  assert.equal(reduce(s, pick(s, 'a', 0), { ...ctx, now: deadline(s) }).answers.c.a.points, 100)
  assert.equal(reduce(s, pick(s, 'a', 0), { ...ctx, now: deadline(s) + 1 }), s)
  assert.equal(deadline(run(s, reveal)), null)
  assert.equal(deadline(run(s, reveal, next)), null)
})

test('the average is the percent of all played questions, without corrections', () => {
  let s = run(game(), start)
  assert.deepEqual(standings(s).map((r) => r.average), [0, 0])
  s = run(s, answer('a', 0), answer('b', 1), reveal)
  assert.deepEqual(standings(s).map((r) => [r.id, r.average]), [['a', 100], ['b', 0]])
  s = run(s, next, reveal, { type: 'adjust', player: 'a', by: 500 }, { type: 'adjust', player: 'b', by: -10 })
  assert.deepEqual(standings(s).map((r) => [r.id, r.points, r.average]), [['a', 600, 50], ['b', -10, 0]])
  assert.equal(view(s, 'host').standings[0].average, 50)
  let late = run(game('live'), start, reveal, join('z'), next)
  late = run(late, { type: 'answer', player: 'z', question: 'g', answer: { lat: 23, lon: 13 } }, reveal)
  assert.deepEqual(view(late, 'player', 'z').standings.map((r) => r.average), [50])
  assert.equal(game().v, STATE_VERSION)
})

test('a phone is told the river only when the text names it', () => {
  const river = (text) => validateSet({ v: 1, title: 'x', questions: [{ id: 'r', type: 'number', text, value: 1, full: 0, zero: 1, show: { river: 'Dunaj' } }] }).set
  for (const [text, told] of [['Která řeka svítí?', false], ['Kolik států má Dunaj?', true]]) {
    for (const mode of MODES) {
      const s = run(create({ set: river(text), mode, players }), start)
      assert.equal('show' in view(s, 'player', 'a').question, mode !== 'live' || told, `${mode} ${text}`)
      assert.deepEqual(view(s, 'host').question.show, { river: 'Dunaj' })
      if (mode === 'live' && !told) assert.doesNotMatch(JSON.stringify(view(s, 'player', 'a')), /Dunaj/)
      assert.deepEqual(view(run(s, reveal), 'player', 'a').solution.show, { river: 'Dunaj' })
    }
  }
})

test('every screen gets the view the set shares, from the first screen on', () => {
  const at = (id, lat, lon) => ({ id, type: 'globe', text: 'Kde?', target: { lat, lon }, full: 1, zero: 2 })
  const europe = validateSet({ v: 1, title: 'x', questions: [at('a', 48, 2), at('b', 52, 13)] }).set
  for (const mode of MODES) {
    let s = create({ set: europe, mode, players })
    for (const e of [null, start, reveal, { type: 'end' }]) {
      if (e) s = run(s, e)
      for (const role of ['host', 'player']) assert.deepEqual(view(s, role, 'a').commonView, commonView(europe.questions))
    }
  }
  assert.equal(view(game(), 'host').commonView.lat, 2)
  const one = { ...europe, questions: europe.questions.slice(1) }
  assert.equal(create({ set: one }).commonView, null)
  assert.deepEqual(create({ set: one, commonView: commonView(europe.questions) }).commonView, commonView(europe.questions))
  assert.equal(create({ set: europe, commonView: null }).commonView, null)
  const { commonView: gone, ...old } = run(create({ set: europe }), start)
  assert.deepEqual(view(old, 'host').commonView, gone)
})

test('several right answers keep pointing at the same options in a live game', () => {
  const q = { ...blank('several'), id: 's1', text: 'Které?', options: [{ text: 'a' }, { text: 'b' }, { text: 'c' }, { text: 'd' }], correct: [0, 2] }
  for (let seed = 1; seed < 20; seed++) {
    const stored = create({ set: { v: 1, title: 't', questions: [q] }, mode: 'live', seed }).set.questions[0]
    assert.deepEqual(stored.correct.map((i) => stored.options[i].text).sort(), ['a', 'c'])
    assert.deepEqual(stored.correct, [...stored.correct].sort((x, y) => x - y))
  }
})
