import test from 'node:test'
import assert from 'node:assert/strict'
import { joinUrl, qrShape, reachable } from '../src/live/qr.js'

const at = (pathname) => ({ origin: 'https://x.github.io', pathname, search: '?a=1', hash: '#uloha=abc' })

test('the address in the code is the app with the PIN and nothing else', () => {
  assert.equal(joinUrl('123456', at('/globus/')), 'https://x.github.io/globus/#hra=123456')
  assert.equal(joinUrl('123456', at('/globus/index.html')), 'https://x.github.io/globus/#hra=123456')
})

test('no code for an address only this computer has', () => {
  for (const host of ['localhost', '127.0.0.1', '[::1]', 'app.localhost']) assert.equal(reachable(host), false, host)
  for (const host of ['x.github.io', '192.168.1.20']) assert.equal(reachable(host), true, host)
})

test('the modules fill a square with a quiet zone of four around it', () => {
  const { d, side, viewBox } = qrShape('https://x.github.io/globus/#hra=123456')
  const size = side - 8
  assert.equal((size - 17) % 4, 0)
  assert.equal(viewBox, `-4 -4 ${side} ${side}`)
  // The three finder patterns start with seven dark modules in a row.
  for (const start of ['M0 0h7', `M${size - 7} 0h7`, `M0 ${size - 7}h7`]) assert.ok(d.includes(start), start)
})
