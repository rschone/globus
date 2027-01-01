// The Cloudflare side: routes, the two Durable Objects and their sockets. The rules are in the other modules.
import { DurableObject } from 'cloudflare:workers'
import { HELLO_MS, MAX_BODY, checkEmail, cleanTeacherName, isPin } from '../../src/live/protocol.js'
import { adminKey, auth, cleanEmail, couldSignIn, signInMode } from './auth.js'
import { createGame, prepareGame } from './game.js'
import { adminRoute, bearer, corsHeaders, fail, isLocalHost, readJson, reply } from './http.js'
import { WRONG_PINS_A_MINUTE, counter, network } from './limits.js'
import { deliver, mailSetUp } from './mail.js'
import { newPin } from './secret.js'
import { sqlStore } from './sql-store.js'

const SMALL_BODY = 4096
const MAX_SOCKETS = 250

/** Sign-in and the count of wrong PINs of one address. One object for everybody. */
export class Lobby extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    this.auth = auth(sqlStore(ctx.storage))
    this.wrong = counter(WRONG_PINS_A_MINUTE, 60_000)
  }
  start(args) { return this.thenWake(this.auth.start(args)) }
  verify(args) { return this.thenWake(this.auth.verify(args)) }
  verifyKey(args) { return this.thenWake(this.auth.verifyKey(args)) }
  me(args) { return this.auth.me(args) }
  manage(args) { return this.thenWake(this.auth.manage(args)) }
  ask(args) { return this.thenWake(this.auth.ask(args)) }
  mailSlot() { return this.thenWake(this.auth.mailSlot()) }
  blocked(ip) { return this.wrong.blocked(ip) }
  miss(ip) { this.wrong.hit(ip) }

  /** Rows expire also when nobody asks again, so an alarm deletes them; one write for a burst of requests. */
  async thenWake(result) {
    const out = await result
    const due = this.auth.due()
    if (due === null) return out
    const set = await this.ctx.storage.getAlarm()
    if (set === null || due < set) await this.ctx.storage.setAlarm(due)
    return out
  }

  async alarm() {
    const next = this.auth.sweep()
    // At most one pass over the rows a minute, however closely their ends follow each other.
    if (next !== null) await this.ctx.storage.setAlarm(Math.max(next, Date.now() + 60_000))
  }
}

/** One game, named by its PIN. */
export class Game extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    this.known = new WeakMap()
    this.alarms = 0
    this.store = sqlStore(ctx.storage)
    this.game = createGame(this.store, { peers: () => this.peers() })
    ctx.blockConcurrencyWhile(async () => { this.alarmAt = await ctx.storage.getAlarm() })
  }

  /** What a socket is lives in its attachment, which survives hibernation. */
  peer(ws) {
    let peer = this.known.get(ws)
    if (!peer) {
      peer = {
        ...ws.deserializeAttachment(),
        send: (message) => { try { ws.send(JSON.stringify(message)) } catch { /* it is closing */ } },
        close: () => {
          peer.gone = true
          peer.save()
          try { ws.close(1000) } catch { /* already closed */ }
        },
        save: () => {
          const { role, id, pending, meter, gone } = peer
          ws.serializeAttachment({ role, id, pending, meter, gone })
        },
      }
      this.known.set(ws, peer)
    }
    return peer
  }

  peers() {
    return this.ctx.getWebSockets().map((ws) => this.peer(ws)).filter((p) => p.role && !p.gone)
  }

  async schedule() {
    const want = this.game.deadline()
    if (want === this.alarmAt) return
    this.alarmAt = want
    this.alarms++
    if (want === null) await this.ctx.storage.deleteAlarm()
    else await this.ctx.storage.setAlarm(want)
  }

  async create(game) {
    const hostKey = await this.game.create(game)
    await this.schedule()
    return hostKey
  }

  async exists() {
    const found = this.game.exists()
    await this.schedule()
    return found
  }

  /** For the check script, on a developer's machine only. */
  async stats(key) {
    return (await this.game.isHost(key)) ? { rows: this.store.stats.rows, alarms: this.alarms } : null
  }

  async fetch() {
    const { 0: client, 1: server } = new WebSocketPair()
    const refused = !this.game.exists() ? 'bad-pin' : this.ctx.getWebSockets().length >= MAX_SOCKETS ? 'full' : null
    if (refused) return turnAway(refused)
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({})
    // A pending timer keeps the object awake, so it does fire.
    setTimeout(() => { if (!this.peer(server).role) this.peer(server).close() }, HELLO_MS)
    return new Response(null, { status: 101, webSocket: client })
  }

  async webSocketMessage(ws, data) {
    const peer = this.peer(ws)
    if (peer.gone) return
    await this.game.receive(peer, data)
    await this.schedule()
  }

  async webSocketClose(ws) {
    const peer = this.peer(ws)
    const was = peer.role && !peer.gone
    peer.close()
    if (was) this.game.dropped()
    await this.schedule()
  }

  webSocketError(ws) { return this.webSocketClose(ws) }

  async alarm() {
    this.alarmAt = null
    this.game.alarm()
    await this.schedule()
  }
}

/** A browser cannot read why an upgrade failed, so the socket opens and says it. */
function turnAway(code) {
  const { 0: client, 1: server } = new WebSocketPair()
  server.accept()
  server.send(JSON.stringify({ type: 'error', code }))
  server.close(1000)
  return new Response(null, { status: 101, webSocket: client })
}

/** With JURISDICTION set ('eu' when deployed) the objects and their storage stay there. */
const within = (env, namespace) => (env.JURISDICTION ? namespace.jurisdiction(env.JURISDICTION) : namespace)
const named = (env, namespace, name) => {
  const space = within(env, namespace)
  return space.get(space.idFromName(name))
}

const missing = (cors) => reply({ error: 'server' }, cors, 404)

/** The one place a code leaves the server. This version sends no e-mail. */
function sendCode(env, code) {
  return code ? { devCode: code } : {}
}

async function route(request, env, cors) {
  const url = new URL(request.url)
  const { pathname } = url
  const ip = network(request.headers.get('CF-Connecting-IP') ?? 'local')
  const lobby = named(env, env.LOBBY, 'lobby')
  const dev = env.DEV_LOGIN === '1'
  const local = dev && isLocalHost(url.hostname)
  const token = bearer(request.headers.get('Authorization'))
  const game = (pin) => named(env, env.GAME, pin)
  const who = { dev, admins: env.ADMINS, adminKey: adminKey(env) }

  if (request.method === 'POST' && (pathname === '/auth/start' || pathname === '/auth/verify')) {
    const { body, error } = await readJson(request, SMALL_BODY)
    if (error) return fail(error, cors)
    const mode = signInMode(env, isLocalHost(url.hostname))
    // Without a way to sign in, say so before anything is counted or kept.
    if (mode === 'off') return fail('mail-off', cors)
    // What cannot be right never reaches the lobby object.
    if (pathname === '/auth/verify' && !couldSignIn(body)) return fail('bad-code', cors)
    if (pathname === '/auth/start' && !cleanEmail(body.email)) return fail('bad-email', cors)
    if (pathname === '/auth/start') {
      // The same for every address: nothing tells who is on the list.
      // `mail` says only whether keys can go by e-mail.
      const mail = mailSetUp(env, local)
      if (mode === 'key') return reply({ ok: true, mode, mail }, cors)
      const out = await lobby.start({ ...who, ip, email: body.email })
      return out.error ? fail(out.error, cors) : reply({ ok: true, mail, ...sendCode(env, out.code) }, cors)
    }
    const given = { ...who, email: body.email, code: body.code }
    const out = mode === 'key' ? await lobby.verifyKey({ ...given, ip }) : await lobby.verify(given)
    return out.error ? fail(out.error, cors) : reply({ token: out.token, expires: out.expires, role: out.role }, cors)
  }

  if (request.method === 'GET' && pathname === '/me') {
    const user = token && (await lobby.me({ ...who, token }))
    return user ? reply(user, cors) : fail('login', cors)
  }

  // Asking for access needs no sign-in.
  if (request.method === 'POST' && pathname === '/requests') {
    const { body, error } = await readJson(request, SMALL_BODY)
    if (error) return fail(error, cors)
    // What cannot be right never reaches the lobby object.
    const bad = checkEmail(body.email).error ?? (cleanTeacherName(body.name) ? null : 'bad-teacher-name')
    if (bad) return fail(bad, cors)
    const out = await lobby.ask({ email: body.email, name: body.name, ip, admins: env.ADMINS })
    return out.error ? fail(out.error, cors) : reply({ ok: true, mail: mailSetUp(env, local) }, cors)
  }

  const admin = adminRoute(request.method, pathname)
  if (admin) {
    const { action, id } = admin
    if (!token) return fail('login', cors)
    let body = {}
    if (action === 'add' || action === 'rekey') {
      const read = await readJson(request, SMALL_BODY)
      if (read.error) return fail(read.error, cors)
      body = read.body
    }
    const out = await lobby.manage({ ...who, token, action, id, email: body.email, name: body.name })
    if (out.error) return fail(out.error, cors)
    // The mail goes from here, not from the lobby, so that a slow provider holds up nobody.
    if (action === 'approve' || body.send === true) return reply(await deliver(env, out, { local, reserve: () => lobby.mailSlot() }), cors)
    return reply(action === 'rekey' ? { key: out.key } : out, cors)
  }

  if (request.method === 'POST' && pathname === '/games') {
    if (!token || !(await lobby.me({ ...who, token }))) return fail('login', cors)
    const { body, error } = await readJson(request, MAX_BODY)
    if (error) return fail(error, cors)
    const ready = prepareGame(body)
    if (ready.error) return fail(ready.error, cors)
    for (let n = 0; n < 10; n++) {
      const pin = newPin()
      const hostKey = await game(pin).create(ready)
      if (hostKey) return reply({ pin, hostKey }, cors)
    }
    return fail('too-many', cors)
  }

  const match = /^\/games\/([^/]+)(\/ws|\/stats)?$/.exec(pathname)
  if (request.method !== 'GET' || !match) return missing(cors)
  const [, pin, tail] = match
  const socket = tail === '/ws'
  if (socket && request.headers.get('Upgrade') !== 'websocket') return missing(cors)
  if (tail === '/stats') {
    const stats = local && isPin(pin) ? await game(pin).stats(token) : null
    return stats ? reply(stats, cors) : missing(cors)
  }
  const refuse = (code) => (socket ? turnAway(code) : fail(code, cors))
  if (await lobby.blocked(ip)) return refuse('too-many')
  if (!isPin(pin) || !(await game(pin).exists())) {
    await lobby.miss(ip)
    return refuse('bad-pin')
  }
  return socket ? game(pin).fetch(request) : reply({ open: true }, cors)
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request.headers.get('Origin'), env.ORIGINS)
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    try {
      return await route(request, env, cors)
    } catch (e) {
      // No request data in the log: it could hold an address or a name.
      console.error(e?.name, e?.message)
      return missing(cors)
    }
  },
}
