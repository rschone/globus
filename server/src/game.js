// One live game on the server: who may do what, what is kept and who is told. No Cloudflare here.
//
// `store` is the key-value store of `sql-store.js`. `peers()` lists the sockets that said who they are. A peer is
// `{role, id, pending, meter, send(message), close(), save()}`; `save` keeps its fields over a hibernation.
import { STATE_VERSION, allAnswered, create, deadline, reduce, view } from '../../src/quiz/session.js'
import { LIMITS, answerType, validateSet } from '../../src/quiz/model.js'
import { isShape, shapeDistance } from '../../src/quiz/reach.js'
import { GAME_HOURS, MAX_MESSAGE, MAX_SHAPE, allowed, parseMessage, uniqueName } from '../../src/live/protocol.js'
import { hash, newKey } from './secret.js'

export const MAX_STRIKES = 20
export const MAX_RATE = 60
const RATE_WINDOW = 10_000

const bytes = (value) => new TextEncoder().encode(JSON.stringify(value)).length

/** The body of `POST /games` checked and reduced to what a game is made of, or `{error}`. */
export function prepareGame(body) {
  const { set, errors } = validateSet(body?.set)
  if (errors.length) return { error: 'bad-set' }
  const { speed = false, seconds = null } = body.options ?? {}
  if (typeof speed !== 'boolean') return { error: 'bad-set' }
  // null keeps each question's own time, 0 takes the limit away.
  if (seconds !== null && seconds !== 0 && !(Number.isInteger(seconds) && seconds >= LIMITS.minSeconds && seconds <= LIMITS.maxSeconds))
    return { error: 'bad-set' }
  const given = body.shapes ?? {}
  if (typeof given !== 'object' || Array.isArray(given)) return { error: 'bad-set' }
  const shapes = {}
  for (const q of set.questions) {
    if (answerType(q) !== 'globe' || !Object.hasOwn(given, q.id) || given[q.id] === null) continue
    if (bytes(given[q.id]) > MAX_SHAPE) return { error: 'too-big' }
    if (!isShape(given[q.id])) return { error: 'bad-set' }
    shapes[q.id] = given[q.id]
  }
  return { set, shapes, speed, seconds }
}

export function createGame(store, { now = Date.now, peers = () => [] } = {}) {
  let game = null
  const shapes = new Map()

  function load() {
    if (game) return game
    const meta = store.get('meta')
    if (!meta) return null
    const answers = {}
    for (const [key, entry] of store.entries('answer:')) {
      const [, question, player] = key.split(':')
      ;(answers[question] ??= {})[player] = entry
    }
    const core = store.get('core')
    // Points of an older scale cannot be added to new ones: such a game is over.
    if (core.v !== STATE_VERSION && Object.keys(answers).length) {
      destroy('expired')
      return null
    }
    game = { meta, state: { ...core, v: STATE_VERSION, set: store.get('set'), answers } }
    return game
  }

  /** The game, unless there is none or its day is over. */
  function live() {
    if (load() && now() >= game.meta.expiresAt) destroy('expired')
    return game
  }

  function destroy(reason) {
    for (const peer of peers()) dismiss(peer, reason)
    store.clear()
    shapes.clear()
    game = null
  }

  function dismiss(peer, reason) {
    peer.send({ type: 'closed', reason })
    peer.close()
  }

  const core = ({ set, answers, ...rest }) => rest

  /** Keeps what changed and nothing else: one answer is one row. */
  function commit(next) {
    const before = game.state
    game.state = next
    if (JSON.stringify(core(before)) !== JSON.stringify(core(next))) store.put('core', core(next))
    if (next.answers === before.answers) return
    for (const [question, given] of Object.entries(next.answers))
      for (const [player, entry] of Object.entries(given))
        if (before.answers[question]?.[player] !== entry) store.put(`answer:${question}:${player}`, entry)
  }

  function shapeFor(id) {
    if (!shapes.has(id)) shapes.set(id, store.get(`shape:${id}`) ?? null)
    return shapes.get(id)
  }

  function apply(event) {
    const { state } = game
    const q = state.set.questions[state.index]
    const shape = state.phase === 'question' && event.type === 'answer' ? shapeFor(q.id) : null
    const distance = shape ? (target, lat, lon) => shapeDistance(shape, { lat, lon }) : undefined
    const next = reduce(state, event, { now: now(), distance })
    if (next === state) return false
    commit(next)
    return true
  }

  const online = () => [...new Set(peers().filter((p) => p.role === 'player').map((p) => p.id))]

  function sendView(peer) {
    const out = view(game.state, peer.role, peer.id)
    if (peer.role === 'host') out.online = online()
    peer.send({ type: 'view', view: out, now: now() })
  }

  const tell = (who = () => true) => peers().filter(who).forEach(sendView)
  const hosts = (peer) => peer.role === 'host'

  /** Reveals when every connected child has answered. */
  const allIn = () => allAnswered(game.state, online()) && apply({ type: 'reveal' })

  function refuse(peer, code) {
    peer.send({ type: 'error', code })
    peer.close()
  }

  function welcome(peer, role, more) {
    peer.role = role
    peer.id = more?.id
    peer.pending = false
    peer.save()
    peer.send({ type: 'welcome', role, ...more, now: now() })
  }

  /** Puts a socket on the place of a child who is already in the game. */
  function seat(peer, player, key) {
    for (const other of peers()) if (other !== peer && other.id === player.id) other.close()
    welcome(peer, 'player', { id: player.id, key, name: player.name })
    sendView(peer)
    tell(hosts)
  }

  async function hello(peer, message) {
    // Set before the first await: a second hello of this socket must not make a second child.
    peer.pending = true
    peer.save()
    const hashed = await hash(message.key)
    if (!live()) return refuse(peer, 'bad-pin')
    const { state, meta } = game

    if (message.type === 'host') {
      if (hashed !== meta.hostKeyHash) return refuse(peer, 'bad-key')
      welcome(peer, 'host')
      return sendView(peer)
    }

    // One row for each child's key; the row of a removed child stays, so that the phone learns why.
    const kept = store.get(`key:${hashed}`)
    if (kept?.removed) return dismiss(peer, 'removed')
    const player = kept && state.players.find((p) => p.id === kept.id && !p.left)
    if (message.type === 'rejoin') {
      if (!player || kept.id !== message.id) return refuse(peer, 'bad-key')
      return seat(peer, player, message.key)
    }
    // A join with a known key: the welcome got lost on the way, so this is the same child.
    if (player) return seat(peer, player, message.key)

    if (!message.name) return refuse(peer, 'bad-name')
    if (state.phase === 'done') return refuse(peer, 'ended')
    const id = `p${newKey().replace(/[-_]/g, '').slice(0, 10)}`
    const name = uniqueName(message.name, state.players.map((p) => p.name))
    // The session holds the ceiling of players.
    if (!apply({ type: 'join', player: { id, name } })) return refuse(peer, 'full')
    store.put(`key:${hashed}`, { id })
    seat(peer, { id, name }, message.key)
  }

  function remove(id, byHost) {
    if (!apply({ type: 'leave', id })) return
    for (const [key, row] of store.entries('key:')) {
      if (row.id !== id) continue
      if (byHost) store.put(key, { id, removed: true })
      else store.delete(key)
    }
    for (const peer of peers()) if (peer.role === 'player' && peer.id === id) dismiss(peer, 'removed')
    if (allIn() || game.state.phase === 'reveal' || game.state.phase === 'done') tell()
    else tell(hosts)
  }

  function handle(peer, message) {
    if (!live()) return dismiss(peer, 'expired')
    if (message.type === 'close') {
      if (peer.role === 'host') destroy('ended')
      return
    }
    if (message.type !== 'event' || !allowed(peer.role, message.event)) return
    const event = message.event
    if (event.type === 'leave') return peer.role === 'host' ? remove(event.id, true) : remove(peer.id, false)
    if (event.type === 'answer') {
      if (!apply({ ...event, player: peer.id })) return
      if (allIn()) return tell()
      return tell((p) => p.role === 'host' || p.id === peer.id)
    }
    if (apply(event)) tell()
  }

  /** False when this socket talks too much or nonsense too often and has to go. */
  function meter(peer, bad) {
    const m = (peer.meter ??= { from: now(), count: 0, strikes: 0 })
    if (now() - m.from >= RATE_WINDOW) Object.assign(m, { from: now(), count: 0 })
    m.count++
    if (bad || m.count > MAX_RATE) m.strikes++
    peer.save()
    return m.strikes < MAX_STRIKES
  }

  return {
    /** False when the PIN is taken. */
    async create({ set, shapes: given, speed, seconds }) {
      const hostKey = newKey()
      const hostKeyHash = await hash(hostKey)
      if (live()) return false
      // The session draws the seed of a live game itself and stores the options already mixed.
      const state = create({ set, mode: 'live', speed, seconds })
      const meta = { hostKeyHash, expiresAt: now() + GAME_HOURS * 3_600_000 }
      store.put('meta', meta)
      store.put('set', state.set)
      store.put('core', core(state))
      for (const [id, shape] of Object.entries(given)) store.put(`shape:${id}`, shape)
      game = { meta, state }
      return hostKey
    },

    exists: () => Boolean(live()),

    async isHost(key) {
      const hashed = await hash(String(key))
      return Boolean(live()) && hashed === game.meta.hostKeyHash
    },

    /** One message of a socket, as it came. */
    async receive(peer, data) {
      const message = typeof data === 'string' && data.length <= MAX_MESSAGE ? parseMessage(data) : null
      const calm = meter(peer, !message)
      if (!calm) return peer.close()
      if (!message || peer.meter.count > MAX_RATE) return
      const greeting = message.type === 'host' || message.type === 'join' || message.type === 'rejoin'
      if (peer.role) { if (!greeting) handle(peer, message) }
      else if (greeting && !peer.pending) await hello(peer, message)
    },

    /** A socket is gone; `peers()` no longer lists it. Its place and points stay. */
    dropped() {
      if (live()) tell(hosts)
    },

    /** When `alarm` is to be called next: the end of the running question or of the game, or null. */
    deadline() {
      if (!load()) return null
      return Math.min(game.meta.expiresAt, deadline(game.state) ?? Infinity)
    },

    alarm() {
      if (!live()) return
      const due = deadline(game.state)
      if (due !== null && now() >= due && apply({ type: 'reveal' })) tell()
    },
  }
}
