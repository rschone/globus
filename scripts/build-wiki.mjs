// Finds the Czech Wikipedia article of every searchable place and writes src/wiki.json ("kind:name" -> title).
// Known entries are kept, so a rerun asks only about new places. wiki-fixed.json lists titles for the ambiguous ones.
// An article counts only when it exists, is not a disambiguation page and its coordinates fit the place.
import fs from 'node:fs'
import { places } from '../src/places.js'

const HINT = {
  river: ['řeka'], lake: ['jezero'], city: ['město'], peak: ['hora', 'sopka'], desert: ['poušť'], range: ['pohoří'], plain: ['nížina'],
  sea: ['moře', 'záliv'], ocean: [], continent: ['kontinent', 'světadíl'], point: [], country: ['stát'],
  plateau: ['náhorní plošina'], basin: ['pánev'], island: ['ostrov'], peninsula: ['poloostrov'], cape: ['mys'], strait: ['průliv'],
  trench: ['příkop'], seafloor: ['hřbet', 'pánev'], waterfall: ['vodopád'],
}
const KM = { river: 2500, range: 1500, plain: 1500, desert: 900, sea: 1500, ocean: 6000, continent: 4000, country: 2500, lake: 400, city: 60, peak: 30, point: 150,
  plateau: 1000, basin: 1000, island: 600, peninsula: 800, cape: 100, strait: 400, trench: 1500, seafloor: 3000, waterfall: 60 }
const FIXED = JSON.parse(fs.readFileSync(new URL('wiki-fixed.json', import.meta.url)))

const countries = JSON.parse(fs.readFileSync(new URL('../public/data/countries.json', import.meta.url))).map((c) => ({ ...c, kind: 'country' }))
const known = JSON.parse(fs.readFileSync(new URL('../src/wiki.json', import.meta.url)))
const all = [...places.filter((p) => !p.dup), ...countries]
const key = (p) => `${p.kind}:${p.name}`
const list = all.filter((p) => !known[key(p)] && FIXED[key(p)]?.length !== 0)
const candidates = (p) => (FIXED[key(p)] ?? [...HINT[p.kind].map((h) => `${p.name} (${h})`), p.name])

// Answers are kept between runs, so a run the rate limit stopped goes on where it was. Delete the file to ask again.
const CACHE = new URL('../raw/wiki-pages.json', import.meta.url)
const pages = new Map(fs.existsSync(CACHE) ? JSON.parse(fs.readFileSync(CACHE)) : [])
const titles = [...new Set(list.flatMap(candidates))].filter((t) => !pages.has(t))
const sleep = (s) => new Promise((ok) => setTimeout(ok, s * 1000))
for (let i = 0; i < titles.length; i += 50) {
  const q = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', redirects: '1', prop: 'coordinates|pageprops', colimit: 'max', titles: titles.slice(i, i + 50).join('|') })
  let r
  for (let attempt = 0; attempt < 30; attempt++) {
    await sleep(6)
    r = await fetch(`https://cs.wikipedia.org/w/api.php?${q}`, { headers: { 'User-Agent': 'globe-wiki-link-check/1.0' } })
    if (r.status !== 429) break
    await sleep(Math.max(Number(r.headers.get('retry-after')) || 0, 30))
  }
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`)
  const { query } = await r.json()
  const step = (l) => new Map((l ?? []).map((x) => [x.from, x.to]))
  const [norm, redir] = [step(query.normalized), step(query.redirects)]
  const by = new Map(query.pages.map((p) => [p.title, p]))
  for (const t of titles.slice(i, i + 50)) {
    let x = norm.get(t) ?? t
    x = redir.get(x) ?? x
    pages.set(t, by.get(x) ?? null)
  }
  fs.writeFileSync(CACHE, JSON.stringify([...pages]))
  console.error(`${Math.min(i + 50, titles.length)} / ${titles.length}`)
}

const rad = Math.PI / 180
const dist = (a, b) => 6371 * Math.acos(Math.min(1, Math.sin(a.lat * rad) * Math.sin(b.lat * rad) + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos((a.lon - b.lon) * rad)))
const out = Object.fromEntries(all.filter((p) => known[key(p)]).map((p) => [key(p), known[key(p)]]))
const check = []
for (const p of list) {
  const notes = []
  for (const c of candidates(p)) {
    const page = pages.get(c)
    if (!page || page.missing) continue
    if (page.pageprops && 'disambiguation' in page.pageprops) { notes.push(`${c}: rozcestník`); continue }
    const at = page.coordinates?.[0]
    const d = at && dist(p, at)
    if (d > KM[p.kind] && !(key(p) in FIXED)) { notes.push(`${page.title}: ${Math.round(d)} km`); continue }
    out[key(p)] = page.title
    if (!at && !(key(p) in FIXED)) notes.push(`bez souřadnic -> ${page.title}`)
    break
  }
  if (!out[key(p)]) check.push(`CHYBÍ ${key(p)} [${notes.join('; ')}]`)
  else if (notes.length || !(out[key(p)] === p.name)) check.push(`${key(p)} -> ${out[key(p)]} ${notes.length ? `[${notes.join('; ')}]` : ''}`)
}
fs.writeFileSync(new URL('../src/wiki.json', import.meta.url), `${JSON.stringify(out, null, 0).replaceAll('","', '",\n"')}\n`)
console.log(`${Object.keys(out).length} of ${all.length}`)
console.log(check.join('\n'))
