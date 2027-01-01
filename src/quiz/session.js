// One game as a pure state machine. The state is plain JSON and holds the answers: screens get only view().
import { cleanAnswer, grade, isId, points, publicQuestion } from './model.js'

export const MODES = ['solo', 'teams', 'live']

// A phone's answer sent in time may reach the host a moment late.
const GRACE_MS = 1000
const MAX_NAME = 40
const MAX_PLAYERS = 200

const clone = (x) => JSON.parse(JSON.stringify(x))

function cleanPlayer(p) {
  if (!isId(p?.id)) return null
  return { id: p.id, name: typeof p.name === 'string' ? p.name.trim().slice(0, MAX_NAME) : '' }
}

export function create({ set, mode = 'solo', players = [], seed = 1, speed = false }) {
  const list = []
  for (const p of players.map(cleanPlayer))
    if (p && !list.some((q) => q.id === p.id)) list.push(p)
  if (!list.length && mode === 'solo') list.push({ id: 'solo', name: '' })
  return {
    set: clone(set), mode, seed, speed: Boolean(speed), players: list,
    phase: 'lobby', index: 0, startedAt: null, answers: {}, revealed: [], adjust: {}, clues: {},
  }
}

const current = (state) => state.set.questions[state.index]
const playing = (state) => state.players.filter((p) => !p.left)
const answersTo = (state, id) => (Object.hasOwn(state.answers, id) ? state.answers[id] : {})
const replacePlayer = (state, player) => ({ ...state, players: state.players.map((p) => (p.id === player.id ? player : p)) })
// A run saved before clues existed has no `clues`.
const uncovered = (state, id) => (state.clues && Object.hasOwn(state.clues, id) ? state.clues[id] : 1)
const uncover = (state, id, count) => ({ ...state.clues, [id]: count })

function ask(state, index, now) {
  const next = { ...state, phase: 'question', index, startedAt: Number.isFinite(now) ? now : null }
  const q = state.set.questions[index]
  return q.type === 'clues' ? { ...next, clues: uncover(state, q.id, 1) } : next
}

const events = {
  join(state, { player }) {
    const p = cleanPlayer(player)
    if (!p) return state
    const old = state.players.find((q) => q.id === p.id)
    if (old) return old.left ? replacePlayer(state, p) : state
    if (state.players.length >= MAX_PLAYERS) return state
    return { ...state, players: [...state.players, p] }
  },
  leave(state, { id }) {
    const p = state.players.find((q) => q.id === id)
    if (!p || p.left) return state
    if (state.phase === 'lobby') return { ...state, players: state.players.filter((q) => q !== p) }
    return replacePlayer(state, { ...p, left: true })
  },
  start(state, event, { now }) {
    return state.phase === 'lobby' && state.set.questions.length ? ask(state, 0, now) : state
  },
  answer(state, { player, question, answer, at }, { inside, distance, now }) {
    const q = current(state)
    if (state.phase !== 'question' || question !== q.id || !playing(state).some((p) => p.id === player)) return state
    const clean = cleanAnswer(q, answer)
    if (!clean) return state
    // The host's clock wins: `at` comes from the player's device.
    const time = Number.isFinite(now) ? now : at
    const ms = Number.isFinite(time) && state.startedAt !== null ? Math.max(0, time - state.startedAt) : null
    if (state.mode === 'live' && q.seconds && ms > q.seconds * 1000 + GRACE_MS) return state
    const result = grade(q, clean, { inside, distance })
    const clues = q.type === 'clues' ? { used: uncovered(state, q.id), total: q.clues.length } : undefined
    const entry = { answer: clean, result, points: points(result, { ms, seconds: q.seconds, speed: state.speed, clues }), ms }
    if (clues) entry.clues = clues.used
    return { ...state, answers: { ...state.answers, [q.id]: { ...answersTo(state, q.id), [player]: entry } } }
  },
  clue(state) {
    const q = current(state)
    if (state.phase !== 'question' || q.type !== 'clues' || uncovered(state, q.id) >= q.clues.length) return state
    return { ...state, clues: uncover(state, q.id, uncovered(state, q.id) + 1) }
  },
  reveal(state) {
    return state.phase === 'question' ? { ...state, phase: 'reveal', revealed: [...state.revealed, current(state).id] } : state
  },
  next(state, event, { now }) {
    if (state.phase !== 'reveal') return state
    return state.index + 1 < state.set.questions.length ? ask(state, state.index + 1, now) : { ...state, phase: 'done' }
  },
  adjust(state, { player, by }) {
    if (state.phase === 'lobby' || !Number.isFinite(by) || !Math.round(by) || !state.players.some((p) => p.id === player)) return state
    const old = Object.hasOwn(state.adjust, player) ? state.adjust[player] : 0
    return { ...state, adjust: { ...state.adjust, [player]: old + Math.round(by) } }
  },
  end(state) {
    return state.phase === 'done' ? state : { ...state, phase: 'done' }
  },
}

/** Returns the same object when the event changes nothing. */
export function reduce(state, event, ctx = {}) {
  return Object.hasOwn(events, event?.type) ? events[event.type](state, event, ctx) : state
}

/** Best first; equal points share a place. Only revealed questions count. */
export function standings(state) {
  const rows = playing(state).map(({ id, name }) => {
    const given = state.revealed.map((q) => answersTo(state, q)[id]).filter(Boolean)
    return {
      id, name,
      points: given.reduce((sum, a) => sum + a.points, Object.hasOwn(state.adjust, id) ? state.adjust[id] : 0),
      correct: given.filter((a) => a.result.correct).length,
      answered: given.length,
    }
  }).sort((a, b) => b.points - a.points)
  rows.forEach((row, i) => { row.place = i && rows[i - 1].points === row.points ? rows[i - 1].place : i + 1 })
  return rows
}

/** One row for each revealed question. `wrong` holds every answer short of full points. */
export function summary(state) {
  return state.set.questions.flatMap((question, index) => {
    if (!state.revealed.includes(question.id)) return []
    const given = answersTo(state, question.id)
    const row = { index, question, right: [], wrong: [], missing: [] }
    for (const { id } of state.players) {
      if (!Object.hasOwn(given, id)) row.missing.push(id)
      else if (given[id].result.correct) row.right.push(id)
      else row.wrong.push({ player: id, ...given[id] })
    }
    return [row]
  })
}

/** What one screen may see. A 'host' screen may be a projector, so it learns nothing earlier than a player. */
export function view(state, role, playerId) {
  const host = role === 'host'
  const { phase, index } = state
  const q = current(state)
  const asked = phase === 'question' || phase === 'reveal'
  const given = asked ? answersTo(state, q.id) : {}
  const mine = (id) => host || id === playerId
  const out = {
    role: host ? 'host' : 'player', mode: state.mode, title: state.set.title, phase, index,
    total: state.set.questions.length,
    players: playing(state).map(({ id, name }) => ({ id, name })),
    question: asked ? publicQuestion(q, `${state.seed}:${q.id}`) : null,
    answered: Object.keys(given),
    startedAt: asked ? state.startedAt : null,
    endsAt: asked && q.seconds && state.startedAt !== null ? state.startedAt + q.seconds * 1000 : null,
    mine: !host && Object.hasOwn(given, playerId) ? given[playerId].answer : null,
    solution: null, answers: null, standings: null, summary: null,
    clues: asked && q.type === 'clues' ? { texts: q.clues.slice(0, uncovered(state, q.id)), total: q.clues.length } : null,
  }
  if (phase === 'reveal') {
    out.solution = q
    out.answers = Object.fromEntries(Object.entries(given).filter(([id]) => mine(id)))
  }
  if (phase === 'reveal' || phase === 'done') out.standings = standings(state)
  if (phase === 'done')
    out.summary = summary(state).map((row) => (host ? row : {
      ...row,
      right: row.right.filter(mine),
      wrong: row.wrong.filter((w) => mine(w.player)),
      missing: row.missing.filter(mine),
    }))
  return clone(out)
}
