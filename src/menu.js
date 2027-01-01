import { groups, maps } from './maps.js'

const look = (m) => `<i style="background:${m.swatch}"></i>`

/** One button with the current map; it opens all maps sorted by theme. Returns `mark(map)`, which selects a map without showing it. */
export function mountMenu(button, menu, show) {
  menu.innerHTML = `<div>${Object.entries(groups).map(([id, title]) => `<section><h2>${title}</h2>${maps.filter((m) => m.group === id)
    .map((m) => `<label><input type="radio" name="map" value="${m.id}" ${m === maps[0] ? 'checked' : ''}>${look(m)}<span>${m.name}</span></label>`).join('')}</section>`).join('')}</div>`
  const name = (m) => {
    button.innerHTML = `${look(m)}<span><small>Mapa</small><b>${m.name}</b></span>`
    button.setAttribute('aria-label', `Mapa: ${m.name}. Vybrat jinou`)
  }
  name(maps[0])
  menu.onchange = (e) => {
    const map = maps.find((m) => m.id === e.target.value)
    name(map)
    show(map)
  }
  const place = () => {
    const at = button.getBoundingClientRect()
    menu.style.left = `${Math.max(10, Math.min(at.left, innerWidth - menu.offsetWidth - 10))}px`
    menu.style.top = `${Math.max(10, Math.min(at.bottom + 6, innerHeight - menu.offsetHeight - 10))}px`
    menu.querySelector(':checked').focus({ preventScroll: true })
  }
  let close = () => menu.hidePopover()
  if ('popover' in HTMLElement.prototype) menu.ontoggle = (e) => e.newState === 'open' && place()
  else {
    // School computers may have a browser from before popovers (Chrome 114, Safari 17, Firefox 125).
    menu.removeAttribute('popover')
    button.removeAttribute('popovertarget')
    menu.hidden = true
    close = () => {
      if (menu.contains(document.activeElement)) button.focus()
      menu.hidden = true
    }
    button.onclick = () => { if (menu.hidden) { menu.hidden = false; place() } else close() }
    document.addEventListener('pointerdown', (e) => { if (!menu.contains(e.target) && !button.contains(e.target)) close() })
    document.addEventListener('keydown', (e) => e.key === 'Escape' && close())
  }
  // Arrow keys try maps one after another with the menu open; a click or Enter is a final choice.
  menu.onclick = (e) => { if (e.detail && e.target.closest('label')) setTimeout(close) }
  menu.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); close() } }
  window.addEventListener('resize', () => { if (menu.offsetWidth) close() })
  return (m) => {
    menu.querySelector(`[value=${m.id}]`).checked = true
    name(m)
  }
}
