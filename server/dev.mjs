// `npm run dev`: the server on this computer only; `npm run dev -- --lan` opens it to the local network. DEV_LOGIN is set here and nowhere else, so that a deployment
// cannot turn it on by accident. `npm run dev -- --port 8790` changes the port; ADMINS and ORIGINS of the shell
// are passed on when they are set. Without ADMINS whoever signs in is an administrator. No e-mail is ever sent
// here: a fake says so in this terminal and the app shows the text; DEV_MAIL=off or DEV_MAIL=fail try the other ways.
import { spawn } from 'node:child_process'
import { networkInterfaces } from 'node:os'
import { fileURLToPath } from 'node:url'

const lanOpen = process.argv.includes('--lan')
const args = process.argv.slice(2).filter((a) => a !== '--lan').flatMap((a) => (a.startsWith('--port=') ? ['--port', a.slice(7)] : [a]))
if (!args.includes('--port')) args.push('--port', '8787')
const port = Number(args[args.indexOf('--port') + 1])

// The web app's dev and preview ports, here and, with --lan, for phones on the same network.
const lan = lanOpen
  ? Object.values(networkInterfaces()).flat().filter((a) => a.family === 'IPv4' && !a.internal).map((a) => a.address)
  : []
const origins = ['localhost', '127.0.0.1', ...lan]
  .flatMap((host) => [4173, 5173, 5174, 5199, 5220, 5221].map((p) => `http://${host}:${p}`))

// The local runtime has no jurisdictions: an empty one takes the deployment's 'eu' away.
const vars = ['DEV_LOGIN:1', 'JURISDICTION:', `ORIGINS:${process.env.ORIGINS ?? origins.join(',')}`]
for (const name of ['ADMINS', 'DEV_MAIL']) if (process.env[name]) vars.push(`${name}:${process.env[name]}`)

if (lanOpen) {
  console.log(`\nPOZOR: server je teď dostupný ostatním v místní síti${lan.length ? ` (${lan.map((a) => `http://${a}:${port}`).join(', ')})` : ''}.`)
  if (!process.env.ADMINS) console.log('Není nastavené ADMINS, takže kdokoli v síti se může přihlásit jako správce.')
  console.log('')
}

const child = spawn(
  fileURLToPath(new URL('node_modules/.bin/wrangler', import.meta.url)),
  ['dev', '--ip', lanOpen ? '0.0.0.0' : 'localhost', '--inspector-port', String(port + 1000), ...vars.flatMap((v) => ['--var', v]), ...args],
  {
    cwd: fileURLToPath(new URL('.', import.meta.url)),
    stdio: 'inherit',
    // No metrics, no banner with its update check, no .env files, and no page that shows the storage to the network.
    env: {
      ...process.env,
      WRANGLER_SEND_METRICS: 'false',
      WRANGLER_HIDE_BANNER: 'true',
      CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: 'false',
      X_LOCAL_EXPLORER: 'false',
      CLOUDFLARE_CF_FETCH_ENABLED: 'false',
    },
  },
)
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal))
child.on('exit', (code) => process.exit(code ?? 0))
