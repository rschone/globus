import test from 'node:test'
import assert from 'node:assert/strict'
import { ERRORS, MAX_MESSAGE, NAME_MAX, allowed, cleanName, isPin, parseMessage, uniqueName } from '../src/live/protocol.js'

test('a PIN is six digits and does not start with 0', () => {
  assert.ok(isPin('100000'))
  for (const bad of ['012345', '12345', '1234567', '12345a', ' 123456', 123456, null, undefined]) assert.equal(isPin(bad), false, String(bad))
})

test('a name is trimmed, visible and at most 20 characters', () => {
  assert.equal(cleanName('  Anička  Nová '), 'Anička Nová')
  assert.equal(cleanName('A\u0000n\u200ba\u202e'), 'Ana')
  assert.equal(cleanName('Jan\nNovák'), 'Jan Novák')
  assert.equal(cleanName('<b>x</b>'), '<b>x</b>')
  assert.equal(cleanName('🦊'), '🦊')
  assert.equal(cleanName('Z\u0301\u0302\u0303\u0304\u0305a'), '\u0179\u0302\u0303a')
  assert.equal(cleanName('a'.repeat(NAME_MAX)), 'a'.repeat(NAME_MAX))
  for (const bad of ['', '   ', '\u200b\u200b', '\u3164', '\u2800', '\u0301\u0301', 'a'.repeat(NAME_MAX + 1), 'a'.repeat(1000), null, 5, {}]) assert.equal(cleanName(bad), null, JSON.stringify(bad))
})

test('a taken name gets a number and stays short enough', () => {
  assert.equal(uniqueName('Anna', []), 'Anna')
  assert.equal(uniqueName('Anna', ['anna']), 'Anna 2')
  assert.equal(uniqueName('Anna', ['Anna', 'ANNA 2']), 'Anna 3')
  const long = 'x'.repeat(NAME_MAX)
  assert.equal(uniqueName(long, [long]), `${'x'.repeat(NAME_MAX - 2)} 2`)
})

const parse = (m) => parseMessage(JSON.stringify(m))
const event = (e) => parse({ type: 'event', event: e })

test('only known messages with known fields come through', () => {
  assert.deepEqual(parse({ type: 'host', key: 'abcdefgh', extra: 1 }), { type: 'host', key: 'abcdefgh' })
  const key = 'AAAAAAAAAAAAAAAAAAAA_-'
  assert.deepEqual(parse({ type: 'join', name: ' Ola ', key }), { type: 'join', name: 'Ola', key })
  assert.deepEqual(parse({ type: 'join', name: ' ', key }), { type: 'join', name: null, key })
  for (const bad of [undefined, '', 'short-key', 'A'.repeat(101), `${'A'.repeat(21)}!`, 5]) assert.equal(parse({ type: 'join', name: 'Ola', key: bad }), null, String(bad))
  assert.deepEqual(parse({ type: 'rejoin', id: 'p1', key: 'abcdefgh' }), { type: 'rejoin', id: 'p1', key: 'abcdefgh' })
  assert.deepEqual(parse({ type: 'close' }), { type: 'close' })
  for (const answer of [{ lat: 1, lon: 2 }, { option: 0 }, { value: -3.5 }, { order: [2, 0, 1] }])
    assert.deepEqual(event({ type: 'answer', player: 'someone', question: 'q1', answer: { ...answer, result: 9 }, at: 5 }), { type: 'event', event: { type: 'answer', question: 'q1', answer } })
  for (const type of ['start', 'clue', 'reveal', 'next', 'end', 'leave']) assert.deepEqual(event({ type, junk: 1 }), { type: 'event', event: { type } })
  assert.deepEqual(event({ type: 'adjust', player: 'p1', by: -100 }).event, { type: 'adjust', player: 'p1', by: -100 })
  assert.deepEqual(event({ type: 'leave', id: 'p1' }).event, { type: 'leave', id: 'p1' })
})

test('everything else is null', () => {
  for (const text of [undefined, null, 5, '', '{', '[]', '"x"', 'null', ' '.repeat(MAX_MESSAGE + 1), JSON.stringify({ type: 'join', name: 'a', key: 'A'.repeat(22), pad: 'x'.repeat(MAX_MESSAGE) })])
    assert.equal(parseMessage(text), null)
  for (const m of [{}, { type: 'nope' }, { type: 'toString' }, { type: 'host' }, { type: 'host', key: 'short' }, { type: 'join' }, { type: 'join', name: 3, key: 'A'.repeat(22) },
    { type: 'rejoin', id: '__proto__', key: 'abcdefgh' }, { type: 'rejoin', id: 'p1' }, { type: 'event' }, { type: 'event', event: null }])
    assert.equal(parse(m), null, JSON.stringify(m))
  for (const e of [{ type: 'join', player: { id: 'x' } }, { type: 'toString' }, { type: 'answer', question: 'q' }, { type: 'answer', answer: { option: 0 } },
    { type: 'answer', question: 'q', answer: {} }, { type: 'answer', question: 'q', answer: { option: -1 } }, { type: 'answer', question: 'q', answer: { lat: '1', lon: 2 } },
    { type: 'answer', question: 'q', answer: { order: [0, 'a'] } }, { type: 'answer', question: 'q', answer: { order: Array(11).fill(0) } },
    { type: 'adjust', player: 'p1', by: 1.5 }, { type: 'adjust', player: 'p1', by: 1e9 }, { type: 'adjust', by: 5 }, { type: 'leave', id: 7 }])
    assert.equal(event(e), null, JSON.stringify(e))
})

test('a player answers and leaves, the host runs the game', () => {
  assert.ok(allowed('player', { type: 'answer' }))
  assert.ok(allowed('player', { type: 'leave' }))
  assert.equal(allowed('player', { type: 'leave', id: 'p2' }), false)
  for (const type of ['start', 'clue', 'reveal', 'next', 'adjust', 'end']) {
    assert.ok(allowed('host', { type }))
    assert.equal(allowed('player', { type }), false)
  }
  assert.ok(allowed('host', { type: 'leave', id: 'p1' }))
  assert.equal(allowed('host', { type: 'leave' }), false)
  assert.equal(allowed('host', { type: 'answer' }), false)
  assert.equal(allowed('nobody', { type: 'answer' }), false)
  assert.equal(allowed('host', undefined), false)
})

test('error texts have no em dash', () => {
  for (const text of Object.values(ERRORS)) assert.doesNotMatch(text, /—/)
})

test('the errors of the teachers list have their words', () => {
  for (const code of ['not-admin', 'exists', 'teachers-full', 'no-teacher']) assert.ok(ERRORS[code], code)
})
