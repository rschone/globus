import test from 'node:test'
import assert from 'node:assert/strict'
import { BODIES } from '../src/space/bodies.js'
import { card } from '../src/space/card.js'

// Enough of the DOM for `h`: it keeps what was appended, words included, as a browser would write them.
const element = (tag) => ({ tag, children: [], append(...kids) { this.children.push(...kids) }, setAttribute() {} })
const words = (node) => (typeof node === 'object' && node ? [...node.children.map(words), node.textContent ?? ''].join(' ') : String(node))

test('no card writes a missing value as a word', () => {
  globalThis.document = { createElement: element }
  try {
    for (const body of BODIES) {
      for (const drawn of [true, false]) {
        const parts = card(body, drawn)
        assert.ok(parts.every((p) => typeof p === 'object' && p), body.id)
        assert.doesNotMatch(parts.map(words).join(' '), /\b(false|true|null|undefined|NaN)\b/, body.id)
      }
    }
  } finally {
    delete globalThis.document
  }
})
