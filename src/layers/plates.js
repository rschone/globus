import './plates.css'
import { arrowHead, line } from '../globe.js'
import { destination } from '../geo.js'
import { borders, named, pathOf, town } from '../paint.js'
import { FEATURES, MAIN, VOLCANOES, motion, plateColor } from './plates-data.js'

const INK = '#14263d'
const APART = '#c22f1a'
const COLLIDE = '#3b1f5e'
const RAD = Math.PI / 180

let source
const show = { arrows: true, volcanoes: true }

const arrows = () => Object.entries(MAIN).flatMap(([code, p]) =>
  p.arrows.map(([lat, lon]) => ({ lat, lon, ...motion(code, lat, lon) })))

const cm = (v) => `${v.toLocaleString('cs', { maximumFractionDigits: v < 1.5 ? 1 : 0 })} cm za rok`

function strokeLines(ctx, W, H, list, width, color, dash = []) {
  ctx.lineWidth = width
  ctx.strokeStyle = color
  ctx.setLineDash(dash)
  ctx.beginPath()
  for (const { line: pts } of list)
    pts.forEach(([a, b], i) => ctx[i ? 'lineTo' : 'moveTo'](((a + 180) / 360) * W, ((90 - b) / 180) * H))
  ctx.stroke()
  ctx.setLineDash([])
}

/** Triangles standing on a subduction line, pointing into the plate that stays on top. */
function teeth(ctx, W, H, list) {
  // Degrees of latitude; on a zoomed-in patch they shrink to stay the same size on screen.
  const size = 1.5 * (ctx.shrink ?? 1)
  const gap = 3.2 * (ctx.shrink ?? 1)
  ctx.fillStyle = COLLIDE
  ctx.beginPath()
  for (const { line: pts, teeth: side } of list) {
    let next = gap / 2
    let done = 0
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = pts[i - 1]
      // Work in degrees of latitude so the teeth keep their shape on the sphere.
      const k = Math.max(0.1, Math.cos(b * RAD))
      const dx = (pts[i][0] - a) * k
      const dy = pts[i][1] - b
      const len = Math.hypot(dx, dy)
      for (; len && next <= done + len; next += gap) {
        const [ux, uy] = [dx / len, dy / len]
        const [nx, ny] = side === 'L' ? [-uy, ux] : [uy, -ux]
        const at = (along, out) => [
          ((a + (ux * (next - done + along) + nx * out) / k + 180) / 360) * W,
          ((90 - b - uy * (next - done + along) - ny * out) / 180) * H,
        ]
        ctx.moveTo(...at(-size / 2, 0))
        ctx.lineTo(...at(0, size * 0.9))
        ctx.lineTo(...at(size / 2, 0))
        ctx.closePath()
      }
      done += len
    }
  }
  ctx.fill()
}

/** The arrows are sized for the whole globe and shrink as the camera comes closer. */
const sized = (altitude) => Math.max(0.03, Math.min(1, altitude / 0.7))
let drawn = 1
let onMove

function overlay(app) {
  const scale = sized((drawn = app.globe.altitude))
  app.globe.setOverlay('plate-motion', show.arrows
    ? arrows().flatMap(({ lat, lon, speed, bearing }) => {
      const length = (4 + speed * 1.2) * scale
      const at = (d) => destination(lat, lon, bearing, d)
      const shaft = Array.from({ length: 6 }, (_, i) => at((length * i) / 5))
      return [...line(shaft, INK, 3.5), ...arrowHead(at(length), at(length + 2.2 * scale), INK, 0.04 * scale)]
    })
    : [])
  app.globe.stage.classList.toggle('plates-no-arrows', !show.arrows)
  app.globe.stage.classList.toggle('plates-no-volcanoes', !show.volcanoes)
  app.globe.dirty = true
}

const swatch = (body) => `<svg viewBox="0 0 48 20" width="48" height="20" aria-hidden="true">${body}</svg>`
const stroke = (color, width, extra = '') => `<path d="M2 10H46" stroke="${color}" stroke-width="${width}" fill="none" ${extra}/>`
const KEY = [
  [swatch(stroke(APART, 9) + stroke('#fff', 3)), '<b>Rozestupují se</b>: vzniká nová kůra.'],
  [swatch(stroke(COLLIDE, 4) + `<path fill="${COLLIDE}" d="M7 10l5-8 5 8zM21 10l5-8 5 8zM35 10l5-8 5 8z"/>`), '<b>Srážejí se</b>: zuby jsou na horní desce.'],
  [swatch(stroke('#fff', 7) + stroke(INK, 4, 'stroke-dasharray="9 5"')), '<b>Posouvají se</b> podél sebe.'],
]

export async function loadPlates() {
  if (source) return source
  const r = await fetch(`${import.meta.env.BASE_URL}data/plates.json`)
  if (!r.ok) throw new Error(`plates.json: ${r.status}`)
  const json = await r.json()
  json.plates = json.plates.map((p) => ({ ...p, list: [p] }))
  return (source = json)
}

export default {
  id: 'plates', name: 'Litosférické desky', group: 'relief', swatch: 'conic-gradient(#e8b48c 30%,#b9cf9b 0 60%,#9fc6d8 0)',
  load: loadPlates,
  draw(ctx, W, H, data) {
    const paintPlates = () => {
      for (const p of source.plates) {
        const path = pathOf(p.list, W, H)
        ctx.fillStyle = ctx.strokeStyle = plateColor(p.code)
        ctx.fill(path, 'evenodd')
        ctx.lineWidth = W / 4096
        ctx.stroke(path)
      }
    }
    paintPlates()
    // Coastlines: stroke all borders, then paint the land over, which leaves only the half outside it.
    borders(ctx, W, H, data, '#4a5f73', 7)
    ctx.save()
    ctx.clip(pathOf(data.countries, W, H), 'evenodd')
    paintPlates()
    ctx.fillStyle = '#14263d2e'
    ctx.fillRect(0, 0, W, H)
    ctx.restore()

    const of = (kind) => source.bounds.filter((b) => b.kind === kind)
    ctx.lineCap = 'butt'
    ctx.lineJoin = 'round'
    strokeLines(ctx, W, H, of('slide'), W / 500, '#fff')
    strokeLines(ctx, W, H, of('slide'), W / 850, INK, [W / 260, W / 480])
    strokeLines(ctx, W, H, of('apart'), W / 430, APART)
    strokeLines(ctx, W, H, of('apart'), W / 1300, '#fff')
    strokeLines(ctx, W, H, of('collide'), W / 750, COLLIDE)
    teeth(ctx, W, H, of('collide').filter((b) => b.teeth))
  },
  names: ['cities'],
  labels: () => [
    // Plate names matter most here: they show from afar and take their room before anything else.
    ...Object.values(MAIN).map(({ name, label: [lat, lon], spots, rank }) => ({ name: /á$/.test(name) ? `${name} deska` : `deska ${name}`, lat, lon, spots, rank: 1, priority: 10 - rank, kind: 'plate' })),
    ...FEATURES,
    ...VOLCANOES,
    ...named({ city: town }),
    ...arrows().map(({ lat, lon, speed }) => ({ name: cm(speed), lat, lon, rank: 1, kind: 'speed' })),
  ],
  text: 'Obal Země je rozlámaný na litosférické desky. Pohybují se o pár centimetrů za rok, na okrajích bývají zemětřesení a sopky. <b>Česko leží na Euroasijské desce, daleko od okraje.</b>',
  legend: () => `<ul class="plates-key">${KEY.map(([s, t]) => `<li>${s}<span>${t}</span></li>`).join('')}</ul>
    <div class="plates-checks">
      <label class="check"><input type="checkbox" data-show="arrows" ${show.arrows ? 'checked' : ''}> Šipky pohybu</label>
      <label class="check"><input type="checkbox" data-show="volcanoes" ${show.volcanoes ? 'checked' : ''}> Sopky</label>
    </div>`,
  mount(app, legendEl) {
    for (const box of legendEl.querySelectorAll('[data-show]'))
      box.onchange = () => { show[box.dataset.show] = box.checked; overlay(app) }
    onMove = () => {
      if (Math.abs(Math.log(sized(app.globe.altitude) / sized(drawn))) > 0.25) overlay(app)
    }
    app.globe.on('move', onMove)
    overlay(app)
  },
  unmount(app) {
    const at = app.globe.listeners.move.indexOf(onMove)
    if (at >= 0) app.globe.listeners.move.splice(at, 1)
    app.globe.setOverlay('plate-motion')
    app.globe.stage.classList.remove('plates-no-arrows', 'plates-no-volcanoes')
  },
}
