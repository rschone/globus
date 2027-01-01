import test from 'node:test'
import assert from 'node:assert/strict'
import { baseWidth, isCompact } from '../src/device.js'

const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'

test('phones and tablets are compact, also an iPad that says it is a Mac', () => {
  assert.ok(isCompact({ coarse: true, maxTouchPoints: 5, userAgent: 'Mozilla/5.0 (Linux; Android 14)' }))
  // iPad with a trackpad: the main pointer is fine.
  assert.ok(isCompact({ coarse: false, maxTouchPoints: 5, userAgent: MAC }))
  assert.ok(!isCompact({ coarse: false, maxTouchPoints: 0, userAgent: MAC }))
  // A Windows laptop with a touch screen keeps the sharp picture.
  assert.ok(!isCompact({ coarse: false, maxTouchPoints: 10, userAgent: 'Mozilla/5.0 (Windows NT 10.0)' }))
})

test('the whole-Earth canvas of a compact device fits the old iOS limit', () => {
  assert.equal(baseWidth(16384, false), 8192)
  assert.equal(baseWidth(4096, false), 4096)
  const W = baseWidth(16384, true)
  assert.ok(W * (W / 2) <= 16_777_216 && W === 4096)
})
