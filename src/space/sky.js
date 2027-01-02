// The Sun over the horizon of a chosen place, and the pieces about a place that the day scene shares.
import { CircleGeometry, Color, CylinderGeometry, Group, Mesh, MeshBasicMaterial, RingGeometry, SphereGeometry, Vector3 } from 'three'
import { Line2 } from 'three/examples/jsm/lines/Line2.js'
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { Combo, placeIndex, searchPlaces } from '../combo.js'
import { h } from '../dom.js'
import { formatPoint } from '../geo.js'
import { placeTime, toInstant, wall } from '../timediff.js'
import { daylight, sunAt } from './astro.js'
import { PART1 } from './bodies.js'
import { glow } from './day.js'

const T = PART1.sky
const D = PART1.day
const RAD = Math.PI / 180
const pad = (n) => String(n).padStart(2, '0')

/* ---------------- the chosen place, kept while the tab is used ---------------- */

const PRAHA = { lat: 50.087, lon: 14.421, name: 'Praha' }
const QUICK = [PRAHA, { lat: 69.65, lon: 18.956, name: 'Tromsø' }, { lat: -0.18, lon: -78.47, name: 'Quito' }, { lat: -33.87, lon: 151.21, name: 'Sydney' }]
let chosen = null
const listeners = new Set()

/** A point gets the name of the state it lies in, besides its coordinates. */
export function spacePlace(app) {
  const named = (p) => (p.name ? p : { ...p, name: app.data.country(p.lat, p.lon)?.name ?? formatPoint(p) })
  chosen ??= named(app.place ?? PRAHA)
  return {
    get: () => chosen,
    set(p) { chosen = named(p); for (const fn of listeners) fn(chosen) },
    on(fn) { listeners.add(fn); return () => listeners.delete(fn) },
  }
}

/** The clock of the place: its zone, and the time and date there. */
export function local(app, place, date) {
  const { tz } = placeTime(app.data, place, date)
  return { tz, at: wall(tz, date) }
}
export const hm = (d) => `${d.getUTCHours()}:${pad(d.getUTCMinutes())}`

/** The Sun's day at the place on its calendar day of `date`. */
export function placeDay(app, place, date) {
  const { tz, at } = local(app, place, date)
  const noon = toInstant(tz, new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate(), 12))).date
  return { tz, ...daylight(noon, place.lat, place.lon) }
}

const length = (hours) => { const min = Math.round(hours * 60); return `${Math.floor(min / 60)} h ${min % 60} min` }

/** A slider over the hours of the day at the place. */
export function hourSlider(app, clock, place, label) {
  const input = h('input', { type: 'range', min: 0, max: 1439, step: 10, id: 'sp-hour' })
  const value = h('b', {})
  const show = () => {
    const { at } = local(app, place.get(), clock.date)
    input.value = at.getUTCHours() * 60 + at.getUTCMinutes()
    value.textContent = hm(at)
    input.setAttribute('aria-valuetext', hm(at))
  }
  input.oninput = () => {
    const { tz, at } = local(app, place.get(), clock.date)
    const next = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate(), 0, +input.value))
    clock.pause()
    clock.set(toInstant(tz, next).date)
  }
  const offs = [clock.on(show), place.on(show)]
  show()
  return { el: h('div', { className: 'sp-hour' }, h('label', { htmlFor: 'sp-hour' }, `${label}: `, value), input), off: () => offs.forEach((f) => f()) }
}

/** Choosing a place by name or from a few, and what the Sun does there that day. */
export function placePanel(app, clock, place, { height = false } = {}) {
  const index = placeIndex(app.data).filter((p) => !['continent', 'ocean'].includes(p.kind))
  const input = h('input', { type: 'text', id: 'sp-place', placeholder: 'Hledej místo' })
  const list = h('ul', { id: 'sp-hits' })
  const pick = (p) => { if (!p) return; input.value = ''; combo.close(); place.set({ lat: p.lat, lon: p.lon, name: p.name }) }
  const combo = new Combo(input, list, { find: (text) => searchPlaces(index, text), choose: pick })
  const form = h('form', { className: 'combo', onsubmit: (e) => { e.preventDefault(); pick(combo.picked ?? searchPlaces(index, input.value)[0]) } }, input, list)
  const chips = QUICK.map((p) => h('button', { type: 'button', onclick: () => place.set(p) }, p.name))
  const title = h('h3', {})
  const facts = h('dl', {})
  const polar = h('p', {})
  const row = (term, value) => [h('dt', {}, term), h('dd', {}, value)]
  let seen = ''
  const show = () => {
    const p = place.get()
    const day = placeDay(app, p, clock.date)
    const at = (d) => (d ? hm(wall(day.tz, d)) : 'není')
    const top = sunAt(day.noon, p.lat, p.lon).height
    const key = [p.name, p.lat, day.noon.toISOString().slice(0, 10)].join()
    for (const [i, c] of chips.entries()) c.setAttribute('aria-pressed', QUICK[i].name === p.name)
    // Rebuilt only for another day or place: a running clock must not make a screen reader start again.
    if (key === seen) return
    seen = key
    title.textContent = p.name
    polar.textContent = day.always === 'day' ? D.polarDay : day.always === 'night' ? D.polarNight : ''
    polar.hidden = !day.always
    facts.replaceChildren(
      ...(day.always ? [] : [...row(D.rise, at(day.rise)), ...row(D.set, at(day.set))]),
      ...row(D.length, length(day.hours)),
      ...row(D.noon, `${at(day.noon)}, ${top < 0 ? 'pod obzorem' : `${Math.round(top)}° ${height ? 'nad obzorem' : 'vysoko'}`}`),
    )
  }
  const offs = [clock.on(show), place.on(show)]
  show()
  return {
    el: h('div', { className: 'card' }, title, form, h('div', { className: 'chips' }, ...chips), polar, facts, h('p', { className: 'hint' }, 'Časy jsou v místním čase.')),
    off: () => offs.forEach((f) => f()),
  }
}

/* ---------------- the sky ---------------- */

const R = 4
/** East is x, up is y, south is z. */
const toSky = (height, azimuth, r = R) => new Vector3(
  r * Math.cos(height * RAD) * Math.sin(azimuth * RAD), r * Math.sin(height * RAD), -r * Math.cos(height * RAD) * Math.cos(azimuth * RAD))

function path(points, color, width, opacity = 1) {
  const l = new Line2(new LineGeometry().setPositions(points.flatMap((v) => v.toArray())),
    new LineMaterial({ color, linewidth: width, transparent: true, opacity, depthWrite: false }))
  l.renderOrder = 2
  return l
}

/** The stretches of the day with the Sun up, as points on the dome. */
function arcs(app, place, date) {
  const { at, tz } = local(app, place, date)
  const start = +toInstant(tz, new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()))).date
  const out = []
  let run = []
  let top = null
  for (let min = 0; min <= 1440; min += 8) {
    const p = sunAt(new Date(start + min * 60e3), place.lat, place.lon)
    if (p.height > -0.8) {
      const v = toSky(Math.max(0, p.height), p.azimuth)
      run.push(v)
      if (!top || p.height > top.height) top = { height: p.height, v }
    } else if (run.length) { out.push(run); run = [] }
  }
  if (run.length) out.push(run)
  return { runs: out.filter((r) => r.length > 1), top }
}

const NIGHT = new Color('#0a1228')
const DUSK = new Color('#7a4a6a')
const DAYSKY = new Color('#4f8fd6')

export default {
  speeds: ['minutes', 'hour', 'day', 'month'],
  speed: 'hour',
  mount(el, stage, clock, app, above) {
    const place = spacePlace(app)
    const ground = new Mesh(new CircleGeometry(R, 96), new MeshBasicMaterial({ color: '#4f7f46' }))
    ground.rotation.x = -Math.PI / 2
    const rim = new Mesh(new RingGeometry(R, R + 0.05, 96), new MeshBasicMaterial({ color: '#ffffff', side: 2 }))
    rim.rotation.x = -Math.PI / 2
    const cross = [path([toSky(0, 0), toSky(0, 180)], '#ffffff', 1, 0.4), path([toSky(0, 90), toSky(0, 270)], '#ffffff', 1, 0.4)]
    // A pole and its shadow: the shadow points away from the Sun and shortens as the Sun climbs.
    const pole = new Mesh(new CylinderGeometry(0.05, 0.05, 0.7, 12), new MeshBasicMaterial({ color: '#f2efe6' }))
    pole.position.y = 0.35
    const head = new Mesh(new SphereGeometry(0.09, 16, 8), new MeshBasicMaterial({ color: '#e0663f' }))
    head.position.y = 0.72
    // A faint dome, so that the arcs read as lying on a sphere over the ground.
    const dome = [30, 60].map((alt) => path(Array.from({ length: 73 }, (_, i) => toSky(alt, i * 5)), '#ffffff', 1, 0.18))
    for (let az = 0; az < 180; az += 45) dome.push(path(Array.from({ length: 37 }, (_, i) => (i <= 18 ? toSky(i * 5, az) : toSky((36 - i) * 5, az + 180))), '#ffffff', 1, 0.18))
    stage.add(ground, rim, ...cross, ...dome, pole, head)
    for (const [text, az] of [[T.north, 0], [T.east, 90], [T.south, 180], [T.west, 270]]) stage.label(text, toSky(0, az, R + 0.35), { className: 'chip', priority: 4 })

    const ball = new Mesh(new SphereGeometry(0.2, 32, 16), new MeshBasicMaterial({ color: '#ffe27a' }))
    ball.add(glow('#ffc233', 1.5))
    stage.add(ball)
    const time = stage.label('', ball, { className: 'chip', priority: 5 })
    ball.userData.ghost = true
    ball.userData.radius = 0.2
    let drawn = null
    let shadow = null
    let key = ''

    const draw = () => {
      const p = place.get()
      const { at } = local(app, p, clock.date)
      const next = [p.lat, p.lon, at.toISOString().slice(0, 10)].join()
      if (next === key) return
      key = next
      if (drawn) stage.remove(drawn)
      drawn = new Group()
      const year = at.getUTCFullYear()
      for (const [date, color, width, name] of [
        [new Date(Date.UTC(year, 5, 21, 12)), '#ff8a3d', 2.5, '21. června'],
        [new Date(Date.UTC(year, 11, 21, 12)), '#8fd0ff', 2.5, '21. prosince'],
        [clock.date, '#fff27a', 5, null],
      ]) {
        const { runs, top } = arcs(app, p, date)
        for (const run of runs) drawn.add(path(run, color, width, name ? 0.85 : 1))
        if (name && top) {
          const anchor = new Group()
          anchor.position.copy(top.v)
          drawn.add(anchor)
          stage.label(name, anchor, { priority: 2 })
        }
      }
      stage.add(drawn)
    }
    const update = () => {
      draw()
      const p = place.get()
      const { height, azimuth } = sunAt(clock.date, p.lat, p.lon)
      const { at } = local(app, p, clock.date)
      ball.visible = height > -0.8
      ball.position.copy(toSky(Math.max(0, height), azimuth))
      time.text(`${hm(at)}, ${Math.round(Math.max(0, height))}°`)
      // The sky darkens through dusk.
      const sky = height > 8 ? DAYSKY.clone() : height > -2 ? DUSK.clone().lerp(DAYSKY, (height + 2) / 10) : NIGHT.clone().lerp(DUSK, Math.max(0, (height + 12) / 10))
      stage.scene.background.copy(sky)
      ground.material.color.set('#4f7f46').multiplyScalar(0.25 + 0.75 * Math.max(0, Math.min(1, (height + 6) / 20)))
      if (shadow) stage.remove(shadow)
      shadow = null
      if (height > 0) {
        const long = Math.min(R * 0.95, 0.72 / Math.tan(height * RAD))
        const end = toSky(0, azimuth + 180, long)
        shadow = path([new Vector3(0, 0.01, 0), end.setY(0.01)], '#1d2b1a', 6, 0.8)
        stage.add(shadow)
      }
      readout.textContent = height > 0 ? `${T.height}: ${Math.round(height)}°` : 'Slunce je pod obzorem.'
      stage.invalidate()
    }

    const readout = h('p', {})
    const slider = hourSlider(app, clock, place, D.hour)
    const panel = placePanel(app, clock, place, { height: true })
    const polar = h('p', { className: 'hint' })
    el.append(
      h('p', {}, T.intro),
      h('p', { className: 'sp-warning', role: 'note' }, T.warning),
      readout,
      panel.el,
      h('p', { className: 'sp-keyline' }, h('i', { style: '--c:#fff27a' }), 'vybraný den ', h('i', { style: '--c:#ff8a3d' }), '21. června ', h('i', { style: '--c:#8fd0ff' }), '21. prosince'),
      h('p', { className: 'hint' }, `${T.compare} Čára na zemi je stín tyče.`),
      h('p', { className: 'sp-note' }, T.scale),
    )
    const polarText = () => {
      const day = placeDay(app, place.get(), clock.date)
      polar.textContent = day.always === 'day' ? T.polarDay : day.always === 'night' ? T.polarNight : ''
    }
    above.append(slider.el)
    readout.after(polar)
    stage.setHome({ distance: 15, azimuth: -28, elevation: 27, min: 6, max: 30 })
    const offs = [clock.on(() => { update(); polarText() }), place.on(() => { update(); polarText() })]
    update()
    polarText()
    this.off = () => { for (const off of offs) off(); slider.off(); panel.off() }
  },
  exit() { this.off?.() },
}
