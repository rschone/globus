// Natural Earth draws borders as they are held on the ground; the app shows Crimea as part of Ukraine,
// as Czechia and the UN regard it.
const CRIMEA = [32, 44, 37, 46.5] // west, south, east, north; the Russian mainland reaches far outside it

const parts = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)
const within = ([w, s, e, n]) => (poly) => poly[0].every(([x, y]) => x >= w && x <= e && y >= s && y <= n)

/** One ring out of two that share a stretch of border; null when they do not touch. */
function join(a, b) {
  const edges = (ring) => ring.slice(1).map((to, i) => [ring[i], to])
  const key = (p, q) => [`${p}`, `${q}`].sort().join(' ')
  const inA = new Set(edges(a).map(([p, q]) => key(p, q)))
  const shared = new Set(edges(b).map(([p, q]) => key(p, q)).filter((k) => inA.has(k)))
  if (!shared.size) return null
  const rest = [...edges(a), ...edges(b)].filter(([p, q]) => !shared.has(key(p, q)))
  const ring = [...rest.shift()]
  while (rest.length) {
    const end = `${ring.at(-1)}`
    const i = rest.findIndex(([p, q]) => `${p}` === end || `${q}` === end)
    if (i < 0) throw new Error('Crimea: the joined border does not close')
    const [[p, q]] = rest.splice(i, 1)
    ring.push(`${p}` === end ? q : p)
  }
  return ring
}

/** The same features with Crimea moved from Russia to Ukraine and no border left across the Perekop isthmus. */
export function crimeaToUkraine(features) {
  const russia = features.find((f) => f.properties.ADMIN === 'Russia')
  const ukraine = features.find((f) => f.properties.ADMIN === 'Ukraine')
  const moved = parts(russia.geometry).filter(within(CRIMEA))
  if (!moved.length) throw new Error('Crimea: nothing to move, did the source change its view?')
  const theirs = parts(ukraine.geometry)
  for (const [outer, ...holes] of moved) {
    const i = theirs.findIndex((poly) => join(poly[0], outer))
    if (i < 0) theirs.push([outer, ...holes])
    else theirs[i] = [join(theirs[i][0], outer), ...theirs[i].slice(1), ...holes]
  }
  const geometry = (polys) => ({ type: 'MultiPolygon', coordinates: polys })
  const changed = new Map([
    [russia, { ...russia, geometry: geometry(parts(russia.geometry).filter((p) => !moved.includes(p))) }],
    [ukraine, { ...ukraine, geometry: geometry(theirs) }],
  ])
  return features.map((f) => changed.get(f) ?? f)
}
