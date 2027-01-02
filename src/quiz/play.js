// Playing a set: alone, in teams on one screen, or live. The screens know only what view() gives them and send events back.
import { areaOf, loadAreas } from '../areas.js'
import { Vector3 } from 'three'
import { fitView, riverPaths } from '../data.js'
import { h } from '../dom.js'
import { areaFill, dot, line, pieces } from '../globe.js'
import { EARTH_RADIUS, formatPoint, fromXYZ, km, toXYZ } from '../geo.js'
import place from '../tools/place.js'
import { localChannel } from './channel.js'
import { SEVERAL_HINT, answerType, commonView, parseNumber, points } from './model.js'
import {
  aboutSame, amountText, dividingLine, optionState, revealView, severalText, averageText, borderPairs, coordError, crowdFit, forgetRun, greatCircle, inPlaceText, loadRun, moveItem, outOf, placeLabels, plural, pointsText, praise,
  saveRun, secondsLeft, sentence, withoutMouth,
} from './play-logic.js'
import { measurer } from './reach.js'
import { create, view } from './session.js'
import './play.css'

// Each answer tile and each team differs by colour and by shape or number, never by colour alone.
const TILES = [
  { color: '#b3261e', name: 'trojúhelník', mark: '▲', path: 'M12 3 22 20H2z' },
  { color: '#1257a6', name: 'kosočtverec', mark: '◆', path: 'M12 2 21 12 12 22 3 12z' },
  { color: '#855300', name: 'kruh', mark: '●', path: 'M12 3a9 9 0 1 0 .1 0z' },
  { color: '#1d6b35', name: 'čtverec', mark: '■', path: 'M4 4h16v16H4z' },
  { color: '#6b2f8f', name: 'hvězda', mark: '★', path: 'm12 2 3 7 7 .5-5.4 4.700 1.700 7.300L12 17.600 5.700 21.500l1.700-7.300L2 9.500 9 9z' },
  { color: '#0d656c', name: 'kříž', mark: '✚', path: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z' },
]
const TEAM_COLORS = [
  { color: '#b3261e', name: 'červená' }, { color: '#1257a6', name: 'modrá' }, { color: '#1d6b35', name: 'zelená' },
  { color: '#6b2f8f', name: 'fialová' }, { color: '#855300', name: 'hnědá' }, { color: '#0d656c', name: 'tyrkysová' },
]
const TIP = '#1257a6'
const RIGHT = '#0f7a34'
/** A state chosen by mistake. */
const WRONG = '#c2410c'
/** A river a question points at. */
const ASKED = '#d6006e'
const BORDER = '#3b2f4a'
/** Maps on which a dark line would not be seen. */
const DARK_MAPS = ['satellite', 'night']
const SOLO = 'solo'
const storage = () => localStorage

const button = (text, onclick, props = {}) => h('button', { type: 'button', textContent: text, onclick, ...props })

function shape(i) {
  const NS = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(NS, 'path')
  path.setAttribute('d', TILES[i].path)
  svg.append(path)
  return svg
}

/** `live-host` and `live-player` take a `channel` of client.js instead of a `set`: the game runs on the server. */
export function mountPlay(root, app, { set, mode = 'solo', players = [], speed = false, onExit, channel: remote, playerId, pin } = {}) {
  const live = mode === 'live-host' || mode === 'live-player'
  const { globe } = app
  const stage = globe.stage
  const namesBox = document.querySelector('#names')
  const before = { names: namesBox.checked, map: document.querySelector('[name=map]:checked')?.value }

  let dead = false
  let channel = live ? remote : null
  /** The whole game, which only solo and teams hold: a live screen gets views. */
  let state = null
  /** The phase and the public question on this screen. */
  let current = null
  let screens = null
  let areas
  let rivers
  /** What this screen holds and the game does not: the chosen team and the answer not yet confirmed. */
  const ui = { team: null, pin: null, number: '', order: null, chosen: [], teams: [], shownAt: '', token: null, timeUp: false, fixing: false }

  const status = h('p', { className: 'qp-sr', role: 'status' })
  const screen = h('div', { className: 'qp-screen' })
  const box = h('div', { className: 'qp' }, status, screen)
  root.append(box)

  // The running game takes the whole panel: nothing else there can be used, so no other tab gives an answer away.
  const covered = []
  for (let el = box; el.parentElement && el.id !== 'panel' && el !== document.body; el = el.parentElement)
    for (const other of el.parentElement.children)
      if (other !== el && other !== stage && !other.matches('script, [popover]')) covered.push(other)
  for (const el of covered) el.classList.add('qp-off')
  for (const el of document.querySelectorAll('#panel :popover-open, #maps:popover-open, #names-panel:popover-open')) el.hidePopover()
  document.body.classList.add('qp-run', mode === 'teams' || mode === 'live-host' ? 'qp-teams' : 'qp-solo')
  if (mode === 'live-host') document.body.classList.add('qp-host')

  const cross = h('div', { className: 'qp-cross', 'aria-hidden': 'true' })
  globe.canvas.after(cross)
  // The game writes its own labels on the globe: it can keep them off each other and off the controls.
  const layer = h('div', { className: 'qp-marks', 'aria-hidden': 'true' })
  stage.querySelector('#labels').after(layer)
  let marked = []
  const controls = ['#view', '#rose', '#scale', '#legend', '#mapbar'].map((s) => stage.querySelector(s))
  let turnHint = null
  function writeMarks(list) {
    marked = list.map((m) => {
      const el = h('span', { className: `qp-mark${m.on ? ' on' : ''}`, textContent: m.name })
      const lead = h('i', { className: 'qp-lead' })
      el.style.setProperty('--c', m.color)
      return { ...m, el, lead, at: new Vector3(...toXYZ(m.lat, m.lon, 1.001)) }
    })
    layer.replaceChildren(...marked.map((m) => m.lead), ...marked.map((m) => m.el))
    layoutMarks()
  }
  function layoutMarks() {
    if (!marked.length) return
    const [W, H] = [stage.clientWidth, stage.clientHeight]
    const camera = globe.camera
    const v = new Vector3()
    const seen = marked.filter((m) => {
      const front = m.at.dot(camera.position) > 1
      v.copy(m.at).project(camera)
      m.x = ((v.x + 1) / 2) * W
      m.y = ((1 - v.y) / 2) * H
      const shown = front && m.x > 0 && m.x < W && m.y > 0 && m.y < H
      m.el.hidden = m.lead.hidden = !shown
      return shown
    })
    const origin = stage.getBoundingClientRect()
    const blocked = [...controls, turnHint].filter(Boolean).map((el) => el.getBoundingClientRect()).filter((r) => r.width)
      .map((r) => [r.left - origin.left, r.top - origin.top, r.right - origin.left, r.bottom - origin.top])
    for (const m of seen) { m.w = m.el.offsetWidth; m.h = m.el.offsetHeight }
    placeLabels(seen, blocked, W, H).forEach(({ left, top, lead }, i) => {
      const m = seen[i]
      m.el.style.transform = `translate(${left.toFixed(1)}px,${top.toFixed(1)}px)`
      m.lead.hidden = !lead
      const [dx, dy] = [left + m.w / 2 - m.x, top + m.h / 2 - m.y]
      m.lead.style.cssText = `left:${m.x}px;top:${m.y}px;width:${Math.hypot(dx, dy)}px;rotate:${Math.atan2(dy, dx)}rad`
    })
  }
  const legend = stage.querySelector('#legend')
  /** Whether the legend was open before an answer closed it; null while it is as the pupil left it. */
  let legendWas = null
  function foldLegend(fold) {
    if (fold) {
      legendWas ??= legend.open
      legend.open = false
    } else if (legendWas !== null) {
      legend.open = legendWas
      legendWas = null
    }
  }
  const onFold = () => { globe.dirty = true }
  legend.addEventListener('toggle', onFold)
  globe.on('move', layoutMarks)

  const placeCross = () => {
    cross.style.left = `${stage.clientWidth / 2 - (globe.camera.view?.offsetX ?? 0)}px`
    cross.style.top = `${stage.clientHeight / 2}px`
  }
  globe.on('move', placeCross)
  placeCross()

  // The projector of a live game answers nothing, and a phone stops once its answer is on the way.
  const asking = () => mode !== 'live-host' && current?.phase === 'question' && !current.sent && answerType(current.question) === 'globe'
  const onClick = (p) => { if (asking()) putPin(p) }
  globe.on('click', onClick)
  const onKey = (e) => {
    if (e.key !== 'Enter' || !asking()) return
    e.preventDefault()
    // A second Enter on the same spot confirms.
    const c = globe.center
    if (ui.pin && Math.abs(ui.pin.lat - c.lat) < 1e-6 && Math.abs(ui.pin.lon - c.lon) < 1e-6) return confirm?.()
    putPin({ lat: c.lat, lon: c.lon })
  }
  globe.canvas.addEventListener('keydown', onKey)

  /** Sends the answer held by this screen; set by the screen that shows the question. */
  let confirm = null
  let pinChanged = null
  function putPin(p) {
    ui.pin = { lat: p.lat, lon: p.lon }
    globe.setOverlay('quiz', dot(p.lat, p.lon, teamColor(ui.team) ?? TIP, 0.022))
    pinChanged?.()
    status.textContent = `${sentence(`Značka je na místě ${formatPoint(p)}`)} Můžeš ji přesunout, nebo potvrdit.`
  }

  const teamIndex = (id) => ui.teams.findIndex((t) => t.id === id)
  const teamColor = (id) => ui.teams[teamIndex(id)]?.color
  const badge = (id) => {
    const i = teamIndex(id)
    const b = h('b', { className: 'qp-badge', textContent: String(i + 1), 'aria-hidden': 'true' })
    b.style.setProperty('--c', ui.teams[i]?.color)
    return b
  }

  /** Set once the shapes are loaded: the nearest point of a target's area or river, null for a point. */
  let measure = () => null
  const distance = (target, lat, lon) => measure(target, { lat, lon })?.km ?? null

  function show(...children) {
    screen.replaceChildren(...children.filter(Boolean))
  }
  const focusHeading = () => {
    const heading = screen.querySelector('[data-focus]')
    if (!heading) return
    heading.focus({ preventScroll: true })
    ;(root.closest('#panel') ?? root).scrollTop = 0
  }

  const quit = () => { stop(); onExit?.() }
  const top = (label, done, total, leave) => h('header', { className: 'qp-top' },
    h('span', { className: 'qp-count' }, label),
    leave ?? button('Ukončit', quit, { className: 'qp-quit' }),
    total ? h('progress', { max: total, value: done, 'aria-hidden': 'true' }) : null)

  /* ---------------- globe ---------------- */

  function setNames(on) {
    if (namesBox.checked === on) return
    namesBox.checked = on
    namesBox.dispatchEvent(new Event('change'))
  }
  function setMap(id) {
    if (!id) return
    document.querySelector(`[name=map][value="${CSS.escape(id)}"]`)?.click()
  }
  const clearGlobe = () => {
    turnHint?.remove()
    turnHint = null
    ui.drawn = null
    globe.setOverlay('quiz')
    globe.setOverlay('quiz-map')
    writeMarks([])
  }
  let borderLines = null
  const stateBorders = (map) => pieces((borderLines ??= borderPairs(app.data.countries, { fine: 0.1 })), DARK_MAPS.includes(map) ? '#fff' : BORDER, 1.5, { opacity: 0.8 })
  /**
   * What a question asks to have on the map: borders and a highlighted river, whole only with the answer. Resolves
   * with the river's drawn lines once they are on the globe, or with null when another question came first.
   */
  async function drawExtras(q, whole) {
    const token = (ui.drawn = Symbol())
    // The map of states has its own.
    const under = q.borders && q.map !== 'political' ? [stateBorders(q.map)] : []
    globe.setOverlay('quiz-map', under)
    if (!q.show?.river) return []
    rivers ??= await riverPaths().catch((e) => console.error(e))
    if (token !== ui.drawn || dead) return null
    const all = rivers?.[q.show.river] ?? []
    const lines = whole ? all : withoutMouth(all, (lat, lon) => app.data.elevation(lat, lon))
    // A new object: the one above was disposed of together with the overlay it was in.
    const again = under.length ? [stateBorders(q.map)] : []
    globe.setOverlay('quiz-map', [...again, ...lines.flatMap((l) => line(l.map(([x, y]) => [y, x]), ASKED, 4))])
    return lines
  }
  /** An upright phone gives the room of the globe to a list being sorted. */
  function shrinkGlobe(on) {
    document.body.classList.toggle('qp-sorting', on)
    // At once: a flight started now has to be measured on the new size.
    globe.resize()
  }

  /** A question's own view, else the part of the world all the set's places lie in, made to fit this screen. */
  function startView(q, home) {
    if (q.view) return q.view
    if (!home?.fit) return null
    const frame = place.frame.call({ app })
    const [W, H] = [stage.clientWidth, stage.clientHeight]
    const narrow = W < 600
    const origin = stage.getBoundingClientRect()
    const rect = (id) => {
      const r = stage.querySelector(id)?.getBoundingClientRect()
      return r?.width && [r.left - origin.left - 4, r.top - origin.top - 4, r.right - origin.left + 4, r.bottom - origin.top + 4]
    }
    const fitIn = (floor) => {
      const how = { ...frame, centred: true, minAltitude: Math.max(frame.minAltitude, 0.06) }
      if (!narrow) return fitView(home.fit, how)
      // A phone has no margin to spare: the whole map is used and only what lies over it is kept clear.
      const [rose, buttons, legend] = ['#rose', '#view', '#legend'].map(rect)
      const bottom = Math.min(floor, legend ? legend[1] : floor)
      const at = (top) => fitView(home.fit, { ...how, boxes: [[8, top, W - 8, bottom]], covers: [rose, buttons, legend].filter(Boolean) })
      // The whole map first; a box that starts lower has its middle off the middle of the map, so it has to be worth it.
      return [buttons?.[3], Math.max(rose?.[3] ?? 8, buttons?.[3] ?? 8)].filter(Boolean).reduce((best, top) => {
        const lower = at(top)
        return lower.fits && (!best.fits || lower.altitude < 0.93 * best.altitude) ? lower : best
      }, at(8))
    }
    let fit = fitIn(H - 12)
    // The scale comes up only once the globe is this close, so its room is taken only then.
    const scale = stage.querySelector('#scale')
    if (narrow && scale && fit.altitude * (globe.home - 1) <= 1) {
      const css = getComputedStyle(scale)
      fit = fitIn(H - (parseFloat(css.bottom) || 0) - (parseFloat(css.height) || 0) - 6)
    }
    return fit.fits ? fit : { lat: home.lat, lon: home.lon, altitude: 1 }
  }

  function onQuestion(q, home) {
    ui.pin = null
    ui.number = ''
    ui.order = null
    ui.chosen = []
    ui.timeUp = false
    ui.token = null
    clearGlobe()
    foldLegend(false)
    ui.fixing = false
    document.body.classList.toggle('qp-ask', !q.names)
    document.body.classList.toggle('qp-asking', true)
    shrinkGlobe(q.type === 'order')
    setMap(q.map)
    // The names would tell which river is highlighted.
    setNames(!!q.names && !q.show?.river)
    if (q.show?.river) document.body.classList.add('qp-ask')
    const drawn = drawExtras(q, false)
    const start = startView(q, home)
    if (start) {
      if (!aboutSame({ ...globe.center, altitude: globe.altitude }, start)) globe.flyTo(start.lat, start.lon, start.altitude)
      return
    }
    // Back to the whole Earth, so that the last answer's view says nothing.
    const c = globe.center
    globe.flyTo(c.lat * 0.4, c.lon, 1)
    // A highlighted river on the far side would not be seen.
    drawn.then((lines) => {
      const middle = lines?.flat()
      if (!middle?.length) return
      const points = middle.map(([x, y]) => toXYZ(y, x))
      const { lat, lon } = fromXYZ([0, 1, 2].map((i) => points.reduce((sum, p) => sum + p[i], 0)))
      // Near enough to follow the line, far enough to tell where in the world it is.
      const centre = toXYZ(lat, lon)
      const reach = Math.max(...points.map((p) => Math.acos(Math.min(1, p[0] * centre[0] + p[1] * centre[1] + p[2] * centre[2])))) * (180 / Math.PI)
      globe.flyTo(lat, lon, Math.max(0.25, Math.min(1, reach / 40)))
    })
  }

  /** Draws the truth and the tips, `tips` being [{ id, answer, result }], and turns the globe to show them. */
  async function onReveal(solution, options, tips, { crowd = false } = {}) {
    const token = (ui.token = Symbol())
    document.body.classList.remove('qp-ask', 'qp-asking')
    shrinkGlobe(false)
    clearGlobe()
    const extras = drawExtras(solution, true)
    foldLegend(true)
    const marks = []
    const pins = []
    const shown = []
    const see = (p) => shown.push([p.lon, p.lat])
    // The places of a question with several right answers: right, wrongly chosen, the rest.
    const groups = [[], [], []]

    if (answerType(solution) === 'globe') {
      const { target } = solution
      const area = target.name && target.kind ? areaOf(target, { ...app.data, areas }) : null
      if (area) {
        marks.push(...areaFill(area.polys, { color: RIGHT, opacity: 0.28 }))
        const ring = area.main.flatMap(([outer]) => outer)
        const step = Math.max(1, Math.floor(ring.length / 200))
        shown.push(...ring.filter((_, i) => !(i % step)))
      }
      if (target.kind === 'river') {
        const paths = rivers?.[target.name] ?? []
        marks.push(...paths.flatMap((l) => line(l.map(([x, y]) => [y, x]), RIGHT, 4)))
      }
      // A whole class leaves dots only: names and ways would bury the map.
      for (const tip of crowd ? tips : []) marks.push(...dot(tip.answer.lat, tip.answer.lon, TIP, 0.012))
      for (const tip of crowd ? crowdFit(tips) : []) see(tip.answer)
      for (const tip of crowd ? [] : tips) {
        const color = teamColor(tip.id) ?? TIP
        // The way goes to where the distance was measured; a tap inside needs none.
        const near = measure(target, tip.answer)
        const way = greatCircle(tip.answer, near ?? target)
        if (near?.km !== 0) marks.push(...line(way, color, 3, { dashed: true }))
        marks.push(...dot(tip.answer.lat, tip.answer.lon, color, 0.02))
        for (const [lat, lon] of way) shown.push([lon, lat])
        const team = teamIndex(tip.id)
        pins.push(team < 0
          ? { name: 'Tvoje značka', lat: tip.answer.lat, lon: tip.answer.lon, color }
          : { name: String(team + 1), lat: tip.answer.lat, lon: tip.answer.lon, color, on: true })
      }
      marks.push(...dot(target.lat, target.lon, RIGHT, 0.014))
      see(target)
      // The truth takes its room first, after the numbered markers, which sit on their points.
      pins.splice(pins.filter((p) => p.on).length, 0, { name: `✓ ${target.name ?? 'Správné místo'}`, lat: target.lat, lon: target.lon, color: RIGHT })
    } else if (solution.type === 'order') {
      // A small globe has room for the numbers only.
      const narrow = stage.clientWidth < 600
      for (const [pos, i] of solution.correct.entries()) {
        const item = solution.items[i]
        if (item.lat === undefined) continue
        const text = item.text.length > 32 ? `${item.text.slice(0, 30).trimEnd()}…` : item.text
        marks.push(...dot(item.lat, item.lon, RIGHT, 0.012))
        pins.push({ name: narrow ? String(pos + 1) : `${pos + 1}. ${text}`, lat: item.lat, lon: item.lon, color: RIGHT, on: narrow })
        see(item)
      }
    } else if (answerType(solution) === 'several') {
      const picked = tips.flatMap((t) => t.answer.chosen)
      for (const [pos, { i }] of options.entries()) {
        const o = solution.options[i]
        const right = solution.correct.includes(i)
        const taken = picked.includes(i)
        // An option named like a state is coloured as its whole area.
        const country = app.data.countries.find((c) => c.name === o.text)
        if (country && (right || taken)) marks.push(...areaFill(country.polys, { color: right ? RIGHT : WRONG, opacity: 0.45 }))
        const at = o.lat === undefined ? country : o
        if (!at) continue
        const who = tips.filter((t) => teamIndex(t.id) >= 0 && t.answer.chosen.includes(i)).map((t) => teamIndex(t.id) + 1).sort()
        const color = right ? RIGHT : taken ? WRONG : TILES[pos].color
        // Six full names would not fit on a small globe; the shape says which tile it is.
        const text = stage.clientWidth < 600 ? '' : o.text.length > 32 ? `${o.text.slice(0, 30).trimEnd()}…` : o.text
        marks.push(...dot(at.lat, at.lon, color, 0.012))
        pins.push({ name: `${right ? '✓ ' : taken ? '✗ ' : ''}${TILES[pos].mark}${text && ` ${text}`}${who.length ? ` (${who.join(', ')})` : ''}`, lat: at.lat, lon: at.lon, color })
        see(at)
        groups[right ? 0 : taken ? 1 : 2].push([at.lon, at.lat])
      }
    } else if (answerType(solution) === 'choice') {
      for (const [pos, { i }] of options.entries()) {
        const o = solution.options[i]
        if (o.lat === undefined) continue
        const right = i === solution.correct
        const who = tips.filter((t) => teamIndex(t.id) >= 0 && t.answer.option === i).map((t) => teamIndex(t.id) + 1).sort()
        // Long answers would cover a small globe; the shape says which tile it is.
        const long = options.some((x) => solution.options[x.i].text.length > 24)
        const text = long && stage.clientWidth < 600 ? '' : o.text.length > 32 ? `${o.text.slice(0, 30).trimEnd()}…` : o.text
        marks.push(...dot(o.lat, o.lon, right ? RIGHT : TILES[pos].color, right ? 0.015 : 0.01))
        pins.push({ name: `${right ? '✓ ' : ''}${TILES[pos].mark}${text && ` ${text}`}${who.length ? ` (${who.join(', ')})` : ''}`, lat: o.lat, lon: o.lon, color: right ? RIGHT : TILES[pos].color })
        see(o)
      }
    }
    const draw = (near) => {
      const divide = dividingLine(solution.line, near)
      if (divide) {
        marks.push(...divide.paths.flatMap((path) => line(path, '#111827', 5)))
        pins.push({ name: divide.name, ...divide.at, color: '#111827' })
      }
      globe.setOverlay('quiz', marks)
      writeMarks(pins.sort((a, b) => !!b.on - !!a.on || (b.color === RIGHT) - (a.color === RIGHT)))
    }
    const several = answerType(solution) === 'several'
    // With several places the line is named where the view turns out to look.
    if (!several) draw()
    // An answer without a place still shows the whole of its river.
    if (!shown.length) {
      for (const p of (await extras)?.flat() ?? []) shown.push(p)
      if (token !== ui.token || dead) return
    }
    if (!shown.length) return
    // Measured after the panel has its new content, and with the legend back.
    requestAnimationFrame(() => {
      if (token !== ui.token || dead) return
      if (several) return faceSeveral(solution, groups, draw)
      // Room for the labels, which reach past their points.
      const frame = place.frame.call({ app })
      const widest = Math.max(0, ...marked.map((m) => m.el.offsetWidth))
      frame.boxes = frame.boxes.map(([l, t, r, b]) => {
        const side = Math.min(widest + 24, (r - l) * 0.26)
        return [l + side, t + 28, r - side, b - 28]
      })
      // Closer in than this there is nothing to recognise: a lone place needs its continent, a target its surroundings.
      const placed = (list) => list.filter((x) => x.lat !== undefined).length
      const across = answerType(solution) === 'globe' ? 1000 : placed(solution.options ?? solution.items ?? []) === 1 ? 3500 : 0
      const { clientWidth: W, clientHeight: H } = stage
      const height = (across / (2 * Math.tan((globe.camera.fov * Math.PI) / 360) * EARTH_RADIUS)) * (H / Math.min(W, H))
      const fit = fitView(shown, { ...frame, minAltitude: Math.max(frame.minAltitude, 0.06, Math.min(1, height / (globe.home - 1))) })
      const t = answerType(solution) === 'globe' ? solution.target : null
      if (fit.fits || !t) globe.flyTo(fit.lat, fit.lon, fit.fits ? fit.altitude : 1)
      else {
        const way = !crowd && tips.length === 1 ? greatCircle(tips[0].answer, t) : null
        const [lat, lon] = way ? way[Math.floor(way.length / 2)] : [t.lat, t.lon]
        globe.flyTo(lat, lon, 1)
      }
    })
  }

  /** Turns the whole globe to the answers of a question with several, and says so when a right one stays behind. */
  function faceSeveral(solution, groups, draw) {
    const [W, H] = [stage.clientWidth, stage.clientHeight]
    const origin = stage.getBoundingClientRect()
    const rects = (list) => list.map((el) => el?.getBoundingClientRect()).filter((r) => r?.width)
      .map((r) => [r.left - origin.left, r.top - origin.top, r.right - origin.left, r.bottom - origin.top])
    const screen = { width: W, height: H, cx: W / 2 - (globe.camera.view?.offsetX ?? 0), cy: H / 2, dist: globe.home, fov: globe.camera.fov }
    let view = revealView(groups, solution.line, { ...screen, covers: rects(controls) })
    if (view.seen[0].includes(false)) {
      const states = solution.correct.every((i) => app.data.countries.some((c) => c.name === solution.options[i].text))
      turnHint = h('p', { className: 'qp-turn', role: 'status' }, `Otoč glóbus, další správné ${states ? 'státy' : 'místa'} jsou na druhé straně.`)
      stage.append(turnHint)
      view = revealView(groups, solution.line, { ...screen, covers: rects([...controls, turnHint]) })
    }
    draw(view)
    globe.flyTo(view.lat, view.lon, 1)
  }

  /* ---------------- pieces of the screens ---------------- */

  const heading = (v) => h('h2', { className: `qp-question${v.question.text.length > 90 ? ' long' : ''}`, tabIndex: -1, 'data-focus': '' }, v.question.text)

  function clock(v) {
    if (!v.endsAt) return null
    return h('div', { className: 'qp-clock' }, h('progress', { max: v.question.seconds, 'aria-hidden': 'true' }), h('span', {}))
  }

  /** The tiles of a question. With `solution`, the right one is marked and `chosen` too. */
  function tiles(v, { onPick, solution, chosen, who, count, display = false, many = false } = {}) {
    const { options } = v.question
    const several = v.question.type === 'several'
    const long = options.some((o) => o.text.length > 24) ? ' long' : ''
    return h('div', { className: `qp-tiles${options.length === 3 ? '' : ' pairs'}${long}${several ? ' many' : ''}${solution ? ' result' : ''}`, role: 'group', 'aria-label': 'Možnosti' }, ...options.map(({ i, text }, pos) => {
      const right = solution && (several ? solution.correct.includes(i) : i === solution.correct)
      const mine = several ? Boolean(chosen?.includes(i)) : chosen === i
      const note = !solution ? ''
        : several ? { hit: '✓ Správně, vybráno', missed: chosen ? '✓ Správně, chybělo' : '✓ Správně', wrong: '✗ Špatně vybráno' }[optionState(i, solution.correct, chosen)] ?? ''
          : [right && '✓ Správně', mine && (right ? 'tvoje volba' : '✗ Tvoje volba')].filter(Boolean).join(', ')
      const el = h(solution || display ? 'div' : 'button', { className: `qp-tile${right ? ' right' : ''}${solution && !right ? ' other' : ''}${mine ? ' mine' : ''}` },
        shape(pos),
        h('span', { className: 'qp-sr' }, `${TILES[pos].name}: `),
        many && h('span', { className: 'qp-tick', 'aria-hidden': 'true' }, '✓'),
        h('span', { className: 'qp-tile-text' }, text),
        note && h('span', { className: 'qp-tile-note' }, note),
        count && h('span', { className: 'qp-tile-count' }, count(i)),
        who && h('span', { className: 'qp-who' }, ...who(i).flatMap((id) => [badge(id), h('span', { className: 'qp-sr' }, ui.teams[teamIndex(id)].name)])))
      el.style.setProperty('--c', TILES[pos].color)
      if (!solution && !display) {
        Object.assign(el, { type: 'button', onclick: () => onPick(i, el) })
        el.dataset.key = `o${i}`
        if (many) el.setAttribute('aria-pressed', String(ui.chosen.includes(i)))
      }
      return el
    }))
  }

  /* ---------------- ordering ---------------- */

  const endLabel = (mark, side, text) => h('p', { className: 'qp-end' },
    h('span', { 'aria-hidden': 'true' }, `${mark} `), h('span', { className: 'qp-sr' }, `${side}: `), text)

  /** The list a pupil sorts. It changes in place, so that focus and a running drag survive a move. */
  function orderList(q) {
    const texts = new Map(q.items.map((x) => [x.i, x.text]))
    const order = () => ui.order ?? q.items.map((x) => x.i)
    const list = h('ol', { 'aria-label': `Pořadí: nahoře ${q.from}, dole ${q.to}` })
    const rows = new Map()
    const placeName = (pos) => outOf(`${pos + 1}. místo`, q.items.length)
    const label = () => order().forEach((i, pos) => {
      const row = rows.get(i)
      row.pos.textContent = `${pos + 1}.`
      row.grip.setAttribute('aria-label', `${texts.get(i)}, ${placeName(pos)}. Posuň šipkami nahoru a dolů, nebo přetáhni.`)
      row.up.setAttribute('aria-disabled', String(pos === 0))
      row.down.setAttribute('aria-disabled', String(pos === q.items.length - 1))
    })
    const say = (i) => {
      const pos = order().indexOf(i)
      const end = pos === 0 ? `, ${q.from}` : pos === q.items.length - 1 ? `, ${q.to}` : ''
      status.textContent = `${texts.get(i)}: ${placeName(pos)}${end}.`
    }
    /** Puts the other rows around the moved one, which itself never leaves the page. */
    const place = (i, to) => {
      const from = order().indexOf(i)
      const next = moveItem(order(), from, to)
      const at = next.indexOf(i)
      if (at === from) return false
      ui.order = next
      const el = rows.get(i).el
      for (const j of next.slice(0, at)) list.insertBefore(rows.get(j).el, el)
      for (const j of next.slice(at + 1)) list.append(rows.get(j).el)
      label()
      return true
    }
    const step = (i, by, control) => {
      if (!place(i, order().indexOf(i) + by)) return
      control.focus({ preventScroll: true })
      control.scrollIntoView({ block: 'nearest' })
      say(i)
    }
    const drag = (i, e) => {
      const row = rows.get(i)
      // A finger drags by the handle only, elsewhere on the row it scrolls the panel.
      const grabbed = row.grip.contains(e.target) || (e.pointerType === 'mouse' && !e.target.closest('button'))
      if (e.button !== 0 || !grabbed) return
      e.preventDefault()
      row.grip.focus({ preventScroll: true })
      row.el.classList.add('qp-dragging')
      const pane = root.closest('#panel') ?? root
      let moved = false
      const end = (ev) => {
        if (ev.pointerId !== e.pointerId) return
        removeEventListener('pointermove', move)
        removeEventListener('pointerup', end)
        removeEventListener('pointercancel', end)
        row.el.classList.remove('qp-dragging')
        if (moved) say(i)
      }
      const move = (ev) => {
        if (ev.pointerId !== e.pointerId) return
        if (!list.isConnected) return end(ev)
        ev.preventDefault()
        const r = pane.getBoundingClientRect()
        // The panel follows only when the end of the list the pupil is heading for is out of sight.
        const all = list.getBoundingClientRect()
        if (ev.clientY > r.bottom - 90 && all.bottom > r.bottom - 60) pane.scrollTop += 10
        else if (ev.clientY < r.top + 40 && all.top < r.top) pane.scrollTop -= 10
        const others = order().filter((j) => j !== i).map((j) => rows.get(j).el.getBoundingClientRect())
        if (place(i, others.filter((o) => o.top + o.height / 2 < ev.clientY).length)) moved = true
      }
      addEventListener('pointermove', move, { passive: false })
      addEventListener('pointerup', end)
      addEventListener('pointercancel', end)
    }
    for (const { i, text } of q.items) {
      const grip = button('≡', null, { className: 'qp-grip', 'data-key': `g${i}` })
      grip.onkeydown = (e) => {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
        e.preventDefault()
        step(i, e.key === 'ArrowUp' ? -1 : 1, grip)
      }
      const arrow = (by, sign, word) => {
        const el = button(sign, () => step(i, by, el), { className: 'qp-move', 'data-key': `m${i}${by}`, 'aria-label': `Posunout ${word}: ${text}` })
        return el
      }
      const pos = h('span', { className: 'qp-pos', 'aria-hidden': 'true' })
      const up = arrow(-1, '▲', 'výš')
      const down = arrow(1, '▼', 'níž')
      const el = h('li', {}, grip, pos, h('span', { className: 'qp-item' }, text), up, down)
      el.onpointerdown = (e) => drag(i, e)
      rows.set(i, { el, grip, pos, up, down })
    }
    list.append(...order().map((i) => rows.get(i).el))
    label()
    return h('div', { className: 'qp-order' }, endLabel('▲', 'Nahoře', q.from), list, endLabel('▼', 'Dole', q.to))
  }

  /** The right order with the values. `given` is this pupil's order, `who` the teams that had an item in place. */
  function orderResult(q, { given, who, count } = {}) {
    const rows = q.correct.map((i, pos) => {
      const item = q.items[i]
      const mine = given?.indexOf(i)
      const right = mine === pos
      const had = who?.(pos, i)
      return h('li', { className: given ? (right ? 'right' : 'wrong') : '' },
        h('span', { className: 'qp-pos' }, `${pos + 1}.`),
        h('span', { className: 'qp-item' }, h('b', {}, item.text), item.note && h('span', { className: 'qp-note' }, item.note)),
        given && h('span', { className: 'qp-mine' }, right ? '✓ Na svém místě' : `✗ U tebe ${mine + 1}.`),
        count && h('span', { className: 'qp-mine' }, count(pos, i)),
        had?.length ? h('span', { className: 'qp-who' }, '✓', h('span', { className: 'qp-sr' }, 'Na svém místě:'),
          ...had.flatMap((id) => [badge(id), h('span', { className: 'qp-sr' }, ui.teams[teamIndex(id)].name)])) : null)
    })
    return h('div', { className: 'qp-order' }, endLabel('▲', 'Nahoře', q.from), h('ol', { className: 'qp-sorted', 'aria-label': 'Správné pořadí' }, ...rows), endLabel('▼', 'Dole', q.to))
  }

  /* ---------------- clues ---------------- */

  const clueList = (texts) => h('ol', { className: 'qp-clues', 'aria-label': 'Nápovědy' }, ...texts.map((text, k) =>
    h('li', { tabIndex: -1 }, h('b', {}, `Nápověda ${k + 1}: `), text)))

  /** The uncovered clues and the way to the next one, which is the host's to take. */
  function cluesAsk(v) {
    if (v.question.type !== 'clues') return null
    const { texts, total } = v.clues
    const used = texts.length
    const worth = (n) => points({ score: 1 }, { clues: { used: n, total } }).toLocaleString('cs')
    const more = () => {
      channel.send({ type: 'clue' })
      const added = screen.querySelectorAll('.qp-clues li')[used]
      status.textContent = added?.textContent ?? ''
      // With the last clue out the button is gone: focus goes to what it brought.
      if (!screen.querySelector('[data-key="clue"]')) added?.focus({ preventScroll: true })
      added?.scrollIntoView({ block: 'nearest' })
    }
    const cost = mode !== 'solo'
      ? `Kdo odpoví teď, může získat nejvýš ${worth(used)} bodů, po další nápovědě ${worth(used + 1)}.`
      : `S další nápovědou získáš nejvýš ${worth(used + 1)} bodů místo ${worth(used)}.`
    return h('section', { className: 'qp-hints' },
      clueList(texts),
      used < total && button('Další nápověda', more, { className: 'qp-second', 'data-key': 'clue' }),
      used < total && h('p', { className: 'qp-hint' }, cost))
  }

  /** The player's part of a question: everything needed to answer, and nothing else. A phone would show just this. */
  function playerAsk(v, send) {
    const q = v.question
    confirm = pinChanged = null
    const by = answerType(q)
    if (by === 'choice') return [tiles(v, { onPick: (i) => send({ option: i }) })]
    if (by === 'several') {
      const go = button('Potvrdit', () => confirm(), { className: 'qp-main', 'data-key': 'ok', disabled: !ui.chosen.length })
      confirm = () => { if (ui.chosen.length) send({ chosen: [...ui.chosen].sort((a, b) => a - b) }) }
      const toggle = (i, el) => {
        ui.chosen = ui.chosen.includes(i) ? ui.chosen.filter((x) => x !== i) : [...ui.chosen, i]
        el.setAttribute('aria-pressed', String(ui.chosen.includes(i)))
        go.disabled = !ui.chosen.length
      }
      return [h('p', { className: 'qp-hint' }, SEVERAL_HINT), tiles(v, { onPick: toggle, many: true }), h('div', { className: 'qp-actions' }, go)]
    }
    if (by === 'order') {
      confirm = () => send({ order: ui.order ?? q.items.map((x) => x.i) })
      return [
        h('p', { className: 'qp-hint qp-sort-hint' }, 'Seřaď položky: přetáhni je, nebo použij šipky.'),
        orderList(q),
        h('div', { className: 'qp-actions' }, button('Potvrdit pořadí', () => confirm(), { className: 'qp-main', 'data-key': 'ok' })),
      ]
    }
    const ok = h('button', { type: 'submit', className: 'qp-main', textContent: 'Potvrdit' })
    const error = h('p', { className: 'error', role: 'alert', hidden: true })
    if (by === 'globe') {
      ok.disabled = !ui.pin
      const hint = h('p', { className: 'qp-hint' })
      pinChanged = () => {
        ok.disabled = false
        hint.textContent = 'Značku můžeš dalším klepnutím přesunout.'
      }
      confirm = () => { if (ui.pin) send(ui.pin) }
      hint.textContent = ui.pin ? 'Značku můžeš dalším klepnutím přesunout.'
        : mode === 'teams' ? 'Klepni na glóbus tam, kde to podle týmu je.' : 'Klepni na glóbus tam, kde to podle tebe je. Glóbus můžeš otáčet a přibližovat.'
      const keys = button('Vybrat místo klávesnicí', () => {
        globe.canvas.focus({ preventScroll: true, focusVisible: true })
        status.textContent = 'Otáčej šipkami, přibliž klávesou plus. Enter položí značku doprostřed kříže, druhý Enter ji potvrdí.'
      }, { className: 'qp-keys' })
      return [hint, h('form', { onsubmit: (e) => { e.preventDefault(); confirm() } }, ok), keys]
    }
    const input = h('input', { type: 'text', id: 'qp-number', inputMode: 'decimal', autocomplete: 'off', value: ui.number })
    input.oninput = () => { ui.number = input.value; error.hidden = true }
    confirm = () => {
      const value = parseNumber(input.value)
      if (value === null) {
        error.textContent = 'Napiš číslo, třeba 1500 nebo 2,5.'
        error.hidden = false
        return input.focus()
      }
      send({ value })
    }
    return [h('form', { className: 'qp-number', noValidate: true, onsubmit: (e) => { e.preventDefault(); confirm() } },
      h('label', { htmlFor: 'qp-number' }, `${mode === 'teams' ? 'Odhad' : 'Tvůj odhad'}${q.unit ? ` (${q.unit})` : ''}`),
      h('div', { className: 'qp-field' }, input, q.unit && h('span', {}, q.unit)),
      q.unit === 'km' && h('p', { className: 'qp-hint' }, 'Pro představu: napříč Českem je to asi 500 km.'),
      error, ok)]
  }

  /** The lines that say how close one answer was. */
  function verdict(solution, entry) {
    const { answer, result } = entry
    if (solution.type === 'order') return [inPlaceText(result.right, solution.items.length, result.score > 0)]
    const clues = solution.type === 'clues' ? [`Nápovědy při odpovědi: ${outOf(entry.clues, solution.clues.length)}.`] : []
    const by = answerType(solution)
    if (by === 'number') {
      const d = Math.abs(result.diff)
      const off = d ? `o ${amountText(d, solution.unit)} ${result.diff > 0 ? 'víc' : 'méně'}, než je správně.` : 'přesně!'
      return [`Tip ${amountText(answer.value, solution.unit)}, ${off}`]
    }
    if (by === 'choice') return [`Volba: ${solution.options[answer.option].text}`, ...clues]
    if (by === 'several') return [severalText(solution.correct, answer.chosen)]
    const measured = measure(solution.target, answer)
    const river = solution.target.kind === 'river'
    const away = result.km < 1 ? 'méně než 1 km' : km(result.km)
    const alone = mode !== 'teams'
    const where = !measured ? 'vedle' : river ? 'od řeky' : 'od okraje'
    const first = result.km === 0 && measured ? `Trefa, značka je ${river ? 'na řece' : 'uvnitř'}.`
      : `${alone ? 'Jsi ' : ''}${away} ${where}${measured && result.correct ? ', to je za plný počet' : ''}.`
    if (solution.target.name) return [first, ...clues]
    const error = coordError(answer, solution.target)
    // A team's row on the wall has little room.
    return alone ? [first, `Zeměpisná šířka: ${error.lat}.`, `Zeměpisná délka: ${error.lon}.`, ...clues]
      : [first, `Šířka ${error.lat}, délka ${error.lon}.`, ...clues]
  }

  const truth = (q) => {
    const by = answerType(q)
    if (by === 'order') return q.correct.map((i, pos) => `${pos + 1}. ${q.items[i].text}`).join(', ')
    if (by === 'globe') return q.target.name ?? formatPoint(q.target)
    if (by === 'several') return q.correct.map((i) => q.options[i].text).join(', ')
    return by === 'choice' ? q.options[q.correct].text : amountText(q.value, q.unit)
  }

  /** The player's part of a result. */
  function playerReveal(v, entry) {
    const q = v.solution
    const said = praise(entry?.result.score ?? 0)
    const head = entry ? said.head : 'Tentokrát bez odpovědi.'
    const lines = entry ? verdict(q, entry) : []
    status.textContent = [head, ...lines, sentence(`Správně je: ${truth(q)}`), entry ? pointsText(entry.points) : ''].join(' ')
    return [
      h('div', { className: `qp-result ${said.tone}` },
        h('strong', {}, h('span', { 'aria-hidden': 'true' }, `${said.mark} `), head),
        ...lines.map((l) => h('p', {}, l)),
        entry?.points > 0 && h('p', { className: 'qp-points' }, `+ ${pointsText(entry.points)}`)),
      q.type === 'order' ? orderResult(q, { given: entry?.answer.order })
        : ['choice', 'several'].includes(answerType(q)) ? tiles(v, { solution: q, chosen: q.type === 'several' ? entry?.answer.chosen : entry?.answer.option }) : h('p', { className: 'qp-truth' }, 'Správně: ', h('b', {}, truth(q))),
      q.type === 'clues' && clueList(q.clues),
      q.explain && h('p', { className: 'qp-explain' }, q.explain),
    ]
  }

  function table(rows) {
    return h('ol', { className: 'qp-standings' }, ...rows.map((r) => h('li', {},
      h('span', { className: 'qp-place' }, `${r.place}.`),
      badge(r.id),
      h('span', { className: 'qp-name' }, r.name),
      h('b', {}, pointsText(r.points)),
      h('span', { className: 'qp-average' }, averageText(r.average)))))
  }

  /* ---------------- host screen (teams) ---------------- */

  function hostAsk(v) {
    const ids = v.players.map((p) => p.id)
    const waiting = (from) => ids.map((_, k) => ids[(from + k) % ids.length]).find((id) => !v.answered.includes(id))
    if (!ids.includes(ui.team)) ui.team = waiting(v.index % ids.length) ?? ids[0]
    const pick = (id) => {
      ui.team = id
      ui.pin = null
      ui.number = ''
      ui.order = null
      ui.chosen = []
      globe.setOverlay('quiz')
      render()
      screen.querySelector('.qp-turn')?.focus({ preventScroll: true })
    }
    const nextAfter = (id) => waiting((ids.indexOf(id) + 1) % ids.length)
    const send = (answer) => {
      const team = ui.team
      ui.pin = null
      ui.number = ''
      // The next team must not see how this one sorted.
      ui.order = null
      ui.chosen = []
      globe.setOverlay('quiz')
      // Chosen before sending, which draws the screen again.
      ui.team = ids.map((_, k) => ids[(ids.indexOf(team) + 1 + k) % ids.length]).find((id) => id !== team && !v.answered.includes(id)) ?? team
      channel.send({ type: 'answer', player: team, question: v.question.id, answer, at: Date.now() })
      status.textContent = `${ui.teams[teamIndex(team)].name}: odpověď je uložená.`
      screen.querySelector('.qp-turn')?.focus({ preventScroll: true })
    }
    const team = ui.teams[teamIndex(ui.team)]
    const all = ids.every((id) => v.answered.includes(id))
    return [
      top(`Otázka ${v.index + 1} z ${v.total}`, v.index, v.total),
      heading(v),
      clock(v),
      cluesAsk(v),
      h('div', { className: 'qp-chips', role: 'group', 'aria-label': 'Který tým odpovídá' }, ...v.players.map((p) => {
        const done = v.answered.includes(p.id)
        return h('button', { type: 'button', className: 'qp-chip', 'aria-pressed': p.id === ui.team, onclick: () => pick(p.id), 'data-key': `t${p.id}` },
          badge(p.id), h('span', {}, p.name), done ? h('span', { className: 'qp-done' }, '✓', h('span', { className: 'qp-sr' }, ' odpověděl')) : null)
      })),
      h('section', { className: 'qp-answer' },
        h('h3', { className: 'qp-turn', tabIndex: -1 }, all ? 'Všechny týmy odpověděly' : `Odpovídá: ${team.name}`),
        ...(all ? [] : playerAsk(view(state, 'player', ui.team), send)),
        !all && ids.length > 1 && button('Přeskočit tým', () => pick(nextAfter(ui.team) ?? ids[(ids.indexOf(ui.team) + 1) % ids.length]), { className: 'qp-second' })),
      h('div', { className: 'qp-actions' }, button('Ukázat odpověď', () => channel.send({ type: 'reveal' }), { className: all ? 'qp-main' : 'qp-second' })),
    ]
  }

  function hostReveal(v) {
    const q = v.solution
    const chose = (i) => v.players.filter((p) => {
      const a = v.answers[p.id]?.answer
      return a?.option === i || a?.chosen?.includes(i)
    }).map((p) => p.id)
    status.textContent = `${sentence(`Správně je: ${truth(q)}`)} ${v.standings.map((r) => `${r.name}: ${pointsText(r.points)}`).join(', ')}.`
    const adjust = (r, by, text) => button(text, () => channel.send({ type: 'adjust', player: r.id, by }), { className: 'qp-adjust', 'data-key': `a${r.id}${by}`, 'aria-label': `${r.name}: ${by > 0 ? 'přidat' : 'ubrat'} 10 bodů` })
    // One list holds the standings and what each team answered, so that it all fits on the wall.
    const row = (r) => {
      const entry = v.answers[r.id]
      // The tiles above already name the choices.
      const lines = !entry ? [] : answerType(q) !== 'choice' ? verdict(q, entry) : [q.options[entry.answer.option].text, ...verdict(q, entry).slice(1)]
      // Ordering and clues show a long answer above: their rows stay short, so that all teams fit on the wall.
      const said = !entry ? ['Bez odpovědi.']
        : q.type === 'order' ? [inPlaceText(entry.result.right, q.items.length, entry.result.score > 0, true)]
          : q.type === 'clues' ? [praise(entry.result.score).team, ...lines.slice(0, -1), `Nápovědy: ${outOf(entry.clues, q.clues.length)}.`]
            : [praise(entry.result.score).team, ...lines]
      return h('li', {},
        h('span', { className: 'qp-place' }, `${r.place}.`),
        badge(r.id),
        h('div', { className: 'qp-name' }, h('b', {}, r.name), h('p', {}, said.join(' '))),
        h('div', { className: 'qp-score' }, h('b', {}, pointsText(r.points)), h('span', {}, `+${(entry?.points ?? 0).toLocaleString('cs')}`)),
        ui.fixing && h('div', { className: 'qp-fix' }, adjust(r, -10, '− 10'), adjust(r, 10, '+ 10')))
    }
    return [
      top(`Otázka ${v.index + 1} z ${v.total}`, v.index + 1, v.total),
      heading(v),
      q.type === 'order' ? orderResult(q, { who: (pos, i) => v.players.filter((p) => v.answers[p.id]?.answer.order[pos] === i).map((p) => p.id) })
        : ['choice', 'several'].includes(answerType(q)) ? tiles(v, { solution: q, who: chose }) : h('p', { className: 'qp-truth' }, 'Správně: ', h('b', {}, truth(q))),
      q.type === 'clues' && clueList(q.clues),
      q.explain && h('p', { className: 'qp-explain' }, q.explain),
      h('ol', { className: `qp-standings${q.type === 'order' || q.type === 'clues' ? ' qp-compact' : ''}`, 'aria-label': 'Pořadí' }, ...v.standings.map(row)),
      h('div', { className: 'qp-actions' },
        button(v.index + 1 < v.total ? 'Další otázka' : 'Konečné pořadí', () => channel.send({ type: 'next' }), { className: 'qp-main', 'data-key': 'next' }),
        button(ui.fixing ? 'Hotovo' : 'Upravit body', () => { ui.fixing = !ui.fixing; render() }, { className: 'qp-second', 'data-key': 'fix', 'aria-expanded': ui.fixing })),
    ]
  }

  /* ---------------- the end ---------------- */

  function done(v) {
    const solo = mode !== 'teams'
    // Several teams share a question, so it counts as a mistake when any of them missed it.
    const mistakes = v.summary.filter((row) => row.wrong.length || row.missing.length)
    const right = v.total - mistakes.length
    const mine = solo ? v.standings[0] : null
    const head = solo ? `Správně ${mine.correct} z ${v.total}` : 'Konečné pořadí'
    const cheer = !solo ? '' : mine.correct === v.total ? 'Všechno správně, skvělá práce!' : mine.correct * 2 >= v.total ? 'Pěkný výsledek. Chyby si můžeš zkusit znovu.' : 'Dobrý začátek. Zkus si chyby ještě jednou.'
    status.textContent = solo ? `${head}. ${pointsText(mine.points)}. ${averageText(mine.average)}.` : `${head}. ${v.standings.map((r) => `${r.place}. ${r.name}, ${pointsText(r.points)}, ${averageText(r.average)}`).join('. ')}.`
    const again = (questions) => play({ ...set, questions })
    return [
      top(v.title, v.total, v.total),
      h('h2', { className: 'qp-question', tabIndex: -1, 'data-focus': '' }, head),
      solo ? h('p', { className: 'qp-big' }, pointsText(mine.points), ' ', h('span', { className: 'qp-average' }, averageText(mine.average))) : table(v.standings),
      cheer && h('p', {}, cheer),
      !solo && h('p', {}, `Bez chyby: ${right} ${plural(right, 'otázka', 'otázky', 'otázek')} z ${v.total}.`),
      mistakes.length ? h('h3', {}, solo ? 'Tohle si zopakuj' : 'Tady někdo chyboval') : null,
      mistakes.length ? h('ul', { className: 'qp-mistakes' }, ...mistakes.map((row) => h('li', {}, h('p', {}, row.question.text), h('p', {}, 'Správně: ', h('b', {}, truth(row.question)))))) : null,
      mistakes.length ? button('Zkusit znovu jen chyby', () => again(mistakes.map((row) => row.question.id).map((id) => set.questions.find((q) => q.id === id))), { className: 'qp-main' }) : null,
      button('Hrát znovu všechny', () => again(set.questions), { className: 'qp-second' }),
      button('Ukončit', quit, { className: 'qp-second' }),
    ]
  }

  /* ---------------- the game ---------------- */

  /** The one place that knows the mode: solo joins the player's and the host's part on one screen. */
  function render() {
    const solo = mode !== 'teams'
    const v = solo && state.phase !== 'done' ? view(state, 'player', SOLO) : view(state, 'host')
    const key = document.activeElement?.closest?.('.qp') ? document.activeElement.dataset.key : null
    if (v.phase === 'done') show(...done(v))
    else if (!solo) show(...(v.phase === 'question' ? hostAsk(v) : hostReveal(v)))
    else if (v.phase === 'question') {
      const send = (answer) => {
        channel.send({ type: 'answer', player: SOLO, question: v.question.id, answer, at: Date.now() })
        channel.send({ type: 'reveal' })
      }
      show(top(`Otázka ${v.index + 1} z ${v.total}`, v.index, v.total), heading(v), clock(v), cluesAsk(v), ...playerAsk(v, send))
    } else {
      confirm = pinChanged = null
      show(top(`Otázka ${v.index + 1} z ${v.total}`, v.index + 1, v.total), heading(v), ...playerReveal(v, v.answers[SOLO]),
        h('div', { className: 'qp-actions' }, button(v.index + 1 < v.total ? 'Další otázka' : 'Jak to dopadlo', () => channel.send({ type: 'next' }), { className: 'qp-main' })))
    }
    if (key) screen.querySelector(`[data-key="${key}"]`)?.focus({ preventScroll: true })
    tick()
  }

  function onState(next) {
    if (dead) return
    state = next
    if (state.phase === 'lobby') return
    current = { phase: state.phase, question: view(state, 'host').question }
    const at = `${state.phase}:${state.index}`
    const changed = at !== ui.shownAt
    ui.shownAt = at
    if (changed && state.phase === 'question') {
      ui.team = null
      const v = view(state, 'host')
      onQuestion(v.question, v.commonView)
    }
    render()
    if (changed && state.phase === 'reveal') {
      const v = view(state, 'host')
      const tips = Object.entries(v.answers).map(([id, a]) => ({ id, ...a }))
      onReveal(v.solution, v.question.options, tips)
    }
    if (changed && state.phase === 'done') {
      document.body.classList.remove('qp-ask', 'qp-asking')
      shrinkGlobe(false)
      foldLegend(false)
      ui.token = null
      clearGlobe()
      globe.flyTo(30, 15, 1)
    }
    if (changed) focusHeading()
    if (state.phase === 'done') forgetRun(storage)
    else saveRun(storage, set, mode, state, { teams: ui.teams })
  }

  function tick() {
    if (live) return screens?.tick()
    const el = screen.querySelector('.qp-clock')
    if (!el || state?.phase !== 'question') return
    const q = state.set.questions[state.index]
    const left = secondsLeft(q.seconds, state.startedAt ?? Date.now(), Date.now())
    el.querySelector('progress').value = left
    el.querySelector('span').textContent = left ? `Zbývá ${left} s` : 'Čas vypršel'
    if (left || ui.timeUp) return
    ui.timeUp = true
    status.textContent = 'Čas vypršel.'
    if (mode === 'teams') return
    // Whatever was ready when the time ran out still counts.
    const value = parseNumber(ui.number)
    const by = answerType(q)
    // A list nobody has touched is not an answer.
    const answer = by === 'several' ? ui.chosen.length ? { chosen: [...ui.chosen].sort((a, b) => a - b) } : null : by === 'globe' ? ui.pin : by === 'order' ? ui.order && { order: ui.order } : by === 'number' && value !== null ? { value } : null
    if (answer) channel.send({ type: 'answer', player: SOLO, question: q.id, answer, at: Date.now() })
    channel.send({ type: 'reveal' })
  }
  const timer = setInterval(tick, 250)

  function connect(state0) {
    channel?.close()
    ui.shownAt = ''
    channel = localChannel(state0, { distance })
    channel.subscribe(onState)
  }

  /** A new run of `questionsSet`: the whole set or only some of its questions. */
  function play(questionsSet) {
    const list = mode === 'teams' ? ui.teams.map(({ id, name }) => ({ id, name })) : []
    // A run of the mistakes alone keeps the view of the whole set.
    connect(create({ set: questionsSet, mode: mode === 'teams' ? 'teams' : 'solo', players: list, seed: Math.floor(Math.random() * 1e9), speed, commonView: commonView(set.questions) }))
    channel.send({ type: 'start' })
  }

  /* ---------------- before the game ---------------- */

  function setup() {
    const given = players.slice(0, 6)
    const teams = (given.length >= 2 ? given : [{}, {}]).map((p, i) => ({ id: `t${i + 1}`, name: p.name ?? '', colour: i }))
    const draw = (focus) => {
      const free = (from) => {
        for (let k = 1; k <= TEAM_COLORS.length; k++) {
          const c = (from + k) % TEAM_COLORS.length
          if (!teams.some((t) => t.colour === c)) return c
        }
        return from
      }
      const rows = teams.map((t, i) => {
        const input = h('input', { type: 'text', maxLength: 24, value: t.name, placeholder: `Tým ${i + 1}`, autocomplete: 'off', 'aria-label': `Název týmu ${i + 1}` })
        input.oninput = () => { t.name = input.value }
        const colour = button(String(i + 1), () => {
          // With every colour taken, two teams swap.
          const next = teams.length < TEAM_COLORS.length ? free(t.colour) : (t.colour + 1) % TEAM_COLORS.length
          const other = teams.find((o) => o !== t && o.colour === next)
          if (other) other.colour = t.colour
          t.colour = next
          draw(`c${t.id}`)
        }, { className: 'qp-colour', 'data-key': `c${t.id}`, 'aria-label': `Barva týmu ${i + 1}: ${TEAM_COLORS[t.colour].name}. Změnit` })
        colour.style.setProperty('--c', TEAM_COLORS[t.colour].color)
        return h('li', {}, colour, input)
      })
      show(
        top(set.title),
        h('h2', { className: 'qp-question', tabIndex: -1, 'data-focus': '' }, 'Týmy'),
        h('p', { className: 'qp-hint' }, 'Zapište názvy. Klepnutím na číslo se změní barva.'),
        h('form', {
          className: 'qp-setup', onsubmit: (e) => {
            e.preventDefault()
            ui.teams = teams.map((t, i) => ({ id: t.id, name: t.name.trim() || `Tým ${i + 1}`, color: TEAM_COLORS[t.colour].color }))
            play(set)
          },
        },
        h('ol', {}, ...rows),
        h('div', { className: 'qp-row' },
          teams.length < 6 && button('Přidat tým', () => {
            const i = [1, 2, 3, 4, 5, 6].find((n) => !teams.some((t) => t.id === `t${n}`))
            teams.push({ id: `t${i}`, name: '', colour: free(teams.length - 1) })
            draw('add')
          }, { className: 'qp-second', 'data-key': 'add' }),
          teams.length > 2 && button('Odebrat tým', () => { teams.pop(); draw('remove') }, { className: 'qp-second', 'data-key': 'remove' })),
        h('button', { type: 'submit', className: 'qp-main', textContent: 'Začít hru' })))
      if (focus) screen.querySelector(`[data-key="${focus}"]`)?.focus()
    }
    draw()
    focusHeading()
  }

  function resume(run) {
    const n = run.state.set.questions.length
    show(
      top(set.title),
      h('h2', { className: 'qp-question', tabIndex: -1, 'data-focus': '' }, 'Máš tu rozehranou hru'),
      h('p', {}, `Otázka ${run.state.index + 1} z ${n}.`),
      button('Pokračovat', () => {
        ui.teams = run.teams ?? []
        // The time of the question starts again, or it would have run out while the page was closed.
        connect({ ...run.state, startedAt: Date.now() })
      }, { className: 'qp-main' }),
      button('Začít znovu', () => { forgetRun(storage); begin() }, { className: 'qp-second' }))
    focusHeading()
  }

  const begin = () => (mode === 'teams' ? setup() : play(set))

  function stop() {
    if (dead) return
    dead = true
    clearInterval(timer)
    // A live channel belongs to whoever opened it; the buttons here that give it up say so.
    if (live) screens?.stop()
    else channel?.close()
    globe.listeners.click.splice(globe.listeners.click.indexOf(onClick), 1)
    globe.listeners.move.splice(globe.listeners.move.indexOf(placeCross), 1)
    globe.canvas.removeEventListener('keydown', onKey)
    globe.listeners.move.splice(globe.listeners.move.indexOf(layoutMarks), 1)
    legend.removeEventListener('toggle', onFold)
    foldLegend(false)
    cross.remove()
    clearGlobe()
    layer.remove()
    box.remove()
    for (const el of covered) el.classList.remove('qp-off')
    document.body.classList.remove('qp-run', 'qp-solo', 'qp-teams', 'qp-host', 'qp-ask', 'qp-asking')
    shrinkGlobe(false)
    setMap(before.map)
    setNames(before.names)
  }

  async function open() {
    // Names go before the first question shows: they would stay in the pupil's head.
    document.body.classList.add('qp-ask')
    setNames(false)
    show(h('p', {}, 'Připravuji úlohy…'))
    if (live) {
      // Which shapes will be needed is not known before the answers come, and the screen must not wait for them.
      const ready = Promise.all([loadAreas(), riverPaths()].map((p) => p.catch((e) => console.error(e)))).then((loaded) => {
        ;[areas, rivers] = loaded
        measure = measurer({ ...app.data, areas }, rivers)
      })
      // Only a live game loads its screens, and a build without a game server does not carry them.
      if (import.meta.env.DEV || !!import.meta.env.VITE_LIVE_URL) import('./play-live.js').then(({ liveScreens }) => { if (!dead) screens = liveScreens({
        mode, channel, playerId, pin, ready, ui, box, screen, status, globe, show, focusHeading, top, quit, heading, clock, tiles,
        orderResult, clueList, cluesAsk, playerAsk, playerReveal, truth, onQuestion, onReveal, shrinkGlobe, foldLegend, clearGlobe,
        setMap, setNames,
        asked: (next) => { current = next },
        forget: () => { confirm = pinChanged = null },
      }) }).catch((e) => {
        console.error(e)
        if (!dead) show(h('p', { role: 'alert' }, 'Hru se nepodařilo načíst. Obnov stránku.'), h('button', { type: 'button', className: 'qp-main', textContent: 'Zpět', onclick: quit }))
      })
      return
    }
    if (set.questions.some((q) => q.target?.name)) areas = await loadAreas().catch((e) => console.error(e))
    if (set.questions.some((q) => q.target?.kind === 'river' || q.show?.river)) rivers = await riverPaths().catch((e) => console.error(e))
    measure = measurer({ ...app.data, areas }, rivers)
    if (dead) return
    const run = loadRun(storage, set, mode)
    if (!run) return begin()
    try {
      view(run.state, 'host')
    } catch {
      forgetRun(storage)
      return begin()
    }
    resume(run)
  }
  open()

  return { stop }
}
