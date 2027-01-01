import { categoryOf } from './filter.js'
import { places } from './places.js'

export const INK = '#14263d'
export const kinds = (...list) => places.filter((p) => list.includes(p.kind))
/** The rank for a city on a map that is not about cities: it appears only when zoomed in, to help find the way. */
export const town = (p) => Math.max(p.rank, 4)
/**
 * Every named place of geography, so that any map can offer it under its category switch.
 * `ranks` gives a kind another rank on this map, as a function of the place.
 */
export const named = (ranks = {}) => places.filter((p) => categoryOf(p.kind)).map((p) => (ranks[p.kind] ? { ...p, rank: ranks[p.kind](p) } : p))
export const colorRow = (rows) => `<ul class="legend-rows">${rows.map(([c, t]) => `<li><i style="background:${c}"></i>${t}</li>`).join('')}</ul>`

/** True for an edge that only exists because the source data is cut at the 180th meridian or the pole. */
const cut = ([a, b], [c, d]) => (Math.abs(a) > 179.99 && Math.abs(c) > 179.99) || (b < -89.99 && d < -89.99)

const paths = new WeakMap()
/** The shapes as a path on a W × H map; `outline` leaves out the cut edges, for strokes. */
export function pathOf(list, W, H, outline = false) {
  if (!paths.has(list)) paths.set(list, new Map())
  const sizes = paths.get(list)
  const key = `${W},${H},${outline}`
  if (!sizes.has(key)) {
    const p = new Path2D()
    const x = (v) => ((v + 180) / 360) * W
    const y = (v) => ((90 - v) / 180) * H
    for (const { polys } of list)
      for (const poly of polys)
        for (const ring of poly) {
          let broken = false
          ring.forEach((pt, i) => {
            const skip = outline && i > 0 && cut(ring[i - 1], pt)
            broken ||= skip
            p[i && !skip ? 'lineTo' : 'moveTo'](x(pt[0]), y(pt[1]))
          })
          if (!broken) p.closePath()
        }
    if (sizes.size >= 4) sizes.delete(sizes.keys().next().value)
    sizes.set(key, p)
  }
  return sizes.get(key)
}

export function borders(ctx, W, H, data, color, width) {
  ctx.strokeStyle = color
  ctx.lineWidth = (width * W) / 8192
  ctx.stroke(pathOf(data.countries, W, H, true))
}

/** Natural Earth names of rivers that maps label although their rank alone would not draw them. */
const LABELLED = new Set(['Don', 'Po', 'Rhône', 'Thames', 'Vltava', 'Morava', 'Eger', 'Sázava', 'Dyje', 'Svratka'])

export function water(ctx, W, H, data, color, { maxRank = 6, scale = 1 } = {}) {
  ctx.fillStyle = color
  ctx.fill(pathOf(data.lakes, W, H), 'evenodd')
  ctx.strokeStyle = color
  ctx.lineCap = ctx.lineJoin = 'round'
  for (const r of data.rivers) {
    // A close zoom has room for smaller rivers (data.deeper), unless the map asked for none.
    const labelled = maxRank >= 5 && LABELLED.has(r.name)
    if (!labelled && r.rank > (maxRank < 0 ? maxRank : maxRank + (data.deeper ?? 0))) continue
    ctx.lineWidth = (Math.max(1.6, 6.2 - r.rank * 0.7) * scale * W) / 8192
    ctx.beginPath()
    for (const line of r.lines)
      line.forEach(([a, b], i) => ctx[i ? 'lineTo' : 'moveTo'](((a + 180) / 360) * W, ((90 - b) / 180) * H))
    ctx.stroke()
  }
}
