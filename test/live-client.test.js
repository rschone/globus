import test from 'node:test'
import assert from 'node:assert/strict'
import { api, connect, saved } from '../src/live/client.js'

const PIN = '123456'

function world() {
  let time = 1000
  let next = 0
  const timers = new Map()
  const sockets = []
  const items = new Map()
  const storage = { getItem: (k) => items.get(k) ?? null, setItem: (k, v) => items.set(k, v), removeItem: (k) => items.delete(k) }
  class Socket {
    constructor(url) { Object.assign(this, { url, sent: [], readyState: 0, closed: false }); sockets.push(this) }
    send(text) { this.sent.push(JSON.parse(text)) }
    close() { this.closed = true; this.readyState = 3 }
    // what the server does
    up() { this.readyState = 1; this.onopen?.() }
    say(message) { this.onmessage?.({ data: JSON.stringify(message) }) }
    down() { this.readyState = 3; this.onclose?.() }
  }
  const target = () => {
    const on = {}
    return {
      addEventListener: (k, fn) => { (on[k] ??= new Set()).add(fn) },
      removeEventListener: (k, fn) => on[k]?.delete(fn),
      fire: (k) => [...(on[k] ?? [])].forEach((fn) => fn()),
      count: () => Object.values(on).reduce((n, s) => n + s.size, 0),
    }
  }
  const w = {
    sockets, storage, window: target(), document: target(), answer: { open: true }, fetched: [],
    get socket() { return sockets.at(-1) },
    now: () => time,
    setTimeout: (fn, ms) => { timers.set(++next, { fn, at: time + ms }); return next },
    clearTimeout: (id) => timers.delete(id),
    fetch: async (url) => { w.fetched.push(url); return { ok: !w.answer.error, json: async () => w.answer } },
    pass(ms) {
      const until = time + ms
      for (;;) {
        const due = [...timers].filter(([, t]) => t.at <= until).sort((a, b) => a[1].at - b[1].at)[0]
        if (!due) break
        timers.delete(due[0])
        time = due[1].at
        due[1].fn()
      }
      time = until
    },
    join(hello = { type: 'join', name: 'Ola' }, pin = PIN) {
      const channel = connect('http://x:8787', pin, hello, { WebSocket: Socket, storage, now: w.now, setTimeout: w.setTimeout, clearTimeout: w.clearTimeout, fetch: w.fetch, window: w.window, document: w.document })
      const log = []
      const views = []
      channel.onStatus((status, code) => log.push(code ? `${status}:${code}` : status))
      channel.subscribe((view, more) => views.push([view, more]))
      w.pass(0)
      return { channel, log, views }
    },
  }
  return w
}

const welcome = (w) => w.socket.say({ type: 'welcome', role: 'player', id: 'p1', key: 'secretkey1', name: 'Ola 2', now: w.now() + 500 })
const question = (id = 'q1', mine = null) => ({ type: 'view', view: { phase: 'question', question: { id }, mine } })
const show = (w, message) => w.socket.say({ ...message, now: w.now() + 500 })
const answer = { type: 'answer', player: 'p1', question: 'q1', answer: { option: 2 } }
const answers = (socket) => socket.sent.filter((m) => m.event?.type === 'answer')

test('joins, keeps the place and gives views with the clock offset', () => {
  const w = world()
  const { channel, log, views } = w.join()
  assert.equal(w.socket.url, `ws://x:8787/games/${PIN}/ws`)
  w.socket.up()
  const { key, ...sent } = w.socket.sent[0]
  assert.deepEqual(sent, { type: 'join', name: 'Ola' })
  assert.match(key, /^[A-Za-z0-9_-]{22}$/)
  welcome(w)
  show(w, question())
  assert.deepEqual(log, ['connecting', 'connecting', 'open'])
  assert.deepEqual(channel.me, { role: 'player', id: 'p1', name: 'Ola 2' })
  assert.deepEqual(views[0][1], { offset: 500 })
  assert.deepEqual(saved(w.storage), { pin: PIN, role: 'player', key: 'secretkey1', id: 'p1', name: 'Ola 2' })
  const late = []
  channel.subscribe((v) => late.push(v))
  assert.equal(late.length, 1)
})

test('reconnects with growing waits, at most 5 s, and rejoins', () => {
  const w = world()
  const { log } = w.join()
  w.socket.up()
  welcome(w)
  for (const wait of [250, 500, 1000, 2000, 4000, 5000, 5000]) {
    const before = w.sockets.length
    w.socket.down()
    w.pass(wait - 1)
    assert.equal(w.sockets.length, before, `${wait}`)
    w.pass(1)
    assert.equal(w.sockets.length, before + 1, `${wait}`)
  }
  w.socket.up()
  assert.deepEqual(w.socket.sent, [{ type: 'rejoin', id: 'p1', key: 'secretkey1' }])
  welcome(w)
  assert.equal(log.at(-1), 'open')
  w.socket.down()
  const before = w.sockets.length
  w.pass(250)
  assert.equal(w.sockets.length, before + 1)
})

test('a server that says nothing is given up after 10 s', () => {
  const w = world()
  const { log } = w.join()
  w.socket.up()
  w.pass(10_000)
  assert.equal(log.at(-1), 'lost')
  assert.ok(w.sockets[0].closed)
  w.pass(250)
  assert.equal(w.sockets.length, 2)
})

test('a reload takes up the same place', () => {
  const w = world()
  w.join()
  w.socket.up()
  welcome(w)
  const { channel } = w.join(null)
  assert.deepEqual(channel.me, { role: 'player', id: 'p1', name: 'Ola 2' })
  w.socket.up()
  assert.deepEqual(w.socket.sent, [{ type: 'rejoin', id: 'p1', key: 'secretkey1' }])
})

test('without a kept place, or with a bad PIN, nothing connects', () => {
  const w = world()
  assert.deepEqual(w.join(null).log, ['connecting', 'closed:bad-key'])
  assert.deepEqual(w.join({ type: 'host' }).log, ['connecting', 'closed:bad-key'])
  assert.deepEqual(w.join(undefined, '12').log, ['connecting', 'closed:bad-pin'])
  assert.equal(w.sockets.length, 0)
})

test('an answer sent while the line is down goes after reconnecting, if that question still runs', () => {
  for (const [then, count] of [[question(), 1], [question('q2'), 0], [{ type: 'view', view: { phase: 'reveal', question: { id: 'q1' } } }, 0], [question('q1', { option: 2 }), 0], [question('q1', { option: 1 }), 1]]) {
    const w = world()
    const { channel } = w.join()
    w.socket.up()
    welcome(w)
    show(w, question())
    w.socket.down()
    assert.equal(channel.send(answer), true)
    assert.equal(channel.send({ type: 'reveal' }), false)
    w.pass(250)
    w.socket.up()
    welcome(w)
    show(w, then)
    show(w, then)
    assert.equal(answers(w.socket).length, count, JSON.stringify(then.view))
  }
})

test('an answer into a dead line is sent again, one that arrived is not', () => {
  for (const [mine, count] of [[null, 1], [{ option: 2 }, 0]]) {
    const w = world()
    const { channel } = w.join()
    w.socket.up()
    welcome(w)
    show(w, question())
    channel.send(answer)
    assert.equal(answers(w.socket).length, 1)
    show(w, question())
    assert.equal(answers(w.socket).length, 1)
    w.socket.down()
    w.pass(250)
    w.socket.up()
    welcome(w)
    show(w, question('q1', mine))
    assert.equal(answers(w.socket).length, count)
  }
})

test('comes back at once when online or visible again', () => {
  const w = world()
  const { log } = w.join()
  w.socket.up()
  welcome(w)
  w.window.fire('offline')
  assert.equal(log.at(-1), 'lost')
  w.window.fire('online')
  assert.equal(w.sockets.length, 2)
  w.socket.up()
  welcome(w)
  w.document.visibilityState = 'hidden'
  w.socket.down()
  w.document.fire('visibilitychange')
  assert.equal(w.sockets.length, 2)
  w.document.visibilityState = 'visible'
  w.document.fire('visibilitychange')
  assert.equal(w.sockets.length, 3)
  w.socket.up()
  welcome(w)
  w.socket.readyState = 3
  w.document.fire('visibilitychange')
  assert.equal(log.at(-1), 'lost')
})

test('removed, ended and refused are final', () => {
  for (const [message, last, keeps] of [
    [{ type: 'closed', reason: 'removed' }, 'closed:removed', false],
    [{ type: 'closed', reason: 'expired' }, 'closed:expired', false],
    [{ type: 'error', code: 'bad-key' }, 'closed:bad-key', false],
    [{ type: 'error', code: 'full' }, 'closed:full', true],
  ]) {
    const w = world()
    const { channel, log } = w.join()
    w.socket.up()
    welcome(w)
    w.socket.say(message)
    w.socket.down()
    w.pass(60_000)
    assert.equal(log.at(-1), last)
    assert.equal(w.sockets.length, 1)
    assert.equal(Boolean(saved(w.storage)), keeps, last)
    assert.equal(channel.send(answer), false)
    assert.equal(w.window.count() + w.document.count(), 0)
  }
})

test('a game that is gone stops the retries', async () => {
  const w = world()
  const { log } = w.join()
  w.answer = { error: 'bad-pin' }
  w.socket.down()
  w.pass(250)
  w.socket.down()
  await new Promise((r) => setImmediate(r))
  assert.equal(log.at(-1), 'closed:bad-pin')
  w.pass(60_000)
  assert.equal(w.sockets.length, 2)
})

test('close keeps the place, leave gives it up', () => {
  const w = world()
  const first = w.join()
  w.socket.up()
  welcome(w)
  first.channel.close()
  assert.ok(saved(w.storage))
  const second = w.join(null)
  w.socket.up()
  welcome(w)
  second.channel.leave()
  assert.deepEqual(w.socket.sent.at(-1), { type: 'event', event: { type: 'leave' } })
  assert.equal(saved(w.storage), null)
  w.pass(60_000)
  assert.equal(w.sockets.length, 2)
})

test('the host says hello with the stored key and can delete the game', async () => {
  const w = world()
  const calls = []
  const replies = { '/auth/verify': { token: 't0k', expires: 10_000 }, '/games': { pin: PIN, hostKey: 'hostkey123' } }
  const server = api('http://x:8787', { storage: w.storage, now: w.now, fetch: async (url, init) => { calls.push([url, init]); return { ok: true, json: async () => replies[new URL(url).pathname] } } })
  await server.verify('a@b.cz', '123456')
  assert.equal(server.token(), 't0k')
  assert.deepEqual(await server.create(undefined, { set: {}, shapes: {}, options: {} }), { pin: PIN, hostKey: 'hostkey123' })
  assert.equal(calls[1][1].headers.Authorization, 'Bearer t0k')
  const { channel } = w.join({ type: 'host' })
  w.socket.up()
  assert.deepEqual(w.socket.sent, [{ type: 'host', key: 'hostkey123' }])
  w.socket.say({ type: 'welcome', role: 'host', now: 0 })
  channel.send({ type: 'start' })
  channel.send({ type: 'close' })
  assert.deepEqual(w.socket.sent.slice(1), [{ type: 'event', event: { type: 'start' } }, { type: 'close' }])
  w.pass(20_000)
  assert.equal(server.token(), null)
})

test('the API rejects with a code', async () => {
  const reply = (body, ok = false) => api('http://x', { storage: world().storage, fetch: async () => ({ ok, json: async () => body }) })
  await assert.rejects(reply({ error: 'bad-code' }).verify('a@b.cz', '1'), { code: 'bad-code' })
  await assert.rejects(reply(null).start('a@b.cz'), { code: 'server' })
  await assert.rejects(api('http://x', { fetch: async () => { throw new TypeError('down') } }).start('a@b.cz'), { code: 'offline' })
  await assert.rejects(reply({ open: true }, true).exists('12'), { code: 'bad-pin' })
  assert.deepEqual(await reply({ open: true }, true).exists(PIN), { open: true })
  assert.equal(saved({ getItem: () => { throw new Error('blocked') } }), null)
})

test('a join whose welcome was lost is repeated with the same key, kept before it is sent', () => {
  const w = world()
  w.join()
  w.socket.up()
  const { key } = w.socket.sent[0]
  assert.deepEqual(saved(w.storage), { pin: PIN, role: 'player', key, name: 'Ola' })
  w.socket.down()
  w.pass(250)
  w.socket.up()
  assert.deepEqual(w.socket.sent, [{ type: 'join', name: 'Ola', key }])
  // a reload, and the name typed once more
  for (const hello of [null, { type: 'join', name: 'Ola' }]) {
    const { channel } = w.join(hello)
    assert.equal(channel.me, null)
    w.socket.up()
    assert.deepEqual(w.socket.sent, [{ type: 'join', name: 'Ola', key }])
  }
  w.socket.say({ type: 'welcome', role: 'player', id: 'p1', name: 'Ola', now: 0 })
  w.socket.down()
  w.pass(250)
  w.socket.up()
  assert.deepEqual(w.socket.sent, [{ type: 'rejoin', id: 'p1', key }])
})

test('the same name on another phone, or after a removal, comes with another key', () => {
  const keys = [world(), world()].map((w) => {
    w.join()
    w.socket.up()
    return w.socket.sent[0].key
  })
  assert.notEqual(keys[0], keys[1])
  const w = world()
  w.join()
  w.socket.up()
  const first = w.socket.sent[0].key
  welcome(w)
  w.socket.say({ type: 'closed', reason: 'removed' })
  assert.equal(saved(w.storage), null)
  w.join()
  w.socket.up()
  assert.notEqual(w.socket.sent[0].key, first)
})

// ---------- teachers and the administrator ----------

/** A fake server: `routes` maps "METHOD /path" to a body, or to `[status, body]`. */
function account(routes, { now = () => 1000 } = {}) {
  const calls = []
  const storage = world().storage
  const server = api('http://x', {
    storage, now,
    fetch: async (url, init = {}) => {
      const method = init.method ?? 'GET'
      const path = new URL(url).pathname
      calls.push({ method, path, url, auth: init.headers?.Authorization, body: init.body && JSON.parse(init.body) })
      const found = routes[`${method} ${path}`] ?? [404, { error: 'server' }]
      const [status, body] = Array.isArray(found) ? found : [200, found]
      return { ok: status < 400, json: async () => body }
    },
  })
  return { server, calls, storage }
}
const signIn = (role) => ({ 'POST /auth/verify': { token: 'tok', expires: 5000, role } })

test('the role is kept with the sign-in and goes with it', async () => {
  let time = 1000
  const { server } = account(signIn('admin'), { now: () => time })
  assert.equal(server.role(), null)
  await server.verify('a@b.cz', 'KEY')
  assert.equal(server.role(), 'admin')
  server.signOut()
  assert.equal(server.role(), null)
  await server.verify('a@b.cz', 'KEY')
  time = 6000
  assert.equal(server.role(), null)
})

test('me asks with the token; a sign-in the server ended is forgotten', async () => {
  const routes = { ...signIn('admin'), 'GET /me': { role: 'teacher', email: 'a@b.cz' } }
  const { server, calls } = account(routes)
  await server.verify('a@b.cz', 'KEY')
  assert.equal((await server.me()).role, 'teacher')
  assert.deepEqual([calls.at(-1).method, calls.at(-1).auth], ['GET', 'Bearer tok'])
  assert.equal(server.role(), 'teacher')
  routes['GET /me'] = [401, { error: 'login' }]
  await assert.rejects(server.me(), { code: 'login' })
  assert.equal(server.token(), null)
})

test('the administrator lists, adds, renews and removes; no e-mail goes in an address', async () => {
  const teacher = { id: 'ID1', email: 'u@skola.cz', added: 1, seen: null }
  const { server, calls } = account({
    ...signIn('admin'),
    'GET /teachers': { teachers: [teacher] },
    'POST /teachers': { teacher, key: 'AAAA' },
    'POST /teachers/ID1/key': { key: 'BBBB' },
    'DELETE /teachers/ID1': { ok: true },
  })
  await server.verify('a@b.cz', 'KEY')
  assert.deepEqual(await server.teachers(), [teacher])
  assert.equal((await server.addTeacher('u@skola.cz')).key, 'AAAA')
  assert.equal((await server.renewKey('ID1')).key, 'BBBB')
  await server.removeTeacher('ID1')
  assert.deepEqual(calls.slice(1).map((c) => [c.method, c.path, c.auth]), [
    ['GET', '/teachers', 'Bearer tok'], ['POST', '/teachers', 'Bearer tok'],
    ['POST', '/teachers/ID1/key', 'Bearer tok'], ['DELETE', '/teachers/ID1', 'Bearer tok'],
  ])
  assert.deepEqual(calls[2].body, { email: 'u@skola.cz' })
  assert.ok(calls.every((c) => !c.url.includes('@')))
})

test('refused as administrator: signed in as a teacher from then on, or not at all', async () => {
  const routes = { ...signIn('admin'), 'GET /teachers': [403, { error: 'not-admin' }], 'POST /teachers': [409, { error: 'exists' }] }
  const { server } = account(routes)
  await server.verify('a@b.cz', 'KEY')
  await assert.rejects(server.addTeacher('u@skola.cz'), { code: 'exists' })
  assert.equal(server.role(), 'admin')
  await assert.rejects(server.teachers(), { code: 'not-admin' })
  assert.deepEqual([server.token(), server.role()], ['tok', 'teacher'])
  routes['GET /teachers'] = [401, { error: 'login' }]
  await assert.rejects(server.teachers(), { code: 'login' })
  assert.equal(server.token(), null)
})

// ---------- asking for access ----------

test('asking for access needs no sign-in and says whether a key can come by mail', async () => {
  const { server, calls } = account({ 'POST /requests': { ok: true, mail: false } })
  assert.equal((await server.askAccess('u@skola.cz', 'Jana Nová')).mail, false)
  assert.deepEqual([calls[0].method, calls[0].path, calls[0].auth, calls[0].body], ['POST', '/requests', undefined, { email: 'u@skola.cz', name: 'Jana Nová' }])
  assert.ok(!calls[0].url.includes('@'))
})

test('a refused request gives its code', async () => {
  for (const [status, code] of [[429, 'too-many'], [409, 'requests-full'], [400, 'email-accents'], [400, 'bad-teacher-name']]) {
    const { server } = account({ 'POST /requests': [status, { error: code }] })
    await assert.rejects(server.askAccess('u@skola.cz', 'Jana'), { code })
  }
})

test('the sign-in remembers whether mail works', async () => {
  const { server } = account({ 'POST /auth/start': { ok: true, mode: 'key', mail: true } })
  assert.equal(server.mail(), false)
  await server.start('a@b.cz')
  assert.equal(server.mail(), true)
})

test('the administrator lists, approves and refuses requests, and can have a key mailed', async () => {
  const request = { id: 'R1', email: 'u@skola.cz', name: 'Jana', added: 1 }
  const { server, calls } = account({
    ...signIn('admin'),
    'GET /requests': { requests: [request] },
    'POST /requests/R1/approve': { teacher: { id: 'T1' }, sent: true },
    'DELETE /requests/R1': { ok: true },
    'POST /teachers': { teacher: { id: 'T2' }, sent: false, key: 'AAAA', why: 'mail-failed' },
    'POST /teachers/T2/key': { sent: true },
  })
  await server.verify('a@b.cz', 'KEY')
  assert.deepEqual(await server.requests(), [request])
  assert.equal((await server.approve('R1')).sent, true)
  await server.refuse('R1')
  assert.equal((await server.addTeacher('v@skola.cz', { name: 'Petr', send: true })).why, 'mail-failed')
  await server.renewKey('T2', { send: true })
  await server.addTeacher('w@skola.cz')
  assert.deepEqual(calls.slice(1).map((c) => [c.method, c.path, c.auth, c.body]), [
    ['GET', '/requests', 'Bearer tok', undefined], ['POST', '/requests/R1/approve', 'Bearer tok', {}],
    ['DELETE', '/requests/R1', 'Bearer tok', undefined],
    ['POST', '/teachers', 'Bearer tok', { email: 'v@skola.cz', name: 'Petr', send: true }],
    ['POST', '/teachers/T2/key', 'Bearer tok', { send: true }],
    ['POST', '/teachers', 'Bearer tok', { email: 'w@skola.cz' }],
  ])
})
