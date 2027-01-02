// The year: the Earth going round the Sun with its axis always pointing the same way.
import { CylinderGeometry, Group, Mesh, MeshBasicMaterial, Quaternion, Vector3 } from 'three'
import { line } from '../globe.js'
import { h } from '../dom.js'
import { AXIS, moon, planets, seasons, sun } from './astro.js'
import { PART1 } from './bodies.js'
import { dir, earthBall, moonBall, stars, sunBall } from './day.js'

const T = PART1.seasons
const ORBIT = 6
const EARTH = 1.15
const RAD = Math.PI / 180
const DAY = 86400e3
/** The Earth is drawn with Czechia always at noon: at a week a second it would only flicker. */
const NOON = 15
const STOPS = ['march', 'june', 'september', 'december']
const DATES = { march: '20. března', june: '21. června', september: '23. září', december: '21. prosince' }
const Y = new Vector3(0, 1, 0)
/** The ecliptic (x to the March equinox, z north) laid into the scene, where y is up. */
const flat = (x, y, z) => new Vector3(x, z, -y)
const POLE = flat(...AXIS).normalize()

/** Where the Earth stands on its orbit, drawn as a circle. */
function earthAt(date) {
  const e = planets(date).find((p) => p.id === 'earth')
  const a = Math.atan2(e.y, e.x)
  return flat(Math.cos(a), Math.sin(a), 0).multiplyScalar(ORBIT)
}

/** Turns the globe so that its axis keeps its direction and `NOON` faces the Sun. */
function facing(toSun, declination) {
  const tilt = new Quaternion().setFromUnitVectors(Y, POLE)
  const around = (v) => v.clone().addScaledVector(POLE, -v.dot(POLE)).normalize()
  const [from, to] = [around(dir(declination, NOON).applyQuaternion(tilt)), around(toSun)]
  const angle = Math.atan2(from.clone().cross(to).dot(POLE), from.dot(to))
  return new Quaternion().setFromAxisAngle(POLE, angle).multiply(tilt)
}

const svg = (tag, attrs = {}, ...kids) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
  el.append(...kids)
  return el
}
const times = (x) => `${x.toFixed(1).replace('.', ',')}×`

/** The same beam on the ground at the noon height of the Sun: the lower the Sun, the longer the lit strip. */
function beam(name, height) {
  const W = 40
  const up = Math.sin(height * RAD)
  const picture = svg('svg', { viewBox: '0 0 150 96', role: 'img' })
  if (height > 3) {
    const long = W / up
    const [cx, ground] = [75, 80]
    const [dx, dy] = [70 * Math.cos(height * RAD), 70 * up]
    const [a, b] = [cx - long / 2, cx + long / 2]
    picture.append(
      svg('polygon', { points: `${a},${ground} ${b},${ground} ${b - dx},${ground - dy} ${a - dx},${ground - dy}`, fill: '#ffd75e', opacity: 0.75 }),
      svg('line', { x1: a, y1: ground, x2: b, y2: ground, stroke: '#c2570c', 'stroke-width': 6 }),
    )
    picture.setAttribute('viewBox', `${Math.min(0, a - dx) - 4} 0 ${Math.max(150, b + 4) - Math.min(0, a - dx) + 8} 96`)
  }
  picture.append(svg('line', { x1: -200, y1: 84, x2: 400, y2: 84, stroke: '#4d6078', 'stroke-width': 2 }))
  const text = height > 3 ? `plocha ${times(1 / up)}` : 'Slunce tu v poledne skoro nevyjde'
  picture.setAttribute('aria-label', `${name}: Slunce v poledne ${Math.round(Math.max(0, height))} stupňů, ${text}`)
  return h('figure', {}, h('figcaption', {}, h('b', {}, name), ` ${Math.round(Math.max(0, height))}°`), picture, h('small', {}, text))
}

let guessed = null

export default {
  speeds: ['day', 'week', 'month'],
  speed: 'week',
  mount(el, stage, clock) {
    const sunny = sunBall(1.1, 4)
    const system = new Group()
    const path = Array.from({ length: 181 }, (_, i) => flat(Math.cos(i * 2 * RAD), Math.sin(i * 2 * RAD), 0).multiplyScalar(ORBIT))
    const [orbit] = line([[0, 0], [0, 1]], '#6f86ad', 1.5, { casing: false })
    orbit.geometry.setPositions(path.flatMap((v) => v.toArray()))

    const earth = earthBall(stage, EARTH, { lights: false, floor: 0.3 })
    const axis = new Mesh(new CylinderGeometry(0.025, 0.025, EARTH * 3.1, 10), new MeshBasicMaterial({ color: '#ffffff' }))
    const equator = new Group()
    equator.add(...line(Array.from({ length: 181 }, (_, i) => [0, i * 2 - 180]), '#ffffff', 1.5, { casing: false, opacity: 0.6, r: EARTH * 1.004 }))
    const czech = new Mesh(new CylinderGeometry(0.035, 0.035, 0.02, 20), new MeshBasicMaterial({ color: '#ff3d8b' }))
    czech.position.copy(dir(50, NOON, EARTH * 1.005))
    czech.quaternion.setFromUnitVectors(Y, dir(50, NOON))
    const turned = new Group()
    turned.add(earth.ball, axis, equator, czech)
    const moony = moonBall(0.2, earth.sunDir)
    const north = new Group()
    north.position.set(0, EARTH * 1.65, 0)
    turned.add(north)
    system.add(turned, moony)
    stage.add(stars(), orbit, sunny, system)
    stage.label('Slunce', sunny, { className: 'warm', priority: 5 })
    stage.label('Země', earth.ball, { className: 'chip', priority: 4 })
    stage.label('Měsíc', moony, { className: 'soft', priority: 1 })
    stage.label('S', north, { className: 'soft', priority: 2 })

    let year = null
    let marks = []
    let dates = null
    const stops = (y) => {
      if (y === year) return
      year = y
      dates = seasons(y)
      for (const m of marks) stage.remove(m)
      marks = STOPS.map((id) => {
        const dot = new Mesh(czech.geometry.clone(), new MeshBasicMaterial({ color: '#8fa9d6' }))
        dot.position.copy(earthAt(dates[id]))
        dot.scale.setScalar(2)
        stage.add(dot)
        stage.label(DATES[id], dot, { className: 'soft', priority: 3 })
        return dot
      })
    }

    const buttons = STOPS.map((id) => h('button', { type: 'button', onclick: () => { clock.pause(); clock.set(seasons(clock.date.getUTCFullYear())[id]) } }, T.stops[id].label))
    const now = h('p', { className: 'sp-now' })
    const far = h('p', {})
    const beams = h('div', { className: 'sp-beams' })
    const follow = h('button', { type: 'button', 'aria-pressed': 'false' }, 'Zblízka Zemi')
    follow.onclick = () => {
      const close = follow.getAttribute('aria-pressed') !== 'true'
      follow.setAttribute('aria-pressed', close)
      if (close) stage.flyTo(earth.ball, 6)
      else stage.home()
    }

    let shown = ''
    const update = () => {
      const date = clock.date
      stops(date.getUTCFullYear())
      const s = sun(date)
      const at = earthAt(date)
      system.position.copy(at)
      const toSun = at.clone().negate().normalize()
      turned.quaternion.copy(facing(toSun, s.declination))
      earth.sunDir.copy(toSun)
      const m = moon(date)
      moony.position.copy(dir(m.declination, m.lon - s.lon + NOON, 1.75).applyQuaternion(turned.quaternion))

      // The name of a stop would lie across the Earth standing on it.
      for (const m of marks) m.visible = m.position.distanceTo(at) > 2
      const near = STOPS.find((id) => Math.abs(date - dates[id]) < 5 * DAY)
      for (const [i, b] of buttons.entries()) b.setAttribute('aria-pressed', STOPS[i] === near)
      const key = date.toISOString().slice(0, 10)
      if (key !== shown) {
        shown = key
        const after = [...STOPS].reverse().find((id) => date >= dates[id]) ?? 'december'
        now.textContent = near ? T.stops[near].text : `Na severní polokouli je ${{ march: 'jaro', june: 'léto', september: 'podzim', december: 'zima' }[after]}.`
        far.textContent = `Dnes je Země od Slunce ${(s.distanceKm / 1e6).toFixed(1).replace('.', ',')} milionu km.`
        // The Sun at noon on this day, in the middle of Czechia and on the equator.
        const height = (lat) => 90 - Math.abs(lat - s.declination)
        beams.replaceChildren(beam(T.czech, height(50)), beam(T.equator, height(0)))
      }
      stage.invalidate()
    }

    const answer = h('p', { role: 'status' })
    const options = T.guess.options.map((text, i) => h('button', { type: 'button', onclick: () => choose(i) }, text))
    const reveal = h('div', { className: 'sp-after' })
    function choose(i) {
      guessed = i
      for (const [k, b] of options.entries()) {
        b.disabled = true
        b.setAttribute('aria-pressed', k === i)
        if (k === T.guess.correct) b.textContent = `✓ ${T.guess.options[k]}`
      }
      answer.textContent = `${i === T.guess.correct ? 'Správně.' : 'Ne.'} ${T.guess.answer}`
      reveal.replaceChildren(far, h('p', { className: 'hint' }, T.distance))
    }

    el.append(
      h('p', {}, T.intro),
      h('div', { className: 'chips', role: 'group', 'aria-label': 'Část roku' }, ...buttons, follow),
      now,
      h('div', { className: 'card' }, h('h3', {}, T.guess.text), h('div', { className: 'chips' }, ...options), answer, reveal),
      h('h3', {}, T.footprint),
      h('p', {}, T.beam),
      beams,
      h('p', { className: 'hint' }, T.south),
      h('p', { className: 'sp-note' }, `${T.scale} Otáčení Země kolem osy tu nekreslíme: Česko má pořád poledne.`),
    )
    if (guessed !== null) choose(guessed)
    // Seen from the side of the March equinox: the tilt of the axis then lies in the plane of the screen.
    stage.setHome({ distance: 23, azimuth: 82, elevation: 33, min: 3, max: 45 })
    const off = clock.on(update)
    update()
    this.off = off
  },
  exit() { this.off?.() },
}
