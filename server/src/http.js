// What the HTTP side needs to decide. No Cloudflare here.
const STATUS = {
  'bad-email': 400, 'mail-off': 503, 'too-many': 429, 'bad-code': 401, login: 401, 'bad-set': 400, 'too-big': 413,
  'bad-pin': 404, full: 409, 'bad-name': 400, 'bad-key': 403, ended: 410, server: 500,
  'not-admin': 403, exists: 409, 'teachers-full': 409, 'no-teacher': 404,
  'email-accents': 400, 'bad-teacher-name': 400, 'requests-full': 409, 'no-request': 404,
}

export const allowedOrigin = (origin, list) =>
  Boolean(origin) && String(list ?? '').split(/[\s,]+/).includes(origin)

export function reply(body, cors = {}, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors },
  })
}
export const fail = (code, cors) => reply({ error: code }, cors, STATUS[code] ?? 400)

export function corsHeaders(origin, list) {
  if (!allowedOrigin(origin, list)) return { Vary: 'Origin' }
  return {
    Vary: 'Origin',
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '600',
  }
}

/** The token of an Authorization header, when it has the shape of one of ours. */
export const bearer = (header) => /^Bearer ([A-Za-z0-9_-]{32})$/.exec(header ?? '')?.[1]

// Method and path -> what only an administrator may do.
const ADMIN_ROUTES = [
  ['GET', /^\/teachers$/, 'list'],
  ['POST', /^\/teachers$/, 'add'],
  ['POST', /^\/teachers\/([A-Za-z0-9_-]{1,40})\/key$/, 'rekey'],
  ['DELETE', /^\/teachers\/([A-Za-z0-9_-]{1,40})$/, 'remove'],
  ['GET', /^\/requests$/, 'requests'],
  ['POST', /^\/requests\/([A-Za-z0-9_-]{1,40})\/approve$/, 'approve'],
  ['DELETE', /^\/requests\/([A-Za-z0-9_-]{1,40})$/, 'refuse'],
]

/** `{action, id}` of an administrator's call, or null. */
export function adminRoute(method, pathname) {
  for (const [verb, path, action] of ADMIN_ROUTES) {
    const match = verb === method && path.exec(pathname)
    if (match) return { action, id: match[1] }
  }
  return null
}

/** localhost or an address of a home or school network. */
export function isLocalHost(hostname) {
  if (hostname === 'localhost' || hostname === '[::1]') return true
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(hostname)
  if (!m || m.slice(1).some((n) => Number(n) > 255)) return false
  const [a, b] = [Number(m[1]), Number(m[2])]
  return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31)
}

/** The JSON body of at most `max` bytes, or `{error}`. What is not an object reads as an empty one. */
export async function readJson(request, max) {
  const chunks = []
  let size = 0
  for await (const chunk of request.body ?? []) {
    size += chunk.length
    if (size > max) return { error: 'too-big' }
    chunks.push(chunk)
  }
  const all = new Uint8Array(size)
  chunks.reduce((at, chunk) => (all.set(chunk, at), at + chunk.length), 0)
  try {
    const body = JSON.parse(new TextDecoder().decode(all))
    return { body: body && typeof body === 'object' ? body : {} }
  } catch {
    return { body: {} }
  }
}
