import test from 'node:test'
import assert from 'node:assert/strict'
import zlib from 'node:zlib'
import { MAX_CHARS, decode, encode, linkOf, readHash } from '../src/quiz/codec.js'
import { LIMITS, seeded, validateSet } from '../src/quiz/model.js'

const question = (i, more) => ({ id: `q${i}`, type: 'number', text: 'Jak vysoká je Sněžka? Žluťoučký kůň úpěl ďábelské ódy.', value: 1603, unit: 'm', full: 10, zero: 100, ...more })
const set = validateSet({ v: 1, title: 'Česká pohoří a řeky', questions: [question(1)] }).set
const plain = (value) => '0' + Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url')
const deflated = (buffer) => '1' + zlib.deflateRawSync(buffer).toString('base64url')
const refused = async (text) => {
  const out = await decode(text)
  assert.equal(out.set, null, String(text).slice(0, 40))
  assert.equal(out.errors[0].field, 'link')
  return out.errors[0].text
}

test('round trip keeps Czech text', async () => {
  const text = await encode(set)
  assert.match(text, /^1[A-Za-z0-9_-]+$/)
  assert.deepEqual(await decode(text), { set, errors: [] })
})

test('without CompressionStream the set goes in plain and still opens', async () => {
  const { CompressionStream: c, DecompressionStream: d } = globalThis
  const packed = await encode(set)
  try {
    globalThis.CompressionStream = globalThis.DecompressionStream = undefined
    const text = await encode(set)
    assert.match(text, /^0/)
    assert.deepEqual(await decode(text), { set, errors: [] })
    await refused(packed)
  } finally {
    globalThis.CompressionStream = c
    globalThis.DecompressionStream = d
  }
})

test('truncated and garbage links are refused, never thrown', async () => {
  const text = await encode(set)
  for (const bad of [text.slice(0, -10), text.slice(0, 5), '1', '0', '', null, undefined, 7, '2abc', '1!!!!', '1AAAAAAAA', '0A', plain('{oops'), plain('\xff'), '0' + Buffer.from([0xff, 0xfe]).toString('base64url')])
    await refused(bad)
})

test('valid JSON that is not a valid set gives the errors of validateSet', async () => {
  const out = await decode(plain({ v: 1, title: 'x', questions: [] }))
  assert.equal(out.set, null)
  assert.equal(out.errors[0].field, 'questions')
  assert.equal((await decode(plain('null'))).set, null)
})

test('a decompression bomb and an oversized link are refused', async () => {
  const bomb = deflated(Buffer.alloc(100 * 1024 * 1024, 32))
  assert.ok(bomb.length < MAX_CHARS)
  assert.match(await refused(bomb), /velká/)
  assert.match(await refused('1' + 'A'.repeat(MAX_CHARS)), /velká/)
  assert.match(await refused(plain(' '.repeat(270 * 1024))), /velká/)
})

test('the largest valid set fits, and 40 ordinary questions make a link of sensible length', async (t) => {
  const random = seeded(1)
  const word = (n) => Array.from({ length: n }, () => 'aáčďeéěřšťůýž '[Math.floor(random() * 14)]).join('').padEnd(n, 'x').replace(/^ | $/g, 'y')
  const biggest = validateSet({ v: 1, title: word(LIMITS.title), questions: Array.from({ length: 40 }, (_, i) => ({
    id: `q${i}`, type: 'choice', text: word(LIMITS.text), explain: word(LIMITS.explain), map: 'terrain', seconds: 30, correct: 0,
    options: Array.from({ length: 6 }, (_, j) => ({ text: `${j}${word(LIMITS.option - 1)}`, lat: random() * 90, lon: random() * 180 })),
  })) })
  assert.deepEqual(biggest.errors, [])
  const text = await encode(biggest.set)
  assert.deepEqual((await decode(text)).set, biggest.set)
  t.diagnostic(`largest set: ${text.length} chars`)

  const rivers = ['Vltava', 'Labe', 'Morava', 'Odra', 'Dyje', 'Ohře', 'Sázava', 'Berounka']
  const usual = validateSet({ v: 1, title: 'Zkouška ze zeměpisu', questions: Array.from({ length: 40 }, (_, i) => {
    const name = `${rivers[i % 8]} ${i}`
    if (i % 3 === 0) return { id: `q${i}abcdefg`, type: 'globe', text: `Ukaž na glóbusu, kde teče řeka ${name}.`, target: { name, kind: 'river', lat: 49 + random(), lon: 14 + random() }, full: 50, zero: 500 }
    if (i % 3 === 1) return { id: `q${i}abcdefg`, type: 'choice', text: `Do které řeky se vlévá ${name}?`, options: rivers.slice(0, 4).map((r) => ({ text: r })), correct: i % 4, explain: `${name} patří do povodí Labe.` }
    return question(`${i}abcdefg`, { text: `Kolik kilometrů měří řeka ${name}?`, value: Math.round(random() * 500) })
  }) }).set
  const link = await linkOf(usual, { href: 'https://example.github.io/globus/#uloha=old' })
  assert.ok(link.startsWith('https://example.github.io/globus/#uloha=1'))
  t.diagnostic(`40 ordinary questions: link ${link.length} chars`)
  assert.ok(link.length < 6000)
  assert.deepEqual((await decode(readHash(new URL(link)))).set, usual)
})

test('readHash takes only our own hash', () => {
  assert.equal(readHash({ hash: '#uloha=1abc' }), '1abc')
  for (const location of [{ hash: '' }, { hash: '#uloha=' }, { hash: '#jine=1' }, {}, undefined]) assert.equal(readHash(location), null)
})

test('order and clues survive a link', async (t) => {
  const mixedSet = validateSet({ v: 1, title: 'Nové druhy', questions: Array.from({ length: 40 }, (_, i) => (i % 2
    ? { id: `o${i}`, type: 'order', text: `Seřaď řeky ${i}.`, from: 'nejdelší', to: 'nejkratší', correct: [1, 3, 0, 2],
      items: ['Labe', 'Nil', 'Vltava', 'Dunaj'].map((r) => ({ text: `${r} ${i}`, note: `${i * 100} km`, lat: 49.5 + i / 100, lon: 14.25 })) }
    : { id: `k${i}`, type: 'clues', text: 'Kdo jsem?', by: i % 4 ? 'choice' : 'globe', clues: [`Pramením v horách ${i}.`, 'Teču přes několik států.', 'Ústím do Černého moře.'],
      options: [{ text: 'Dunaj' }, { text: 'Nil' }], correct: 0, target: { name: 'Dunaj', kind: 'river', lat: 45.2, lon: 29.7 }, full: 50, zero: 500 })) }).set
  const text = await encode(mixedSet)
  assert.deepEqual(await decode(text), { set: mixedSet, errors: [] })
  t.diagnostic(`40 order and clues questions: ${text.length} chars`)
  assert.ok(text.length < 8000)
})

test('view, show and borders survive a link', async () => {
  const more = { view: { lat: 49.8, lon: 15.5, altitude: 0.08 }, show: { river: 'Rýn' }, borders: true }
  const withFields = validateSet({ v: 1, title: 'x', questions: [question(1, more)] }).set
  assert.deepEqual((await decode(await encode(withFields))).set.questions[0], withFields.questions[0])
  assert.deepEqual(withFields.questions[0].show, more.show)
})
