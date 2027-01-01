import { borders, colorRow, named, pathOf, town } from '../paint.js'
import { loadPlates } from './plates.js'
import { VOLCANOES } from './plates-data.js'
import { GREAT } from './quakes-data.js'

const RAD = Math.PI / 180
const DEPTH = [[70, '#d7263d', 'mělké, do 70 km'], [300, '#f08a24', '70 až 300 km'], [Infinity, '#6a3d9a', 'hluboké, přes 300 km']]
const show = { quakes: true, volcanoes: true }
let source
let plates

/** The plates map also names old volcanoes; here a name needs its triangle. */
const recent = (v) => source.volcanoes.some(([lon, lat]) => Math.hypot(lon - v.lon, lat - v.lat) < 0.3)

/** Radius in degrees of latitude: each whole step of magnitude is about double the size. */
const radius = (mag) => 0.3 * 2 ** (mag - 6.5)

export default {
  id: 'quakes', name: 'Zemětřesení a sopky', group: 'relief', swatch: 'radial-gradient(circle at 35% 40%,#d7263d 20%,transparent 22%),radial-gradient(circle at 70% 65%,#f08a24 13%,transparent 15%),#e9e4d6',
  async load() {
    if (source) return
    const [r, p] = await Promise.all([fetch(`${import.meta.env.BASE_URL}data/atlas/quakes.json`), loadPlates()])
    if (!r.ok) throw new Error(`quakes.json: ${r.status}`)
    plates = p
    source = await r.json()
  },
  draw(ctx, W, H, data) {
    ctx.fillStyle = '#d5e4ee'
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#f1ecdd'
    ctx.fill(pathOf(data.countries, W, H), 'evenodd')
    borders(ctx, W, H, data, '#14263d4d', 1.4)
    const X = (lon) => ((lon + 180) / 360) * W
    const Y = (lat) => ((90 - lat) / 180) * H
    ctx.strokeStyle = '#3d5166'
    ctx.lineWidth = (5 * W) / 8192
    ctx.lineJoin = 'round'
    ctx.beginPath()
    for (const { line } of plates.bounds) line.forEach(([a, b], i) => ctx[i ? 'lineTo' : 'moveTo'](X(a), Y(b)))
    ctx.stroke()
    const size = ctx.shrink ?? 1
    // Degrees of longitude shrink towards the poles, so a circle on the globe is an ellipse on the map.
    const wide = (lat) => 1 / Math.max(0.15, Math.cos(lat * RAD))
    if (show.quakes) {
      ctx.strokeStyle = '#ffffffcc'
      ctx.lineWidth = (1.4 * W) / 8192
      for (const [lon, lat, depth, mag] of source.quakes) {
        const r = radius(mag) * size
        ctx.fillStyle = `${DEPTH.find(([d]) => depth < d)[1]}b8`
        for (const shift of Math.abs(lon) > 170 ? [0, lon > 0 ? -360 : 360] : [0]) {
          ctx.beginPath()
          ctx.ellipse(X(lon + shift), Y(lat), (r * wide(lat) * W) / 360, (r * H) / 180, 0, 0, 2 * Math.PI)
          ctx.fill()
          ctx.stroke()
        }
      }
    }
    if (show.volcanoes) {
      ctx.fillStyle = '#1d1a16'
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = (1.6 * W) / 8192
      for (const [lon, lat] of source.volcanoes) {
        const [w, h] = [(0.5 * size * wide(lat) * W) / 360, (0.5 * size * H) / 180]
        ctx.beginPath()
        ctx.moveTo(X(lon), Y(lat) - h)
        ctx.lineTo(X(lon) + w, Y(lat) + h * 0.7)
        ctx.lineTo(X(lon) - w, Y(lat) + h * 0.7)
        ctx.closePath()
        ctx.stroke()
        ctx.fill()
      }
    }
  },
  names: ['cities'],
  labels: () => [
    ...(show.quakes ? GREAT.map(([name, year, lat, lon, mag, rank]) => ({ name: `${name} ${year}: ${mag.toLocaleString('cs', { minimumFractionDigits: 1 })}`, lat, lon, rank, kind: 'quake', above: true })) : []),
    ...(show.volcanoes ? VOLCANOES.filter(recent).map((v) => ({ ...v, rank: v.rank + 1 })) : []),
    ...named({ city: town }),
  ],
  text: 'Silná zemětřesení (od síly 6,5) z let 1976–2025 a největší (od síly 8,3) už od roku 1900. Čím větší kruh, tím silnější. Čáry jsou <b>hranice litosférických desek</b>: skoro všechno se děje na nich.',
  legend: () => `<p class="key-title">Barva kruhu: jak hluboko zemětřesení vzniklo</p>${colorRow(DEPTH.map(([, c, t]) => [c, t]))}<div class="plates-checks">
      <label class="check"><input type="checkbox" data-show="quakes" ${show.quakes ? 'checked' : ''}> Zemětřesení</label>
      <label class="check"><input type="checkbox" data-show="volcanoes" ${show.volcanoes ? 'checked' : ''}> ▲ Sopky činné od roku 1800</label></div>`,
  mount(app, el) {
    for (const box of el.querySelectorAll('[data-show]')) box.onchange = () => { show[box.dataset.show] = box.checked; app.redraw() }
  },
}
