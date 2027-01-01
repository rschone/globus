import { DETAIL, enabled, offered, readChoice } from './filter.js'

const KEY = 'globus-names'

/**
 * The panel next to the "Názvy" checkbox: which categories of names show, and how many of them.
 * `stored(key, value)` remembers the choice. Returns `show(map, list)`, which puts a map's names on the globe.
 */
export function mountNames(panel, master, labels, stored) {
  let { detail, user } = readChoice(stored(KEY))
  let map
  let categories = []
  panel.innerHTML = `
    <fieldset><legend>Které názvy</legend><div class="kinds"></div></fieldset>
    <p class="capital-key" hidden><b aria-hidden="true">■</b> hlavní město, <span aria-hidden="true">●</span> jiné město</p>
    <fieldset><legend>Kolik názvů</legend><div class="segments amount">${Object.entries(DETAIL)
    .map(([id, d]) => `<label><input type="radio" name="amount" value="${id}"><span>${d.name}</span></label>`).join('')}</div></fieldset>
    <button type="button" class="reset">Výchozí nastavení</button>`
  const kinds = panel.querySelector('.kinds')
  const key = panel.querySelector('.capital-key')

  const apply = () => {
    const on = enabled(map.names, user)
    for (const box of kinds.querySelectorAll('input')) box.checked = on.has(box.value)
    for (const radio of panel.querySelectorAll('[name=amount]')) radio.checked = radio.value === detail
    key.hidden = !(on.has('cities') && categories.includes('cities'))
    labels.choose(on, detail)
  }
  const save = () => stored(KEY, JSON.stringify({ detail, user }))
  panel.onchange = (e) => {
    if (e.target.name === 'amount') detail = e.target.value
    else user[e.target.value] = e.target.checked
    save()
    // Choosing what to show says that names are wanted.
    if (!master.checked) master.click()
    apply()
  }
  panel.querySelector('.reset').onclick = () => {
    detail = 'mid'
    user = {}
    save()
    apply()
  }

  return (next, list) => {
    map = next
    const found = offered(list)
    // Rebuilt only when the choice differs, so the focus stays while a map redraws itself.
    if (found.map((c) => c.id).join() !== categories.join()) {
      categories = found.map((c) => c.id)
      kinds.innerHTML = found.map((c) => `<label class="check"><input type="checkbox" value="${c.id}"> ${c.name}</label>`).join('')
    }
    apply()
    labels.setMap(list)
  }
}
