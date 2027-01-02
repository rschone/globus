// The one time of all space scenes. No DOM at import, so Node tests can drive it.
import { h } from '../dom.js'
import { RANGE, clampDate } from './astro.js'

const DAY = 86400e3

/** How much time passes in one real second, and what one press of a step button moves. */
export const SPEEDS = {
  minutes: { name: '10 minut za sekundu', step: '10 minut', ms: 600e3 },
  hour: { name: 'hodina za sekundu', step: 'hodinu', ms: 3600e3 },
  day: { name: 'den za sekundu', step: 'den', ms: DAY },
  week: { name: 'týden za sekundu', step: 'týden', ms: 7 * DAY },
  month: { name: 'měsíc za sekundu', step: 'měsíc', ms: 30.44 * DAY },
  year: { name: 'rok za sekundu', step: 'rok', ms: 365.25 * DAY },
}

const still = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

export function createClock({ now = () => Date.now(), frame = (fn) => requestAnimationFrame(fn), cancel = (id) => cancelAnimationFrame(id), reduced = still } = {}) {
  const clamp = (t) => +clampDate(new Date(t))
  let time = clamp(now())
  let speed = 'hour'
  let handle = null
  let last = null
  const listeners = new Set()
  const emit = () => { for (const fn of listeners) fn(clock) }
  const move = (t) => { time = clamp(t); emit() }
  const pause = () => {
    if (handle === null) return
    cancel(handle)
    handle = last = null
    emit()
  }
  const tick = (t) => {
    // A hidden tab stops frames; coming back must not jump months ahead.
    const dt = last === null ? 0 : Math.min(0.1, (t - last) / 1000)
    last = t
    const next = time + dt * SPEEDS[speed].ms
    time = clamp(next)
    handle = next > +RANGE.to ? null : frame(tick)
    if (handle === null) last = null
    emit()
  }
  const clock = {
    get date() { return new Date(time) },
    get playing() { return handle !== null },
    get speed() { return speed },
    /** With reduced motion nothing runs: "play" is one step. */
    get stepping() { return reduced() },
    set(date) { if (Number.isFinite(+date)) move(+date) },
    step(n = 1) { move(time + n * SPEEDS[speed].ms) },
    setSpeed(id) {
      if (!SPEEDS[id] || id === speed) return
      speed = id
      emit()
    },
    play() {
      if (reduced()) return clock.step()
      if (handle !== null) return
      handle = frame(tick)
      emit()
    },
    pause,
    toggle() { if (handle === null) clock.play(); else pause() },
    today() { pause(); move(now()) },
    /** Calls `fn(clock)` on every change; returns the way to stop that. */
    on(fn) { listeners.add(fn); return () => listeners.delete(fn) },
  }
  return clock
}

const pad = (n) => String(n).padStart(2, '0')
/** The value of a date field for a moment, in the browser's own zone. */
export const dayValue = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** The same time of day on another date; null for what is no date. */
export function onDay(date, value) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(value)
  if (!m) return null
  const next = new Date(date)
  next.setFullYear(+m[1], m[2] - 1, +m[3])
  return next
}

/** Date, play, speed and "Dnes" for the clock, appended to `el`. `speeds` are the ones that make sense here. Returns the way to let go. */
export function timeBar(el, clock, { speeds = ['hour', 'day', 'month'], speed = speeds[0] } = {}) {
  clock.setSpeed(speed)
  const date = h('input', { type: 'date', min: dayValue(RANGE.from), max: dayValue(RANGE.to), 'aria-label': 'Datum' })
  // A field half typed is no date yet; years before the range are that too.
  date.oninput = () => {
    const next = onDay(clock.date, date.value)
    if (next && next.getFullYear() >= 1800) { clock.pause(); clock.set(next) }
  }
  const play = h('button', { type: 'button', className: 'sp-play' })
  play.onclick = () => clock.toggle()
  const back = h('button', { type: 'button', textContent: '‹' })
  back.onclick = () => { clock.pause(); clock.step(-1) }
  const select = h('select', { 'aria-label': 'Jak rychle běží čas' }, ...speeds.map((id) => h('option', { value: id }, SPEEDS[id].name)))
  select.onchange = () => clock.setSpeed(select.value)
  const today = h('button', { type: 'button', textContent: 'Dnes' })
  today.onclick = () => clock.today()
  const bar = h('div', { className: 'sp-time', role: 'group', 'aria-label': 'Čas' }, date, today, back, play, select)
  const show = () => {
    if (document.activeElement !== date) date.value = dayValue(clock.date)
    const text = clock.stepping ? `O ${SPEEDS[clock.speed].step} dál` : clock.playing ? '❚❚ Zastavit' : '▶ Spustit'
    if (play.textContent !== text) play.textContent = text
    back.setAttribute('aria-label', `O ${SPEEDS[clock.speed].step} zpět`)
    back.title = back.getAttribute('aria-label')
    select.value = clock.speed
  }
  show()
  el.append(bar)
  const off = clock.on(show)
  return () => { off(); bar.remove() }
}
