import { POLAR, TROPIC, belt } from './geo.js'
import { clock, formatOffset } from './data.js'
import { INK, borders, colorRow, kinds, named, pathOf, town, water } from './paint.js'
import biomesMap from './layers/biomes.js'
import { people, rain, temperature } from './layers/grids.js'
import platesMap from './layers/plates.js'
import quakesMap from './layers/quakes.js'
import waterMap from './layers/water.js'

const COUNTRY_COLORS = ['#f6c9a8', '#f3e19c', '#c3dca2', '#a9d6c8', '#c6c1e6', '#efb9c6', '#dcc9a6']
const ZONE_COLORS = ['#f2a7a0', '#f7cf8b', '#f3ec9e', '#b5dba0', '#9dcfe3', '#c3b3e2']
const zoneColor = (h) => ZONE_COLORS[((h % 6) + 6) % 6]
const BELTS = { tropický: ['#f0a04b', '#f8d9b0'], mírný: ['#8fbf6a', '#d3e6c2'], polární: ['#b9d3ea', '#e6f0f8'] }

/** Cities give way to countries and relief: each shows one step later than its rank says. */
const later = (p) => Math.min(6, Math.max(p.rank + 1, 3))
/** On the map of states a capital belongs to its state, so it comes earlier than other cities. */
const stateCity = (p) => (p.capital ? Math.max(p.rank, 2) : later(p))
const zoomedIn = (p) => Math.max(p.rank, 4)

const countryLabels = (data) =>
  data.countries.map((c) => ({ name: c.name, lat: c.lat, lon: c.lon, kind: 'country', rank: c.rank <= 2 ? 1 : c.rank === 3 ? 2 : c.rank <= 5 ? 3 : 4 }))
  // A Czech school app: Česko takes its room before its neighbours and its own capital.
  .map((c) => (c.name === 'Česko' ? { ...c, rank: Math.min(c.rank, 2), home: true } : c))

function zoneLabels(data) {
  const out = []
  for (let h = -11; h <= 12; h++)
    for (const [lat, rank] of [[30, 1], [-40, 1], [62, 2], [5, 2]]) {
      const lon = h === 12 ? 179 : h * 15
      if (data.zone(lat, lon)?.offset === h) out.push({ name: formatOffset(h), lat, lon, kind: 'zone', rank })
    }
  return [
    ...out,
    ...named().map((p) => {
      if (p.kind !== 'city') return p
      let tz
      // Looked up only for a city that gets shown: searching the zones for every city takes long.
      return { ...p, live: () => `${p.name} ${clock((tz ??= data.zone(p.lat, p.lon).tz))}` }
    }),
  ]
}

/** Themes of the map menu, in order. Every map names its `group`. */
export const groups = {
  relief: 'Povrch a nitro Země', climate: 'Podnebí', water: 'Voda', nature: 'Živá příroda', people: 'Lidé a státy', earth: 'Celá Země',
}

export const maps = [
  {
    id: 'terrain', name: 'Terénní', group: 'relief', swatch: 'linear-gradient(#5a9fcc 34%,#8cc084 34% 58%,#f3dc95 58% 78%,#bf7a45 78%)', image: 'terrain.jpg',
    draw: (ctx, W, H, data) => water(ctx, W, H, data, '#5a9fcc', { maxRank: 5, scale: 0.7 }),
    // Cities, rivers and lakes only join once zoomed in, so the relief stays readable from afar.
    names: ['cities', 'relief', 'islands', 'rivers', 'seas'],
    labels: () => named({ city: town, river: zoomedIn, lake: zoomedIn }),
    text: 'Barvy ukazují nadmořskou výšku a hloubku moře. Zelená je nížina, čím tmavší hnědá, tím vyšší hory. Bílá je trvalý led.',
    legend: () => `<div class="legend-cols">${colorRow([['#8a4b2c', 'nad 4 000 m'], ['#bf7a45', '2 000–4 000 m'], ['#e2ac66', '1 000–2 000 m'], ['#f3dc95', '500–1 000 m'], ['#d3dd9b', '200–500 m'], ['#8cc084', 'do 200 m']])}${colorRow([['#f4f8fb', 'ledovec'], ['#cfeaf5', 'hloubka do 200 m'], ['#a5d3ea', '200–2 000 m'], ['#7ab8db', '2 000–4 000 m'], ['#4f97c6', '4 000–6 000 m'], ['#2c6fa3', 'nad 6 000 m']])}</div>`,
  },
  waterMap,
  {
    id: 'political', name: 'Státy', group: 'people', swatch: 'conic-gradient(#f3e19c 25%,#efb9c6 0 50%,#a9d6c8 0 75%,#f6c9a8 0)',
    draw(ctx, W, H, data) {
      ctx.fillStyle = '#cfe6f2'; ctx.fillRect(0, 0, W, H)
      for (const c of data.countries) {
        ctx.fillStyle = c.name === 'Antarktida' ? '#f4f8fb' : COUNTRY_COLORS[(c.color - 1) % 7]
        ctx.fill(pathOf(c.self ??= [c], W, H), 'evenodd')
      }
      water(ctx, W, H, data, '#cfe6f2', { maxRank: -1 })
      borders(ctx, W, H, data, '#5b4a5e', 2.2)
    },
    names: ['states', 'cities'],
    labels: (data) => [...countryLabels(data), ...named({ city: stateCity }).map((p) => (p.name === 'Praha' ? { ...p, home: true } : p))],
    text: 'Každý stát má svou barvu, aby šel odlišit od sousedů. Barva sama nic dalšího neznamená. Některé hranice jsou sporné.',
    legend: () => '',
  },
  {
    id: 'time', name: 'Časová pásma', group: 'people', swatch: `linear-gradient(90deg,${ZONE_COLORS.map((c, i) => `${c} ${i * 17}% ${(i + 1) * 17}%`).join(',')})`,
    draw(ctx, W, H, data) {
      for (const z of [...data.timezones].reverse()) {
        const whole = Number.isInteger(z.offset)
        let fill = zoneColor(Math.floor(z.offset))
        if (!whole) {
          const s = Math.max(4, Math.round((W / 340) * (ctx.damp ?? 1)))
          const tile = Object.assign(document.createElement('canvas'), { width: s, height: s })
          const t = tile.getContext('2d')
          t.fillStyle = fill; t.fillRect(0, 0, s, s)
          t.fillStyle = zoneColor(Math.floor(z.offset) + 1); t.fillRect(0, 0, s, s / 2)
          fill = ctx.createPattern(tile, 'repeat')
        }
        const p = pathOf(z.self ??= [z], W, H)
        ctx.fillStyle = fill
        ctx.fill(p, 'evenodd')
        ctx.strokeStyle = '#ffffffb3'
        ctx.lineWidth = (1.5 * W) / 8192
        ctx.stroke(pathOf(z.self, W, H, true))
      }
      ctx.fillStyle = `${INK}1f`
      ctx.fill(pathOf(data.countries, W, H), 'evenodd')
      borders(ctx, W, H, data, `${INK}73`, 1.8)
    },
    names: ['cities'],
    labels: zoneLabels,
    text: 'Číslo říká, o kolik hodin je tu víc (+) nebo méně (−) než v základním čase UTC. Česko má v zimě +1, v létě kvůli letnímu času +2. U měst vidíš, kolik je tam právě teď.',
    legend: () => colorRow([['repeating-linear-gradient(#f2a7a0 0 4px,#f7cf8b 4px 8px)', 'pruhy: posun není na celé hodiny (třeba Indie +5:30)'], [`linear-gradient(90deg,${ZONE_COLORS.join(',')})`, 'barvy jen oddělují sousední pásma, po šesti se opakují']]),
  },
  {
    id: 'climate', name: 'Podnebné pásy', group: 'climate', swatch: 'linear-gradient(#b9d3ea 18%,#8fbf6a 18% 36%,#f0a04b 36% 64%,#8fbf6a 64% 82%,#b9d3ea 82%)',
    draw(ctx, W, H, data) {
      const edges = [90, POLAR, TROPIC, -TROPIC, -POLAR, -90]
      const bands = (tone) => edges.slice(1).forEach((to, i) => {
        ctx.fillStyle = BELTS[belt((edges[i] + to) / 2)][tone]
        ctx.fillRect(0, ((90 - edges[i]) / 180) * H, W, ((edges[i] - to) / 180) * H + 1)
      })
      bands(1)
      ctx.save(); ctx.clip(pathOf(data.countries, W, H), 'evenodd'); bands(0); ctx.restore()
      borders(ctx, W, H, data, `${INK}59`, 1.6)
      ctx.strokeStyle = INK
      ctx.lineWidth = (4 * W) / 8192
      ctx.setLineDash([W / 300, W / 450])
      for (const l of edges.slice(1, -1)) { const y = ((90 - l) / 180) * H; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke() }
      ctx.setLineDash([])
    },
    names: ['cities'],
    labels: () => [...named({ city: town }), ...[-120, 0, 120].flatMap((lon) => [
      ['severní polární pás', 74], ['severní mírný pás', 45], ['tropický pás', 6], ['jižní mírný pás', -45], ['jižní polární pás', -76],
    ].map(([name, lat]) => ({ name, lat, lon: lon - 25, kind: 'belt', rank: 1 })))],
    text: 'Zjednodušené pásy podle toho, jak vysoko vystupuje Slunce. Hranicemi jsou obratníky a polární kruhy. Skutečné podnebí mění i nadmořská výška, vzdálenost od moře a mořské proudy.',
    legend: () => colorRow([['#f0a04b', 'tropický: Slunce bývá přímo nad hlavou'], ['#8fbf6a', 'mírný: střídají se čtyři roční období'], ['#b9d3ea', 'polární: polární den a polární noc']]),
  },
  temperature,
  rain,
  platesMap,
  quakesMap,
  biomesMap,
  people,
  {
    id: 'satellite', name: 'Z vesmíru', group: 'earth', coarse: true, swatch: 'radial-gradient(circle at 60% 40%,#7a8a4a 22%,#0d2a52 24%)', image: 'satellite.jpg', dark: true,
    names: ['cities', 'relief', 'islands', 'seas'],
    labels: () => [...kinds('continent'), ...named({ city: later, range: later })],
    text: 'Složený snímek z družic NASA bez mraků, pořízený v prosinci. Proto je na severu tolik sněhu.',
    legend: () => '',
  },
  {
    id: 'night', name: 'Noční světla', group: 'earth', coarse: true, swatch: 'radial-gradient(circle at 35% 40%,#ffe9a8 9%,transparent 12%),radial-gradient(circle at 65% 65%,#ffd76a 12%,transparent 16%),#0a1330', image: 'night.jpg', dark: true,
    names: ['cities', 'seas'],
    labels: () => [...kinds('continent'), ...named({ city: later })],
    text: 'Složený snímek z družice: světla měst, silnic i ropných polí v noci. Všude najednou noc ve skutečnosti nikdy není. Srovnej ho s hustotou zalidnění: kde žije hodně lidí, a přesto je tma?',
    legend: () => '',
  },
]
