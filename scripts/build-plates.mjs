// Builds public/data/plates.json from Peter Bird's PB2002 files in raw/ (github.com/fraxen/tectonicplates, ODC-By).
import fs from 'node:fs'

const read = (n) => JSON.parse(fs.readFileSync(`raw/PB2002_${n}.json`, 'utf8')).features
const round = (v) => +v.toFixed(2)

const plates = read('plates').map(({ properties: p, geometry: g }) => ({
  code: p.Code,
  polys: (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map((poly) => poly.map((ring) => ring.map(([x, y]) => [round(x), round(y)]))),
}))

const KIND = { OSR: 'apart', CRB: 'apart', SUB: 'collide', OCB: 'collide', CCB: 'collide', OTF: 'slide', CTF: 'slide' }
// In Bird's boundary names "/" means the plate left of the step overrides, "\" the one on the right.
const SIDE = { '/': 'L', '\\': 'R' }

const bounds = []
let open
for (const { properties: p, geometry } of read('steps')) {
  const kind = KIND[p.STEPCLASS]
  const teeth = p.STEPCLASS === 'SUB' ? SIDE[p.PLATEBOUND[2]] : undefined
  for (const [i, c] of geometry.coordinates.entries()) {
    const pt = c.slice(0, 2).map(round)
    const last = open?.line.at(-1)
    const joins = last && open.kind === kind && open.teeth === teeth && Math.abs(last[0] - pt[0]) < 0.05 && Math.abs(last[1] - pt[1]) < 0.05
    if (i === 0 && !joins) bounds.push((open = { kind, teeth, line: [pt] }))
    else if (i > 0 && Math.abs(last[0] - pt[0]) > 180) bounds.push((open = { kind, teeth, line: [pt] }))
    else if (i > 0) open.line.push(pt)
  }
}
// The source is far denser than the drawing needs.
for (const b of bounds) {
  const out = [b.line[0]]
  for (const [i, p] of b.line.entries()) {
    const q = out.at(-1)
    if (i === b.line.length - 1 || Math.hypot(p[0] - q[0], p[1] - q[1]) >= 0.15) out.push(p)
  }
  b.line = out
}

const s = JSON.stringify({ plates, bounds: bounds.filter((b) => b.line.length > 1) })
fs.writeFileSync('public/data/plates.json', s)
console.log('plates', plates.length, 'bounds', bounds.length, `${(s.length / 1e6).toFixed(2)} MB`)
