import { arrowHead, line } from '../globe.js'
import { borders, colorRow, named, pathOf, town, water } from '../paint.js'
import { currents, smooth } from './currents.js'
import './water.css'

const LAND = '#efe3bf'
const INLAND = '#1f7fc4'
const WARM = '#c90f1f'
const COLD = '#10287f'
const PERIOD = 0.05

const routes = currents.map((c) => ({ ...c, points: smooth(c.path) }))
const at = (points, f) => points[Math.round((points.length - 1) * f)]
const label = (c, extra) => {
  const [lat, lon] = at(c.points, 0.45)
  const spots = [0.65, 0.25].map((f) => at(c.points, f))
  return { name: `${c.name} · ${c.warm ? 'teplý' : 'studený'}`, lat, lon, spots, kind: c.warm ? 'current-warm' : 'current-cold', rank: c.rank, above: true, ...extra }
}

/** Arrows and dashes shrink with the zoom, so they keep their size on screen. */
const sized = (altitude) => Math.max(0.02, Math.min(1, altitude))

let shown = true
let view = null

function draw() {
  const { app, chosen } = view
  const zoom = (view.drawn = app.globe.altitude)
  const scale = sized(zoom)
  view.flowing = []
  const objects = []
  for (const c of shown ? routes : []) {
    const color = c.warm ? WARM : COLD
    const on = c === chosen
    const opacity = chosen && !on ? 0.45 : 1
    const width = on ? 6 : 3.5
    // Cold currents are dashed and warm ones solid, so they differ without colour.
    const parts = line(c.points, color, width, { dashed: !c.warm, opacity })
    let flow = parts.at(-1)
    if (c.warm) {
      flow = line(c.points, '#ffd5c2', width * 0.4, { dashed: true, casing: false, opacity }).at(-1)
      flow.renderOrder = 3.5
      parts.push(flow)
    }
    Object.assign(flow.material, { dashSize: PERIOD * scale * (c.warm ? 0.35 : 0.65), gapSize: PERIOD * scale * (c.warm ? 0.65 : 0.35) })
    flow.material.userData.fitted = parts.at(-1).material.userData.fitted = true
    view.flowing.push(flow.material)
    const size = (on ? 0.055 : 0.038) * scale
    for (const [i, s] of [[c.points.length - 1, size], [Math.round(c.points.length * 0.75), size * 0.65]]) {
      const [edge] = arrowHead(c.points[i - 2], c.points[i], '#ffffff', s * 1.35)
      edge.material.side = 1 // BackSide: the larger cone shows only as a rim
      const [head] = arrowHead(c.points[i - 2], c.points[i], color, s)
      for (const m of [edge, head]) Object.assign(m.material, { transparent: true, opacity })
      parts.push(edge, head)
    }
    objects.push(...parts)
  }
  app.globe.setOverlay('currents', objects)
}

function refresh() {
  const { app, chosen } = view
  app.labels.setMap(map.labels())
  app.labels.pin('current', shown && chosen ? [label(chosen, { on: true })] : [])
  draw()
}

function choose(id) {
  view.chosen = routes.find((c) => c.id === id) ?? null
  const { chosen, app, info } = view
  info.textContent = chosen ? `${chosen.name} (${chosen.warm ? 'teplý' : 'studený'}). ${chosen.text}` : ''
  refresh()
  if (!chosen) return
  if (chosen.id === 'zapadni-prihon') return app.globe.flyTo(-70, 20, 0.95)
  const [lat, lon] = at(chosen.points, 0.5)
  app.globe.flyTo(lat, lon, Math.max(0.35, Math.min(0.9, chosen.points.length / 140)))
}

const map = {
  id: 'water', group: 'water',
  name: 'Oceány a vodstvo',
  swatch: `linear-gradient(115deg,${LAND} 34%,#7ab8db 34% 58%,${WARM} 58% 66%,#4f97c6 66% 80%,#2c6fa3 80%)`,
  image: 'terrain.jpg',
  draw(ctx, W, H, data) {
    ctx.fillStyle = LAND
    ctx.fill(pathOf(data.countries, W, H), 'evenodd')
    borders(ctx, W, H, data, '#8c7b4a66', 1.5)
    water(ctx, W, H, data, INLAND, { maxRank: 12, scale: 0.75 })
  },
  names: ['cities', 'rivers', 'seas'],
  labels: () => [...(shown ? routes.filter((c) => c !== view?.chosen).map((c) => label(c)) : []), ...named({ city: town })],
  text: 'Mořské proudy jsou obrovské „řeky“ v oceánu. Rozvážejí teplo po Zemi, ovlivňují počasí a srážky, pomáhají lodím a přinášejí živiny rybám.',
  legend: () => colorRow([
    ['linear-gradient(90deg,#cfeaf5,#7ab8db,#2c6fa3)', 'moře: čím tmavší, tím hlubší'],
    [INLAND, 'řeky a jezera'],
    [`linear-gradient(#0000 30%,${WARM} 30% 70%,#0000 70%)`, 'teplý proud: plná čára'],
    [`repeating-linear-gradient(90deg,${COLD} 0 6px,#fff 6px 9px)`, 'studený proud: přerušovaná čára'],
  ]),
  mount(app, legendEl) {
    const box = document.createElement('div')
    box.className = 'currents'
    box.innerHTML = `
      <label class="check"><input type="checkbox" ${shown ? 'checked' : ''}> Mořské proudy</label>
      <select aria-label="Vyber mořský proud" ${shown ? '' : 'disabled'}><option value="">Najdi proud…</option>${[...routes].sort((a, b) => a.name.localeCompare(b.name, 'cs')).map((c) => `<option value="${c.id}">${c.name}</option>`).join('')}</select>
      <p aria-live="polite"></p>`
    legendEl.append(box)
    const select = box.querySelector('select')
    view = { app, chosen: null, info: box.querySelector('p') }
    box.querySelector('input').onchange = (e) => {
      shown = e.target.checked
      select.disabled = !shown
      select.value = ''
      choose('')
    }
    select.onchange = () => choose(select.value)
    view.onMove = () => {
      if (shown && Math.abs(Math.log(app.globe.altitude / view.drawn)) > 0.25) draw()
    }
    app.globe.on('move', view.onMove)
    draw()
    const still = matchMedia('(prefers-reduced-motion: reduce)')
    view.timer = setInterval(() => {
      if (!shown || still.matches || document.hidden) return
      const offset = -((performance.now() / 1000) * 0.022 * sized(view.drawn))
      for (const m of view.flowing) m.dashOffset = offset
      app.globe.dirty = true
    }, 50)
  },
  unmount(app) {
    if (!view) return
    clearInterval(view.timer)
    const listeners = app.globe.listeners.move
    listeners.splice(listeners.indexOf(view.onMove), 1)
    app.globe.setOverlay('currents')
    app.labels.pin('current')
    view = null
  },
}

export default map
