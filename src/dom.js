/** Builds an element; strings become text, never markup. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(props))
    if (k in el && !k.startsWith('aria')) el[k] = v
    else el.setAttribute(k, v)
  el.append(...children.filter(Boolean))
  return el
}
