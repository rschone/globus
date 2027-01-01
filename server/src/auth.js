// Teacher sign-in: codes, tokens and the list of approved addresses. Only hashes are kept. No Cloudflare here.
import { CODE_LENGTH, CODE_MINUTES, CODE_TRIES, TOKEN_HOURS } from '../../src/live/protocol.js'
import { counter } from './limits.js'
import { below, hash, newKey } from './secret.js'

export const SENDS = 5
export const SENDS_PER_ADDRESS = 30
const SEND_WINDOW = 10 * 60_000

export const KEY_MIN = 12
export const KEY_TRIES = 10
const KEY_WINDOW = 10 * 60_000

/**
 * How one signs in: 'code' (developer's machine, the code is shown), 'key' (the shared TEACHER_KEY, until e-mail
 * can be sent) or 'off'. A short key counts as none.
 */
export function signInMode(env, localHost) {
  if (env.DEV_LOGIN === '1') return localHost ? 'code' : 'off'
  return teacherKey(env) ? 'key' : 'off'
}
export function teacherKey(env) {
  const key = typeof env.TEACHER_KEY === 'string' ? env.TEACHER_KEY.trim() : ''
  return key.length >= KEY_MIN ? key : null
}

const EMAIL = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/

export function cleanEmail(value) {
  if (typeof value !== 'string') return null
  const email = value.trim().toLowerCase()
  return email.length <= 254 && EMAIL.test(email) ? email : null
}

const emailHash = (email) => hash(`email:${email}`)
const codeHash = (email, code) => hash(`code:${email}:${code}`)

/** `teachers` is the TEACHERS variable. Without a list nobody is approved, except with DEV_LOGIN. */
async function approved(id, { teachers, dev }) {
  const list = String(teachers ?? '').split(/[\s,]+/).filter(Boolean)
  if (!list.length) return Boolean(dev)
  return (await Promise.all(list.map((e) => emailHash(e.toLowerCase())))).includes(id)
}

/** `store` is the key-value store of `sql-store.js`. Every method answers with `{error}` or its result. */
export function auth(store, now = Date.now) {
  const perAddress = counter(SENDS_PER_ADDRESS, SEND_WINDOW, now)
  const wrongKeys = counter(KEY_TRIES, KEY_WINDOW, now)

  function sweep() {
    for (const prefix of ['code:', 'token:', 'sends:', 'tries:'])
      for (const [key, value] of store.entries(prefix)) if (value.expires <= now()) store.delete(key)
  }

  function grant(email, token, tokenHash) {
    const expires = now() + TOKEN_HOURS * 3_600_000
    store.put(`token:${tokenHash}`, { email, expires })
    return { token, expires }
  }

  return {
    /** `code` is there only for an approved address; what the caller answers must not depend on anything else. */
    async start({ email, ip, ...list }) {
      const address = cleanEmail(email)
      if (!address) return { error: 'bad-email' }
      const id = await emailHash(address)
      const may = await approved(id, list)
      const code = String(below(10 ** CODE_LENGTH)).padStart(CODE_LENGTH, '0')
      const hashed = await codeHash(address, code)
      // No await from here: two requests must not both pass the limit.
      sweep()
      const sends = (store.get(`sends:${id}`)?.at ?? []).filter((t) => t > now() - SEND_WINDOW)
      if (sends.length >= SENDS || !perAddress.hit(ip)) return { error: 'too-many' }
      store.put(`sends:${id}`, { at: [...sends, now()], expires: now() + SEND_WINDOW })
      if (!may) return {}
      store.put(`code:${id}`, { hash: hashed, tries: 0, expires: now() + CODE_MINUTES * 60_000 })
      return { code }
    },

    /** `code` is what was typed, `key` is TEACHER_KEY. A wrong key and an address not approved look the same. */
    async verifyKey({ email, code, key, ip, ...list }) {
      const address = cleanEmail(email)
      if (!address || typeof code !== 'string' || code.length > 1000) return { error: 'bad-code' }
      const id = await emailHash(address)
      const right = (await hash(`key:${code.trim()}`)) === (await hash(`key:${key}`))
      const may = await approved(id, list)
      const token = newKey()
      const tokenHash = await hash(token)
      // No await from here: guesses sent at once must not all pass the limit.
      sweep()
      const tries = (store.get(`tries:${id}`)?.at ?? []).filter((t) => t > now() - KEY_WINDOW)
      if (tries.length >= KEY_TRIES || wrongKeys.blocked(ip)) return { error: 'too-many' }
      if (!right || !may) {
        wrongKeys.hit(ip)
        store.put(`tries:${id}`, { at: [...tries, now()], expires: now() + KEY_WINDOW })
        return { error: 'bad-code' }
      }
      return grant(id, token, tokenHash)
    },

    async verify({ email, code, ...list }) {
      const address = cleanEmail(email)
      if (!address || typeof code !== 'string' || code.length > 20) return { error: 'bad-code' }
      const id = await emailHash(address)
      const given = await codeHash(address, code.trim())
      const may = await approved(id, list)
      const token = newKey()
      const tokenHash = await hash(token)
      const row = store.get(`code:${id}`)
      if (!may || !row || row.expires <= now() || row.tries >= CODE_TRIES) return { error: 'bad-code' }
      if (row.hash !== given) {
        store.put(`code:${id}`, { ...row, tries: row.tries + 1 })
        return { error: 'bad-code' }
      }
      store.delete(`code:${id}`)
      return grant(id, token, tokenHash)
    },

    /** May this token create a game now? The list is read again: a removed teacher's token is worth nothing. */
    async teacher({ token, ...list }) {
      if (typeof token !== 'string' || !token || token.length > 100) return false
      const row = store.get(`token:${await hash(token)}`)
      return Boolean(row && row.expires > now() && (await approved(row.email, list)))
    },
  }
}
