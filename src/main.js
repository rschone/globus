import '@fontsource-variable/atkinson-hyperlegible-next'
import './style.css'
import { mountAbout } from './about.js'
import { loadData } from './data.js'
import tabs from './icons.js'
import { Globe, axis, line, meridian, parallel } from './globe.js'
import { Labels } from './labels.js'
import { maps } from './maps.js'
import { mountMenu } from './menu.js'
import { mountNames } from './names.js'
import { popover } from './popover.js'
import { mountRose } from './rose.js'
import { formatPoint } from './geo.js'
import lines from './tools/lines.js'
import place from './tools/place.js'
import records from './tools/records.js'
import space from './space/index.js'
import tasks from './tools/tasks.js'
import time from './tools/time.js'

// A new feature is a module with {id, name, mount, enter, exit, click}; adding it here and to icons.js gives it a tab.
const tools = [lines, place, time, records, tasks, space]

const $ = (s) => document.querySelector(s)
const status = $('#status')

/** Reads or writes a remembered choice. Storage can be blocked, and then nothing is remembered. */
function stored(key, value) {
  try {
    return value === undefined ? localStorage.getItem(key) : localStorage.setItem(key, value)
  } catch {
    return null
  }
}

function mountTextSize(changed) {
  const buttons = [...$('#text-size').children]
  const set = (size) => {
    document.documentElement.style.setProperty('--zoom', size)
    for (const b of buttons) b.setAttribute('aria-pressed', b.dataset.size === size)
  }
  const size = buttons.find((b) => b.dataset.size === stored('globus-text'))?.dataset.size ?? '1'
  set(size)
  changed(+size)
  for (const b of buttons) b.onclick = () => { set(b.dataset.size); stored('globus-text', b.dataset.size); changed(+b.dataset.size) }
}

/** Says how to turn and zoom the globe. Doing either ends it for good, using anything else only for this visit. */
function mountTurnHint(globe) {
  const { canvas } = globe
  const hint = $('#turn-hint')
  if (stored('globus-turned')) return
  hint.textContent = matchMedia('(pointer: coarse)').matches ? 'Táhni prstem a otáčej. Přibliž dvěma prsty.' : 'Táhni myší a otáčej. Přibliž kolečkem.'
  hint.hidden = false
  const done = () => { hint.hidden = true; stored('globus-turned', '1') }
  let down = null
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY] })
  canvas.addEventListener('pointermove', (e) => { if (down && e.buttons && Math.hypot(e.clientX - down[0], e.clientY - down[1]) >= 5) done() })
  canvas.addEventListener('wheel', done, { passive: true })
  canvas.addEventListener('keydown', (e) => { if (/^(Arrow|[+=-]$)/.test(e.key)) done() })
  for (const b of [$('#in'), $('#out')]) b.addEventListener('click', done)
  const away = () => { hint.hidden = true }
  for (const type of ['pointerdown', 'keydown']) $('#panel').addEventListener(type, away)
  for (const el of [$('#legend'), $('#mapbar')]) el.addEventListener('click', away)
  globe.on('click', away)
  // A tall narrow stage starts with the legend open along its whole bottom, so the hint goes to the top.
  const legend = $('#legend')
  new ResizeObserver(() => {
    const full = legend.open && legend.offsetLeft < 40
    Object.assign(hint.style, full ? { top: 'calc(18px + 42px + 8px)', bottom: 'auto' } : { top: '', bottom: '' })
  }).observe(legend)
}

async function start() {
  mountAbout($('#about-open'))
  const globe = new Globe($('#stage'))
  const labels = new Labels(globe, $('#labels'))
  const data = await loadData()
  const app = { globe, labels, data, place: null, tool: null, map: null }
  mountTextSize((size) => { labels.text = size; labels.remeasure() })
  const showNames = mountNames($('#names-panel'), $('#names'), labels, stored)
  popover($('#names-open'), $('#names-panel'), () => $('#names-panel input'))
  /** Scrolls the panel, and nothing else, until `el` is in view or its start is at the top. Focus stays. */
  app.reveal = (el) => {
    if (!el.getClientRects().length) return
    const panel = $('#panel')
    const view = panel.getBoundingClientRect()
    const box = el.getBoundingClientRect()
    const above = box.top - view.top - 8
    const below = box.bottom - view.bottom + 8
    const by = above < 0 ? above : Math.max(0, Math.min(above, below))
    if (by) panel.scrollBy({ top: by, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }

  const showMap = async (map) => {
    status.textContent = 'Kreslím mapu…'
    status.hidden = false
    await new Promise((r) => setTimeout(r, 30))
    // Hooks of a map: load() fetches its own data once, mount(app, legend) adds overlays, unmount(app) removes them.
    await map.load?.()
    if ($('[name=map]:checked').value !== map.id) return
    await globe.setMap(map, data)
    if ($('[name=map]:checked').value !== map.id) return
    app.map?.unmount?.(app)
    app.map = map
    showNames(map, map.labels(data))
    $('#stage').classList.toggle('dark', !!map.dark)
    $('#legend').innerHTML = `<summary>${map.name}</summary><p>${map.text}</p>${map.legend()}`
    map.mount?.(app, $('#legend'))
    status.hidden = true
  }
  /** Paints the shown map again after its own control changed what it draws. */
  app.redraw = async () => {
    const { map } = app
    const shown = () => map === app.map && $('[name=map]:checked').value === map.id
    try {
      await map.load?.()
      if (!shown()) return
      await globe.setMap(map, data)
      if (!shown()) return
      showNames(map, map.labels(data))
      status.hidden = true
    } catch (e) { if (shown()) missing(e) }
  }
  const missing = (e) => {
    console.error(e)
    status.textContent = 'Mapu se nepodařilo stáhnout. Zkontroluj připojení a zkus to znovu.'
    status.hidden = false
  }
  const choose = (map) => showMap(map).catch((e) => {
    if ($('[name=map]:checked').value !== map.id) return
    // The globe still shows the map before, so the menu has to say so.
    mark(app.map)
    missing(e)
  })
  const mark = mountMenu($('#map-open'), $('#maps'), choose)
  /** For tools that need a certain map, as a task does. An unknown id leaves the map as it is. */
  app.setMap = (id) => {
    const map = maps.find((m) => m.id === id)
    if (!map || $('[name=map]:checked').value === id) return Promise.resolve()
    mark(map)
    return choose(map)
  }

  $('#tabs').innerHTML = tools.map((t) => `<button type="button" role="tab" id="tab-${t.id}" aria-controls="tool-${t.id}" title="${t.name}" aria-label="${t.name}">${tabs[t.id].icon}<span>${tabs[t.id].short}</span></button>`).join('')
  for (const t of tools) {
    const el = Object.assign(document.createElement('div'), { id: `tool-${t.id}`, className: 'tool', hidden: true })
    el.setAttribute('role', 'tabpanel')
    el.setAttribute('aria-labelledby', `tab-${t.id}`)
    $('#tools').append(el)
    t.mount(el, app)
  }
  app.openTool = (id) => {
    app.tool?.exit()
    app.tool = tools.find((t) => t.id === id)
    for (const t of tools) {
      const on = t === app.tool
      $(`#tool-${t.id}`).hidden = !on
      $(`#tab-${t.id}`).setAttribute('aria-selected', on)
      $(`#tab-${t.id}`).tabIndex = on ? 0 : -1
    }
    app.tool.enter()
  }
  $('#tabs').onclick = (e) => { const b = e.target.closest('button'); if (b) app.openTool(b.id.slice(4)) }
  $('#tabs').onkeydown = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (!step) return
    const next = tools[(tools.indexOf(app.tool) + step + tools.length) % tools.length]
    app.openTool(next.id)
    $(`#tab-${next.id}`).focus()
  }
  globe.on('click', (p) => app.tool.click(p))
  globe.on('hover', (p) => { $('#cursor').textContent = p ? formatPoint(p) : '' })
  // How long a round distance is in the middle of the view; far out the scale differs too much across the globe.
  globe.on('move', () => {
    const scale = $('#scale')
    scale.hidden = globe.height > 1
    if (scale.hidden) return
    const max = globe.kmPerPixel * 130
    const step = 10 ** Math.floor(Math.log10(max))
    const length = [5, 2, 1].map((n) => n * step).find((n) => n <= max)
    scale.style.width = `${length / globe.kmPerPixel}px`
    scale.textContent = `${length.toLocaleString('cs')} km`
  })

  globe.setOverlay('axis', axis('#14263d'))
  labels.pin('poles', [
    { name: 'severní pól', lat: 90, lon: 0, r: 1.2, kind: 'pole' },
    { name: 'jižní pól', lat: -90, lon: 0, r: 1.2, kind: 'pole' },
  ])
  const drawGrid = () => globe.setOverlay('grid', $('#grid').checked
    ? [...[-60, -30, 0, 30, 60].flatMap((l) => line(parallel(l), '#14263d', l ? 1 : 2, { casing: false, opacity: l ? 0.35 : 0.7 })),
       ...Array.from({ length: 12 }, (_, i) => i * 30 - 150).flatMap((l) => line(meridian(l), '#14263d', l ? 1 : 2, { casing: false, opacity: l ? 0.35 : 0.7 }))]
    : [])
  $('#grid').onchange = drawGrid
  mountRose($('#rose'), $('#rose-on'))
  $('#names').onchange = (e) => { labels.visible = e.target.checked; globe.dirty = true }
  // Another scene on the stage (the space tab) takes the view buttons with it.
  $('#in').onclick = () => (globe.view ?? globe).zoomBy(0.65)
  $('#out').onclick = () => (globe.view ?? globe).zoomBy(1.5)
  $('#home').onclick = () => (globe.view ? globe.view.home() : globe.flyTo(30, 15, 1))
  let roomy
  new ResizeObserver(([{ contentRect: r }]) => {
    const now = r.width >= 640 && r.height >= 560
    if (now !== roomy) $('#legend').open = roomy = now
    labels.remeasure()
  }).observe($('#stage'))

  labels.avoid([$('#legend'), $('#view'), $('#rose'), $('#scale'), $('#mapbar'), $('#turn-hint')])
  drawGrid()
  await showMap(maps[0])
  // A link with a task opens its tab; the tool has already started reading it.
  if (!app.tool) app.openTool(tools.find((t) => t.wants?.())?.id ?? 'lines')
  mountTurnHint(globe)
  setInterval(() => labels.refreshClocks(), 15000)
  if (import.meta.env.DEV) window.app = app
}

function fail(e) {
  console.error(e)
  status.hidden = false
  status.textContent = 'Glóbus se nepodařilo načíst. Obnov stránku. Když to nepomůže, zkontroluj, že prohlížeč podporuje WebGL.'
}
start().catch(fail)
