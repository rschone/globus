import { Vector3 } from 'three'
import { DETAIL, HOP, REST, budget, categoryOf, inZoom, moves, repeatKey, repeats } from './filter.js'
import { toXYZ } from './geo.js'

/** Layouts a name may stay unplaced before its element is let go; spares new elements while turning. */
const IDLE = 30
/** Size of the cells that taken boxes are sorted into, in px. */
const CELL = 96
/** Two labels of one name are at least this far apart, as a share of the shorter side of the stage. */
const APART = 0.5

/**
 * HTML labels over the canvas: hides what is behind the globe and drops labels that would overlap.
 * A map name gets its element only when it is shown; pinned ones always have one.
 */
export class Labels {
  constructor(globe, root) {
    Object.assign(this, {
      globe, root, map: [], active: [], pinned: new Map(), blocked: [], visible: true,
      /** Categories that are on; null shows everything. */
      on: null, detail: 'mid', text: 1,
      /** Map names that have an element. */
      nodes: new Set(),
    })
    globe.on('move', () => this.layout())
    document.fonts?.ready.then(() => this.remeasure())
  }

  make(l) {
    const el = document.createElement('span')
    el.className = `label k-${l.kind}${l.capital ? ' capital' : ''}`
    el.textContent = l.live ? l.live() : l.name
    if (l.color) el.style.setProperty('--c', l.color)
    el.hidden = true
    if (l.on) el.classList.add('on')
    if (l.onClick) el.onclick = l.onClick
    this.root.append(el)
    l.el = el
  }

  entry(p) {
    const spots = (p.slide ?? [[p.lat, p.lon], ...(p.spots ?? [])]).map(([lat, lon]) => new Vector3(...toXYZ(lat, lon, p.r ?? 1.001)))
    return { ...p, el: null, spots, w: 0, h: 0, idle: 0, shown: false, category: categoryOf(p.kind) }
  }

  /** Controls drawn over the stage; map names keep off them. Re-measured only when one of them or the stage changes size. */
  avoid(elements) {
    const stage = this.globe.stage
    const measure = () => {
      const o = stage.getBoundingClientRect()
      this.blocked = elements.map((el) => el.getBoundingClientRect()).filter((r) => r.width)
        .map((r) => [r.left - o.left, r.top - o.top, r.right - o.left, r.bottom - o.top])
      this.globe.dirty = true
    }
    const watch = new ResizeObserver(measure)
    for (const el of [stage, ...elements]) watch.observe(el)
  }

  setMap(list) {
    for (const l of this.nodes) this.release(l)
    // Of two names of one rank the capital, then the bigger city, takes its room first.
    this.map = [...list].sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || a.rank - b.rank || !!b.home - !!a.home || !!b.capital - !!a.capital || (b.pop ?? 0) - (a.pop ?? 0)).map((p, i) => Object.assign(this.entry(p), { i }))
    this.filter()
  }

  /** Which categories show and how many names; `on` is a set of category ids. */
  choose(on, detail) {
    Object.assign(this, { on, detail })
    this.filter()
  }

  filter() {
    this.active = this.map.filter((l) => !l.category || !this.on || this.on.has(l.category))
    for (const l of this.nodes) if (l.category && this.on && !this.on.has(l.category)) this.release(l)
    this.globe.dirty = true
  }

  release(l) {
    l.el?.remove()
    l.el = null
    l.shown = false
    this.nodes.delete(l)
  }

  /** Pinned labels belong to a tool; they always show and map labels give way to them. */
  pin(id, list = []) {
    for (const l of this.pinned.get(id) ?? []) l.el.remove()
    this.pinned.set(id, list.map((p) => {
      const l = this.entry({ rank: 1, ...p, kind: p.kind ?? 'pin', pinned: true })
      this.make(l)
      return l
    }))
    this.globe.dirty = true
  }

  refreshClocks() {
    for (const l of this.map) if (l.live) { if (l.el) l.el.textContent = l.live(); l.w = 0 }
    this.globe.dirty = true
  }

  /** Label sizes follow the window, so cached widths are stale after a resize. */
  remeasure() { for (const l of [...this.pins(), ...this.map]) l.w = 0; this.globe.dirty = true }

  pins() { return [...this.pinned.values()].flat() }

  /** Map names in view at this zoom, in the order they take their room, each with its points on the screen. */
  candidates(W, H) {
    const { camera, altitude } = this.globe
    const out = []
    if (!this.visible) return out
    const cam = camera.position
    // The horizon test keeps a margin from the limb, which has to shrink as the camera comes down.
    const horizon = 1 + Math.min(0.06, (cam.length() - 1) * 0.15)
    const v = new Vector3()
    for (const l of this.active) {
      if (!inZoom(l.rank, altitude, this.detail)) continue
      // A name with several spots takes the one it had, else the first free one.
      const spots = l.spots.length > 1 && l.last ? [l.last, ...l.spots] : l.spots
      let at = null
      for (const pos of spots) {
        if (pos.x * cam.x + pos.y * cam.y + pos.z * cam.z <= horizon) continue
        v.copy(pos).project(camera)
        const x = ((v.x + 1) / 2) * W
        const y = ((1 - v.y) / 2) * H
        if (x < -150 || x > W + 150 || y < -40 || y > H + 40) continue
        ;(at ??= []).push([x, y, pos])
      }
      if (at) out.push({ l, at })
    }
    // Among equals the one already shown goes first, so names do not swap while the globe turns.
    return out.sort((a, b) => (b.l.priority ?? 0) - (a.l.priority ?? 0) || a.l.rank - b.l.rank || b.l.shown - a.l.shown || a.l.i - b.l.i)
  }

  pinPoints(l, W, H) {
    const { camera } = this.globe
    const horizon = 1 + Math.min(0.06, (camera.position.length() - 1) * 0.15)
    const v = new Vector3()
    const spots = l.spots.length > 1 && l.last ? [l.last, ...l.spots] : l.spots
    return spots.filter((pos) => (l.r > 1.05 ? !behind(pos, camera.position) : pos.dot(camera.position) > horizon)).map((pos) => {
      v.copy(pos).project(camera)
      return [((v.x + 1) / 2) * W, ((1 - v.y) / 2) * H, pos]
    })
  }

  /** Notes whether the globe turns, and asks for one more layout once it rests. */
  watch() {
    const at = this.globe.camera.position.toArray().join()
    if (at === this.seen) return
    this.seen = at
    this.turned = performance.now()
    clearTimeout(this.rest)
    this.rest = this.later(REST + 20)
  }

  later(ms) { return setTimeout(() => { this.globe.dirty = true }, ms) }

  /**
   * The point of a sliding pin where it covers the fewest important names, an edge of the stage over the middle.
   * It keeps its point as long as `moves` says so, and does not jump while the globe turns.
   */
  slide(l, at, names, W, H) {
    const costs = at.flatMap((point) => {
      const [x, y, pos] = point
      const box = [x - l.w / 2, y - l.h / 2, x + l.w / 2, y + l.h / 2]
      if (box[0] < 4 || box[2] > W - 4 || box[1] < 4 || box[3] > H - 4 || overlaps(box, this.blocked, 0, 0)) return []
      let cost = (2 * Math.min(x, W - x, y, H - y)) / (Math.min(W, H) / 2)
      let hides = false
      for (const { l: name, at: [[nx, ny]] } of names) {
        const [w, h] = [name.w || 90, name.h || 18]
        if (box[0] < nx + w / 2 && box[2] > nx - w / 2 && box[1] < ny + h / 2 && box[3] > ny - h) {
          cost += weight(name)
          hides ||= weight(name) >= IMPORTANT
        }
      }
      return [{ point, pos, cost, hides }]
    })
    if (!costs.length) return at
    const best = costs.reduce((a, b) => (b.cost < a.cost ? b : a))
    const kept = costs.find((c) => c.pos === l.last)
    const now = performance.now()
    const state = { onStage: !!kept, hides: !!kept?.hides && best.cost < kept.cost - 3, still: now - this.turned >= REST, since: now - (l.hopped ?? -HOP) }
    if (!l.last || moves(state)) {
      l.last = best.pos
      l.hopped = now
      return [best.point]
    }
    // Too soon after the last hop: come back when the wait is over.
    if (state.since < HOP && (!kept || kept.hides)) { clearTimeout(l.wait); l.wait = this.later(HOP - state.since + 20) }
    return kept ? [kept.point] : []
  }

  /** Sizes of names seen for the first time, all created first and then read, so the page is laid out once. */
  measure(list) {
    const fresh = list.filter((l) => !l.w)
    for (const l of fresh) {
      if (!l.el) { this.make(l); this.nodes.add(l) }
      if (l.el.hidden) { l.el.style.visibility = 'hidden'; l.el.hidden = false }
    }
    for (const l of fresh) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight }
    for (const l of fresh) if (l.el.style.visibility) { l.el.style.visibility = ''; l.el.hidden = true }
  }

  layout() {
    const { stage } = this.globe
    const [W, H] = [stage.clientWidth, stage.clientHeight]
    const taken = grid()
    // Numbered markers never cover each other; a moved one keeps a line back to its place.
    const marks = []
    const moved = new Map()
    this.watch()
    const pins = this.pins().map((l) => ({ l, at: this.pinPoints(l, W, H) }))
    const names = this.candidates(W, H)
    this.measure([...pins.filter((p) => p.at.length), ...names].map((c) => c.l))
    const gap = DETAIL[this.detail].gap
    let left = budget(W, H, this.detail, this.text, this.globe.altitude)
    /** Where each name already stands, so that it is not written twice close by. */
    const written = new Map()
    const apart = APART * Math.min(W, H)
    for (const pin of pins) if (pin.l.slide && pin.at.length && pin.l.w) pin.at = this.slide(pin.l, pin.at, names, W, H)
    for (const { l, at } of [...pins, ...names]) {
      const { pinned } = l
      // Names of rank 1 and a map's own content are outside the budget.
      const counted = !pinned && l.category && l.rank > 1
      let box = null
      let fallback = null
      let side = 0
      for (const whole of l.spots.length > 1 ? [true, false] : [false]) {
        for (const [px, py, pos] of counted && left <= 0 ? [] : at) {
          if (!l.w) break
          let [x, y] = [px, py]
          const spot = `${l.lat},${l.lon}`
          if (l.kind === 'rank') {
            ;[x, y] = free(px, py, marks)
            marks.push([x, y])
            moved.set(spot, [x - px, y - py])
            l.el.style.setProperty('--len', `${Math.hypot(px - x, py - y).toFixed(1)}px`)
            l.el.style.setProperty('--ang', `${Math.atan2(py - y, px - x).toFixed(3)}rad`)
          } else if (pinned && moved.has(spot)) {
            x += moved.get(spot)[0]
            y += moved.get(spot)[1]
          }
          if (!pinned && repeats(written, l, x, y, apart)) continue
          let offsets = [[0, l.kind === 'city' || l.kind === 'peak' ? -l.h / 2 + 5 : 0]]
          // A city tries the other sides of its dot before it is left out, the side it had first.
          // A state likewise steps a line down or up, out of the way of its capital.
          const sides = !pinned && (l.kind === 'city' ? [[0, -l.h / 2 + 5], [l.w / 2 - 5, 0], [5 - l.w / 2, 0], [0, l.h / 2 + 2], [0, -l.h / 2 - 5]]
            : l.kind === 'country' && [[0, 0], [0, l.h + 2], [0, -l.h - 6]])
          if (sides) {
            const all = sides.map(([dx, dy], i) => [dx, dy, i])
            offsets = l.side ? [all[l.side], ...all.filter((o) => o[2] !== l.side)] : all
          }
          // Above its place, so that the line or arrow it names stays visible; below when that is taken.
          if (l.above) offsets = [[0, -l.h * 0.7], [0, l.h * 0.7]]
          if (l.anchor === 'side') {
            // Right of its place, unless that would cover a numbered marker: then left, above or below.
            const [sx, sy] = [l.w / 2 + 16, l.h / 2 + 16]
            const covers = ([a, b]) => marks.some(([c, d]) => Math.abs(x + a - c) < l.w / 2 + 13 && Math.abs(y + b - d) < l.h / 2 + 13)
            const inside = ([a]) => x + a - l.w / 2 >= 0 && x + a + l.w / 2 <= W
            const clear = [[sx, 0], [-sx, 0], [0, -sy], [0, sy], [sx, -sy], [sx, sy]].filter((o) => !covers(o))
            offsets = [clear.find(inside) ?? clear[0] ?? [sx, 0]]
          }
          // A name already shown stays with less room around it than a new one needs, so it does not blink.
          const [mx, my] = l.shown ? [gap[0] / 2, gap[1] / 2] : gap
          for (const [dx, dy, toSide = 0] of offsets) {
            const b = [x + dx - l.w / 2, y + dy - l.h / 2, x + dx + l.w / 2, y + dy + l.h / 2]
            const seen = whole ? b[0] >= 0 && b[2] <= W && b[1] >= 0 && b[3] <= H : b[2] > 0 && b[0] < W && b[3] > 0 && b[1] < H
            const clear = seen && !overlaps(b, this.blocked, 0, 0) && (pinned || !taken.hits(b, mx, my))
            // A pin always shows, so it keeps its first position when none is clear.
            // Except a reference name, which is better left out than put under a control.
            if (pinned && seen && l.kind !== 'quiet') fallback ??= b
            if (clear) {
              box = b
              side = toSide
              if (!l.slide) l.last = pos
              if (!pinned) written.set(repeatKey(l), [...(written.get(repeatKey(l)) ?? []), [x, y]])
              break
            }
          }
          if (box) break
        }
        if (box) break
      }
      box ??= fallback
      if (box) {
        if (counted) left--
        taken.add(box)
        if (!l.el) { this.make(l); this.nodes.add(l) }
        l.el.style.transform = `translate(${box[0].toFixed(1)}px,${box[1].toFixed(1)}px)`
        l.side = side
        // West of its point a city has its dot behind the name.
        if (l.kind === 'city') l.el.classList.toggle('west', side === 2)
      }
      l.shown = !!box
      if (box) l.idle = 0
      if (l.el && l.el.hidden === !!box) l.el.hidden = !box
    }
    const wanted = new Set(names.map((c) => c.l))
    for (const l of this.nodes) {
      if (!wanted.has(l)) this.release(l)
      else if (!l.shown) {
        if (!l.el.hidden) l.el.hidden = true
        if (++l.idle > IDLE) this.release(l)
      }
    }
    // Pins with no point in view.
    for (const { l, at } of pins) if (!at.length && !l.el.hidden) l.el.hidden = true
  }
}

/** From this weight on, a name is worth moving the label of a line for. */
const IMPORTANT = 5
/** How much it matters that a sliding pin leaves this name free. */
const weight = (l) => (l.rank === 1 ? 8 : l.rank === 2 ? 5 : l.rank === 3 ? 3 : 1) + (l.capital ? 6 : 0)

const overlaps = (box, list, mx, my) => list.some((b) => box[0] < b[2] + mx && box[2] > b[0] - mx && box[1] < b[3] + my && box[3] > b[1] - my)

/** Boxes sorted into cells, so that a name is compared only with its neighbours. */
function grid() {
  const cells = new Map()
  const each = ([l, t, r, b], mx, my, fn) => {
    for (let x = Math.floor((l - mx) / CELL); x <= Math.floor((r + mx) / CELL); x++)
      for (let y = Math.floor((t - my) / CELL); y <= Math.floor((b + my) / CELL); y++)
        if (fn(x * 4096 + y)) return true
    return false
  }
  return {
    add: (box) => { each(box, 0, 0, (k) => { let c = cells.get(k); if (!c) cells.set(k, (c = [])); c.push(box) }) },
    hits: (box, mx, my) => each(box, mx, my, (k) => cells.has(k) && overlaps(box, cells.get(k), mx, my)),
  }
}

/** The nearest spot to (x, y) that is clear of the markers already placed. */
function free(x, y, marks) {
  const clear = ([a, b]) => marks.every(([c, d]) => Math.hypot(a - c, b - d) >= 28)
  if (clear([x, y])) return [x, y]
  for (let r = 30; r <= 150; r += 30)
    for (let i = 0; i < r / 5; i++) {
      const angle = -Math.PI / 2 + (i * 10 * Math.PI) / r
      const spot = [x + r * Math.cos(angle), y + r * Math.sin(angle)]
      if (clear(spot)) return spot
    }
  return [x, y]
}

function behind(p, cam) {
  const d = p.clone().sub(cam)
  const len = d.length()
  d.divideScalar(len)
  const b = cam.dot(d)
  const disc = b * b - (cam.lengthSq() - 1)
  return disc > 0 && -b - Math.sqrt(disc) < len
}
