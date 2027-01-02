// Names over a stage that keep off the bodies, and other HTML pinned to places of the scene.
import { Vector3 } from 'three'
import { h } from '../dom.js'
import { layoutNames } from './system-logic.js'

const TAN = Math.tan((38 * Math.PI) / 360)
/** The view buttons lie over the top right corner. */
const BUTTONS = { w: 240, h: 58 }

/**
 * `add(text, mesh, {priority, reach, className})` names a body; `reach` widens what the name keeps off, as for rings.
 * `pin(el, point)` keeps an element centred under a point. `remove()` takes the layer away.
 */
export function nameLayer(box, stage) {
  const layer = h('div', { className: 'sp-labels' })
  box.append(layer)
  const names = []
  const pins = []
  const project = (point) => {
    const v = point.clone().project(stage.camera)
    return { x: ((v.x + 1) / 2) * box.clientWidth, y: ((1 - v.y) / 2) * box.clientHeight, behind: v.z > 1 || v.z < -1 }
  }
  const move = (el, at) => {
    el.style.visibility = at ? '' : 'hidden'
    if (at) el.style.transform = `translate(${at.x.toFixed(1)}px,${at.y.toFixed(1)}px)`
  }
  stage.onFrame(() => {
    const view = { w: box.clientWidth, h: box.clientHeight }
    const items = names.map(({ el, mesh, priority, reach }) => {
      const at = mesh.getWorldPosition(new Vector3())
      const p = project(at)
      const r = (mesh.userData.radius * reach / (at.distanceTo(stage.camera.position) * TAN)) * (view.h / 2)
      return { x: p.behind ? -1 : p.x, y: p.y, r, w: el.offsetWidth || 60, h: el.offsetHeight || 20, priority }
    })
    const spots = layoutNames(items, view, [{ x: view.w - BUTTONS.w, y: 0, ...BUTTONS }])
    names.forEach(({ el }, i) => move(el, spots[i]))
    for (const { el, point } of pins) {
      const p = project(point())
      move(el, p.behind ? null : { x: p.x - el.offsetWidth / 2, y: p.y })
    }
  })
  return {
    add(text, mesh, { priority = 0, reach = 1, className = '' } = {}) {
      const el = h('span', { className: `sp-label ${className}` }, text)
      layer.append(el)
      names.push({ el, mesh, priority, reach })
      stage.invalidate()
      return el
    },
    pin(el, point) {
      el.classList.add('sys-pin')
      layer.append(el)
      pins.push({ el, point })
      stage.invalidate()
      return el
    },
    remove() { layer.remove() },
  }
}
