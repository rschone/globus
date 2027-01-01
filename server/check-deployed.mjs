// `node check-deployed.mjs <url>`: what a stranger must not be able to do with a deployed server. It takes no
// secrets; its one wrong sign-in counts against the limit of check@example.com only and of this address.
const base = process.argv[2]?.replace(/\/+$/, '')
if (!/^https?:\/\//.test(base ?? '')) {
  console.error('Použití: node check-deployed.mjs https://globus-live.<subdoména>.workers.dev')
  process.exit(2)
}
// The same list as ORIGINS in wrangler.jsonc; a test holds them together.
const OURS = ['https://rschone.github.io', 'https://skolniglobus.cz', 'https://www.skolniglobus.cz']
let failed = 0
const check = (ok, what) => {
  console.log(`${ok ? 'ok    ' : 'CHYBA '} ${what}`)
  if (!ok) failed++
}

async function call(path, { body, method = body ? 'POST' : 'GET', headers } = {}) {
  const res = await fetch(base + path, { method, headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout(10_000) })
  return { status: res.status, cors: res.headers.get('access-control-allow-origin'),
    methods: res.headers.get('access-control-allow-methods'), ...(await res.json().catch(() => ({}))) }
}

const socketError = (pin) => new Promise((done) => {
  const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/games/${pin}/ws`)
  const timer = setTimeout(() => done('timeout'), 10_000)
  const end = (what) => { clearTimeout(timer); ws.close(); done(what) }
  ws.onmessage = ({ data }) => end(JSON.parse(data).code)
  ws.onerror = () => end('no socket')
})

try {
  const email = 'check@example.com'
  const start = await call('/auth/start', { body: { email } })
  check(!start.devCode && (start.mode === 'key' || start.error === 'mail-off'),
    `sign-in shows no code (${start.mode === 'key' ? 'by key' : start.error === 'mail-off' ? 'off: ADMIN_KEY not set' : JSON.stringify(start)})`)
  const wrong = await call('/auth/verify', { body: { email, code: '000000' } })
  check(!wrong.token && ['bad-code', 'mail-off', 'too-many'].includes(wrong.error), `no sign-in without the key (${wrong.error})`)
  for (const headers of [{}, { Authorization: 'Bearer nonsense' }])
    check((await call('/games', { body: {}, headers })).error === 'login', 'no game without a sign-in')
  const admin = [['GET', '/teachers'], ['POST', '/teachers', { email }], ['POST', '/teachers/x/key'], ['DELETE', '/teachers/x'],
    ['GET', '/requests'], ['POST', '/requests/x/approve'], ['DELETE', '/requests/x']]
  for (const headers of [{}, { Authorization: 'Bearer nonsense' }]) {
    const how = headers.Authorization ? 'with a false token' : 'without a sign-in'
    check((await call('/me', { headers })).error === 'login', `/me refused ${how}`)
    for (const [method, path, body] of admin) {
      const out = await call(path, { method, body, headers })
      check(out.status === 401 && out.error === 'login' && !out.teachers && !out.requests && !out.key, `${method} ${path} refused ${how}`)
    }
  }
  // Asking for access: only what is refused, so that no request is left behind.
  const ask = (body) => call('/requests', { body })
  check((await ask({ email: 'nonsense', name: 'Kontrola' })).error === 'bad-email', 'a request with a bad address refused')
  check((await ask({ email, name: 'x' })).error === 'bad-teacher-name', 'a request without a name refused')
  check((await ask({ email, name: 'x'.repeat(5000) })).error === 'too-big', 'an oversized request refused')
  const preflight = (origin) => call('/games', { method: 'OPTIONS', headers: { Origin: origin } })
  for (const origin of OURS) {
    const ours = await preflight(origin)
    check(ours.cors === origin, `CORS lets ${origin} in`)
    check(ours.methods?.includes('DELETE'), `CORS allows DELETE from ${origin}`)
  }
  for (const origin of ['https://example.com', 'https://skolniglobus.cz.example.com', 'http://skolniglobus.cz',
    'https://skolniglobus.com', 'https://rschone.github.io.example.com', 'http://localhost:5173', 'null'])
    check((await preflight(origin)).cors === null, `CORS keeps ${origin} out`)
  check((await call('/games/100000/stats', { headers: { Authorization: 'Bearer nonsense' } })).status === 404, '/stats is missing')
  for (const pin of ['000000', 'abc']) check((await call(`/games/${pin}`)).error === 'bad-pin', `wrong PIN ${pin} refused`)
  check((await socketError('000000')) === 'bad-pin', 'wrong PIN refused over a socket')
} catch (e) {
  check(false, `${base} does not answer: ${e.cause?.code ?? e.message}`)
}
process.exit(failed ? 1 : 0)
