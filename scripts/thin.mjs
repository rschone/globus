/** Douglas-Peucker on a ring or line; keeps the ends, so neighbours cut at the same points still meet. */
export function thin(points, tolerance) {
  const keep = new Uint8Array(points.length)
  keep[0] = keep[points.length - 1] = 1
  const stack = [[0, points.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()
    const [ax, ay] = points[a]
    const [dx, dy] = [points[b][0] - ax, points[b][1] - ay]
    const len = dx * dx + dy * dy
    let worst = tolerance * tolerance
    let at = 0
    for (let i = a + 1; i < b; i++) {
      const [px, py] = [points[i][0] - ax, points[i][1] - ay]
      const t = len ? Math.max(0, Math.min(1, (px * dx + py * dy) / len)) : 0
      const dist = (px - t * dx) ** 2 + (py - t * dy) ** 2
      if (dist > worst) [worst, at] = [dist, i]
    }
    if (at) { keep[at] = 1; stack.push([a, at], [at, b]) }
  }
  return points.filter((_, i) => keep[i])
}
