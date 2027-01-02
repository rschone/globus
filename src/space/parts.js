// Things the space scenes draw alike: planets painted in code, clouds and discs of grains, glowing balls, orbits.
import {
  AdditiveBlending, BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, LineBasicMaterial, LineLoop, Mesh, MeshBasicMaterial,
  MeshLambertMaterial, Points, PointsMaterial, RingGeometry, SphereGeometry, SRGBColorSpace, Vector3,
} from 'three'

/** Stripes from pole to pole, drawn in code: enough to tell the giants apart. */
const BANDS = { venus: ['#e8cd8f', '#dcb974', '#e8cd8f'], jupiter: ['#8d7462', '#e8dccb', '#9c643f', '#f0e2cc', '#b9774f', '#f3e9da', '#a05f3e', '#e6d5bd', '#7f6a5a'], saturn: ['#8f7a55', '#e8d8ad', '#c2a56c', '#f3e6c2', '#d9c28c', '#b5985f', '#ecdcae', '#a58c60', '#7d6a4a'], uranus: ['#9fd6da', '#aee0e2', '#9fd6da'], neptune: ['#3f66c4', '#5580dc', '#3f66c4'] }

/** The giants with cloud belts have sharp edges; the hazy ones shade into each other. */
function stripes(colors, sharp) {
  const canvas = document.createElement('canvas')
  canvas.width = 4
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  const fill = ctx.createLinearGradient(0, 0, 0, canvas.height)
  colors.forEach((c, i) => {
    if (!sharp) return fill.addColorStop(i / (colors.length - 1), c)
    fill.addColorStop(i / colors.length, c)
    fill.addColorStop((i + 0.9) / colors.length, c)
  })
  ctx.fillStyle = fill
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

/** A body of radius 1, to be scaled; `body` is an entry of `BODIES`. Lit ones need lights in the scene. */
export function bodyMesh(stage, { id, color }) {
  const material = id === 'sun' ? new MeshBasicMaterial({ color })
    : new MeshLambertMaterial(id === 'earth' ? { map: stage.texture('satellite.jpg') } : BANDS[id] ? { map: stripes(BANDS[id], id === 'jupiter' || id === 'saturn') } : { color })
  const mesh = new Mesh(new SphereGeometry(1, 32, 16), material)
  if (id === 'saturn') {
    // The gap splits the rings in two; bands and rings lean together.
    for (const [inner, outer, colour] of [[1.25, 1.7, '#d8c497'], [1.82, 2.15, '#b7a67f']]) {
      const ring = new Mesh(new RingGeometry(inner, outer, 64), new MeshBasicMaterial({ color: colour, side: DoubleSide, transparent: true, opacity: 0.85 }))
      ring.rotation.x = -Math.PI / 2
      mesh.add(ring)
    }
    mesh.rotation.x = -0.47
  }
  return mesh
}

/** The same "random" cloud on every visit. */
export function seeded(seed) {
  let a = seed
  return () => {
    a = (a * 16807) % 2147483647
    return a / 2147483647
  }
}

export function dust(count, seed, colors, at, size = 0.09) {
  const next = seeded(seed)
  const positions = []
  const tints = []
  const palette = colors.map((c) => new Color(c))
  for (let i = 0; i < count; i++) {
    positions.push(...at(next))
    tints.push(...palette[i % palette.length].toArray())
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(tints, 3))
  return new Points(geometry, new PointsMaterial({ size, vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false }))
}

/** A point around the middle: `reach` from it, squashed by `flat` from above and below. */
export const ball = (reach, flat, pull = 1 / 3) => (next) => {
  const r = reach * next() ** pull
  const [a, up] = [next() * 2 * Math.PI, next() * 2 - 1]
  const side = Math.sqrt(1 - up * up)
  return [r * side * Math.cos(a), r * up * flat, r * side * Math.sin(a)]
}
export const disc = (inner, outer, thick) => (next) => {
  const [r, a] = [inner + (outer - inner) * next(), next() * 2 * Math.PI]
  return [r * Math.cos(a), (next() - 0.5) * thick, r * Math.sin(a)]
}

export function globe(radius, color, glow = 0) {
  const mesh = new Mesh(new SphereGeometry(radius, 32, 16), new MeshBasicMaterial({ color }))
  mesh.userData.radius = radius
  if (glow) {
    mesh.add(new Mesh(new SphereGeometry(radius * glow, 32, 16), new MeshBasicMaterial({ color, transparent: true, opacity: 0.22, blending: AdditiveBlending, depthWrite: false })))
  }
  return mesh
}

export const onOrbit = (r, angle) => new Vector3(r * Math.cos(angle), 0, -r * Math.sin(angle))

export function circle(radius, color = '#52617d') {
  const points = Array.from({ length: 160 }, (_, i) => onOrbit(radius, (i / 160) * 2 * Math.PI))
  return new LineLoop(new BufferGeometry().setFromPoints(points), new LineBasicMaterial({ color }))
}
