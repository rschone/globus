// The options of a question while it is edited or previewed. `correct` is one index, or a sorted list of them for
// `several`. No DOM: Node tests import this.

const moved = (correct, to) => (Array.isArray(correct) ? correct.map(to).sort((a, b) => a - b) : to(correct))

/** Stores the options in `order` (old indexes in their new places) and keeps the same ones right. */
export function reorderOptions(q, order) {
  q.correct = moved(q.correct, (i) => order.indexOf(i))
  q.options = order.map((i) => q.options[i])
}

/** Removes option `at`. A single right answer that goes passes to the first option; a ticked one is just gone. */
export function dropOption(q, at) {
  q.options.splice(at, 1)
  const after = (i) => (i > at ? i - 1 : i)
  if (Array.isArray(q.correct)) q.correct = q.correct.filter((i) => i !== at).map(after)
  else q.correct = q.correct === at ? 0 : after(q.correct)
}

/** The texts of the right options. */
export const rightTexts = (q) => [q.correct].flat().map((i) => q.options[i]?.text).filter((t) => t !== undefined)
