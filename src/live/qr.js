// The way into a game as a QR code. Drawn here: the address and the PIN go to no outside service.
import { correction, generate } from 'lean-qr'
import { h } from '../dom.js'

/** Whether another device can open this page by the same address. */
export const reachable = (hostname = location.hostname) => !['localhost', '127.0.0.1', '[::1]'].includes(hostname) && !hostname.endsWith('.localhost')

/** The app's own address leading straight to the nickname: no query, no other hash. */
export const joinUrl = (pin, { origin, pathname } = location) => `${origin}${pathname.replace(/index\.html$/, '')}#hra=${pin}`

/** Dark modules as one SVG path, in a view that keeps the quiet zone of 4 modules round them. */
export function qrShape(text) {
  const code = generate(text, { minCorrectionLevel: correction.M, maxCorrectionLevel: correction.M })
  let d = ''
  for (let y = 0; y < code.size; y++)
    for (let x = 0; x < code.size; x++) {
      if (!code.get(x, y)) continue
      let end = x + 1
      while (end < code.size && code.get(end, y)) end++
      d += `M${x} ${y}h${end - x}v1h${x - end}z`
      x = end
    }
  const side = code.size + 8
  return { d, side, viewBox: `-4 -4 ${side} ${side}` }
}

const svg = (tag, attributes, ...children) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value)
  el.append(...children)
  return el
}

export function qrCode(pin) {
  const { d, side, viewBox } = qrShape(joinUrl(pin))
  // Black on white whatever the page looks like: cameras read that best.
  return svg('svg', { class: 'live-qr', viewBox, role: 'img', 'aria-label': `QR kód s adresou hry, PIN ${pin}`, 'shape-rendering': 'crispEdges' },
    svg('rect', { x: -4, y: -4, width: side, height: side, fill: '#fff' }),
    svg('path', { d, fill: '#000' }))
}

/** The code over the running game, for who comes late. */
export function showJoin(pin) {
  const close = h('button', { type: 'button', textContent: 'Zavřít' })
  const dialog = h('dialog', { className: 'live-again', 'aria-label': 'Připojení do hry' },
    qrCode(pin),
    h('p', { className: 'live-again-pin' }, `PIN ${pin.slice(0, 3)} ${pin.slice(3)}`),
    close)
  close.onclick = () => dialog.close()
  dialog.onclose = () => dialog.remove()
  document.body.append(dialog)
  dialog.showModal()
}

/** The PIN in the head of the running game; where a phone can get in, it brings the code back. */
export const pinTag = (pin, text) => (reachable()
  ? h('button', { type: 'button', className: 'live-pin-again', textContent: `PIN ${text}`, 'aria-label': `PIN ${text}, ukázat QR kód`, 'data-key': 'pin', onclick: () => showJoin(pin) })
  : `PIN ${text}`)
