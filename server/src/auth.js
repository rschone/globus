// Sign-in of administrators and teachers, and the list of teachers. No Cloudflare here.
//
// Administrators are the ADMINS variable and ADMIN_KEY; they are never stored. Teachers are kept as
// `teacher:<id>` with their address, name, the hash of their key and two dates, and a request for access as
// `request:<id>` until it is decided or 30 days old. A token says what it was made with, and
// that is looked up again at every use: removing a teacher or changing a key ends the sign-ins at once.
import {
  CODE_LENGTH, CODE_MINUTES, CODE_TRIES, MAILS_A_DAY, MAX_REQUESTS, MAX_TEACHERS, REQUEST_DAYS, TOKEN_HOURS, checkEmail, cleanTeacherName,
} from '../../src/live/protocol.js'
import { counter } from './limits.js'
import { below, hash, newKey } from './secret.js'

export const SENDS = 5
export const SENDS_PER_ADDRESS = 30
const SEND_WINDOW = 10 * 60_000

export const KEY_MIN = 12
export const KEY_WINDOW = 10 * 60_000
// Wrong keys: of one address from one IP, of one IP, and of one address from everywhere. The last is far higher,
// so that a stranger who knows the administrator's address cannot lock them out with a few tries.
export const PAIR_TRIES = 15
export const IP_TRIES = 20
export const ADDRESS_TRIES = 50
// Requests for access from one network.
export const ASKS = 5
export const ASK_WINDOW = 3_600_000

// A teacher's key, typed from paper: no 0 O 1 I L.
export const KEY_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

/**
 * How one signs in: 'code' (developer's machine, the code is shown), 'key' (own keys, until e-mail can be sent)
 * or 'off'. A short ADMIN_KEY counts as none.
 */
export function signInMode(env, localHost) {
  if (env.DEV_LOGIN === '1') return localHost ? 'code' : 'off'
  return adminKey(env) ? 'key' : 'off'
}
export function adminKey(env) {
  const key = typeof env.ADMIN_KEY === 'string' ? env.ADMIN_KEY.trim() : ''
  return key.length >= KEY_MIN ? key : null
}

const EMAIL = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/

export function cleanEmail(value) {
  if (typeof value !== 'string') return null
  const email = value.trim().toLowerCase()
  return email.length <= 254 && EMAIL.test(email) ? email : null
}

/** Whether the body of a sign-in could be right at all, decided without any storage. */
export const couldSignIn = (body) =>
  Boolean(cleanEmail(body.email)) && typeof body.code === 'string' && body.code.length > 0 && body.code.length <= 1000

const emailHash = (email) => hash(`email:${email}`)
const codeHash = (email, code) => hash(`code:${email}:${code}`)
// Dashes, spaces and case do not matter.
const teacherKeyHash = (typed) => hash(`teacher:${typed.replace(/[\s\p{Pd}]/gu, '').toUpperCase()}`)

function makeTeacherKey() {
  const chars = Array.from({ length: 16 }, () => KEY_ALPHABET[below(KEY_ALPHABET.length)]).join('')
  return chars.match(/.{4}/g).join('-')
}

const adminList = (admins) => String(admins ?? '').split(/[\s,]+/).filter(Boolean).map((e) => e.toLowerCase())

/** The listed address with this hash, or undefined. Read from the variable every time. */
async function listedAdmin(id, admins) {
  const list = adminList(admins)
  const hashes = await Promise.all(list.map(emailHash))
  return list[hashes.indexOf(id)]
}

/** Without a list every address is an administrator, on a developer's machine only. */
const adminByCode = async (id, { admins, dev }) =>
  Boolean(dev) && (!adminList(admins).length || Boolean(await listedAdmin(id, admins)))

/**
 * `store` is the key-value store of `sql-store.js`. Every method answers with `{error}` or its result. The
 * `who` of a call is `{dev, admins, adminKey}` from the variables.
 */
export function auth(store, now = Date.now) {
  const perAddress = counter(SENDS_PER_ADDRESS, SEND_WINDOW, now)
  let due = null

  /** A row that is to be deleted once `expires` has passed. */
  function keep(key, value) {
    due = Math.min(due ?? Infinity, value.expires)
    store.put(key, value)
  }

  /** Deletes what has expired and says when the next row does, or null. */
  function sweep() {
    let next = null
    for (const prefix of ['code:', 'token:', 'sends:', 'tries:', 'tries-ip:', 'asks:', 'request:', 'mailed'])
      for (const [key, value] of store.entries(prefix)) {
        if (value.expires <= now()) store.delete(key)
        else next = Math.min(next ?? Infinity, value.expires)
      }
    return next
  }

  // A row of counted tries lives until KEY_WINDOW after the last of them; that is how long a full one blocks.
  const counted = (key) => {
    const row = store.get(key)
    return row && row.expires > now() ? row.at : []
  }
  const full = (at, max) => at.filter((t) => t > at.at(-1) - KEY_WINDOW).length >= max
  const count = (key, at) =>
    keep(key, { at: [...at.filter((t) => t > now() - KEY_WINDOW), now()], expires: now() + KEY_WINDOW })

  const teachers = () => store.entries('teacher:').map(([key, value]) => ({ id: key.slice('teacher:'.length), ...value }))
  const byEmail = (email) => teachers().find((t) => t.email === email)
  // Teachers added before names existed have none.
  const shown = ({ id, email, name, added, seen }) => ({ id, email, name: name ?? null, added, seen })

  const requests = () => store.entries('request:').filter(([, value]) => value.expires > now())
    .map(([key, value]) => ({ id: key.slice('request:'.length), ...value }))
  const dropRequests = (email) => {
    for (const request of requests()) if (request.email === email) store.delete(`request:${request.id}`)
  }

  function grant(tokenHash, token, role, what) {
    const expires = now() + TOKEN_HOURS * 3_600_000
    keep(`token:${tokenHash}`, { ...what, expires })
    return { token, expires, role }
  }

  /** The teacher's sign-in, which also notes the date. */
  function signedIn(teacher, tokenHash, token) {
    const { id, ...record } = teacher
    store.put(`teacher:${id}`, { ...record, seen: now() })
    return grant(tokenHash, token, 'teacher', { teacher: id, key: record.key })
  }

  /** `{role, email?}` of a token as things stand now, or null. */
  async function me({ token, dev, admins, adminKey: secret }) {
    if (typeof token !== 'string' || !token || token.length > 100) return null
    const row = store.get(`token:${await hash(token)}`)
    if (!row || !(row.expires > now())) return null
    if (row.teacher) {
      const record = store.get(`teacher:${row.teacher}`)
      return record && record.key === row.key ? { role: 'teacher', email: record.email } : null
    }
    // Tokens of the version before carry neither, and are worth nothing.
    if (!row.admin) return null
    const email = await listedAdmin(row.email, admins)
    const good = row.admin === 'dev'
      ? await adminByCode(row.email, { admins, dev })
      : Boolean(!dev && secret && email && row.admin === (await hash(`admin:${secret}`)))
    return good ? { role: 'admin', ...(email && { email }) } : null
  }

  /** No await in here: two requests must not add one address twice. */
  function enrol(email, name, hashed, key) {
    if (byEmail(email)) return { error: 'exists' }
    if (teachers().length >= MAX_TEACHERS) return { error: 'teachers-full' }
    const id = newKey().slice(0, 16)
    const record = { email, ...(name && { name }), key: hashed, added: now(), seen: null }
    store.put(`teacher:${id}`, record)
    dropRequests(email)
    return { teacher: shown({ id, ...record }), key }
  }

  async function add(given, givenName) {
    const { email, error } = checkEmail(given)
    if (error) return { error }
    // By hand a name may be left out.
    const name = givenName === undefined || givenName === '' ? null : cleanTeacherName(givenName)
    if (name === null && givenName) return { error: 'bad-teacher-name' }
    const key = makeTeacherKey()
    return enrol(email, name, await teacherKeyHash(key), key)
  }

  async function approve(id) {
    const key = makeTeacherKey()
    const hashed = await teacherKeyHash(key)
    // The request is read and removed in one go: approving twice at once makes one teacher and one mail.
    const request = requests().find((r) => r.id === id)
    if (!request) return { error: 'no-request' }
    const out = enrol(request.email, request.name, hashed, key)
    // Someone added by hand meanwhile: the request has nothing left to ask for.
    if (out.error === 'exists') dropRequests(request.email)
    return out
  }

  function refuse(id) {
    if (!requests().some((r) => r.id === id)) return { error: 'no-request' }
    store.delete(`request:${id}`)
    return { ok: true }
  }

  async function rekey(id) {
    const key = makeTeacherKey()
    const hashed = await teacherKeyHash(key)
    const record = store.get(`teacher:${id}`)
    if (!record) return { error: 'no-teacher' }
    store.put(`teacher:${id}`, { ...record, key: hashed })
    return { key, email: record.email, name: record.name }
  }

  function remove(id) {
    if (!store.get(`teacher:${id}`)) return { error: 'no-teacher' }
    store.delete(`teacher:${id}`)
    return { ok: true }
  }

  return {
    me,
    sweep,

    /**
     * Takes one of the day's e-mails, before it is sent and with no await: two at once cannot pass the limit. A mail
     * that then fails has used its one too.
     */
    mailSlot() {
      const sent = (store.get('mailed')?.at ?? []).filter((t) => t > now() - 86_400_000)
      if (sent.length >= MAILS_A_DAY) return false
      keep('mailed', { at: [...sent, now()], expires: now() + 86_400_000 })
      return true
    },

    /** The earliest expiry of the rows written since the last call, or null. */
    due() {
      const at = due
      due = null
      return at
    },

    /** What only an administrator may do; the right is checked here, with the deed. */
    async manage({ action, id, email, name, ...who }) {
      const user = await me(who)
      if (!user) return { error: 'login' }
      if (user.role !== 'admin') return { error: 'not-admin' }
      if (action === 'list') return { teachers: teachers().map(shown).sort((a, b) => a.email.localeCompare(b.email, 'cs')) }
      if (action === 'requests')
        return { requests: requests().sort((a, b) => a.added - b.added).map(({ expires, ...request }) => request) }
      if (action === 'add') return add(email, name)
      if (action === 'approve') return approve(id)
      if (action === 'refuse') return refuse(id)
      return action === 'rekey' ? rekey(id) : remove(id)
    },

    /**
     * A teacher asks for access; nothing is sent to anybody. The answer is the same whether the address is new, a
     * teacher, an administrator or waiting already.
     */
    async ask({ email: given, name: givenName, ip, admins }) {
      const { email, error } = checkEmail(given)
      if (error) return { error }
      const name = cleanTeacherName(givenName)
      if (!name) return { error: 'bad-teacher-name' }
      const from = await hash(`ip:${ip}`)
      const admin = await listedAdmin(await emailHash(email), admins)
      // No await from here: requests sent at once must not all pass the limits.
      const asked = (store.get(`asks:${from}`)?.at ?? []).filter((t) => t > now() - ASK_WINDOW)
      if (asked.length >= ASKS) return { error: 'too-many' }
      // Before looking who it is: a full list must not answer a known address differently.
      const waiting = requests()
      if (waiting.length >= MAX_REQUESTS) return { error: 'requests-full' }
      keep(`asks:${from}`, { at: [...asked, now()], expires: now() + ASK_WINDOW })
      if (!admin && !byEmail(email) && !waiting.some((r) => r.email === email))
        keep(`request:${newKey().slice(0, 16)}`, { email, name, added: now(), expires: now() + REQUEST_DAYS * 86_400_000 })
      return { ok: true }
    },

    /** `code` is there only for a known address; what the caller answers must not depend on anything else. */
    async start({ email, ip, ...who }) {
      const address = cleanEmail(email)
      if (!address) return { error: 'bad-email' }
      const id = await emailHash(address)
      const admin = await adminByCode(id, who)
      const code = String(below(10 ** CODE_LENGTH)).padStart(CODE_LENGTH, '0')
      const hashed = await codeHash(address, code)
      // No await from here: two requests must not both pass the limit.
      const sends = (store.get(`sends:${id}`)?.at ?? []).filter((t) => t > now() - SEND_WINDOW)
      if (sends.length >= SENDS || !perAddress.hit(ip)) return { error: 'too-many' }
      keep(`sends:${id}`, { at: [...sends, now()], expires: now() + SEND_WINDOW })
      if (!admin && !byEmail(address)) return {}
      keep(`code:${id}`, { hash: hashed, tries: 0, expires: now() + CODE_MINUTES * 60_000 })
      return { code }
    },

    /**
     * `code` is the typed key: ADMIN_KEY for a listed address, else the teacher's own. A wrong key, an unknown
     * address and a removed teacher look the same.
     */
    async verifyKey({ email, code, ip, admins, adminKey: secret }) {
      const address = cleanEmail(email)
      if (!address || typeof code !== 'string' || code.length > 1000) return { error: 'bad-code' }
      const id = await emailHash(address)
      const listed = await listedAdmin(id, admins)
      const typedAdmin = await hash(`admin:${code.trim()}`)
      const adminMark = await hash(`admin:${secret}`)
      const typedTeacher = await teacherKeyHash(code)
      const token = newKey()
      const tokenHash = await hash(token)
      const from = await hash(`ip:${ip}`)
      // No await from here: guesses sent at once must not all pass the limit.
      const limits = [[`tries:${id}:${from}`, PAIR_TRIES], [`tries-ip:${from}`, IP_TRIES], [`tries:${id}`, ADDRESS_TRIES]]
        .map(([key, max]) => ({ key, max, at: counted(key) }))
      // Refused before anything else is read, and nothing is written: a blocked guesser costs three reads.
      if (limits.some(({ at, max }) => full(at, max))) return { error: 'too-many' }
      if (secret && listed && typedAdmin === adminMark) return grant(tokenHash, token, 'admin', { email: id, admin: adminMark })
      const teacher = byEmail(address)
      if (teacher && teacher.key === typedTeacher) return signedIn(teacher, tokenHash, token)
      for (const { key, at } of limits) count(key, at)
      return { error: 'bad-code' }
    },

    /** The code of a developer's machine. */
    async verify({ email, code, ...who }) {
      const address = cleanEmail(email)
      if (!address || typeof code !== 'string' || code.length > 20) return { error: 'bad-code' }
      const id = await emailHash(address)
      const given = await codeHash(address, code.trim())
      const admin = await adminByCode(id, who)
      const token = newKey()
      const tokenHash = await hash(token)
      const teacher = byEmail(address)
      const row = store.get(`code:${id}`)
      if (!(admin || teacher) || !row || row.expires <= now() || row.tries >= CODE_TRIES) return { error: 'bad-code' }
      if (row.hash !== given) {
        store.put(`code:${id}`, { ...row, tries: row.tries + 1 })
        return { error: 'bad-code' }
      }
      store.delete(`code:${id}`)
      return admin ? grant(tokenHash, token, 'admin', { email: id, admin: 'dev' }) : signedIn(teacher, tokenHash, token)
    },
  }
}
