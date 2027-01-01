import test from 'node:test'
import assert from 'node:assert/strict'
import { validateSet } from '../src/quiz/model.js'
import { MODES, create, reduce, standings, summary, view } from '../src/quiz/session.js'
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
    const events = [start, answer('a', 0), answer('b', 1), reveal, next,
      { type: 'answer', player: 'a', question: 'g', answer: { lat: 20, lon: 0 } }, reveal, next]
    for (const e of events) {
      s = frozen(reduce(s, e, ctx))
      assert.deepEqual(JSON.parse(JSON.stringify(s)), s)
    }
    assert.equal(s.phase, 'done')
    assert.deepEqual(standings(s).map((r) => [r.id, r.points, r.correct, r.place]), [['a', 2000, 2, 1], ['b', 0, 0, 2]])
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
  s = run(s, start, join('late'), answer('late', 0), reveal)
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
  let s = run(game('live'), start, answer('b', 0), { type: 'leave', id: 'b' })
  assert.deepEqual(view(s, 'host').players.map((p) => p.id), ['a'])
  assert.equal(reduce(s, answer('b', 1), ctx), s)
  assert.equal(reduce(s, { type: 'leave', id: 'b' }, ctx), s)
  assert.deepEqual(standings(run(s, reveal)).map((r) => r.id), ['a'])
  s = run(s, { type: 'join', player: players[1] }, reveal)
  assert.equal(standings(s)[0].points, 1000)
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
  const s = run(game(), start, { type: 'adjust', player: 'b', by: 300 }, { type: 'adjust', player: 'b', by: -100 })
  assert.deepEqual(standings(s)[0], { id: 'b', name: 'Bob', points: 200, correct: 0, answered: 0, place: 1 })
  for (const by of [NaN, Infinity, '5', 0]) assert.equal(reduce(s, { type: 'adjust', player: 'b', by }, ctx), s)
  assert.equal(reduce(s, { type: 'adjust', player: 'zzz', by: 1 }, ctx), s)
})

test('host time decides: speed points, and late answers in a live game', () => {
  const at = (state, ms) => reduce(state, { ...answer('a', 0), at: 0 }, { ...ctx, now: NOW + ms })
  const fast = run(game('live', { speed: true }), start)
  assert.equal(at(fast, 15000).answers.c.a.points, 750)
  assert.equal(at(fast, 30500).answers.c.a.points, 500)
  assert.equal(at(fast, 32000), fast)
  const teams = run(game('teams'), start)
  assert.equal(at(teams, 90000).answers.c.a.points, 1000)
})

const keys = (x, out = []) => {
  if (x && typeof x === 'object')
    for (const [k, v] of Object.entries(x)) { out.push(k); keys(v, out) }
  return out
}

test('before reveal no view says anything about the answer', () => {
  const s = run(game('live'), start, answer('a', 0), answer('b', 1))
  for (const [role, id] of [['player', 'a'], ['player', 'b'], ['host'], ['player']]) {
    const v = view(s, role, id)
    assert.deepEqual(v.answered, ['a', 'b'])
    for (const key of keys(v)) assert.ok(!['correct', 'value', 'explain', 'full', 'zero', 'lat', 'lon', 'target', 'result', 'points', 'score'].includes(key), key)
    assert.doesNotMatch(JSON.stringify(v), /tajné/)
    assert.deepEqual([v.solution, v.answers, v.standings, v.summary], [null, null, null, null])
  }
  assert.deepEqual(view(s, 'player', 'a').mine, { option: 0 })
  assert.equal(view(s, 'player', 'zzz').mine, null)
  assert.equal(view(s, 'host').mine, null)
  assert.equal(view(s, 'host').endsAt, NOW + 30000)
})

test('after reveal a player sees the solution and only their own answer', () => {
  const s = run(game('live'), start, answer('a', 0), answer('b', 1), reveal)
  assert.equal(view(s, 'player', 'b').solution.correct, 0)
  assert.deepEqual(Object.keys(view(s, 'player', 'b').answers), ['b'])
  assert.deepEqual(Object.keys(view(s, 'host').answers), ['a', 'b'])
  const end = run(s, { type: 'end' })
  assert.deepEqual(view(end, 'player', 'b').summary[0].wrong.map((w) => w.player), ['b'])
  assert.deepEqual(view(end, 'player', 'b').summary[0].right, [])
  const v = view(s, 'host')
  v.solution.correct = 2
  assert.equal(s.set.questions[0].correct, 0)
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
