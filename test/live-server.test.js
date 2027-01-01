// The game server without Cloudflare: a map stands in for SQLite and plain objects for sockets.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CODE_TRIES, GAME_HOURS, MAX_PLAYERS, MAX_SHAPE, TOKEN_HOURS } from '../src/live/protocol.js'
import { KEY_TRIES, SENDS, auth, signInMode, teacherKey } from '../server/src/auth.js'
import { refusal } from '../server/deploy.mjs'
import { MAX_STRIKES, createGame, prepareGame } from '../server/src/game.js'
import { corsHeaders, isLocalHost, readJson } from '../server/src/http.js'
import { counter } from '../server/src/limits.js'
import { newKey, newPin } from '../server/src/secret.js'

function memory() {
  const map = new Map()
  let writes = []
  return {
    map,
    written: () => writes.splice(0),
    get: (k) => (map.has(k) ? JSON.parse(map.get(k)) : undefined),
    entries: (p) => [...map].filter(([k]) => k.startsWith(p)).map(([k, v]) => [k, JSON.parse(v)]),
    put(k, v) { writes.push(k); map.set(k, JSON.stringify(v)) },
    delete(k) { writes.push(k); map.delete(k) },
    clear: () => map.clear(),
  }
}

const clock = () => {
  let t = 1_000_000
  const now = () => t
  now.pass = (ms) => { t += ms }
  return now
}

// ---- sign-in ----

const dev = { dev: true, ip: 'a' }
const signIn = async (a, email, more = dev) => {
  const { code } = await a.start({ ...more, email })
  return a.verify({ ...more, email, code })
}

test('a code gives a token once; only hashes are kept', async () => {
  const store = memory()
  const a = auth(store, clock())
  const { code } = await a.start({ ...dev, email: ' Ucitel@Example.com ' })
  assert.match(code, /^\d{6}$/)
  const out = await a.verify({ ...dev, email: 'ucitel@example.com', code })
  assert.ok(await a.teacher({ ...dev, token: out.token }))
  assert.deepEqual(await a.verify({ ...dev, email: 'ucitel@example.com', code }), { error: 'bad-code' })
  const kept = JSON.stringify([...store.map])
  for (const secret of ['example.com', code, out.token]) assert.ok(!kept.includes(secret), secret)
})

test('bad address, bad code, too many tries, old code, old token', async () => {
  const now = clock()
  const a = auth(memory(), now)
  for (const email of [undefined, '', 'a', 'a@b', 5, `${'x'.repeat(260)}@example.com`])
    assert.deepEqual(await a.start({ ...dev, email }), { error: 'bad-email' })
  const email = 'a@example.com'
  const { code } = await a.start({ ...dev, email })
  const wrong = code === '000000' ? '000001' : '000000'
  for (let n = 0; n < CODE_TRIES; n++) assert.deepEqual(await a.verify({ ...dev, email, code: wrong }), { error: 'bad-code' })
  assert.deepEqual(await a.verify({ ...dev, email, code }), { error: 'bad-code' })
  const again = await a.start({ ...dev, email })
  now.pass(11 * 60_000)
  assert.deepEqual(await a.verify({ ...dev, email, code: again.code }), { error: 'bad-code' })
  const { token } = await signIn(a, email)
  now.pass(TOKEN_HOURS * 3_600_000)
  assert.equal(await a.teacher({ ...dev, token }), false)
  for (const bad of [undefined, '', 'nothing']) assert.equal(await a.teacher({ ...dev, token: bad }), false)
})

test('sends are limited, the same for an approved and an unapproved address', async () => {
  const now = clock()
  const a = auth(memory(), now)
  const list = { ...dev, teachers: 'yes@example.com' }
  for (const email of ['yes@example.com', 'no@example.com']) {
    for (let n = 0; n < SENDS; n++) assert.ok(!(await a.start({ ...list, email })).error, email)
    assert.deepEqual(await a.start({ ...list, email }), { error: 'too-many' })
  }
  now.pass(11 * 60_000)
  assert.ok((await a.start({ ...list, email: 'yes@example.com' })).code)
})

test('only approved addresses get a code; the list is split by commas or spaces, in any case', async () => {
  const a = auth(memory(), clock())
  const list = { ...dev, teachers: ' One@Example.com,two@example.com  three@example.com ' }
  for (const email of ['one@example.com', 'TWO@example.com', 'three@example.com'])
    assert.ok((await signIn(a, email, list)).token, email)
  assert.deepEqual(await a.start({ ...list, email: 'four@example.com' }), {})
  assert.deepEqual(await a.verify({ ...list, email: 'four@example.com', code: '123456' }), { error: 'bad-code' })
})

test('without DEV_LOGIN an empty or missing list lets nobody in; with it and no list anybody', async () => {
  for (const teachers of [undefined, '', ' , '])
    assert.deepEqual(await auth(memory()).start({ dev: false, ip: 'a', teachers, email: 'a@example.com' }), {})
  assert.ok((await auth(memory()).start({ ...dev, email: 'a@example.com' })).code)
  assert.ok((await auth(memory()).start({ dev: false, ip: 'a', teachers: 'a@example.com', email: 'a@example.com' })).code)
})

test('a teacher taken off the list cannot go on with a code or a token', async () => {
  const a = auth(memory(), clock())
  const on = { ...dev, teachers: 'a@example.com' }
  const off = { ...dev, teachers: 'b@example.com' }
  const { token } = await signIn(a, 'a@example.com', on)
  assert.equal(await a.teacher({ ...on, token }), true)
  assert.equal(await a.teacher({ ...off, token }), false)
  const { code } = await a.start({ ...on, email: 'a@example.com' })
  assert.deepEqual(await a.verify({ ...off, email: 'a@example.com', code }), { error: 'bad-code' })
})

// ---- sign-in by TEACHER_KEY, and the deployment ----

const secret = 'spolecny-klic-2027'
const byKey = (more) => ({ dev: false, teachers: 'a@example.com b@example.com', key: secret, ip: '1', ...more })

test('which way to sign in: a code locally with DEV_LOGIN, else a long enough key, else none', () => {
  assert.equal(signInMode({ DEV_LOGIN: '1', TEACHER_KEY: secret }, true), 'code')
  assert.equal(signInMode({ DEV_LOGIN: '1', TEACHER_KEY: secret }, false), 'off')
  for (const DEV_LOGIN of [undefined, '', '0']) assert.equal(signInMode({ DEV_LOGIN, TEACHER_KEY: secret }, false), 'key')
  for (const TEACHER_KEY of [undefined, '', 'x'.repeat(11), `  ${'x'.repeat(11)}  `])
    assert.equal(signInMode({ TEACHER_KEY }, true), 'off')
  assert.equal(teacherKey({ TEACHER_KEY: ` ${'x'.repeat(12)}\n` }), 'x'.repeat(12))
})

test('the key signs in approved addresses only; a wrong key and a stranger get the same answer', async () => {
  const store = memory()
  const a = auth(store, clock())
  const ok = await a.verifyKey(byKey({ email: 'A@example.com', code: ` ${secret} ` }))
  assert.ok(await a.teacher({ dev: false, teachers: 'a@example.com', token: ok.token }))
  for (const more of [{ email: 'a@example.com', code: 'wrong' }, { email: 'x@example.com', code: secret },
    { email: 'a@example.com' }, { code: secret }, { email: 'a@example.com', code: secret, teachers: '' }])
    assert.deepEqual(await a.verifyKey(byKey(more)), { error: 'bad-code' }, JSON.stringify(more))
  const kept = JSON.stringify([...store.map])
  for (const plain of [secret, ok.token, 'example.com']) assert.ok(!kept.includes(plain), plain)
})

test('wrong keys are limited per address, kept over a restart, and per IP', async () => {
  const now = clock()
  const store = memory()
  const a = auth(store, now)
  for (let n = 0; n < KEY_TRIES; n++) await a.verifyKey(byKey({ email: 'a@example.com', code: 'wrong', ip: `n${n}` }))
  const again = auth(store, now)
  assert.deepEqual(await again.verifyKey(byKey({ email: 'a@example.com', code: secret })), { error: 'too-many' })
  assert.ok((await again.verifyKey(byKey({ email: 'b@example.com', code: secret }))).token)
  now.pass(10 * 60_000 + 1)
  assert.ok((await again.verifyKey(byKey({ email: 'a@example.com', code: secret }))).token)
  for (let n = 0; n < KEY_TRIES; n++) await again.verifyKey(byKey({ email: `s${n}@example.com`, code: 'wrong', ip: '9' }))
  assert.deepEqual(await again.verifyKey(byKey({ email: 'a@example.com', code: secret, ip: '9' })), { error: 'too-many' })
  assert.ok((await again.verifyKey(byKey({ email: 'a@example.com', code: secret, ip: '8' }))).token)
})

const config = readFileSync(new URL('../server/wrangler.jsonc', import.meta.url), 'utf8')

test('the deployment holds our origin, the EU, no logs and no secret', () => {
  const c = JSON.parse(config.replace(/^\s*\/\/.*$/gm, ''))
  assert.deepEqual(c.vars, { ORIGINS: 'https://rschone.github.io', JURISDICTION: 'eu' })
  assert.deepEqual([c.workers_dev, c.preview_urls, c.logpush, c.send_metrics], [true, false, false, false])
  assert.deepEqual([c.observability.enabled, c.observability.logs.enabled, c.observability.logs.invocation_logs,
    c.observability.traces.enabled], [false, false, false, false])
})

test('no deployment with DEV_LOGIN or an option that could bring it', () => {
  assert.equal(refusal([], {}, config), null)
  assert.equal(refusal(['--dry-run', '--outdir', 'x'], {}, config), null)
  for (const [args, env, text] of [[[], { DEV_LOGIN: '1' }, config], [[], { DEV_LOGIN: '' }, config],
    [['--var', 'DEV_LOGIN:1'], {}, config], [[], {}, '{"vars":{"DEV_LOGIN":"1"}}']])
    assert.match(refusal(args, env, text), /DEV_LOGIN/)
  for (const args of [['--var', 'X:1'], ['--keep-vars'], ['--env', 'x'], ['--config', 'x']])
    assert.ok(refusal(args, {}, config), args[0])
})

// ---- HTTP helpers ----

test('only local hosts, only listed origins, limited bodies', async () => {
  for (const host of ['localhost', '127.0.0.1', '10.0.0.5', '192.168.1.20', '172.16.0.1', '172.31.255.255', '[::1]'])
    assert.ok(isLocalHost(host), host)
  for (const host of ['example.com', '8.8.8.8', '172.32.0.1', '192.169.0.1', '10.example.com', '127.0.0.1.example.com'])
    assert.ok(!isLocalHost(host), host)
  assert.equal(corsHeaders('http://a', 'http://a,http://b')['Access-Control-Allow-Origin'], 'http://a')
  for (const [origin, list] of [['http://c', 'http://a'], [null, 'http://a'], ['http://a', undefined]])
    assert.equal(corsHeaders(origin, list)['Access-Control-Allow-Origin'], undefined)
  const post = (body) => new Request('http://localhost/', { method: 'POST', body })
  assert.deepEqual(await readJson(post('{"a":1}'), 100), { body: { a: 1 } })
  assert.deepEqual(await readJson(post('nonsense'), 100), { body: {} })
  assert.deepEqual(await readJson(post('x'.repeat(101)), 100), { error: 'too-big' })
})

test('PINs and counters', () => {
  for (let n = 0; n < 200; n++) assert.match(newPin(), /^[1-9]\d{5}$/)
  const now = clock()
  const c = counter(2, 1000, now)
  assert.deepEqual([c.hit('a'), c.hit('a'), c.blocked('a'), c.blocked('b'), c.hit('a')], [true, true, true, false, false])
  now.pass(1000)
  assert.equal(c.blocked('a'), false)
})

// ---- a game ----

const russia = { lines: [], polys: [[[[30, 50], [100, 50], [100, 70], [30, 70], [30, 50]]]] }
const base = { map: null, names: false, explain: '', seconds: 20 }
const set = {
  v: 1,
  title: 'Zkouška',
  questions: [
    { ...base, id: 'g', type: 'globe', text: 'Najdi Rusko.', target: { name: 'Rusko', kind: 'country', lat: 60, lon: 90 }, full: 100, zero: 1000 },
    { ...base, id: 'c', type: 'choice', text: 'Vyber.', options: [{ text: 'správně' }, { text: 'špatně' }], correct: 0 },
  ],
}

test('a game is made only of a valid set, known options and safe shapes', () => {
  const ok = prepareGame({ set, shapes: { g: russia, c: russia, x: russia }, options: { speed: true, seconds: 0 } })
  assert.deepEqual([Object.keys(ok.shapes), ok.speed, ok.seconds], [['g'], true, 0])
  assert.deepEqual([prepareGame({ set }).speed, prepareGame({ set }).seconds], [false, null])
  for (const body of [{}, { set: { v: 1 } }, { set, options: { seconds: 5 } }, { set, options: { speed: 'yes' } },
    { set, shapes: [] }, { set, shapes: { g: { lines: [[[999, 0]]] } } }])
    assert.deepEqual(prepareGame(body), { error: 'bad-set' }, JSON.stringify(body).slice(0, 80))
  const huge = { lines: [Array.from({ length: MAX_SHAPE / 8 }, () => [10.123, 10.123])] }
  assert.deepEqual(prepareGame({ set, shapes: { g: huge } }), { error: 'too-big' })
})

async function room({ options, shapes = { g: russia } } = {}) {
  const now = clock()
  const store = memory()
  const sockets = []
  const peers = () => sockets.filter((p) => p.role && !p.closed)
  let game = createGame(store, { now, peers })
  const hostKey = await game.create(prepareGame({ set, shapes, options }))
  function socket() {
    const peer = { sent: [], send: (m) => peer.sent.push(m), close: () => { peer.closed = true }, save() {} }
    peer.say = (message) => game.receive(peer, typeof message === 'string' ? message : JSON.stringify(message))
    peer.event = (event) => peer.say({ type: 'event', event })
    peer.last = (type) => peer.sent.findLast((m) => m.type === type)
    peer.view = () => peer.last('view')?.view
    sockets.push(peer)
    return peer
  }
  const host = socket()
  await host.say({ type: 'host', key: hostKey })
  async function join(name, key = newKey()) {
    const peer = socket()
    await peer.say({ type: 'join', name, key })
    peer.key = key
    peer.pid = peer.last('welcome')?.id
    return peer
  }
  const drop = (peer) => { peer.closed = true; game.dropped() }
  const restart = () => { game = createGame(store, { now, peers }) }
  const count = () => sockets.forEach((p) => { p.sent.length = 0 })
  return { now, store, host, hostKey, socket, join, drop, restart, count, get game() { return game } }
}
const at = (question, lat, lon) => ({ type: 'answer', question, answer: { lat, lon } })
const option = (question, n) => ({ type: 'answer', question, answer: { option: n } })

test('a taken PIN is not taken again', async () => {
  const r = await room()
  assert.equal(await r.game.create(prepareGame({ set })), false)
})

test('welcome, names, and what is no hello', async () => {
  const r = await room()
  const a = await r.join('  Anna ')
  const b = await r.join('Anna')
  assert.deepEqual([a.last('welcome').name, b.last('welcome').name], ['Anna', 'Anna 2'])
  assert.deepEqual(a.view().players, [{ id: a.pid, name: 'Anna' }])
  assert.deepEqual(r.host.view().online, [a.pid, b.pid])
  const c = await r.join('  ')
  assert.deepEqual([c.last('error').code, c.closed], ['bad-name', true])
  for (const [message, code] of [[{ type: 'host', key: newKey() }, 'bad-key'], [{ type: 'rejoin', id: a.pid, key: newKey() }, 'bad-key'],
    [{ type: 'rejoin', id: 'pnobody', key: a.key }, 'bad-key']]) {
    const s = r.socket()
    await s.say(message)
    assert.equal(s.last('error').code, code)
  }
  const early = r.socket()
  await early.event({ type: 'start' })
  assert.deepEqual([early.sent, r.host.view().phase], [[], 'lobby'])
})

test('one socket is one child, and a join repeated with its key is the same child', async () => {
  const r = await room()
  const s = r.socket()
  const key = newKey()
  await Promise.all([s.say({ type: 'join', name: 'Anna', key }), s.say({ type: 'join', name: 'Bára', key: newKey() })])
  assert.equal(r.host.view().players.length, 1)
  const again = await r.join('Anna', key)
  assert.deepEqual([again.pid, again.last('welcome').name, s.closed, r.host.view().players.length],
    [s.last('welcome').id, 'Anna', true, 1])
})

test('a full game takes nobody else', async () => {
  const r = await room()
  for (let i = 0; i < MAX_PLAYERS; i++) await r.join(`d${i}`)
  assert.equal((await r.join('one more')).last('error').code, 'full')
})

test('an answer writes one row, reaches the sender and the host, and nobody learns the solution early', async () => {
  const r = await room()
  const [a, b] = [await r.join('A'), await r.join('B')]
  await r.host.event({ type: 'start' })
  r.count()
  r.store.written()
  await a.event(at('g', 60, 90))
  assert.deepEqual(r.store.written(), [`answer:g:${a.pid}`])
  assert.deepEqual([a.sent.length, r.host.sent.length, b.sent.length], [1, 1, 0])
  assert.equal(r.host.view().answers, null)
  for (const s of [a, r.host]) assert.ok(!/target|solution":\{/.test(JSON.stringify(s.view())))
  await a.event(at('g', 0, 0))
  await a.event({ ...at('g', 60, 90), player: b.pid })
  await b.event(at('c', 1, 1))
  assert.deepEqual(r.host.view().answered, [a.pid])
})

test('everybody connected has answered: revealed, and the shape counts', async () => {
  const r = await room()
  const [a, b, c] = [await r.join('A'), await r.join('B'), await r.join('C')]
  await r.host.event({ type: 'start' })
  r.drop(c)
  assert.deepEqual(r.host.view().online, [a.pid, b.pid])
  // Far from the label point of the target, but inside its shape.
  await a.event(at('g', 55, 40))
  await b.event(at('g', 0, 0))
  assert.equal(b.view().phase, 'reveal')
  assert.equal(a.view().answers[a.pid].result.inside, true)
  assert.deepEqual(Object.keys(b.view().answers), [b.pid])
})

test('a child may not run the game, the host may not answer, and unknown things change nothing', async () => {
  const r = await room()
  const [a, b] = [await r.join('A'), await r.join('B')]
  await a.event({ type: 'start' })
  await a.say({ type: 'close' })
  await a.event({ type: 'leave', id: b.pid })
  await r.host.event({ type: 'leave', id: 'pnobody' })
  await r.host.event({ type: 'join', player: { id: 'x' } })
  assert.deepEqual([r.host.view().phase, r.host.view().players.length], ['lobby', 2])
  await r.host.event({ type: 'start' })
  await a.event({ type: 'reveal' })
  await r.host.event(at('g', 1, 1))
  assert.deepEqual([r.host.view().phase, r.host.view().answered], ['question', []])
})

test('time up reveals by itself, an answer after it does not count', async () => {
  const r = await room()
  const [a, b] = [await r.join('A'), await r.join('B')]
  await r.host.event({ type: 'start' })
  assert.equal(r.game.deadline(), r.now() + 21_000)
  r.now.pass(20_999)
  r.game.alarm()
  assert.equal(r.host.view().phase, 'question')
  r.now.pass(2)
  await a.event(at('g', 60, 90))
  assert.deepEqual(r.host.view().answered, [])
  r.game.alarm()
  assert.equal(b.view().phase, 'reveal')
  assert.equal(r.game.deadline(), r.now() - 21_001 + GAME_HOURS * 3_600_000)
})

test('no limit: only the end of the day is waited for', async () => {
  const r = await room({ options: { seconds: 0 } })
  await r.join('A')
  await r.host.event({ type: 'start' })
  assert.equal(r.game.deadline(), r.now() + GAME_HOURS * 3_600_000)
})

test('a dropped child and host come back, also after a restart', async () => {
  const r = await room()
  const [a, b] = [await r.join('A'), await r.join('B')]
  await r.host.event({ type: 'start' })
  await a.event(at('g', 60, 90))
  r.drop(a)
  r.drop(r.host)
  r.restart()
  const host = r.socket()
  await host.say({ type: 'host', key: r.hostKey })
  assert.deepEqual([host.view().phase, host.view().answered], ['question', [a.pid]])
  const back = r.socket()
  await back.say({ type: 'rejoin', id: a.pid, key: a.key })
  assert.deepEqual(back.view().mine, { lat: 60, lon: 90 })
  await b.event(at('g', 0, 0))
  assert.equal(back.view().standings[0].points, 1000)
})

test('a removed child stays out, one who left may come again, and the last one waited for reveals', async () => {
  const r = await room()
  const [a, b, c] = [await r.join('A'), await r.join('B'), await r.join('C')]
  await r.host.event({ type: 'start' })
  await a.event(at('g', 60, 90))
  await r.host.event({ type: 'leave', id: b.pid })
  assert.deepEqual([b.last('closed').reason, b.closed, r.host.view().phase], ['removed', true, 'question'])
  for (const hello of [{ type: 'rejoin', id: b.pid, key: b.key }, { type: 'join', name: 'B', key: b.key }]) {
    const s = r.socket()
    await s.say(hello)
    assert.equal(s.last('closed').reason, 'removed')
  }
  await c.event({ type: 'leave' })
  assert.deepEqual([c.closed, r.host.view().phase], [true, 'reveal'])
  assert.ok((await r.join('C', c.key)).pid)
})

test('a child joins late, not after the end', async () => {
  const r = await room()
  await r.join('A')
  await r.host.event({ type: 'start' })
  const late = await r.join('Pozdě')
  assert.equal(late.view().phase, 'question')
  await r.host.event({ type: 'end' })
  assert.equal((await r.join('Po konci')).last('error').code, 'ended')
})

test('close and expiry delete everything and say why', async () => {
  for (const [how, reason] of [[(r) => r.host.say({ type: 'close' }), 'ended'],
    [(r) => { r.now.pass(GAME_HOURS * 3_600_000); r.game.alarm() }, 'expired']]) {
    const r = await room()
    const a = await r.join('A')
    await how(r)
    assert.deepEqual([a.last('closed').reason, r.host.last('closed').reason, a.closed], [reason, reason, true])
    assert.deepEqual([r.store.map.size, r.game.exists(), r.game.deadline()], [0, false, null])
    assert.equal((await r.join('B')).last('error').code, 'bad-pin')
  }
})

test('nonsense is ignored and, repeated, closes; so does a flood', async () => {
  const r = await room()
  const a = await r.join('A')
  for (let i = 1; i < MAX_STRIKES; i++) await a.say(i % 2 ? 'nonsense' : 'x'.repeat(5000))
  assert.ok(!a.closed)
  await a.say('{"type":"dance"}')
  assert.ok(a.closed)
  const b = await r.join('B')
  for (let i = 0; i < 100 && !b.closed; i++) await b.event({ type: 'leave', id: 'x' })
  assert.ok(b.closed)
})
