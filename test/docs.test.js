import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const INDEX = path.join(root, 'docs/agentic/README.md')
const markdown = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const at = path.join(dir, e.name)
    return e.isDirectory() ? markdown(at) : at.endsWith('.md') ? [at] : []
  })
const files = [path.join(root, 'CLAUDE.md'), path.join(root, 'README.md'), ...markdown(path.join(root, 'docs'))]
const read = (f) => fs.readFileSync(f, 'utf8')

/** Relative link targets of a file, as absolute paths. Code blocks hold no links. */
const links = (file) =>
  [...read(file).replace(/```[\s\S]*?```|`[^`\n]*`/g, '').matchAll(/\]\(([^)\s]+)\)/g)]
    .map((m) => m[1])
    .filter((t) => !/^([a-z]+:|#)/i.test(t))
    .map((t) => path.resolve(path.dirname(file), t.split('#')[0]))

test('relative links resolve', () => {
  const broken = files.flatMap((f) => links(f).filter((t) => !fs.existsSync(t)).map((t) => `${path.relative(root, f)} -> ${path.relative(root, t)}`))
  assert.deepEqual(broken, [])
})

test('every agent page is reachable from the index', () => {
  const seen = new Set([INDEX])
  for (const f of seen) for (const t of links(f)) if (t.endsWith('.md') && fs.existsSync(t)) seen.add(t)
  const lost = markdown(path.dirname(INDEX)).filter((f) => !seen.has(f))
  assert.deepEqual(lost.map((f) => path.relative(root, f)), [])
})

test('mentioned source paths exist', () => {
  const missing = files.flatMap((f) =>
    [...read(f).matchAll(/`[^`\n]*`/g)]
      .flatMap((m) => m[0].match(/(?<![\w./-])(?:src|scripts)\/[\w./-]*/g) ?? [])
      .map((p) => p.replace(/\.$/, ''))
      .filter((p) => !fs.existsSync(path.join(root, p)))
      .map((p) => `${path.relative(root, f)}: ${p}`))
  assert.deepEqual(missing, [])
})
