// Which names show: categories, level of detail and zoom limits. No DOM: Node tests import this.

export const CATEGORIES = [
  { id: 'states', name: 'Státy', kinds: ['country'] },
  { id: 'cities', name: 'Města', kinds: ['city'] },
  { id: 'relief', name: 'Hory a nížiny', kinds: ['range', 'plain', 'desert', 'plateau', 'basin', 'peak'] },
  { id: 'islands', name: 'Ostrovy a poloostrovy', kinds: ['island', 'peninsula', 'cape'] },
  { id: 'rivers', name: 'Řeky a jezera', kinds: ['river', 'lake', 'waterfall'] },
  { id: 'seas', name: 'Moře a oceány', kinds: ['ocean', 'sea', 'strait', 'trench', 'seafloor'] },
]
const BY_KIND = new Map(CATEGORIES.flatMap((c) => c.kinds.map((k) => [k, c.id])))
/** The category of a kind of label; undefined for a map's own content, which no switch hides. */
export const categoryOf = (kind) => BY_KIND.get(kind)

/** Highest altitude (1 is the whole globe) at which a name of each rank shows; 5 and 6 are for close zooms. */
export const LIMIT = [0, Infinity, 0.86, 0.5, 0.2, 0.085, 0.042]

/**
 * The steps of "Kolik názvů". `zoom` stretches LIMIT (no product may be 1, the whole globe, or names there blink), `gap` is the free room around a name in px,
 * `room` is the stage area in px² that each name of rank 2 and higher needs, `far` the same over the whole globe.
 */
export const DETAIL = {
  low: { name: 'Málo', zoom: 0.5, gap: [22, 12], room: 30000 },
  mid: { name: 'Středně', zoom: 1.25, gap: [6, 3], room: 11000, far: 90000 },
  high: { name: 'Hodně', zoom: 2.2, gap: [3, 1], room: 5500, far: 18000 },
}

export const inZoom = (rank, altitude, detail = 'mid') => rank <= 1 || altitude < LIMIT[rank] * DETAIL[detail].zoom

/** From this height on the whole globe is in view, where more names than a few would cover it. */
const FAR = 0.8
/** How many categorised names of rank 2 and higher a stage holds. `text` is the chosen text size. */
export function budget(width, height, detail = 'mid', text = 1, altitude = 0) {
  const { room, far = room } = DETAIL[detail]
  return Math.ceil((width * height) / ((altitude > FAR ? far : room) * text * text))
}

/**
 * True when a label of the same name and kind already stands closer than `apart` px to (x, y).
 * `written` maps `repeatKey` to the points taken; a city and a river of one name are two things.
 */
export const repeatKey = (l) => `${l.kind}:${l.name}`
export const repeats = (written, l, x, y, apart) => !!written.get(repeatKey(l))?.some(([a, b]) => Math.hypot(a - x, b - y) < apart)

/** How long a label of a line stays put at least, and how long the globe has to rest to count as stopped, in ms. */
export const HOP = 500
export const REST = 200
/**
 * Whether the label of a line leaves its point. It stays while it is on the stage and hides nothing important;
 * what it hides moves it only once the globe rests; and never twice within `HOP`.
 */
export const moves = ({ onStage, hides, still, since }) => since >= HOP && (!onStage || (hides && still))

/** The categories with at least one of these labels, in menu order. */
export const offered = (list) => {
  const found = new Set(list.map((l) => categoryOf(l.kind)))
  return CATEGORIES.filter((c) => found.has(c.id))
}

/** Categories that are on: what the pupil switched by hand, else what the map is about. */
export const enabled = (defaults, user = {}) => new Set(CATEGORIES.filter((c) => user[c.id] ?? defaults.includes(c.id)).map((c) => c.id))

/** The remembered choice `{detail, user}`, whatever the storage holds. */
export function readChoice(text) {
  let saved
  try { saved = JSON.parse(text) } catch { /* nothing usable stored */ }
  const user = Object.fromEntries(CATEGORIES.filter((c) => typeof saved?.user?.[c.id] === 'boolean').map((c) => [c.id, saved.user[c.id]]))
  return { detail: Object.hasOwn(DETAIL, saved?.detail) ? saved.detail : 'mid', user }
}
