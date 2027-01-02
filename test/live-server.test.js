// The game server without Cloudflare: a map stands in for SQLite and plain objects for sockets.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CODE_TRIES, GAME_HOURS, MAILS_A_DAY, MAX_PLAYERS, MAX_REQUESTS, MAX_SHAPE, MAX_TEACHERS, REQUEST_DAYS, TOKEN_HOURS } from '../src/live/protocol.js'
import { ADDRESS_TRIES, IP_TRIES, KEY_ALPHABET, PAIR_TRIES, SENDS, ASKS, adminKey, auth, couldSignIn, signInMode } from '../server/src/auth.js'
import { refusal } from '../server/deploy.mjs'
import { BREVO, deliver, mailSetUp, send } from '../server/src/mail.js'
import { MAX_STRIKES, createGame, prepareGame } from '../server/src/game.js'
import { adminRoute, bearer, corsHeaders, isLocalHost, readJson } from '../server/src/http.js'
import { WRONG_PINS_A_MINUTE, counter, network } from '../server/src/limits.js'
import { hash, newKey, newPin } from '../server/src/secret.js'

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
const signIn = async (a, email, who = dev) => {
  const { code } = await a.start({ ...who, email })
  return a.verify({ ...who, email, code })
}

// ---- sign-in with DEV_LOGIN ----

test('a code gives a token once; only hashes are kept', async () => {
  const store = memory()
  const a = auth(store, clock())
  const { code } = await a.start({ ...dev, email: ' Ucitel@Example.com ' })
  assert.match(code, /^\d{6}$/)
  const out = await a.verify({ ...dev, email: 'ucitel@example.com', code })
  assert.equal(out.role, 'admin')
  assert.deepEqual(await a.me({ ...dev, token: out.token }), { role: 'admin' })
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
  assert.equal(await a.me({ ...dev, token }), null)
  for (const bad of [undefined, '', 'nothing']) assert.equal(await a.me({ ...dev, token: bad }), null)
})

test('sends are limited, the same for a known and an unknown address', async () => {
  const now = clock()
  const a = auth(memory(), now)
  const who = { ...dev, admins: 'yes@example.com' }
  for (const email of ['yes@example.com', 'no@example.com']) {
    for (let n = 0; n < SENDS; n++) assert.ok(!(await a.start({ ...who, email })).error, email)
    assert.deepEqual(await a.start({ ...who, email }), { error: 'too-many' })
  }
  now.pass(11 * 60_000)
  assert.ok((await a.start({ ...who, email: 'yes@example.com' })).code)
})

test('with ADMINS only they and the listed teachers get a code; without DEV_LOGIN no code signs in', async () => {
  const a = auth(memory(), clock())
  const who = { ...dev, admins: ' Boss@Example.com, two@example.com ' }
  const boss = await signIn(a, 'boss@EXAMPLE.com', who)
  assert.deepEqual([boss.role, await a.me({ ...who, token: boss.token })], ['admin', { role: 'admin', email: 'boss@example.com' }])
  assert.deepEqual(await a.start({ ...who, email: 'x@example.com' }), {})
  await a.manage({ ...who, token: boss.token, action: 'add', email: 'x@example.com' })
  assert.equal((await signIn(a, 'x@example.com', who)).role, 'teacher')
  assert.equal(await a.me({ ...who, dev: false, token: boss.token }), null)
  assert.equal(await a.me({ ...who, admins: 'two@example.com', token: boss.token }), null)
  assert.deepEqual(await auth(memory()).start({ dev: false, ip: 'a', email: 'a@example.com' }), {})
})

// ---- sign-in by key, and the teachers ----

const secret = 'spravcovsky-klic-2027'
const live = { dev: false, admins: 'boss@example.com', adminKey: secret, ip: '1' }
const byKey = (a, email, code, more) => a.verifyKey({ ...live, email, code, ...more })

async function school(now = clock()) {
  const store = memory()
  const a = auth(store, now)
  const boss = await byKey(a, 'Boss@Example.com', ` ${secret} `)
  const manage = (action, more, token = boss.token) => a.manage({ ...live, token, action, ...more })
  return { a, store, now, boss, manage }
}

test('which way to sign in: a code locally with DEV_LOGIN, else a long enough ADMIN_KEY, else none', () => {
  assert.equal(signInMode({ DEV_LOGIN: '1', ADMIN_KEY: secret }, true), 'code')
  assert.equal(signInMode({ DEV_LOGIN: '1', ADMIN_KEY: secret }, false), 'off')
  for (const DEV_LOGIN of [undefined, '', '0']) assert.equal(signInMode({ DEV_LOGIN, ADMIN_KEY: secret }, false), 'key')
  for (const ADMIN_KEY of [undefined, '', 'x'.repeat(11), `  ${'x'.repeat(11)}  `])
    assert.equal(signInMode({ ADMIN_KEY }, true), 'off')
  assert.equal(signInMode({ TEACHER_KEY: secret }, false), 'off')
  assert.equal(adminKey({ ADMIN_KEY: ` ${'x'.repeat(12)}\n` }), 'x'.repeat(12))
})

test('an added teacher signs in with the own key, typed any way; only its hash is kept', async () => {
  const { a, store, now, boss, manage } = await school()
  assert.equal(boss.role, 'admin')
  const { teacher, key } = await manage('add', { email: ' Ucitel@Example.com ' })
  assert.match(key, new RegExp(`^([${KEY_ALPHABET}]{4}-){3}[${KEY_ALPHABET}]{4}$`))
  assert.doesNotMatch(KEY_ALPHABET, /[0O1IL]/)
  assert.deepEqual(teacher, { id: teacher.id, email: 'ucitel@example.com', name: null, added: now(), seen: null })
  assert.deepEqual(Object.keys(store.get(`teacher:${teacher.id}`)).sort(), ['added', 'email', 'key', 'seen'])
  now.pass(5000)
  let token
  for (const typed of [key, key.replaceAll('-', '').toLowerCase(), ` ${key.replaceAll('-', ' – ')} `]) {
    const out = await byKey(a, 'UCITEL@example.com', typed)
    assert.equal(out.role, 'teacher', typed)
    token = out.token
  }
  assert.deepEqual(await a.me({ ...live, token }), { role: 'teacher', email: 'ucitel@example.com' })
  const { teachers } = await manage('list')
  assert.deepEqual(teachers, [{ ...teacher, seen: now() }])
  const kept = JSON.stringify([...store.map])
  for (const plain of [secret, key, key.replaceAll('-', ''), token]) assert.ok(!kept.includes(plain), plain)
  assert.ok(!kept.includes('boss@'))
})

test('a wrong key, an unknown address and a removed teacher get the same answer', async () => {
  const { a, manage } = await school()
  const { teacher, key } = await manage('add', { email: 'a@example.com' })
  const other = await manage('add', { email: 'b@example.com' })
  for (const [email, code] of [['a@example.com', 'wrong'], ['a@example.com', other.key], ['x@example.com', key],
    ['a@example.com', secret], ['boss@example.com', key], ['a@example.com'], [undefined, key]])
    assert.deepEqual(await byKey(a, email, code), { error: 'bad-code' }, `${email} ${code}`)
  await manage('remove', { id: teacher.id })
  assert.deepEqual(await byKey(a, 'a@example.com', key), { error: 'bad-code' })
})

test('only an administrator manages teachers, and the rights are read again each time', async () => {
  const { a, boss, manage } = await school()
  const { teacher, key } = await manage('add', { email: 'a@example.com' })
  const { token } = await byKey(a, 'a@example.com', key)
  for (const action of ['list', 'add', 'rekey', 'remove']) {
    const more = { action, id: teacher.id, email: 'c@example.com' }
    assert.deepEqual(await manage(action, more, token), { error: 'not-admin' })
    for (const bad of [undefined, '', 'nothing']) assert.deepEqual(await a.manage({ ...live, ...more, token: bad }), { error: 'login' })
    for (const changed of [{ admins: '' }, { admins: 'x@example.com' }, { adminKey: 'another-key-entirely' }, { adminKey: null }])
      assert.deepEqual(await a.manage({ ...live, ...changed, ...more, token: boss.token }), { error: 'login' }, JSON.stringify(changed))
  }
  assert.equal((await manage('list')).teachers.length, 1)
})

test('a new key and removal end the sign-ins at once, also after adding the address again', async () => {
  const { a, manage } = await school()
  const first = await manage('add', { email: 'a@example.com' })
  const { id } = first.teacher
  const one = await byKey(a, 'a@example.com', first.key)
  const { key } = await manage('rekey', { id })
  assert.equal(await a.me({ ...live, token: one.token }), null)
  assert.deepEqual(await byKey(a, 'a@example.com', first.key), { error: 'bad-code' })
  const two = await byKey(a, 'a@example.com', key)
  assert.deepEqual(await manage('remove', { id }), { ok: true })
  assert.equal(await a.me({ ...live, token: two.token }), null)
  await manage('add', { email: 'a@example.com' })
  assert.equal(await a.me({ ...live, token: two.token }), null)
  for (const action of ['remove', 'rekey']) for (const gone of [id, 'nobody'])
    assert.deepEqual(await manage(action, { id: gone }), { error: 'no-teacher' })
})

test('one address once, whatever its case, also when added twice at the same moment; at most 200', async () => {
  const { manage } = await school()
  const both = await Promise.all([manage('add', { email: 'a@example.com' }), manage('add', { email: 'A@Example.COM' })])
  assert.deepEqual(both.map((r) => r.error ?? 'added').sort(), ['added', 'exists'])
  for (const email of [undefined, '', 'nonsense', '<img src=x>']) assert.deepEqual(await manage('add', { email }), { error: 'bad-email' })
  for (let n = 1; n < MAX_TEACHERS - 1; n++) await manage('add', { email: `t${n}@example.com` })
  const last = await Promise.all([manage('add', { email: 'y@example.com' }), manage('add', { email: 'z@example.com' })])
  assert.deepEqual(last.map((r) => r.error ?? 'added').sort(), ['added', 'teachers-full'])
  assert.equal((await manage('list')).teachers.length, MAX_TEACHERS)
})

const minute = 60_000
const wrong = (a, email, ip, times) =>
  Array.from({ length: times }).reduce(async (before) => [...(await before), (await byKey(a, email, 'wrong', { ip })).error], [])

test('fifteen wrong keys block an address from one IP, for ten minutes from the last one counted', async () => {
  const { a, store, now, manage } = await school()
  const { key } = await manage('add', { email: 'a@example.com' })
  await wrong(a, 'a@example.com', '1', PAIR_TRIES - 1)
  now.pass(9 * minute)
  assert.deepEqual(await wrong(a, 'a@example.com', '1', 1), ['bad-code'])
  store.written()
  // Also the right key, also after a restart, and without a write; trying on does not prolong it.
  const again = auth(store, now)
  for (let n = 0; n < 9; n++) {
    assert.deepEqual(await byKey(again, 'a@example.com', key), { error: 'too-many' })
    now.pass(minute)
  }
  assert.deepEqual([store.written(), again.due()], [[], null])
  assert.ok((await byKey(again, 'a@example.com', key, { ip: '2' })).token)
  now.pass(minute)
  assert.ok((await byKey(again, 'a@example.com', key)).token)
})

test('twenty wrong keys block an IP for every address', async () => {
  const { a } = await school()
  for (let n = 0; n < IP_TRIES; n++) await wrong(a, `s${n}@example.com`, '9', 1)
  assert.deepEqual(await byKey(a, 'boss@example.com', secret, { ip: '9' }), { error: 'too-many' })
  assert.ok((await byKey(a, 'boss@example.com', secret, { ip: '8' })).token)
})

test('a stranger cannot lock the administrator with a few tries; fifty from many IPs do', async () => {
  const { a, now } = await school()
  await wrong(a, 'boss@example.com', 'x', 30)
  assert.ok((await byKey(a, 'boss@example.com', secret)).token)
  for (let n = 0; n < ADDRESS_TRIES - PAIR_TRIES; n += PAIR_TRIES) await wrong(a, 'boss@example.com', `x${n}`, PAIR_TRIES)
  assert.deepEqual(await byKey(a, 'boss@example.com', secret), { error: 'too-many' })
  now.pass(10 * minute)
  assert.ok((await byKey(a, 'boss@example.com', secret)).token)
})

test('a known and an unknown address are counted alike, three rows for a try and none when blocked', async () => {
  const { a, store, manage } = await school()
  await manage('add', { email: 'a@example.com' })
  for (const [ip, email] of [['1', 'a@example.com'], ['2', 'nobody@example.com']]) {
    store.written()
    assert.deepEqual(await wrong(a, email, ip, 1), ['bad-code'])
    assert.equal(store.written().length, 3)
    assert.deepEqual(await wrong(a, email, ip, PAIR_TRIES), [...Array(PAIR_TRIES - 1).fill('bad-code'), 'too-many'])
    assert.equal(store.written().length, 3 * (PAIR_TRIES - 1))
  }
})

test('only hashes of IPs are kept, and no longer than the window', async () => {
  const { a, store, now } = await school()
  a.sweep()
  await wrong(a, 'a@example.com', '203.0.113.7', 1)
  assert.equal(a.due() <= now() + 10 * minute, true)
  assert.ok(!JSON.stringify([...store.map]).includes('203.0.113'))
  assert.equal(a.sweep(), now() + 10 * minute)
  now.pass(10 * minute)
  assert.ok(a.sweep() > now())
  assert.deepEqual([...store.map.keys()].filter((k) => k.startsWith('tries')), [])
})

test('what cannot be right is refused without the lobby', () => {
  assert.ok(couldSignIn({ email: 'a@example.com', code: 'x' }))
  for (const body of [{}, { email: 'a@example.com' }, { code: 'x' }, { email: 'a', code: 'x' },
    { email: 'a@example.com', code: '' }, { email: 'a@example.com', code: 5 }, { email: 'a@example.com', code: 'x'.repeat(1001) }])
    assert.ok(!couldSignIn(body), JSON.stringify(body).slice(0, 60))
  const token = newKey()
  assert.equal(bearer(`Bearer ${token}`), token)
  for (const header of [null, '', 'Bearer ', 'Bearer nonsense', `Bearer ${token}x`, token]) assert.equal(bearer(header), undefined)
})

test('the storage of the version before is no obstacle, and its tokens are worth nothing', async () => {
  const store = memory()
  const now = clock()
  const token = newKey()
  store.put(`token:${await hash(token)}`, { email: await hash('email:boss@example.com'), expires: now() + 1000 })
  for (const key of ['code:x', 'sends:x', 'tries:x']) store.put(key, { at: [now()], expires: now() + 1000 })
  const a = auth(store, now)
  assert.equal(await a.me({ ...live, token }), null)
  assert.equal(await a.me({ ...dev, token }), null)
  const boss = await byKey(a, 'boss@example.com', secret)
  assert.deepEqual(await a.manage({ ...live, token: boss.token, action: 'list' }), { teachers: [] })
})

const config = readFileSync(new URL('../server/wrangler.jsonc', import.meta.url), 'utf8')

test('the deployment holds our origin, the EU, no logs and no secret', () => {
  const c = JSON.parse(config.replace(/^\s*\/\/.*$/gm, ''))
  const ours = ['https://rschone.github.io', 'https://skolniglobus.cz', 'https://www.skolniglobus.cz']
  assert.deepEqual(c.vars, { ORIGINS: ours.join(','), APP_URL: 'https://skolniglobus.cz/', JURISDICTION: 'eu' })
  for (const origin of ours) assert.equal(corsHeaders(origin, c.vars.ORIGINS)['Access-Control-Allow-Origin'], origin)
  for (const origin of ['https://skolniglobus.cz.example.com', 'http://skolniglobus.cz', 'https://skolniglobus.cz/', 'null'])
    assert.equal(corsHeaders(origin, c.vars.ORIGINS)['Access-Control-Allow-Origin'], undefined, origin)
  const check = readFileSync(new URL('../server/check-deployed.mjs', import.meta.url), 'utf8')
  for (const origin of ours) assert.ok(check.includes(`'${origin}'`), origin)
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

// ---- asking for access ----

const ask = (a, email, name = 'Jana Nováková', ip = '1') => a.ask({ email, name, ip, admins: live.admins })

test('a request waits with address, name and date; the answer tells nothing about the list', async () => {
  const { a, store, now, manage } = await school()
  await manage('add', { email: 'known@example.com' })
  for (const email of ['new@example.com', 'NEW@example.com ', 'known@example.com', 'boss@example.com'])
    assert.deepEqual(await ask(a, email), { ok: true }, email)
  const { requests } = await manage('requests')
  assert.deepEqual(requests, [{ id: requests[0].id, email: 'new@example.com', name: 'Jana Nováková', added: now() }])
  assert.ok(!JSON.stringify([...store.map]).includes('ip:1'))
})

test('a request is refused for a bad address or name; HTML and line breaks do not get through', async () => {
  const { a, manage } = await school()
  for (const email of [undefined, '', 'a@b', 'a b@c.cz', '<b>@c.cz', 'a@c.cz\nBcc: x@y.cz', 'a@c.cz,x@y.cz'])
    assert.deepEqual(await ask(a, email), { error: 'bad-email' }, String(email))
  assert.deepEqual(await ask(a, 'žofie@c.cz'), { error: 'email-accents' })
  for (const name of [undefined, '', 'x', ' \u200b ', 'x'.repeat(61), 5])
    assert.deepEqual(await a.ask({ email: 'a@c.cz', name, ip: '1' }), { error: 'bad-teacher-name' }, String(name))
  await ask(a, 'a@c.cz', 'Jan\r\nBcc: x@y.cz <img>')
  assert.equal((await manage('requests')).requests[0].name, 'Jan Bcc: x@y.cz <img>')
})

test('five requests an hour from one network, a blocked one writes nothing', async () => {
  const { a, store, now } = await school()
  for (let n = 0; n < ASKS; n++) assert.deepEqual(await ask(a, `a${n}@example.com`), { ok: true })
  store.written()
  assert.deepEqual(await ask(a, 'z@example.com'), { error: 'too-many' })
  assert.deepEqual(store.written(), [])
  assert.deepEqual(await ask(a, 'z@example.com', 'Zed', '2'), { ok: true })
  now.pass(3_600_000)
  assert.deepEqual(await ask(a, 'z@example.com'), { ok: true })
})

test('a hundred wait at most, the same answer then for anybody; after 30 days they are deleted', async () => {
  const { a, store, now, manage } = await school()
  await manage('add', { email: 'known@example.com' })
  const all = await Promise.all(Array.from({ length: 200 }, (_, n) => ask(a, `a${n}@example.com`, 'Jana', `n${n}`)))
  assert.equal(all.filter((r) => r.ok).length, MAX_REQUESTS)
  for (const email of ['more@example.com', 'known@example.com', 'a1@example.com'])
    assert.deepEqual(await ask(a, email, 'Jana', 'x'), { error: 'requests-full' })
  now.pass(REQUEST_DAYS * 86_400_000)
  a.sweep()
  assert.deepEqual([...store.map.keys()].filter((k) => k.startsWith('request:') || k.startsWith('asks:')), [])
  assert.deepEqual(await ask(a, 'more@example.com'), { ok: true })
})

test('approving makes the teacher with the name, once; refusing deletes; only an administrator decides', async () => {
  const { a, store, manage } = await school()
  await ask(a, 'a@example.com')
  await ask(a, 'b@example.com', 'Bob')
  const [first, second] = (await manage('requests')).requests
  const both = await Promise.all([manage('approve', { id: first.id }), manage('approve', { id: first.id })])
  const made = both.find((r) => r.key)
  assert.deepEqual(both.filter((r) => r !== made), [{ error: 'no-request' }])
  assert.deepEqual([made.teacher.name, made.teacher.email], ['Jana Nováková', 'a@example.com'])
  const { token } = await byKey(a, 'a@example.com', made.key)
  assert.equal((await manage('list')).teachers[0].name, 'Jana Nováková')
  for (const action of ['requests', 'approve', 'refuse']) {
    assert.deepEqual(await manage(action, { id: second.id }, token), { error: 'not-admin' })
    assert.deepEqual(await a.manage({ ...live, action, id: second.id }), { error: 'login' })
  }
  assert.deepEqual(await manage('refuse', { id: second.id }), { ok: true })
  for (const action of ['approve', 'refuse']) assert.deepEqual(await manage(action, { id: second.id }), { error: 'no-request' })
  assert.ok(!JSON.stringify([...store.map]).includes('Bob'))
})

test('adding by hand takes the request away; a name is optional and old records have none', async () => {
  const { a, store, manage } = await school()
  await ask(a, 'a@example.com')
  const { id } = (await manage('requests')).requests[0]
  await manage('add', { email: 'a@example.com' })
  assert.deepEqual([(await manage('requests')).requests, await manage('approve', { id })], [[], { error: 'no-request' }])
  assert.equal((await manage('add', { email: 'c@example.com', name: 'Cyril' })).teacher.name, 'Cyril')
  assert.deepEqual(await manage('add', { email: 'd@example.com', name: 'x' }), { error: 'bad-teacher-name' })
  store.put('teacher:old', { email: 'old..x@example.com', key: 'h', added: 1, seen: null })
  assert.equal((await manage('list')).teachers.find((t) => t.id === 'old').name, null)
  assert.equal((await manage('rekey', { id: 'old' })).email, 'old..x@example.com')
})

// ---- the mail ----

const free = () => true
const mailEnv = { MAIL_KEY: 'brevo-secret', MAIL_FROM: 'globus@example.com', APP_URL: 'https://app.example.com/' }
const letter = { to: 'a@example.com', name: '<img src=x> "Jana"', key: 'ABCD-EFGH' }

async function quiet(run) {
  const logged = []
  const { log, error } = console
  console.log = console.error = (...args) => logged.push(args.join(' '))
  try { return [await run(), logged.join('\n')] } finally { Object.assign(console, { log, error }) }
}

test('the mail goes to Brevo once, escaped, with the key and the address of the app', async () => {
  const calls = []
  const fetch = async (url, init) => { calls.push([url, init]); return new Response('{}', { status: 201 }) }
  assert.deepEqual(await send(mailEnv, letter, { fetch, reserve: free }), { ok: true })
  const [[url, init]] = calls
  const body = JSON.parse(init.body)
  assert.deepEqual([url, calls.length, init.method, init.headers['api-key']], [BREVO, 1, 'POST', 'brevo-secret'])
  assert.deepEqual([body.sender.email, body.to], ['globus@example.com', [{ email: 'a@example.com', name: letter.name }]])
  for (const text of ['ABCD-EFGH', 'https://app.example.com/']) {
    assert.ok(body.textContent.includes(text))
    assert.ok(body.htmlContent.includes(text))
  }
  assert.ok(!body.htmlContent.includes('<img') && !body.htmlContent.includes('<a ') && body.htmlContent.includes('&#60;img'))
  assert.deepEqual(Object.keys(body).sort(), ['htmlContent', 'sender', 'subject', 'textContent', 'to'])
})

test('a provider that refuses, breaks or never answers fails without a word about the address or key', async () => {
  const never = (url, { signal }) => new Promise((_, reject) => {
    const wait = setTimeout(() => reject(new Error('no timeout')), 2000)
    signal.addEventListener('abort', () => { clearTimeout(wait); reject(signal.reason) })
  })
  const answering = (status) => async () => new Response('bad a@example.com ABCD-EFGH', { status })
  for (const fetch of [answering(401), answering(429), answering(500), async () => { throw new TypeError('a@example.com') }, never]) {
    const [out, logged] = await quiet(() => send(mailEnv, letter, { fetch, timeout: 20, reserve: free }))
    assert.deepEqual(out, { ok: false, why: 'mail-failed' })
    assert.doesNotMatch(logged, /example|ABCD|brevo-secret/)
  }
})

test('without both secrets mail is not set up; locally a fake stands in and nothing is sent', async () => {
  const fetch = () => assert.fail('sent')
  for (const env of [{}, { MAIL_KEY: 'k' }, { MAIL_FROM: 'a@example.com' }]) {
    assert.equal(mailSetUp(env, false), false)
    assert.deepEqual(await send(env, letter, { fetch }), { ok: false, why: 'mail-off' })
  }
  const [out, logged] = await quiet(() => send(mailEnv, letter, { local: true, fetch, reserve: free }))
  assert.ok(out.ok && out.devMail.includes('ABCD-EFGH'))
  assert.doesNotMatch(logged, /example|ABCD/)
  assert.deepEqual((await quiet(() => send({ DEV_MAIL: 'fail' }, letter, { local: true, fetch, reserve: free })))[0], { ok: false, why: 'mail-failed' })
  assert.equal(mailSetUp({ DEV_MAIL: 'off' }, true), false)
})

test('a key that was sent is not shown; one that did not go is', async () => {
  const teacher = { id: 't', email: 'a@example.com', name: 'Jana' }
  const fetch = async () => new Response('', { status: 201 })
  assert.deepEqual(await deliver(mailEnv, { teacher, key: 'K' }, { fetch, reserve: free }), { teacher, sent: true })
  assert.deepEqual(await deliver({}, { teacher, key: 'K' }), { teacher, sent: false, key: 'K', why: 'mail-off' })
  assert.deepEqual(await deliver(mailEnv, { email: 'a@example.com', key: 'K' }, { fetch, reserve: free }), { sent: true })
})

test('at most 50 e-mails in 24 hours, also when asked at once and after a restart', async () => {
  const now = clock()
  const store = memory()
  let sent = 0
  const fetch = async () => { sent++; return new Response('', { status: 201 }) }
  const a = auth(store, now)
  const out = await Promise.all(Array.from({ length: MAILS_A_DAY + 5 },
    () => send(mailEnv, letter, { fetch, reserve: async () => a.mailSlot() })))
  assert.deepEqual([sent, out.filter((o) => o.why === 'mail-limit').length], [MAILS_A_DAY, 5])
  const again = auth(store, now)
  again.sweep()
  const teacher = { id: 't', email: 'a@example.com' }
  assert.deepEqual(await deliver(mailEnv, { teacher, key: 'K' }, { fetch, reserve: () => again.mailSlot() }),
    { teacher, sent: false, key: 'K', why: 'mail-limit' })
  assert.deepEqual(await send(mailEnv, letter, { fetch }), { ok: false, why: 'mail-limit' })
  assert.deepEqual(await send({}, letter, { fetch, reserve: () => assert.fail('counted') }), { ok: false, why: 'mail-off' })
  now.pass(86_400_000)
  assert.equal(again.mailSlot(), true)
})

test('the calls of an administrator', () => {
  assert.deepEqual(adminRoute('POST', '/requests/abc/approve'), { action: 'approve', id: 'abc' })
  assert.deepEqual(adminRoute('DELETE', '/requests/abc'), { action: 'refuse', id: 'abc' })
  assert.deepEqual(adminRoute('GET', '/requests'), { action: 'requests', id: undefined })
  assert.deepEqual(adminRoute('POST', '/teachers/a_b-1/key'), { action: 'rekey', id: 'a_b-1' })
  for (const [m, p] of [['POST', '/requests'], ['GET', '/requests/abc'], ['PUT', '/teachers'], ['DELETE', '/teachers']])
    assert.equal(adminRoute(m, p), null, `${m} ${p}`)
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

test('an IPv6 address counts by its /64, IPv4 as itself', () => {
  const one = '2001:db8:0:1::/64'
  for (const ip of ['2001:db8:0:1::', '2001:db8:0:1::5', '2001:0DB8:0000:0001:ffff:ffff:ffff:ffff', '2001:db8::1:0:0:0:9',
    '2001:db8:0:1:2:3:192.0.2.1', '2001:db8:0:1::7%en0']) assert.equal(network(ip), one, ip)
  assert.equal(network('2001:db8:0:2::5'), '2001:db8:0:2::/64')
  assert.equal(network('::1'), '0:0:0:0::/64')
  for (const ip of ['192.0.2.1', '::ffff:192.0.2.1', '::FFFF:c000:201', '0:0:0:0:0:ffff:192.0.2.1'])
    assert.equal(network(ip), '192.0.2.1', ip)
  for (const other of ['local', 'a:b', '1:2:3:4:5:6:7:8:9', 'x::1']) assert.equal(network(other), other)
})

test('a class of 30 that mistypes the PIN three times each is still let in', () => {
  assert.equal(WRONG_PINS_A_MINUTE, 100)
  const c = counter(WRONG_PINS_A_MINUTE, 60_000, clock())
  for (let n = 0; n < 30 * 3; n++) c.hit('school')
  assert.equal(c.blocked('school'), false)
  for (let n = 0; n < 10; n++) c.hit('school')
  assert.equal(c.blocked('school'), true)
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

async function room({ options, shapes = { g: russia }, set: own = set } = {}) {
  const now = clock()
  const store = memory()
  const sockets = []
  const peers = () => sockets.filter((p) => p.role && !p.closed)
  let game = createGame(store, { now, peers })
  const hostKey = await game.create(prepareGame({ set: own, shapes, options }))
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
  assert.equal(back.view().standings[0].points, 100)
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

test('view, show and borders pass the server checks, and a phone does not learn the river', () => {
  const question = { id: 'r', type: 'choice', text: 'Která řeka svítí?', options: [{ text: 'ano' }, { text: 'ne' }], correct: 0, view: { lat: 100, lon: 0, altitude: 9 }, show: { river: 'Dunaj' }, borders: true }
  const { set } = prepareGame({ set: { v: 1, title: 'x', questions: [question, { ...question, id: 's', show: { river: 'Nikde' } }] } })
  assert.deepEqual([set.questions[0].view, set.questions[0].show, set.questions[0].borders], [{ lat: 90, lon: 0, altitude: 1.2 }, { river: 'Dunaj' }, true])
  assert.equal('show' in set.questions[1], false)
  assert.deepEqual(prepareGame({ set: { v: 1, title: 'x', questions: [{ ...question, view: 'x' }] } }), { error: 'bad-set' })
})

test('a game kept with points of the old scale is over, one without answers goes on', async () => {
  for (const answered of [true, false]) {
    const r = await room()
    const a = await r.join('A')
    await r.join('B')
    await r.host.event({ type: 'start' })
    if (answered) await a.event(at('g', 60, 90))
    const { v, ...core } = r.store.get('core')
    r.store.put('core', core)
    r.restart()
    assert.equal(r.game.exists(), !answered)
    assert.equal(r.store.map.size === 0, answered)
  }
})

test('the host and a phone get the view the set shares', async () => {
  const at = (id, lat, lon) => ({ id, type: 'globe', text: 'Kde?', target: { lat, lon }, full: 1, zero: 2 })
  const r = await room({ set: { v: 1, title: 'x', questions: [at('a', 48, 2), at('b', 52, 13)] } })
  const a = await r.join('A')
  await r.host.event({ type: 'start' })
  assert.deepEqual([r.host.view().commonView.lat, a.view().commonView.lat], [48, 48])
})

test('several right answers on the server: scored there, broken and crossed answers change nothing', async () => {
  const options = [{ text: 'a' }, { text: 'b' }, { text: 'c' }]
  const ask = (id, type, correct) => ({ id, type, text: 'Které?', options, correct })
  const r = await room({ set: { v: 1, title: 'x', questions: [ask('m', 'several', [0, 2]), ask('o', 'choice', 1)] } })
  const [a, b] = [await r.join('A'), await r.join('B')]
  await r.host.event({ type: 'start' })
  const pick = (question, chosen) => ({ type: 'answer', question, answer: { chosen } })
  r.store.written()
  for (const chosen of [[], [0, 0], [3], [10], [-1], ['0'], [1.5], Array(11).fill(0), Array(3000).fill(0)]) await a.event(pick('m', chosen))
  await a.event(option('m', 0))
  assert.deepEqual([r.host.view().answered, r.store.written()], [[], []])
  assert.equal(a.closed, undefined)
  const right = a.view().question.options.filter((o) => o.text !== 'b').map((o) => o.i)
  await a.event(pick('m', right))
  assert.equal(r.host.view().answers, null)
  await b.event(pick('m', [right[0]]))
  assert.deepEqual([a.view().answers[a.pid].points > b.view().answers[b.pid].points, a.view().answers[a.pid].result.correct], [true, true])
  assert.deepEqual(b.view().answers[b.pid].result, { score: 0.5, correct: false, right: 1, wrong: 0 })
  await r.host.event({ type: 'next' })
  await a.event(pick('o', [0]))
  assert.deepEqual(r.host.view().answered, [])
})
