/** The text of a button that shows the first `n` items. "Všechny" only where the list really holds everything. */
export function sizeLabel(n, list) {
  if (n === 1) return 'Jen první'
  if (n === list.items.length && list.complete) return `${n < 5 ? 'Všechny' : 'Všech'} ${n}`
  return n === 5 ? 'Prvních pět' : `${n < 5 ? 'První' : 'Prvních'} ${n}`
}

/**
 * Switches to `wanted` while a list needs it and gives the pupil's map back afterwards. `current()` is the id of
 * the chosen map, `set(id)` chooses one. A map the pupil picks meanwhile stays, until another list is opened.
 */
export function borrowedMap(wanted, current, set) {
  let before = null
  let refused = false
  return {
    fresh() { refused = false },
    need(on) {
      if (on && !refused && before === null && current() !== wanted) {
        before = current()
        set(wanted)
      } else if (!on && before !== null) {
        const back = before
        before = null
        set(back)
      }
    },
    chosen() {
      before = null
      refused = true
    },
  }
}
