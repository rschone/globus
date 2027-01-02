// The "Vesmír" tab. Everything behind it is fetched only when it is first opened.
import { h } from '../dom.js'

/** Part 2 goes out later than part 1: false hides its two scenes. */
export const PART2 = false

const SCENES = [
  { id: 'day', name: 'Den a noc', load: () => import('./day.js') },
  { id: 'seasons', name: 'Roční období', load: () => import('./seasons.js') },
  { id: 'sky', name: 'Slunce na obloze', load: () => import('./sky.js') },
  ...(PART2 ? [
    { id: 'system', name: 'Sluneční soustava', load: () => import('./system.js') },
    { id: 'story', name: 'Vznik a budoucnost', load: () => import('./story.js') },
    { id: 'why', name: 'Otázky z vesmíru', load: () => import('./questions.js') },
  ] : []),
]

export default {
  id: 'space',
  name: 'Vesmír',
  mount(el, app) {
    this.app = app
    this.chosen = 'day'
    this.body = h('div', { className: 'sp-scene' })
    this.head = h('div', { className: 'sp-head' })
    this.bar = h('div', {})
    this.buttons = SCENES.map((s) => {
      const b = h('button', { type: 'button', textContent: s.name })
      b.onclick = () => this.show(s.id)
      return b
    })
    el.append(h('div', { className: 'chips sp-switch', role: 'group', 'aria-label': 'Co ukázat' }, ...this.buttons), this.head, this.bar, this.body)
  },
  enter() {
    document.body.classList.add('in-space')
    document.querySelector('#home').textContent = 'Celý pohled'
    this.open = true
    this.show(this.chosen)
  },
  exit() {
    this.open = false
    this.close()
    document.body.classList.remove('in-space')
    document.querySelector('#home').textContent = 'Celá Země'
  },
  click() {},

  close() {
    this.token = null
    this.leave?.()
    this.leave = null
    this.head.replaceChildren()
    this.body.replaceChildren()
  },
  async show(id) {
    this.close()
    this.chosen = id
    SCENES.forEach((s, i) => this.buttons[i].setAttribute('aria-pressed', s.id === id))
    const token = (this.token = Symbol())
    try {
      const [{ createStage }, { createClock, timeBar }, { default: scene }] = await Promise.all([
        import('./stage.js'), import('./clock.js'), SCENES.find((s) => s.id === id).load(),
      ])
      if (token !== this.token || !this.open) return
      this.clock ??= createClock()
      const { globe } = this.app
      const stage = createStage(globe)
      const offBar = scene.speeds === false ? null : timeBar(this.bar, this.clock, { speeds: scene.speeds, speed: scene.speed })
      this.leave = () => {
        this.clock.pause()
        scene.exit?.()
        offBar?.()
        stage.dispose()
      }
      scene.mount(this.body, stage, this.clock, this.app, this.head)
      scene.enter?.()
    } catch (e) {
      console.error(e)
      if (token === this.token) this.body.replaceChildren(h('p', { className: 'error', role: 'alert' }, 'Tuhle část se nepodařilo otevřít. Zkontroluj připojení a zkus to znovu.'))
    }
  },
}
