// Day and night: the Sun and the stars stand still, the Earth turns under the light, the Moon goes round.
import {
  AdditiveBlending, BackSide, BufferGeometry, CanvasTexture, CylinderGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, Points, PointsMaterial,
  ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, Vector3,
} from 'three'
import { line } from '../globe.js'
import { fromXYZ, toXYZ } from '../geo.js'
import { h } from '../dom.js'
import { moon, sun } from './astro.js'
import { PART1 } from './bodies.js'
import { SUNWARD, earthTurn } from './orient.js'
import { hourSlider, placePanel, spacePlace } from './sky.js'

const T = PART1.day
const RAD = Math.PI / 180
/** The share of the picture's height that the Earth takes. */
const FILL = 2 / 3
export const dir = (lat, lon, r = 1) => new Vector3(...toXYZ(lat, lon, r))

/** The same stars every time. */
export function stars(radius = 900, count = 1400) {
  let seed = 7
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const at = []
  for (let i = 0; i < count; i++) {
    const [y, a] = [next() * 2 - 1, next() * 2 * Math.PI]
    const r = Math.sqrt(1 - y * y)
    at.push(r * Math.cos(a) * radius, y * radius, r * Math.sin(a) * radius)
  }
  const geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(at, 3))
  return new Points(geometry, new PointsMaterial({ color: '#cfe0ff', size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.75 }))
}

function painted(size, paint) {
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size })
  paint(canvas.getContext('2d'), size)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

/** A soft round light that always faces the camera. */
export function glow(color, size, opacity = 1) {
  const map = painted(128, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
    g.addColorStop(0, `${color}ff`)
    g.addColorStop(0.25, `${color}aa`)
    g.addColorStop(1, `${color}00`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, s, s)
  })
  const sprite = new Sprite(new SpriteMaterial({ map, transparent: true, opacity, depthWrite: false, blending: AdditiveBlending }))
  sprite.scale.set(size, size, 1)
  return sprite
}

export function sunBall(radius, halo = 7) {
  const ball = new Mesh(new SphereGeometry(radius, 48, 24), new MeshBasicMaterial({ color: '#ffd75e', transparent: true }))
  ball.userData.radius = radius
  ball.add(glow('#ffb633', radius * halo, 0.9))
  return ball
}

const VERTEX = `
  varying vec2 vUv; varying vec3 vNormal; varying vec3 vView;
  void main() {
    vUv = uv;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vec4 world = modelMatrix * vec4(position, 1.0);
    vView = normalize(cameraPosition - world.xyz);
    gl_Position = projectionMatrix * viewMatrix * world;
  }`

/** The Earth with its day side toward `sunDir` (world), city lights on the night side and a soft twilight between. */
export function earthBall(stage, radius = 1, { lights = true, floor = 0.06 } = {}) {
  const uniforms = {
    day: { value: stage.texture('terrain.jpg') }, night: { value: stage.texture('night.jpg') },
    sunDir: { value: new Vector3(1, 0, 0) }, lights: { value: lights ? 1 : 0 }, floor: { value: floor },
  }
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: `
      uniform sampler2D day; uniform sampler2D night; uniform vec3 sunDir; uniform float lights; uniform float floor;
      varying vec2 vUv; varying vec3 vNormal; varying vec3 vView;
      void main() {
        vec3 n = normalize(vNormal);
        float s = dot(n, sunDir);
        vec3 land = texture2D(day, vUv).rgb;
        // Twilight reaches a little past the edge, as the real one does.
        float lit = smoothstep(-0.12, 0.10, s);
        vec3 dark = land * vec3(floor * 0.7, floor * 0.85, floor * 1.5) + texture2D(night, vUv).rgb * lights * (1.0 - lit);
        vec3 color = mix(dark, land * (0.45 + 0.65 * max(s, 0.0)), lit);
        color += vec3(0.012, 0.004, 0.0) * exp(-pow((s - 0.01) / 0.06, 2.0));
        float rim = pow(1.0 - max(dot(n, vView), 0.0), 3.0);
        color += vec3(0.10, 0.30, 0.75) * rim * (0.15 + 0.85 * lit);
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }`,
  })
  const ball = new Mesh(new SphereGeometry(radius, 128, 64), material)
  ball.userData.radius = radius
  const air = new Mesh(new SphereGeometry(radius * 1.06, 64, 32), new ShaderMaterial({
    uniforms: { sunDir: uniforms.sunDir },
    side: BackSide, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: VERTEX,
    fragmentShader: `
      uniform vec3 sunDir; varying vec2 vUv; varying vec3 vNormal; varying vec3 vView;
      void main() {
        float edge = pow(clamp(dot(-normalize(vNormal), vView) * 3.2, 0.0, 1.0), 2.0);
        float lit = smoothstep(-0.3, 0.4, dot(normalize(vNormal), sunDir));
        gl_FragColor = vec4(vec3(0.20, 0.48, 1.0), edge * (0.1 + 0.6 * lit));
      }`,
  }))
  ball.add(air)
  return { ball, sunDir: uniforms.sunDir.value }
}

/** Grey with a few darker seas and craters, lit from `sunDir` so that the phase shows. */
export function moonBall(radius, sunDir) {
  const map = painted(256, (ctx, s) => {
    ctx.fillStyle = '#b9b9bd'
    ctx.fillRect(0, 0, s, s)
    let seed = 3
    const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = i < 9 ? '#7f8087aa' : '#8d8e9466'
      ctx.beginPath()
      ctx.arc(next() * s, next() * s, (i < 9 ? 12 + next() * 22 : 1 + next() * 6), 0, 7)
      ctx.fill()
    }
  })
  const material = new ShaderMaterial({
    uniforms: { map: { value: map }, sunDir: { value: sunDir } },
    vertexShader: VERTEX,
    fragmentShader: `
      uniform sampler2D map; uniform vec3 sunDir; varying vec2 vUv; varying vec3 vNormal; varying vec3 vView;
      void main() {
        float s = dot(normalize(vNormal), sunDir);
        gl_FragColor = vec4(texture2D(map, vUv).rgb * (0.07 + 0.95 * smoothstep(-0.05, 0.25, s)), 1.0);
        #include <colorspace_fragment>
      }`,
  })
  material.map = map
  const ball = new Mesh(new SphereGeometry(radius, 48, 24), material)
  ball.userData.radius = radius
  return ball
}

export default {
  speeds: ['minutes', 'hour', 'day'],
  speed: 'hour',
  mount(el, stage, clock, app, above) {
    const place = spacePlace(app)
    const earth = earthBall(stage)
    earth.ball.userData.pick = true
    stage.add(stars(), earth.ball)
    earth.sunDir.set(...SUNWARD)
    const czech = app.data.countries.find((c) => c.name === 'Česko')
    const outline = new Group()
    for (const poly of czech?.polys ?? []) outline.add(...line(poly[0].map(([x, y]) => [y, x]), '#ff3d8b', 2, { casing: false }))
    const equator = new Group()
    equator.add(...line(Array.from({ length: 241 }, (_, i) => [0, i * 1.5 - 180]), '#ffffff', 1, { casing: false, opacity: 0.35 }))
    const axis = new Mesh(new CylinderGeometry(0.009, 0.009, 2.5, 10), new MeshBasicMaterial({ color: '#ffffff' }))
    const north = new Group()
    north.position.set(0, -1.25, 0)
    earth.ball.add(outline, equator, axis, north)
    stage.label('osa', north, { className: 'soft', priority: 2 })

    const mark = new Mesh(new SphereGeometry(0.014, 16, 8), new MeshBasicMaterial({ color: '#ffffff' }))
    earth.ball.add(mark)
    const name = stage.label('', mark, { className: 'chip', priority: 3 })
    const sunny = sunBall(0.14, 6)
    const moony = moonBall(0.085, earth.sunDir)
    stage.add(sunny, moony)
    stage.label('Slunce', sunny, { className: 'warm', priority: 2 })
    const moonName = stage.label('Měsíc', moony, { className: 'soft', priority: 1 })

    const world = (lat, lon, r = 1) => dir(lat, lon, r).applyQuaternion(earth.ball.quaternion)
    sunny.position.set(...SUNWARD).multiplyScalar(2.2)
    const back = h('p', { role: 'status' })
    const turn = h('button', { type: 'button' }, 'Otočit k místu')
    const behind = h('div', { className: 'sp-back', hidden: true }, back, turn)
    stage.overlay(behind)
    const facing = () => {
      const p = place.get()
      const to = world(p.lat, p.lon)
      return { azimuth: Math.atan2(to.x, to.z) / RAD, elevation: Math.max(-50, Math.min(50, Math.asin(to.y) / RAD)) }
    }
    turn.onclick = () => stage.turnTo(facing())
    const update = () => {
      earth.ball.quaternion.copy(earthTurn(sun(clock.date)))
      const m = moon(clock.date)
      moony.position.copy(world(m.lat, m.lon, 1.7))
      moonName.text(`Měsíc: ${m.name}`)
      const p = place.get()
      mark.position.copy(dir(p.lat, p.lon, 1.003))
      name.text(p.name)
      stage.invalidate()
    }
    // A body between the camera and the Earth would hide what the pupil looks at, so it turns to a ghost.
    stage.onFrame(() => {
      const eye = stage.camera.position.clone().normalize()
      for (const [body, over] of [[sunny, 0.8], [moony, 0.85]]) body.visible = !(body.position.clone().normalize().dot(eye) > over)
      const p = place.get()
      // On a unit sphere a point is in sight while its dot with the camera's position passes 1.
      behind.hidden = world(p.lat, p.lon).dot(stage.camera.position) > 1
      mark.visible = behind.hidden
      const text = `${p.name} je teď na odvrácené straně Země.`
      if (back.textContent !== text) back.textContent = text
    })
    stage.edge('Slunce', sunny, 'warm')
    stage.edge('Měsíc', moony, 'soft')

    const slider = hourSlider(app, clock, place, T.hour)
    const panel = placePanel(app, clock, place)
    above.append(slider.el)
    el.append(
      h('p', {}, T.intro),
      panel.el,
      h('p', { className: 'hint' }, T.hint),
      h('p', { className: 'sp-note' }, T.scale),
    )
    stage.onPick((object, point) => {
      if (object !== earth.ball || !point) return
      const { lat, lon } = fromXYZ(point.applyQuaternion(earth.ball.quaternion.clone().invert()).toArray())
      place.set({ lat, lon })
    })
    const offs = [clock.on(update), place.on(update)]
    update()
    // The camera starts beside the place, leaning to the night side so that the twilight line and city lights are in view.
    const to = facing()
    const side = Math.abs(to.azimuth) <= 90 ? 0 : 180
    const off = ((to.azimuth - side + 540) % 360) - 180
    stage.setHome({ distance: 1 / Math.sin(Math.atan(FILL * Math.tan(19 * RAD))), fill: FILL, azimuth: side + (side ? Math.max(-10, Math.min(40, off)) : Math.max(-40, Math.min(10, off))), elevation: to.elevation * 0.5, min: 2.2, max: 16 })
    this.off = () => { for (const off of offs) off(); slider.off(); panel.off() }
  },
  exit() { this.off?.() },
}
