/** Wrong PINs of one network in a minute: a whole class shares one address and mistypes. */
export const WRONG_PINS_A_MINUTE = 100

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

/**
 * Whom a limit counts. A household or an attacker holds a whole IPv6 /64, so that is one; IPv4, also written as
 * IPv6, stays a single address. What is no address counts as itself.
 */
export function network(ip) {
  if (!ip.includes(':')) return ip
  // A trailing dotted quad is the last two groups.
  const hex = ip.split('%')[0].toLowerCase().replace(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/,
    (_, a, b, c, d) => `${((+a << 8) | +b).toString(16)}:${((+c << 8) | +d).toString(16)}`)
  const [head, tail] = hex.split('::').map((part) => (part ? part.split(':') : []))
  const groups = (tail ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail] : head)
    .map((g) => parseInt(g, 16))
  if (groups.length !== 8 || groups.some((g) => !(g >= 0 && g <= 0xffff))) return ip
  if (groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff)
    return [groups[6] >> 8, groups[6] & 255, groups[7] >> 8, groups[7] & 255].join('.')
  return `${groups.slice(0, 4).map((g) => g.toString(16)).join(':')}::/64`
}
