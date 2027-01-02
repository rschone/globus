import test from 'node:test'
import assert from 'node:assert/strict'
import { blank, validateSet } from '../src/quiz/model.js'
import { dropOption, reorderOptions, rightTexts } from '../src/quiz/options.js'

const q = (correct, texts = ['a', 'b', 'c', 'd']) => ({ options: texts.map((text) => ({ text })), correct })
const check = (question) => validateSet({ v: 1, title: 't', questions: [question] }).errors.map((e) => e.field)

test('mixing keeps the same answers right, sorted', () => {
  const one = q(1)
  reorderOptions(one, [3, 2, 1, 0])
  assert.deepEqual([one.correct, rightTexts(one)], [2, ['b']])
  const more = q([0, 1])
  reorderOptions(more, [3, 2, 1, 0])
  assert.deepEqual([more.correct, rightTexts(more)], [[2, 3], ['b', 'a']])
})

test('removing an option keeps the ticks on their options', () => {
  for (const [at, correct, after] of [[0, [1, 3], [0, 2]], [1, [1, 2], [1]], [2, [1, 2], [1]], [3, [1, 2], [1, 2]]]) {
    const more = q(correct)
    dropOption(more, at)
    assert.deepEqual(more.correct, after, `drop ${at}`)
    assert.equal(more.options.length, 3)
  }
})

test('removing a single right answer passes it to the first option', () => {
  const one = q(2)
  dropOption(one, 2)
  assert.equal(one.correct, 0)
  const later = q(2)
  dropOption(later, 0)
  assert.equal(later.correct, 1)
})

test('a new question of several answers needs texts, a tick and a wrong one', () => {
  const made = { ...blank('several'), text: 'Vyber', correct: [] }
  assert.ok(check(made).includes('options'))
  made.options = [{ text: 'a' }, { text: 'b' }, { text: 'c' }]
  assert.deepEqual(check(made), ['correct'])
  made.correct = [0, 1, 2]
  assert.deepEqual(check(made), ['correct'])
  made.correct = [0, 2]
  assert.deepEqual(check(made), [])
})
