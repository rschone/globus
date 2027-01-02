// "Sluneční soustava": the planets where they are on the clock's date, in a scale the pupil chooses.
import { AmbientLight, BufferGeometry, LineBasicMaterial, LineLoop, PointLight, Vector3 } from 'three'
import { h } from '../dom.js'
import { orbit, planets } from './astro.js'
import { BODIES } from './bodies.js'
import { card as cardNodes } from './card.js'
import { nameLayer } from './names.js'
import { bodyMesh } from './parts.js'
import { bodyRadius, modelScale, place, scaleText, viewDistance } from './system-logic.js'
import './system.css'

const byId = (id) => BODIES.find((b) => b.id === id)
/** Which name stays when there is no room for all. */
const PRIORITY = { sun: 9, earth: 8, jupiter: 7, saturn: 6, mars: 5, venus: 4, mercury: 3, uranus: 2, neptune: 1 }
const DRAWN = ['sun', 'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']
let scale = { trueSizes: false, trueDistances: false }
let chosen = null
let view = 'all'
let off = null
let names = null

function mount(panel, stage, clock, app) {
  const meshes = {}
  const lines = {}
  for (const id of DRAWN) {
    const mesh = stage.add(bodyMesh(stage, byId(id)))
    mesh.userData = { id, pick: true }
    meshes[id] = mesh
    if (id !== 'sun') lines[id] = stage.add(new LineLoop(new BufferGeometry(), new LineBasicMaterial({ color: id === 'earth' ? '#7fb2ff' : '#52617d' })))
  }
  // The Sun lights the planets; without decay, so that the far ones stay visible.
  const light = new PointLight('#ffffff', 2.4, 0, 0)
  stage.add(light, new AmbientLight('#ffffff', 0.55))

  // Own names: they go round the bodies and never over one.
  names = nameLayer(app.globe.stage, stage)
  for (const id of DRAWN) names.add(byId(id).name, meshes[id], { priority: PRIORITY[id], reach: id === 'saturn' ? 1.7 : 1, className: id === 'earth' ? 'warm' : '' })

  const world = ([x, y, z]) => new Vector3(x, y, z).multiplyScalar(modelScale(scale.trueDistances))

  function move() {
    for (const p of planets(clock.date)) meshes[p.id].position.copy(world(place(p, scale.trueDistances)))
    stage.invalidate()
  }

  function resize() {
    for (const id of DRAWN) {
      const r = bodyRadius(id, byId(id).diameterKm, scale) * modelScale(scale.trueDistances)
      meshes[id].scale.setScalar(r)
      meshes[id].userData.radius = r
      if (lines[id]) lines[id].geometry.setFromPoints(orbit(id, 240, clock.date).map((p) => world(place(p, scale.trueDistances))))
    }
    move()
  }

  const note = h('p', { className: 'sp-note' })
  const card = h('div', { className: 'card sys-card', 'aria-live': 'polite' })

  function show(id, fly = true) {
    chosen = id
    for (const b of bodies.children) b.setAttribute('aria-pressed', b.dataset.id === id)
    card.hidden = !id
    if (!id) return card.replaceChildren()
    card.replaceChildren(...cardNodes(byId(id), !!meshes[id]))
    const mesh = meshes[id === 'moon' ? 'earth' : id]
    if (fly && mesh) stage.flyTo(mesh, Math.max(1.5, mesh.userData.radius * 14))
  }

  const bodies = h('div', { className: 'chips', role: 'group', 'aria-label': 'O čem číst' }, ...BODIES.map((b) => {
    const button = h('button', { type: 'button' }, b.name)
    button.dataset.id = b.id
    button.onclick = () => { show(b.id); app.reveal?.(card) }
    return button
  }))

  const home = () => stage.setHome({ distance: viewDistance(view, scale.trueDistances), azimuth: 0, elevation: 58 })
  const views = h('div', { className: 'chips', role: 'group', 'aria-label': 'Co je v záběru' }, ...[['inner', 'Vnitřní planety'], ['all', 'Celá soustava']].map(([id, text]) => {
    const b = h('button', { type: 'button' }, text)
    b.onclick = () => { view = id; pressView(); home() }
    b.value = id
    return b
  }))
  const pressView = () => { for (const b of views.children) b.setAttribute('aria-pressed', b.value === view) }
  pressView()

  const choice = (title, key) => {
    const buttons = [['Přehledně', false], ['Ve správném poměru', true]].map(([text, value]) => {
      const b = h('button', { type: 'button' }, text)
      b.onclick = () => {
        scale = { ...scale, [key]: value }
        press()
        resize()
        home()
        show(chosen, false)
      }
      b.value = value
      return b
    })
    const press = () => { for (const b of buttons) b.setAttribute('aria-pressed', b.value === String(scale[key])); note.textContent = scaleText(scale) }
    press()
    return h('div', { className: 'sys-scale', role: 'group', 'aria-label': title }, h('span', {}, title), h('div', { className: 'chips' }, ...buttons))
  }

  panel.append(
    h('p', {}, 'Planety jsou tam, kde se v daný den opravdu nacházejí. Spusť čas: čím blíž ke Slunci, tím rychleji planeta obíhá.'),
    views,
    choice('Velikosti', 'trueSizes'),
    choice('Vzdálenosti', 'trueDistances'),
    note,
    h('p', { className: 'hint' }, 'Klepni na planetu nebo na její jméno níže.'),
    bodies,
    card,
  )

  home()
  stage.onPick((object) => {
    if (!object) return
    show(object.userData.id)
    app.reveal?.(card)
  })
  resize()
  show(chosen, false)
  off = clock.on(move)
}

export default {
  id: 'system',
  name: 'Sluneční soustava',
  speeds: ['day', 'week', 'month', 'year'],
  speed: 'week',
  mount,
  enter() {},
  exit() {
    off?.()
    names?.remove()
    off = names = null
  },
}
