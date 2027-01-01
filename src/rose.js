/** The globe never tilts sideways, so north is up in the middle of the view and the rose needs no turning. */
export function mountRose(el, toggle) {
  const point = (turn, long, wide, light, dark) => `<g transform="rotate(${turn})"><path fill="${light}" d="M0 ${-long}L${-wide} ${-wide}L0 0z"/><path fill="${dark}" d="M0 ${-long}L${wide} ${-wide}L0 0z"/></g>`
  const text = (name, x, y, kind = '') => `<text x="${x}" y="${y}" class="${kind}">${name}</text>`
  el.innerHTML = `<svg viewBox="-60 -60 120 120" role="img" aria-label="Směrová růžice: sever je nahoře, východ vpravo, jih dole, západ vlevo">
    <circle r="59"/>
    ${[45, 135, 225, 315].map((t) => point(t, 27, 5, '#8fa1b3', '#5c7086')).join('')}
    ${[90, 180, 270].map((t) => point(t, 36, 7, '#41597a', '#14263d')).join('')}${point(0, 36, 7, '#ee4a5f', '#d5172b')}
    ${text('S', 0, -47, 'north')}${text('V', 47, 0)}${text('J', 0, 47)}${text('Z', -47, 0)}
    ${text('SV', 31, -31, 'minor')}${text('JV', 31, 31, 'minor')}${text('JZ', -31, 31, 'minor')}${text('SZ', -31, -31, 'minor')}</svg>`
  toggle.onchange = () => { el.hidden = !toggle.checked }
}
