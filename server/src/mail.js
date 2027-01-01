// The one module that sends e-mail: the key of a teacher, through Brevo. Nothing of the address, the key or the
// provider's answer is ever logged.
export const BREVO = 'https://api.brevo.com/v3/smtp/email'
export const MAIL_MS = 8000

/**
 * On a developer's machine (`local`) nothing is ever sent and a fake stands in; DEV_MAIL 'off' or 'fail' tries the
 * other two ways. Else both secrets are needed.
 */
export const mailSetUp = (env, local) => (local ? env.DEV_MAIL !== 'off' : Boolean(env.MAIL_KEY && env.MAIL_FROM))

const escaped = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export function message(env, { name, key }) {
  const app = env.APP_URL ?? ''
  const lines = [
    name ? `Dobrý den, ${name},` : 'Dobrý den,',
    'píše Vám Glóbus, aplikace na zeměpis. Váš přístup pro učitele je schválený.',
    `Adresa aplikace: ${app}`,
    'Jak se přihlásit: otevřete aplikaci, na záložce „Úlohy“ zvolte „Přihlášení pro učitele“, zadejte tento e-mail a klíč.',
    `Váš klíč: ${key}`,
    'Klíč je jen Váš, nikomu ho nepředávejte. Platí vždy ten, který přišel naposledy.',
    'Pokud jste o přístup nežádali, zprávu smažte a dejte prosím vědět správci, ať přístup zruší.',
  ]
  return {
    subject: 'Glóbus: přístup pro učitele',
    textContent: lines.join('\n\n'),
    htmlContent: `<!doctype html><html lang="cs"><body>${lines.map((l) => `<p>${escaped(l)}</p>`).join('')}</body></html>`,
  }
}

/**
 * `{ok: true}`, or `{ok: false, why}` with 'mail-off', 'mail-limit' or 'mail-failed'. One try. `reserve` takes one
 * of the day's e-mails and says whether there was one.
 */
export async function send(env, { to, name, key }, { local = false, reserve, fetch = (...a) => globalThis.fetch(...a), timeout = MAIL_MS } = {}) {
  if (!mailSetUp(env, local)) return { ok: false, why: 'mail-off' }
  // Without a way to count, nothing is sent.
  if (!(await reserve?.())) return { ok: false, why: 'mail-limit' }
  const mail = message(env, { name, key })
  if (local) {
    if (env.DEV_MAIL === 'fail') return { ok: false, why: 'mail-failed' }
    console.log('Zkušební provoz: teď by odešel e-mail s klíčem. Nic se neposílá.')
    return { ok: true, devMail: `${mail.subject}\n\n${mail.textContent}` }
  }
  try {
    const response = await fetch(BREVO, {
      method: 'POST',
      headers: { 'api-key': env.MAIL_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: 'Glóbus', email: env.MAIL_FROM },
        to: [{ email: to, ...(name && { name }) }],
        ...mail,
      }),
      signal: AbortSignal.timeout(timeout),
    })
    await response.body?.cancel()
    if (response.ok) return { ok: true }
    console.error('mail: the provider answered', response.status)
  } catch (e) {
    console.error('mail:', e?.name)
  }
  return { ok: false, why: 'mail-failed' }
}

/**
 * What the administrator is told after a key was made. A sent key is not shown; one that did not go is shown once,
 * as before.
 */
export async function deliver(env, { teacher, key, email, name }, options) {
  const out = await send(env, { to: teacher?.email ?? email, name: teacher?.name ?? name, key }, options)
  const who = teacher && { teacher }
  return out.ok
    ? { ...who, sent: true, ...(out.devMail && { devMail: out.devMail }) }
    : { ...who, sent: false, key, why: out.why }
}
