// One game as a pure state machine. The state is plain JSON and holds the answers: screens get only view().
import { MAX_PLAYERS as LIVE_PLAYERS } from '../live/protocol.js'
import { LIMITS, MAX_POINTS, answerType, cleanAnswer, commonView, grade, isId, points, publicQuestion, shuffled } from './model.js'

export const MODES = ['solo', 'teams', 'live']

/** Raised when a kept state no longer fits: 2 since a question is worth 100 points. */
export const STATE_VERSION = 2

// A phone's answer sent in time may reach the host a moment late.
const GRACE_MS = 1000
const MAX_NAME = 40
const MAX_PLAYERS = 200

const clone = (x) => JSON.parse(JSON.stringify(x))

function cleanPlayer(p) {
  if (!isId(p?.id)) return null
  return { id: p.id, name: typeof p.name === 'string' ? p.name.trim().slice(0, MAX_NAME) : '' }
}

// Phones get the stored index of each option and item, so in a live game the stored order must say nothing.
function mix(q, seed) {
  const list = ['choice', 'several'].includes(answerType(q)) ? 'options' : q.type === 'order' ? 'items' : null
  if (!list) return q
  const order = shuffled(q[list].map((_, i) => i), `${seed}:stored:${q.id}`)
  const moved = (i) => order.indexOf(i)
  const correct = !Array.isArray(q.correct) ? moved(q.correct)
    : list === 'items' ? q.correct.map(moved) : q.correct.map(moved).sort((a, b) => a - b)
  return { ...q, [list]: order.map((i) => q[list][i]), correct }
}

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]

// `seconds` for every question: 0 takes the limit away, anything else not a limit keeps each question's own.
const timed = (q, seconds) => (seconds === 0 || (Number.isInteger(seconds) && seconds >= LIMITS.minSeconds && seconds <= LIMITS.maxSeconds)
  ? { ...q, seconds: seconds || null } : q)

/** A live game takes no `seed` from outside unless it is secret and new for every game. */
export function create({ set, mode = 'solo', players = [], seed = mode === 'live' ? randomSeed() : 1, speed = false, seconds = null, commonView: rest }) {
  const list = []
  for (const p of players.map(cleanPlayer))
    if (p && !list.some((q) => q.id === p.id)) list.push(p)
  if (!list.length && mode === 'solo') list.push({ id: 'solo', name: '' })
  const copy = clone(set)
  copy.questions = copy.questions.map((q) => timed(mode === 'live' ? mix(q, seed) : q, seconds))
  return {
    // A retry of some questions passes the view of the whole set.
    v: STATE_VERSION, set: copy, mode, seed, commonView: rest === undefined ? commonView(set.questions) : clone(rest), speed: Boolean(speed), players: list,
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
    if (state.mode === 'live' && (state.phase === 'done' || playing(state).length >= LIVE_PLAYERS)) return state
    if (old) return old.left ? replacePlayer(state, { ...old, ...p, left: false }) : state
    if (state.players.length >= MAX_PLAYERS) return state
    // The first question a late player could answer, so that earlier ones are not held against them.
    const since = state.phase === 'lobby' ? 0 : state.index + (state.phase === 'reveal' ? 1 : 0)
    return { ...state, players: [...state.players, since ? { ...p, since } : p] }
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

/** Whether the host may reveal: somebody is connected and everybody connected, by their ids, has answered. */
export function allAnswered(state, online) {
  if (state.phase !== 'question') return false
  const here = new Set(online)
  const waited = playing(state).filter((p) => here.has(p.id))
  const given = answersTo(state, current(state).id)
  return waited.length > 0 && waited.every((p) => Object.hasOwn(given, p.id))
}

/** When the host has to reveal by itself: the time limit and the grace for answers on their way. Null without one. */
export function deadline(state) {
  const seconds = state.phase === 'question' && current(state).seconds
  return seconds && state.startedAt !== null ? state.startedAt + seconds * 1000 + GRACE_MS : null
}

/**
 * Best first; equal points share a place. Only revealed questions count. `average` is the percent of all of them,
 * an unanswered one as nothing, without the host's corrections.
 */
export function standings(state) {
  const rows = playing(state).map(({ id, name }) => {
    const given = state.revealed.map((q) => answersTo(state, q)[id]).filter(Boolean)
    return {
      id, name,
      points: given.reduce((sum, a) => sum + a.points, Object.hasOwn(state.adjust, id) ? state.adjust[id] : 0),
      correct: given.filter((a) => a.result.correct).length,
      answered: given.length,
      average: state.revealed.length ? Math.max(0, Math.min(100, Math.round((100 * given.reduce((sum, a) => sum + a.points, 0)) / (MAX_POINTS * state.revealed.length)))) : 0,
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
    for (const { id, since = 0 } of playing(state)) {
      if (!Object.hasOwn(given, id)) {
        if (since <= index) row.missing.push(id)
      }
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
  const here = playing(state)
  const active = new Set(here.map((p) => p.id))
  const given = asked ? Object.fromEntries(Object.entries(answersTo(state, q.id)).filter(([id]) => active.has(id))) : {}
  const mine = (id) => host || id === playerId
  // A phone in a live game is told about nobody else.
  const own = (id) => state.mode !== 'live' || mine(id)
  const out = {
    role: host ? 'host' : 'player', mode: state.mode, title: state.set.title, phase, index,
    total: state.set.questions.length,
    commonView: state.commonView === undefined ? commonView(state.set.questions) : state.commonView,
    players: here.filter((p) => own(p.id)).map(({ id, name }) => ({ id, name })),
    question: asked ? publicQuestion(q, `${state.seed}:${q.id}`, { hideRiver: state.mode === 'live' && !host }) : null,
    answered: Object.keys(given).filter(own),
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
  if (phase === 'reveal' || phase === 'done') out.standings = standings(state).filter((row) => own(row.id))
  if (phase === 'done')
    out.summary = summary(state).map((row) => (host ? row : {
      ...row,
      right: row.right.filter(mine),
      wrong: row.wrong.filter((w) => mine(w.player)),
      missing: row.missing.filter(mine),
    }))
  return clone(out)
}
