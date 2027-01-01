// The browser's side of a live game: the HTTP calls and a channel that stays connected. No DOM.
import { isPin } from './protocol.js'

const TOKEN = 'globus-teacher'
const PLACE = 'globus-live'
const MAIL = 'globus-mail'
const WAITS = [250, 500, 1000, 2000, 4000, 5000]
const WELCOME_MS = 10_000
const TERMINAL = ['bad-pin', 'full', 'bad-name', 'bad-key', 'ended']
const GONE = ['removed', 'ended', 'expired', 'bad-key', 'bad-pin', 'bad-name']

const failure = (code) => Object.assign(new Error(code), { code })

/** 128 random bits in base64url. Works on plain http too, unlike crypto.randomUUID. */
const newKey = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

/** sessionStorage, or anything like it, that never throws. It lasts as long as the tab, reloads included. */
function box(storage) {
  const at = () => storage ?? globalThis.sessionStorage
  return {
    get(key) {
      try { return JSON.parse(at().getItem(key)) } catch { return null }
    },
    set(key, value) {
      try { at().setItem(key, JSON.stringify(value)) } catch { /* the place is then lost on reload */ }
    },
    remove(key) {
      try { at().removeItem(key) } catch { /* nothing was kept */ }
    },
  }
}

/** The place this tab holds in a game, `{pin, role, key, id?, name?}`, or null. A child has no `id` until welcomed. */
export const saved = (storage) => box(storage).get(PLACE)
export const forget = (storage) => box(storage).remove(PLACE)

export function api(base, { fetch = (...a) => globalThis.fetch(...a), storage, now = Date.now } = {}) {
  const store = box(storage)
  async function request(path, body, token, method = body === undefined ? 'GET' : 'POST') {
    let response
    const headers = { ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) }
    try {
      response = await fetch(base + path, { method, headers, ...(body !== undefined && { body: JSON.stringify(body) }) })
    } catch {
      throw failure('offline')
    }
    const data = await response.json().catch(() => null)
    if (!response.ok || !data || data.error) throw failure(data?.error ?? 'server')
    return data
  }
  /** The teacher's token while it lasts, or null. */
  const token = () => {
    const kept = store.get(TOKEN)
    return kept && !(new Date(kept.expires).getTime() <= now()) ? kept.token : null
  }
  /** 'admin', 'teacher', or null when not signed in. The server decides again at every call. */
  const role = () => (token() ? store.get(TOKEN).role ?? 'teacher' : null)
  const demote = (to) => { const kept = store.get(TOKEN); if (kept) store.set(TOKEN, { ...kept, role: to }) }
  /** A call that needs the sign-in. One the server no longer takes is forgotten. */
  async function signed(path, body, method) {
    try {
      return await request(path, body, token(), method)
    } catch (e) {
      if (e.code === 'login') store.remove(TOKEN)
      if (e.code === 'not-admin') demote('teacher')
      throw e
    }
  }
  return {
    token,
    role,
    async me() {
      const out = await signed('/me')
      demote(out.role)
      return out
    },
    teachers: async () => (await signed('/teachers')).teachers,
    addTeacher: (email, { name, send } = {}) => signed('/teachers', { email, ...(name && { name }), ...(send && { send }) }),
    renewKey: (id, { send } = {}) => signed(`/teachers/${encodeURIComponent(id)}/key`, { ...(send && { send }) }),
    removeTeacher: (id) => signed(`/teachers/${encodeURIComponent(id)}`, undefined, 'DELETE'),
    signOut: () => store.remove(TOKEN),
    async start(email) {
      const out = await request('/auth/start', { email })
      store.set(MAIL, out.mail === true)
      return out
    },
    /** Whether the server can send keys by e-mail, as it said at the last sign-in of this tab. */
    mail: () => store.get(MAIL) === true,
    askAccess: (email, name) => request('/requests', { email, name }),
    requests: async () => (await signed('/requests')).requests,
    approve: (id) => signed(`/requests/${encodeURIComponent(id)}/approve`, {}),
    refuse: (id) => signed(`/requests/${encodeURIComponent(id)}`, undefined, 'DELETE'),
    async verify(email, code) {
      const out = await request('/auth/verify', { email, code })
      store.set(TOKEN, { token: out.token, expires: out.expires, role: out.role })
      return out
    },
    async create(given, { set, shapes, options }) {
      try {
        const out = await request('/games', { set, shapes, options }, given ?? token())
        store.set(PLACE, { pin: out.pin, role: 'host', key: out.hostKey })
        return out
      } catch (e) {
        if (e.code === 'login') store.remove(TOKEN)
        throw e
      }
    },
    async exists(pin) {
      if (!isPin(pin)) throw failure('bad-pin')
      return request(`/games/${pin}`)
    },
  }
}

/**
 * A channel to one game. `hello` is `{type:'join', name}` or `{type:'host', key?}`; without it the place kept by
 * this tab is taken up again. `subscribe(fn(view, {offset}))` gets every view, `offset` being the server's clock
 * minus ours. `onStatus(fn(status, code))`: connecting, open, lost, closed. Both are called at once with what is
 * already known, and return a function that stops it.
 */
export function connect(base, pin, hello, options = {}) {
  const {
    WebSocket = globalThis.WebSocket, storage, now = Date.now, fetch = (...a) => globalThis.fetch(...a),
    setTimeout = (...a) => globalThis.setTimeout(...a), clearTimeout = (t) => globalThis.clearTimeout(t),
    window = globalThis.window, document = globalThis.document,
  } = options
  const store = box(storage)
  const url = `${base.replace(/^http/, 'ws')}/games/${pin}/ws`
  const kept = store.get(PLACE)?.pin === pin ? store.get(PLACE) : null

  const child = kept?.role === 'player' ? kept : null
  let greeting = hello ?? (kept?.role === 'host' ? { type: 'host' } : child && (child.id
    ? { type: 'rejoin', id: child.id, key: child.key }
    : { type: 'join', name: child.name, key: child.key }))
  // Kept before it is sent: should the welcome be lost, the same key finds the same place.
  if (greeting?.type === 'join' && isPin(pin)) {
    greeting = { ...greeting, key: greeting.key ?? child?.key ?? newKey() }
    store.set(PLACE, { ...(child?.key === greeting.key && child), pin, role: 'player', key: greeting.key, name: greeting.name })
  }
  if (greeting?.type === 'host' && !greeting.key) greeting = kept?.role === 'host' ? { type: 'host', key: kept.key } : null

  let socket = null
  let ready = false
  let done = false
  let welcomed = false
  let attempts = 0
  let retry = null
  let patience = null
  let status = 'connecting'
  let code
  let last = null
  let offset = 0
  let pending = null
  let resend = false
  let me = (kept?.role === 'host' || child?.id) && greeting?.type !== 'join' ? { role: kept.role, id: kept.id, name: kept.name } : null
  const viewers = new Set()
  const watchers = new Set()

  function say(next, why) {
    status = next
    code = why
    for (const fn of watchers) fn(status, code)
  }

  function release() {
    clearTimeout(patience)
    const s = socket
    socket = null
    ready = false
    if (!s) return
    s.onopen = s.onmessage = s.onclose = null
    try { s.close() } catch { /* already gone */ }
  }

  function finish(why) {
    if (done) return
    done = true
    pending = null
    clearTimeout(retry)
    release()
    window?.removeEventListener?.('online', wake)
    window?.removeEventListener?.('offline', sleep)
    document?.removeEventListener?.('visibilitychange', wake)
    if (GONE.includes(why) && store.get(PLACE)?.pin === pin) store.remove(PLACE)
    say('closed', why)
  }

  function lost() {
    if (done) return
    release()
    clearTimeout(retry)
    retry = setTimeout(open, WAITS[Math.min(attempts, WAITS.length - 1)])
    attempts++
    say('lost')
    // A game that is gone may only ever show as a socket that will not open.
    if (attempts > 1) probe()
  }

  async function probe() {
    try {
      const response = await fetch(`${base}/games/${pin}`)
      const data = await response.json()
      if (!ready && data?.error === 'bad-pin') finish(welcomed ? 'expired' : 'bad-pin')
    } catch { /* no connection: the retries go on */ }
  }

  function open() {
    if (done) return
    clearTimeout(retry)
    retry = null
    release()
    say('connecting')
    let s
    try { s = new WebSocket(url) } catch { return lost() }
    socket = s
    patience = setTimeout(lost, WELCOME_MS)
    s.onopen = () => s.send(JSON.stringify(greeting))
    s.onclose = () => lost()
    s.onerror = () => {}
    s.onmessage = (event) => {
      let m
      try { m = JSON.parse(event.data) } catch { return }
      if (m && Object.hasOwn(messages, m.type)) messages[m.type](m)
    }
  }

  const transmit = (message) => socket.send(JSON.stringify(message))

  // An answer may have been sent into a line that was already dead: the server's view tells.
  function catchUp(view) {
    if (!pending) return
    if (view.phase !== 'question' || view.question?.id !== pending.question) pending = null
    else if (resend && JSON.stringify(view.mine) !== JSON.stringify(pending.answer)) transmit({ type: 'event', event: pending })
  }

  const messages = {
    welcome(m) {
      clearTimeout(patience)
      ready = welcomed = true
      attempts = 0
      resend = true
      offset = m.now - now()
      me = { role: m.role, id: m.id, name: m.name }
      if (m.role === 'player') greeting = { type: 'rejoin', id: m.id, key: m.key ?? greeting.key }
      store.set(PLACE, { pin, role: m.role, key: greeting.key, id: m.id, name: m.name })
      say('open')
    },
    view(m) {
      if (Number.isFinite(m.now)) offset = m.now - now()
      last = m.view
      catchUp(last)
      resend = false
      for (const fn of viewers) fn(last, { offset })
    },
    error(m) {
      if (TERMINAL.includes(m.code)) finish(m.code)
      else if (!ready) lost()
      else say('open', m.code)
    },
    closed(m) {
      finish(m.reason)
    },
  }

  function wake() {
    if (done || document?.visibilityState === 'hidden') return
    // A tablet that slept may hold a socket that is closed without having said so.
    if (retry !== null && !socket) open()
    else if (socket?.readyState > 1) lost()
  }
  function sleep() {
    if (!done && socket) lost()
  }

  function close() {
    finish('closed')
  }

  window?.addEventListener?.('online', wake)
  window?.addEventListener?.('offline', sleep)
  document?.addEventListener?.('visibilitychange', wake)
  // Later, so that the caller can subscribe first.
  retry = setTimeout(() => {
    if (!isPin(pin)) finish('bad-pin')
    else if (!greeting) finish('bad-key')
    else open()
  }, 0)

  return {
    get me() { return me },
    /**
     * False when the event is dropped. Only an answer waits out a lost line. `{type:'close'}` deletes the game.
     */
    send(event) {
      if (done) return false
      if (event.type === 'answer') pending = { type: 'answer', question: event.question, answer: event.answer }
      if (!ready) return event.type === 'answer'
      transmit(event.type === 'close' ? { type: 'close' } : { type: 'event', event })
      return true
    },
    subscribe(fn) {
      viewers.add(fn)
      if (last) fn(last, { offset })
      return () => viewers.delete(fn)
    },
    onStatus(fn) {
      watchers.add(fn)
      fn(status, code)
      return () => watchers.delete(fn)
    },
    /** Stops, keeping the place for a later `connect`. */
    close,
    /** Gives the place up. */
    leave() {
      if (ready && me?.role === 'player') transmit({ type: 'event', event: { type: 'leave' } })
      if (store.get(PLACE)?.pin === pin) store.remove(PLACE)
      close()
    },
  }
}
