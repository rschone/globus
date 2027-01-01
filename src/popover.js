/**
 * `panel` opens at `button` and stays inside the window. `focus()` returns the element that gets the focus.
 * Returns `close()`.
 */
export function popover(button, panel, focus) {
  const place = () => {
    const at = button.getBoundingClientRect()
    panel.style.left = `${Math.max(10, Math.min(at.left, innerWidth - panel.offsetWidth - 10))}px`
    panel.style.top = `${Math.max(10, Math.min(at.bottom + 6, innerHeight - panel.offsetHeight - 10))}px`
    focus().focus({ preventScroll: true })
  }
  let close = () => panel.hidePopover()
  if ('popover' in HTMLElement.prototype) {
    button.popoverTargetElement = panel
    panel.addEventListener('toggle', (e) => e.newState === 'open' && place())
  } else {
    // School computers may have a browser from before popovers (Chrome 114, Safari 17, Firefox 125).
    panel.removeAttribute('popover')
    button.removeAttribute('popovertarget')
    panel.hidden = true
    close = () => {
      if (panel.contains(document.activeElement)) button.focus()
      panel.hidden = true
    }
    button.addEventListener('click', () => { if (panel.hidden) { panel.hidden = false; place() } else close() })
    document.addEventListener('pointerdown', (e) => { if (!panel.contains(e.target) && !button.contains(e.target)) close() })
    document.addEventListener('keydown', (e) => e.key === 'Escape' && close())
  }
  window.addEventListener('resize', () => { if (panel.offsetWidth) close() })
  return close
}
