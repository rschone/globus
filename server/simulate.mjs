// A teacher and 30 children play a whole game over real sockets against `wrangler dev`, which is restarted in the
// middle. `node simulate.mjs [--port 8790]`; the exit code is 1 when a check fails. Under a minute.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'
import { shapeDistance, shapesFor } from '../src/quiz/reach.js'
import { newKey } from './src/secret.js'

const CHILDREN = 30
// Few enough for one socket to stay under the server's limit of messages.
const SAMPLES = 20
const port = Number(process.argv[process.argv.indexOf('--port') + 1 || process.argv.length]) || 8790
const http = `http://127.0.0.1:${port}`
const here = fileURLToPath(new URL('.', import.meta.url))
const dir = mkdtempSync(join(tmpdir(), 'globus-sim-'))
const started = Date.now()
const traffic = { sent: 0, sentBytes: 0, got: 0, gotBytes: 0 }
const check = (ok, what) => { assert.ok(ok, what); console.log(`ok  ${what}`) }

// ---- the server ----

let server
async function boot() {
  const log = openSync(join(dir, 'wrangler.log'), 'a')
  server = spawn(process.execPath, ['dev.mjs', '--port', String(port), '--persist-to', join(dir, 'state')],
    { cwd: here, detached: true, stdio: ['ignore', log, log] })
  for (let i = 0; i < 150; i++) {
    if (server.exitCode !== null) break
    if (await fetch(`${http}/games/100000`).then(() => true, () => false)) return
    await sleep(100)
  }
  throw new Error(`the server did not start:\n${readFileSync(join(dir, 'wrangler.log'), 'utf8').slice(-2000)}`)
}
async function halt() {
  if (!server || server.exitCode !== null) return
  const gone = new Promise((done) => server.once('exit', done))
  process.kill(-server.pid, 'SIGTERM')
  await gone
  for (let i = 0; i < 50 && (await fetch(http).then(() => true, () => false)); i++) await sleep(100)
}

// ---- one screen ----

function screen() {
  const me = { views: [], got: [], waiting: new Set() }
  me.open = async (hello) => {
    const ws = (me.ws = new WebSocket(`ws://127.0.0.1:${port}/games/${pin}/ws`))
    ws.onmessage = ({ data }) => {
      traffic.got++
      traffic.gotBytes += Buffer.byteLength(data)
      const m = JSON.parse(data)
      me.got.push(m)
      if (m.type === 'welcome') me.welcome = m
      if (m.type === 'view') {
        me.view = m.view
        me.views.push(m.view)
      }
      if (m.type === 'closed') me.closed = m.reason
      if (m.type === 'error') me.error = m.code
      for (const again of me.waiting) again()
    }
    await new Promise((done, failed) => { ws.onopen = done; ws.onerror = failed })
    me.say(hello)
    await me.until(() => me.view || me.error || me.closed)
    return me
  }
  me.say = (message) => {
    const data = JSON.stringify(message)
    traffic.sent++
    traffic.sentBytes += Buffer.byteLength(data)
    me.ws.send(data)
  }
  me.event = (event) => me.say({ type: 'event', event })
  me.answer = (answer) => me.event({ type: 'answer', question: me.view.question.id, answer })
  me.until = (is, what = 'a message') => new Promise((done, failed) => {
    const again = () => {
      if (!is()) return
      clearTimeout(timer)
      me.waiting.delete(again)
      done()
    }
    const timer = setTimeout(() => failed(new Error(`waited for ${what}: ${JSON.stringify(me.got.at(-1))?.slice(0, 300)}`)), 20_000)
    me.waiting.add(again)
    again()
  })
  me.drop = () => {
    me.ws.onmessage = null
    me.ws.close()
    me.view = null
  }
  return me
}

const call = async (path, body, token) => {
  const res = await fetch(http + path, {
    method: body ? 'POST' : 'GET',
    headers: { ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  })
  return { status: res.status, ...(await res.json()) }
}

// ---- the set, one question of every kind ----

const json = (name) => JSON.parse(readFileSync(new URL(`../public/data/${name}.json`, import.meta.url)))
const data = { countries: json('countries'), areas: json('areas'), lakes: json('lakes') }
const rivers = json('river-paths')

// `explain` carries a marker: no screen may see it before the reveal.
const q = (id, type, rest) => ({ id, type, text: `Otázka ${id}`, map: null, names: false, explain: `TAJNE-${id}`, seconds: null, ...rest })
const russia = { name: 'Rusko', kind: 'country', lat: 61, lon: 96 }
const where = { full: 100, zero: 2000 }
const options = [{ text: 'první' }, { text: 'druhá' }, { text: 'třetí' }, { text: 'čtvrtá' }]
const set = {
  v: 1,
  title: 'Zkušební hra',
  questions: [
    q('area', 'globe', { target: russia, ...where }),
    q('point', 'globe', { target: { lat: 50, lon: 14 }, ...where }),
    q('river', 'globe', { target: { name: 'Nil', kind: 'river', lat: 20, lon: 32 }, ...where }),
    q('pick', 'choice', { options, correct: 0 }),
    q('guess', 'number', { value: 15, unit: '°', full: 0, zero: 5 }),
    q('sort', 'order', { from: 'nejmenší', to: 'největší', items: [{ text: 'a' }, { text: 'b' }, { text: 'c' }], correct: [0, 1, 2] }),
    q('timed', 'choice', { options, correct: 1, seconds: 10 }),
    q('hintmap', 'clues', { clues: ['jedna', 'dvě', 'tři'], by: 'globe', target: russia, ...where }),
    q('hintpick', 'clues', { clues: ['jedna', 'dvě'], by: 'choice', options, correct: 2 }),
    q('many', 'several', { options, correct: [0, 2], line: 'equator' }),
  ],
}
const answerFor = (question, n) => {
  const type = question.type === 'clues' ? question.by : question.type
  // The fifth child, who drops, is right on Russia: its points have to be there after it returns.
  if (type === 'globe') return n === 4 ? { lat: 61, lon: 96 } : { lat: (n * 7) % 80, lon: (n * 23) % 180 }
  if (type === 'choice') return { option: n % question.options.length }
  // Exactly right, half right, everything and wrong, by the place of the option's text.
  if (type === 'several') {
    const chosen = (texts) => ({ chosen: question.options.filter((o) => texts.includes(o.text)).map((o) => o.i) })
    return chosen([['první', 'třetí'], ['první'], ['první', 'druhá', 'třetí', 'čtvrtá'], ['druhá']][n % 4])
  }
  if (type === 'number') return { value: 10 + (n % 10) }
  return { order: [[0, 1, 2], [2, 1, 0], [1, 0, 2]][n % 3] }
}

// ---- the game ----

let pin
const host = screen()
const children = []
const everybody = () => [host, ...children]
const playing = () => children.filter((c) => !c.closed && c.view)
const id = () => host.view.question.id
const shown = (phase, question) => Promise.all([host, ...playing()].map((s) =>
  s.until(() => s.view?.phase === phase && (!question || s.view.question?.id === question), `${phase} ${question}`)))

async function child(name) {
  const c = screen()
  c.key = newKey()
  await c.open({ type: 'join', name, key: c.key })
  children.push(c)
  return c
}
/** These children answer; the host sees them all. */
async function answers(list) {
  const question = host.view.question
  list.forEach((c) => c.answer(answerFor(question, children.indexOf(c))))
  const ids = list.map((c) => c.welcome.id)
  await host.until(() => host.view.phase === 'reveal' || ids.every((i) => host.view.answered.includes(i)), 'the answers')
}
async function next() {
  const index = host.view.index
  host.event({ type: 'next' })
  await host.until(() => host.view.index > index || host.view.phase === 'done', 'the next question')
  if (host.view.phase !== 'done') await shown('question', id())
}

const stats = { rows: 0, alarms: 0 }
let hostKey
const count = async () => {
  const s = await call(`/games/${pin}/stats`, null, hostKey)
  stats.rows += s.rows
  stats.alarms += s.alarms
}

async function play() {
  await boot()
  const email = 'ucitel@example.com'
  const { devCode } = await call('/auth/start', { email })
  const { token } = await call('/auth/verify', { email, code: devCode })
  check(Boolean(token), 'the teacher signs in with a code')
  check((await call('/games', { set }, 'wrong')).error === 'login', 'no game without a token')

  const shapes = shapesFor(set, data, rivers)
  check(['area', 'river', 'hintmap'].every((i) => shapes[i]), 'shapes for the area and river questions')
  const made = await call('/games', { set, shapes, options: { speed: true, seconds: null } }, token)
  pin = made.pin
  hostKey = made.hostKey
  check(/^[1-9]\d{5}$/.test(pin), `game created, shapes ${Math.round(Buffer.byteLength(JSON.stringify(shapes)) / 1000)} kB`)

  await host.open({ type: 'host', key: hostKey })
  const names = ['Anna', 'Anna', ...Array.from({ length: CHILDREN - 2 }, (_, i) => `Dítě ${i + 3}`)]
  for (const name of names.slice(0, 2)) await child(name)
  await Promise.all(names.slice(2).map(child))
  await host.until(() => host.view.online.length === CHILDREN, '30 children')
  check(children[0].welcome.name === 'Anna' && children[1].welcome.name === 'Anna 2', 'two of one name: "Anna" and "Anna 2"')
  const [cheat, , , , dropper, , removed] = children

  host.event({ type: 'start' })
  await shown('question', 'area')

  // One answer at a time, each timed, on a large shape and then on a point.
  const timed = async () => {
    const times = []
    for (let n = 0; n < SAMPLES; n++) {
      const views = cheat.views.length
      const at = performance.now()
      cheat.answer(answerFor(cheat.view.question, n))
      await cheat.until(() => cheat.views.length > views, 'my view')
      times.push(performance.now() - at)
    }
    return times.sort((a, b) => a - b)
  }
  const large = await timed()

  // The cheater plays another child and the host.
  const victim = children[2].welcome.id
  cheat.event({ type: 'answer', player: victim, question: 'area', answer: { lat: 1, lon: 1 } })
  for (const event of [{ type: 'reveal' }, { type: 'next' }, { type: 'end' }, { type: 'adjust', player: cheat.welcome.id, by: 9999 },
    { type: 'leave', id: victim }]) cheat.event(event)
  cheat.say({ type: 'close' })
  await answers([children[3]])
  check(host.view.phase === 'question' && !host.view.answered.includes(victim) && host.view.players.length === CHILDREN,
    'a child cannot answer for another or do what the host does')
  await answers(playing())
  await shown('reveal', 'area')
  check(host.view.phase === 'reveal', 'revealed once everybody answered')

  await next() // point
  const plain = await timed()
  dropper.drop()
  await host.until(() => host.view.online.length === CHILDREN - 1, 'the drop')
  await answers(playing())
  await shown('reveal', 'point')

  await next() // river, without the dropped child
  const late = await child('Pozdě')
  check(late.view.phase === 'question' && late.view.question.id === 'river', 'a late child gets the running question')
  await dropper.open({ type: 'rejoin', id: dropper.welcome.id, key: dropper.key })
  check(dropper.view.question.id === 'river' && dropper.view.standings === null, 'the dropped child is back')
  host.event({ type: 'leave', id: removed.welcome.id })
  await removed.until(() => removed.closed, 'removal')
  const back = await screen().open({ type: 'rejoin', id: removed.welcome.id, key: removed.key })
  check(removed.closed === 'removed' && back.closed === 'removed', 'a removed child stays out')
  await answers(playing())
  await shown('reveal', 'river')
  check(dropper.view.standings[0].points > 0, 'the dropped child kept its points')

  for (const expected of ['pick', 'guess', 'sort']) {
    await next()
    assert.equal(id(), expected)
    await answers(playing())
    await shown('reveal', expected)
  }
  check(true, 'choice, number and order played')

  await next() // timed, with a restart of the server in the middle
  const asked = Date.now()
  const some = playing().filter((c) => c !== cheat).slice(0, 5)
  await answers(some)
  await count()
  const open = playing()
  const lines = [host, ...open].map((s) => new Promise((done) => { s.ws.onclose = done }))
  const down = Date.now()
  await halt()
  await Promise.all(lines)
  await boot()
  const restart = Date.now() - down
  await host.open({ type: 'host', key: hostKey })
  await Promise.all(open.map((c) => c.open({ type: 'rejoin', id: c.welcome.id, key: c.key })))
  await host.until(() => host.view.online.length === open.length, 'everybody back')
  check(host.view.question.id === 'timed' && some.every((c) => host.view.answered.includes(c.welcome.id)) && some[0].view.mine !== null,
    `every line fell, the server restarted in ${restart} ms and the 10 s question goes on`)
  await host.until(() => host.view.phase === 'reveal', 'time up')
  const took = Date.now() - asked
  check(took > 10_500 && took < 13_000, `time up reveals by itself after ${(took / 1000).toFixed(1)} s`)
  cheat.event({ type: 'answer', question: 'timed', answer: { option: 0 } })
  await sleep(200)
  check(!host.view.answered.includes(cheat.welcome.id), 'an answer after the time does not count')

  for (const expected of ['hintmap', 'hintpick']) {
    await next()
    assert.equal(id(), expected)
    host.event({ type: 'clue' })
    await cheat.until(() => cheat.view.clues?.texts.length === 2, 'a clue')
    await answers(playing())
    await shown('reveal', expected)
  }
  await next()
  assert.equal(id(), 'many')
  for (const bad of [[], [0, 0], [9], [4], ['0'], Array(5000).fill(0)]) cheat.event({ type: 'answer', question: 'many', answer: { chosen: bad } })
  cheat.event({ type: 'answer', question: 'many', answer: { option: 0 } })
  await sleep(200)
  check(!host.view.answered.includes(cheat.welcome.id), 'a broken answer to "several" does not count')
  await answers(playing())
  await shown('reveal', 'many')
  const given = Object.values(host.view.answers)
  check([100, 50, 0].every((p) => given.some((a) => a.result.score * 100 === p)) && host.view.solution.correct.length === 2,
    '"several": right, half right and nothing, and the host gets the answers')

  await next()
  await Promise.all([host, ...playing()].map((s) => s.until(() => s.view.phase === 'done', 'the end')))
  check(host.view.standings.length === CHILDREN && host.view.summary.length === set.questions.length, 'podium and summary')

  let early = 0
  for (const s of everybody())
    for (const v of s.views) {
      if (v.phase !== 'question') continue
      early++
      // A child's own answer may hold a `value`.
      const text = JSON.stringify({ ...v, mine: null })
      assert.ok(v.solution === null && v.answers === null && v.standings === null, 'a solution before the reveal')
      assert.ok(!text.includes(`TAJNE-${v.question.id}`) && !/"(target|correct|value|line)"/.test(text), `a hint: ${text.slice(0, 200)}`)
    }
  check(true, `none of ${early} views of a running question holds the solution`)

  await count()
  host.say({ type: 'close' })
  await Promise.all([host, ...playing()].map((s) => s.until(() => s.closed, 'the close')))
  check(host.closed === 'ended' && (await call(`/games/${pin}`)).error === 'bad-pin', 'closed and deleted')

  const ms = (list) => `${list[SAMPLES / 2].toFixed(1)} ms median, ${list.at(-1).toFixed(1)} ms worst`
  console.log(`\nper game: ${traffic.sent} messages in (${(traffic.sentBytes / 1000).toFixed(0)} kB), ` +
    `${traffic.got} out (${(traffic.gotBytes / 1e6).toFixed(2)} MB), ${stats.rows} rows written, ${stats.alarms} alarm changes`)
  console.log(`(includes ${2 * SAMPLES} answers sent only for timing)`)
  console.log(`answer on Russia's shape: ${ms(large)}; on a point: ${ms(plain)}`)
  const shape = JSON.stringify(shapes.area)
  let at = performance.now()
  const parsed = JSON.parse(shape)
  shapeDistance(parsed, answerFor(set.questions[0], 0))
  const first = performance.now() - at
  at = performance.now()
  for (let n = 1; n < 30; n++) shapeDistance(parsed, answerFor(set.questions[0], n))
  console.log(`Russia's shape (${Math.round(shape.length / 1000)} kB) in a fresh Node: ${first.toFixed(1)} ms to parse, prepare and ` +
    `measure the first answer, ${(performance.now() - at).toFixed(1)} ms for the other 29`)
  console.log(`took ${((Date.now() - started) / 1000).toFixed(0)} s`)
}

const guard = setTimeout(() => { console.error('FAILED: too slow'); process.kill(-server.pid, 'SIGKILL'); process.exit(1) }, 90_000)
try {
  await play()
} catch (e) {
  console.error('FAILED', e.message)
  console.error(readFileSync(join(dir, 'wrangler.log'), 'utf8').split('\n').filter((l) => /error|warn/i.test(l)).slice(-15).join('\n'))
  process.exitCode = 1
} finally {
  clearTimeout(guard)
  for (const s of everybody()) s.ws?.close()
  await halt()
  rmSync(dir, { recursive: true, force: true })
}
