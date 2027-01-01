// `npm run deploy`: refuses anything that could turn the developer's sign-in on, then `wrangler deploy`.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** Why this must not be deployed, or null. Only `--dry-run` and `--outdir` may be added. */
export function refusal(args, env, config) {
  if (env.DEV_LOGIN !== undefined || args.some((a) => a.includes('DEV_LOGIN')) || config.includes('"DEV_LOGIN"'))
    return 'DEV_LOGIN je nastavené. S ním by se do nasazené hry mohl přihlásit kdokoli. Zruš ho a spusť nasazení znovu.'
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--outdir') i++
    else if (args[i] !== '--dry-run') return `Volbu ${args[i]} nasazení nepřijímá (jen --dry-run a --outdir).`
  }
  return null
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const here = fileURLToPath(new URL('.', import.meta.url))
  const args = process.argv.slice(2)
  const why = refusal(args, process.env, readFileSync(new URL('wrangler.jsonc', import.meta.url), 'utf8'))
  if (why) {
    console.error(`Nasazení zastaveno: ${why}`)
    process.exit(1)
  }
  const { status } = spawnSync(`${here}node_modules/.bin/wrangler`, ['deploy', '--config', 'wrangler.jsonc', ...args], {
    cwd: here,
    stdio: 'inherit',
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: 'false' },
  })
  process.exit(status ?? 1)
}
