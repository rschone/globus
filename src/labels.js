import { Vector3 } from 'three'
import { toXYZ } from './geo.js'

// Highest altitude at which a label of each rank shows; 5 and 6 are for close zooms.
const LIMIT = [0, Infinity, 0.86, 0.5, 0.2, 0.085, 0.042]

/** HTML labels over the canvas: hides what is behind the globe and drops labels that would overlap. */
export class Labels {
  constructor(globe, root) {
    Object.assign(this, { globe, root, map: [], pinned: new Map(), blocked: [], visible: true })
    globe.on('move', () => this.layout())
    document.fonts?.ready.then(() => { for (const l of this.all()) l.w = 0; globe.dirty = true })
  }

  make(p) {
    const el = document.createElement('span')
    el.className = `label k-${p.kind}`
    el.textContent = p.live ? p.live() : p.name
    if (p.color) el.style.setProperty('--c', p.color)
    el.hidden = true
    if (p.on) el.classList.add('on')
    if (p.onClick) el.onclick = p.onClick
    this.root.append(el)
    const spots = [[p.lat, p.lon], ...(p.spots ?? [])].map(([lat, lon]) => new Vector3(...toXYZ(lat, lon, p.r ?? 1.001)))
    return { ...p, el, spots }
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
    for (const l of this.map) l.el.remove()
    this.map = [...list].sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || a.rank - b.rank).map((p) => this.make(p))
    this.globe.dirty = true
  }

  /** Pinned labels belong to a tool; they always show and map labels give way to them. */
  pin(id, list = []) {
    for (const l of this.pinned.get(id) ?? []) l.el.remove()
    this.pinned.set(id, list.map((p) => this.make({ rank: 1, ...p, kind: p.kind ?? 'pin', pinned: true })))
    this.globe.dirty = true
  }

  refreshClocks() {
    for (const l of this.map) if (l.live) { l.el.textContent = l.live(); l.w = 0 }
    this.globe.dirty = true
  }

  /** Label sizes follow the window, so cached widths are stale after a resize. */
  remeasure() { for (const l of this.all()) l.w = 0; this.globe.dirty = true }

  all() { return [...[...this.pinned.values()].flat(), ...this.map] }

  layout() {
    const { camera, altitude, stage } = this.globe
    const [W, H] = [stage.clientWidth, stage.clientHeight]
    const taken = []
    const v = new Vector3()
    // Numbered markers never cover each other; a moved one keeps a line back to its place.
    const marks = []
    const moved = new Map()
    // The horizon test keeps a margin from the limb, which has to shrink as the camera comes down.
    const horizon = 1 + Math.min(0.06, (camera.position.length() - 1) * 0.15)
    const hits = (box, list, mx, my) => list.some((b) => box[0] < b[2] + mx && box[2] > b[0] - mx && box[1] < b[3] + my && box[3] > b[1] - my)
    for (const l of this.all()) {
      const { pinned } = l
      const wanted = pinned || (this.visible && altitude < LIMIT[l.rank])
      // A name with several spots takes the one it had, else the first free one; whole on the stage before cut off.
      const spots = l.spots.length > 1 && l.last ? [l.last, ...l.spots] : l.spots
      let box = null
      let fallback = null
      for (const whole of spots.length > 1 ? [true, false] : [false]) {
        for (const pos of wanted ? spots : []) {
          if (l.r > 1.05 ? behind(pos, camera.position) : pos.dot(camera.position) <= horizon) continue
          v.copy(pos).project(camera)
          let x = ((v.x + 1) / 2) * W
          let y = ((1 - v.y) / 2) * H
          // Far off screen: skip before touching the DOM. Pins still need their offsets worked out.
          if (!pinned && (x < -300 || x > W + 300 || y < -60 || y > H + 60)) continue
          if (l.el.hidden) l.el.hidden = false
          if (!l.w) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight }
          const at = `${l.lat},${l.lon}`
          if (l.kind === 'rank') {
            const [ox, oy] = [x, y]
            ;[x, y] = free(ox, oy, marks)
            marks.push([x, y])
            moved.set(at, [x - ox, y - oy])
            l.el.style.setProperty('--len', `${Math.hypot(ox - x, oy - y).toFixed(1)}px`)
            l.el.style.setProperty('--ang', `${Math.atan2(oy - y, ox - x).toFixed(3)}rad`)
          } else if (pinned && moved.has(at)) {
            x += moved.get(at)[0]
            y += moved.get(at)[1]
          }
          let offsets = [[0, l.kind === 'city' || l.kind === 'peak' ? -l.h / 2 + 5 : 0]]
          // Above its place, so that the line or arrow it names stays visible; below when that is taken.
          if (l.above) offsets = [[0, -l.h * 0.7], [0, l.h * 0.7]]
          if (l.anchor === 'side') {
            // Right of its place, unless that would cover a numbered marker: then left, above or below.
            const [sx, sy] = [l.w / 2 + 16, l.h / 2 + 16]
            const covers = ([a, b]) => marks.some(([c, d]) => Math.abs(x + a - c) < l.w / 2 + 13 && Math.abs(y + b - d) < l.h / 2 + 13)
            const inside = ([a]) => x + a - l.w / 2 >= 0 && x + a + l.w / 2 <= W
            const free = [[sx, 0], [-sx, 0], [0, -sy], [0, sy], [sx, -sy], [sx, sy]].filter((o) => !covers(o))
            offsets = [free.find(inside) ?? free[0] ?? [sx, 0]]
          }
          for (const [dx, dy] of offsets) {
            const b = [x + dx - l.w / 2, y + dy - l.h / 2, x + dx + l.w / 2, y + dy + l.h / 2]
            const seen = whole ? b[0] >= 0 && b[2] <= W && b[1] >= 0 && b[3] <= H : b[2] > 0 && b[0] < W && b[3] > 0 && b[1] < H
            const clear = seen && !hits(b, this.blocked, 0, 0) && (pinned || !hits(b, taken, 4, 2))
            // A pin always shows, so it keeps its first position when none is clear.
            // Except a reference name, which is better left out than put under a control.
            if (pinned && seen && l.kind !== 'quiet') fallback ??= b
            if (clear) { box = b; l.last = pos; break }
          }
          if (box) break
        }
        if (box) break
      }
      box ??= fallback
      if (box) {
        taken.push(box)
        l.el.style.transform = `translate(${box[0].toFixed(1)}px,${box[1].toFixed(1)}px)`
      }
      if (l.el.hidden === !!box) l.el.hidden = !box
    }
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
