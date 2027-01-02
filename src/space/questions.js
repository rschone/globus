// "Otázky z vesmíru": a list of questions, each a small experiment with a guess first.
import { Group } from 'three'
import { h } from '../dom.js'
import { ball, circle, disc, dust, globe, onOrbit } from './parts.js'
import { ageAt, colourOf, grainAt, lifeText, logPlace, logValue, starAt, years } from './questions-logic.js'
import { SNOW_LINE_AU, UNIVERSE_GYR, WHY, spinUp } from './why.js'
import './system.css'

const times = (v) => `${v.toLocaleString('cs', { maximumFractionDigits: 1 })}×`

function range(label, value, oninput) {
  const input = h('input', { type: 'range', className: 'sys-slider', min: 0, max: 1000, step: 1, 'aria-label': label })
  const said = h('b', {})
  input.value = Math.round(value * 1000)
  input.oninput = () => oninput(input.value / 1000)
  return { input, said, el: h('div', {}, h('label', {}, `${label}: `, said), input) }
}

/* ---------------- the experiments: each builds its picture and returns the controls ---------------- */

function stars(stage, group, q) {
  const { min, max, start } = q.control
  let mass = start
  let age = 0.4
  const pair = [-2.6, 2.6].map((x) => {
    const holder = new Group()
    holder.position.x = x
    group.add(holder)
    return { holder, mesh: null, label: null, key: '' }
  })

  /** A star is drawn anew only when its look changes. */
  function draw(side, m, name) {
    const s = starAt(m, ageAt(age))
    const size = s.phase === 'end' ? { white: 0.16, neutron: 0.09, hole: 0.3 }[s.end.id] : Math.min(2.4, 0.8 * s.radius ** 0.4)
    const colour = s.phase === 'end' && s.end.id === 'hole' ? '#000000' : colourOf(s.kelvin).colour
    const what = { main: name, giant: m > 8 ? 'Veleobr' : 'Červený obr', flash: 'Supernova', end: { white: 'Bílý trpaslík', neutron: 'Neutronová hvězda', hole: 'Černá díra' }[s.end.id] }[s.phase]
    const key = [what, size.toFixed(2), colour].join()
    if (key === side.key) return s
    side.key = key
    if (side.mesh) stage.remove(side.mesh)
    side.mesh = globe(size, colour, s.phase === 'flash' ? 1.8 : 1.15)
    if (colour === '#000000') side.mesh.add(circle(size * 1.6, '#ffb066'))
    side.holder.add(side.mesh)
    side.mesh.rotation.x = colour === '#000000' ? 1.2 : 0
    side.label = stage.label(what, side.mesh, { priority: 2 })
    return s
  }

  const massRange = range(q.control.label, logPlace(mass, min, max), (t) => { mass = logValue(t, min, max); update() })
  const ageRange = range('Čas od zrození', age, (t) => { stop(); age = t; update() })
  const facts = h('p', { 'aria-live': 'polite' })
  const play = h('button', { type: 'button' })
  let running = null
  const stop = () => { running?.(); running = null; play.textContent = stage.reduced ? 'Posunout čas' : '▶ Spustit čas' }
  play.onclick = () => {
    if (stage.reduced) { age = age >= 1 ? 0 : Math.min(1, age + 0.08); return update() }
    if (running) return stop()
    if (age >= 1) age = 0
    play.textContent = '❚❚ Zastavit'
    running = stage.run((dt) => {
      age = Math.min(1, age + dt / 16)
      update()
      if (age === 1) stop()
    })
  }

  function update() {
    draw(pair[0], 1, 'Slunce')
    const s = draw(pair[1], mass, 'Tvoje hvězda')
    massRange.said.textContent = `${mass.toLocaleString('cs', { maximumSignificantDigits: 2 })} Slunce`
    massRange.input.setAttribute('aria-valuetext', massRange.said.textContent)
    ageRange.said.textContent = ageAt(age) >= UNIVERSE_GYR ? 'stáří vesmíru' : years(ageAt(age))
    ageRange.input.setAttribute('aria-valuetext', ageRange.said.textContent)
    ageRange.input.value = Math.round(age * 1000)
    facts.replaceChildren(`Barva za života: ${colourOf(starAt(mass, 0).kelvin).name}. Svítí ${lifeText(mass)}. Konec: ${s.end.text}`)
    stage.invalidate()
  }
  stage.setHome({ distance: 13, azimuth: 0, elevation: 8 })
  stop()
  update()
  return [massRange.el, ageRange.el, h('div', { className: 'chips' }, play), facts, h('p', { className: 'hint' }, 'Na posuvníku času je každý desetinásobek stejně dlouhý.')]
}

/** Where a distance from the Sun is drawn: the square root, so that 30 au and 0.3 au both show. */
const radius = (au) => 1.35 * Math.sqrt(au)

function snowline(stage, group, q) {
  const { min, max, start } = q.control
  let au = start
  const line = radius(SNOW_LINE_AU)
  group.add(
    dust(1200, 31, ['#c89a6a', '#a8825e'], disc(0.7, line, 0.2)),
    dust(3000, 37, ['#cfe6ff', '#a9c6ee', '#b49a82'], disc(line, radius(max) + 0.3, 0.2)),
  )
  const sun = globe(0.45, '#ffb054', 1.6)
  group.add(sun)
  stage.label('Mladé Slunce', sun, { className: 'warm', priority: 3 })
  group.add(circle(line, '#7fd4ff'))
  const at = new Group()
  at.position.copy(onOrbit(line, 2))
  group.add(at)
  stage.label('Sněžná čára', at, { priority: 4 })
  q.marks.forEach((m, i) => {
    const dot = globe(0.09, '#d9c7a0')
    dot.position.copy(onOrbit(radius(m.au), -0.5 - i * 0.35))
    group.add(dot)
    stage.label(m.name, dot, { className: 'soft', priority: 2 })
  })
  const rock = globe(0.22, '#b9845a')
  const ice = globe(0.34, '#e6f4ff')
  ice.material.transparent = true
  ice.material.opacity = 0.55
  const grain = new Group()
  grain.add(rock, ice)
  group.add(grain)
  const label = stage.label('Zrnko', rock, { className: 'chip', priority: 5 })

  const said = h('p', { 'aria-live': 'polite' })
  const control = range(q.control.label, logPlace(au, min, max), (t) => { au = logValue(t, min, max); update() })
  function update() {
    const g = grainAt(au)
    grain.position.copy(onOrbit(radius(au), Math.PI / 2 + 0.6))
    ice.visible = g.ice
    label.text(g.ice ? 'Zrnko s ledem' : 'Zrnko bez ledu')
    control.said.textContent = `${au.toLocaleString('cs', { maximumSignificantDigits: 2 })} au od Slunce`
    control.input.setAttribute('aria-valuetext', control.said.textContent)
    said.textContent = `Teplota asi ${g.celsius.toLocaleString('cs')} °C. Pevné je: ${g.ice ? 'kámen, kov a led' : 'jen kámen a kov'}.`
    stage.invalidate()
  }
  stage.setHome({ distance: 24, azimuth: 0, elevation: 55 })
  update()
  return [control.el, said, h('p', { className: 'hint' }, '1 au je vzdálenost Země od Slunce.')]
}

function spin(stage, group, q) {
  const { min, max, start } = q.control
  let size = start / 100
  const cloud = new Group()
  group.add(cloud)
  const grains = dust(2800, 41, ['#b49a82', '#d6b48a', '#8fa6d8'], ball(6, 1, 0.6))
  // A few bright knots, so that the turning can be followed.
  const knots = [0, 1, 2].map((i) => {
    const knot = globe(0.14, '#fff1c4')
    knot.position.copy(onOrbit(5, i * 2.1))
    cloud.add(knot)
    return knot
  })
  cloud.add(grains)
  const sun = globe(0.6, '#ffb054', 1.6)
  group.add(sun)
  stage.label('Tady vznikne Slunce', sun, { className: 'warm', priority: 2 })

  const said = h('p', { 'aria-live': 'polite' })
  const input = h('input', { type: 'range', className: 'sys-slider', min, max, step: 1, value: start, 'aria-label': q.control.label })
  const value = h('b', {})
  const play = h('button', { type: 'button' }, '▶ Roztočit')
  let running = null
  play.hidden = stage.reduced
  play.onclick = () => {
    if (running) {
      running()
      running = null
    } else running = stage.run((dt) => { cloud.rotation.y += dt * 0.12 * spinUp(size) })
    play.textContent = running ? '❚❚ Zastavit' : '▶ Roztočit'
  }
  function update() {
    // The less room, the flatter: a ball at the start, a thin disc at the end.
    const flat = Math.max(0.08, ((size - min / 100) / ((max - min) / 100)) ** 1.5)
    grains.scale.set(size, size * flat, size)
    for (const knot of knots) knot.position.setLength(5 * size)
    sun.scale.setScalar(Math.min(1.4, 0.3 + (1 - size)))
    value.textContent = `${Math.round(size * 100)} %`
    said.textContent = `Točí se ${times(spinUp(size))} rychleji než na začátku.`
    stage.invalidate()
  }
  input.oninput = () => { size = input.value / 100; update() }
  stage.setHome({ distance: 22, azimuth: 0, elevation: 22 })
  update()
  return [h('div', {}, h('label', {}, `${q.control.label}: `, value), input), h('div', { className: 'chips' }, play), said]
}

const SCENES = { stars, snowline, spin }

/* ---------------- the list, the guess and the answer ---------------- */

let chosen = 'stars'
const guesses = {}

function mount(panel, stage, clock, app) {
  const questions = WHY.filter((q) => SCENES[q.id])
  let group = null
  const body = h('div', { className: 'sp-scene' })
  const list = h('div', { className: 'sys-questions', role: 'group', 'aria-label': 'Otázka' }, ...questions.map((q) => {
    const button = h('button', { type: 'button' }, q.question)
    button.onclick = () => { show(q); app.reveal?.(body) }
    button.dataset.id = q.id
    return button
  }))

  function guess(q) {
    const answer = h('div', { className: 'sys-answer', role: 'status' })
    const options = q.guess.options.map((text, i) => {
      const b = h('button', { type: 'button' }, text)
      b.onclick = () => choose(i)
      b.dataset.i = i
      return b
    })
    function choose(i) {
      guesses[q.id] = i
      for (const b of options) {
        const k = +b.dataset.i
        b.disabled = true
        b.setAttribute('aria-pressed', k === i)
        if (k === q.guess.correct) b.textContent = `✓ ${q.guess.options[k]}`
      }
      answer.replaceChildren(
        h('p', {}, h('b', {}, i === q.guess.correct ? 'Správně. ' : 'Ne. '), q.answer),
        q.extra ? h('p', {}, q.extra) : '',
        h('p', { className: 'hint' }, h('b', {}, 'Co se přesně neví: '), q.uncertain),
      )
    }
    const card = h('div', { className: 'card sys-card' }, h('p', {}, h('b', {}, q.guess.text)), h('div', { className: 'chips' }, ...options), answer)
    if (guesses[q.id] !== undefined) choose(guesses[q.id])
    return card
  }

  function show(q) {
    chosen = q.id
    for (const b of list.children) b.setAttribute('aria-pressed', b.dataset.id === q.id)
    stage.stop()
    if (group) stage.remove(group)
    group = stage.add(new Group())
    body.replaceChildren(
      h('h3', {}, q.question),
      guess(q),
      ...SCENES[q.id](stage, group, q),
      h('p', { className: 'hint' }, q.changes),
      h('p', { className: 'sp-note' }, q.note),
    )
  }

  panel.append(list, body)
  show(questions.find((q) => q.id === chosen))
}

export default { id: 'why', name: 'Otázky z vesmíru', speeds: false, mount, enter() {}, exit() {} }
