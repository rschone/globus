/** Counts hits of a key in a window of time. In memory: a restart forgets, which only makes it more generous. */
export function counter(max, windowMs, now = Date.now) {
  const seen = new Map()
  const fresh = (key) => {
    const row = seen.get(key)
    return row && now() - row.from < windowMs ? row : null
  }
  return {
    blocked: (key) => (fresh(key)?.count ?? 0) >= max,
    hit(key) {
      const row = fresh(key)
      if (row) return ++row.count <= max
      if (seen.size > 10_000) seen.clear()
      seen.set(key, { from: now(), count: 1 })
      return true
    },
  }
}
