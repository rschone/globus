// A set inside a link. The part after # never reaches a server.
import { validateSet } from './model.js'

const KEY = '#uloha='
const DEFLATED = '1'
const PLAIN = '0'
// Well above the largest valid set; a link past these is refused before it is unpacked in full.
export const MAX_BYTES = 256 * 1024
export const MAX_CHARS = 400_000

const toBase64 = (bytes) => {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
const fromBase64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

/** Reads the bytes through a (de)compressor, giving up as soon as `max` is passed. */
async function pipe(bytes, transform, max = Infinity) {
  const reader = new Blob([bytes]).stream().pipeThrough(transform).getReader()
  const chunks = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > max) {
      reader.cancel().catch(() => {})
      throw new RangeError('too large')
    }
    chunks.push(value)
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer())
}

export async function encode(set) {
  const bytes = new TextEncoder().encode(JSON.stringify(set))
  if (!globalThis.CompressionStream) return PLAIN + toBase64(bytes)
  return DEFLATED + toBase64(await pipe(bytes, new CompressionStream('deflate-raw')))
}

const refused = (text) => ({ set: null, errors: [{ index: null, field: 'link', text }] })
const DAMAGED = 'Odkaz je poškozený nebo neúplný. Zkus ho zkopírovat znovu celý.'
const TOO_LARGE = 'Sada v odkazu je příliš velká.'

/** Returns what validateSet returns. Never throws. */
export async function decode(text) {
  if (typeof text !== 'string' || !text) return refused(DAMAGED)
  if (text.length > MAX_CHARS) return refused(TOO_LARGE)
  const format = text[0]
  const body = text.slice(1)
  if ((format !== DEFLATED && format !== PLAIN) || !/^[A-Za-z0-9_-]+$/.test(body)) return refused(DAMAGED)
  if (format === DEFLATED && !globalThis.DecompressionStream) return refused('Tento prohlížeč neumí odkaz rozbalit. Zkus novější.')
  try {
    let bytes = fromBase64(body)
    if (format === DEFLATED) bytes = await pipe(bytes, new DecompressionStream('deflate-raw'), MAX_BYTES)
    else if (bytes.length > MAX_BYTES) return refused(TOO_LARGE)
    return validateSet(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)))
  } catch (e) {
    return refused(e instanceof RangeError ? TOO_LARGE : DAMAGED)
  }
}

export async function linkOf(set, location = globalThis.location) {
  const base = String(location?.href ?? '').split(/[?#]/)[0]
  return base + KEY + (await encode(set))
}

export function readHash(location) {
  const hash = location?.hash ?? ''
  return hash.startsWith(KEY) ? hash.slice(KEY.length) || null : null
}
