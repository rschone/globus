// "Vznik a budoucnost": the life of the solar system in steps, drawn simply. An artist's view, not to scale.
import { Group } from 'three'
import { h } from '../dom.js'
import { STORY } from './bodies.js'
import { ball, circle, disc, dust, globe, onOrbit } from './parts.js'
import './system.css'

/** Orbit radii of the drawing, Mercury to Neptune: evenly spread, nothing like the real ones. */
const ORBITS = [1.5, 2.2, 2.9, 3.6, 4.5, 5.4, 6.2, 6.9]
const EARTH = 2

/** What to draw at each step, by its id: a group, and the names that belong in it. */
function scene(id, stage) {
  const group = new Group()
  const name = (text, object, className) => stage.label(text, object, { className, priority: 1 })
  const add = (object, text, className) => {
    group.add(object)
    if (text) name(text, object, className)
    return object
  }
  const system = (from, stretch = 1) => ORBITS.forEach((r, i) => {
    if (i < from) return
    add(circle(r * stretch))
    const planet = add(globe(i < 4 ? 0.1 : 0.22, i === EARTH ? '#5b9bff' : i < 4 ? '#b9a48c' : '#d9c7a0'))
    planet.position.copy(onOrbit(r * stretch, i * 2.4))
    if (i === EARTH) name('Země', planet, 'warm')
  })

  if (id === 'cloud') add(dust(2600, 7, ['#8fa6d8', '#b49a82', '#6f7fa8'], ball(7, 0.7)))
  else if (id === 'collapse') {
    add(dust(2600, 11, ['#b49a82', '#d6b48a', '#8fa6d8'], ball(5.5, 0.4, 0.8)))
    add(globe(0.5, '#ff9a4d', 2.4), 'Tady se rodí Slunce')
  } else if (id === 'disc') {
    add(dust(3200, 13, ['#d6b48a', '#b49a82', '#f0d3a8'], disc(0.9, 7, 0.35)))
    add(globe(0.75, '#ffb054', 1.7), 'Mladé Slunce')
  } else if (id === 'planets') {
    add(globe(0.65, '#ffd25e', 1.5), 'Slunce')
    ORBITS.forEach((r, i) => {
      add(dust(140, 17 + i, ['#d6b48a', '#b49a82'], disc(r - 0.22, r + 0.22, 0.15), 0.07))
      add(globe(i < 4 ? 0.11 : 0.24, i < 4 ? '#c4a484' : '#d9c7a0')).position.copy(onOrbit(r, i * 2.4))
    })
  } else if (id === 'today' || id === 'brighter') {
    add(globe(id === 'today' ? 0.65 : 0.85, id === 'today' ? '#ffd25e' : '#fff0b0', id === 'today' ? 1.35 : 1.6), 'Slunce')
    system(0)
  } else if (id === 'giant') {
    add(globe(2.65, '#e0502a', 1.08), 'Červený obr')
    add(circle(ORBITS[EARTH], '#7fb2ff'))
    const earth = add(globe(0.1, '#5b9bff'), 'Země? To se neví', 'warm')
    earth.position.copy(onOrbit(ORBITS[EARTH], -1.4))
    system(3)
  } else if (id === 'nebula') {
    add(dust(2400, 23, ['#6fd0c0', '#d97aa8', '#8f9ee8'], ball(5.5, 0.75, 0.12)), 'Planetární mlhovina')
    add(globe(0.2, '#eaf4ff', 2), 'Zbytek Slunce')
  } else if (id === 'dwarf') {
    add(globe(0.16, '#dcebff', 1.8), 'Bílý trpaslík')
    ORBITS.slice(3).forEach((r) => add(circle(r, '#2e3a52')))
  }
  return group
}

let step = 'today'

function mount(panel, stage, clock, app) {
  const groups = STORY.steps.map((s) => stage.add(scene(s.id, stage)))
  const slider = h('input', { type: 'range', className: 'sys-slider', min: 0, max: STORY.steps.length - 1, step: 1, 'aria-label': 'Čas od vzniku po budoucnost' })
  const title = h('h3', {})
  const when = h('p', { className: 'hint' })
  const text = h('p', {})
  const card = h('div', { className: 'card sys-card', 'aria-live': 'polite' }, title, when, text)
  const back = h('button', { type: 'button' }, '‹ Zpět')
  const next = h('button', { type: 'button' }, 'Dál ›')

  function show(i) {
    const at = Math.max(0, Math.min(STORY.steps.length - 1, i))
    const s = STORY.steps[at]
    step = s.id
    groups.forEach((g, k) => { g.visible = k === at })
    slider.value = at
    slider.setAttribute('aria-valuetext', `${s.title}, ${s.when}`)
    title.textContent = s.title
    when.textContent = s.when
    text.textContent = s.text
    back.disabled = at === 0
    next.disabled = at === STORY.steps.length - 1
    stage.invalidate()
  }
  slider.oninput = () => show(+slider.value)
  back.onclick = () => show(+slider.value - 1)
  next.onclick = () => { show(+slider.value + 1); app.reveal?.(card) }

  const more = (summary, body) => h('details', {}, h('summary', {}, summary), h('p', {}, body))
  panel.append(
    h('p', { className: 'sp-note' }, STORY.note),
    slider,
    h('div', { className: 'chips sys-steps' }, back, next),
    card,
    more('Proč záleží na hmotnosti?', STORY.mass),
    more('Proč Slunce nevybuchne?', STORY.noSupernova),
    more('Co se neví jistě?', STORY.uncertain),
  )
  stage.setHome({ distance: 24, azimuth: 0, elevation: 32 })
  show(STORY.steps.findIndex((s) => s.id === step))
}

export default { id: 'story', name: 'Vznik a budoucnost', speeds: false, mount, enter() {}, exit() {} }
