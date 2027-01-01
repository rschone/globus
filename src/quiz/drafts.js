// No DOM: the card of a place adds to the same sets the tab "Úlohy" shows.
import { LIMITS, newId, validateSet } from './model.js'

const STORE = 'globus-sets'

export const titleOf = (set) => set.title?.trim() || 'Sada bez názvu'

const isDraft = (d) => typeof d?.id === 'string' && Array.isArray(d.set?.questions) && d.set.questions.every((q) => q && typeof q === 'object')

/** The teacher's drafts, kept in this browser. `memory` holds them for this visit when storage is blocked. */
export const store = {
  memory: [],
  broken: false,
  read() {
    if (this.broken) return this.memory
    let text
    try { text = localStorage.getItem(STORE) } catch { this.broken = true; return this.memory }
    try {
      const list = JSON.parse(text ?? '[]')
      if (Array.isArray(list)) return list.filter(isDraft)
    } catch { /* below */ }
    // Something unreadable is put aside, never written over.
    try { localStorage.setItem(`${STORE}-damaged`, text) } catch { this.broken = true }
    return []
  },
  /** Reads again before writing, so that a set made in another window is not lost. */
  change(edit) {
    const list = edit(this.read())
    this.memory = list
    try {
      localStorage.setItem(STORE, JSON.stringify(list))
      this.broken = false
    } catch { this.broken = true }
  },
  get(id) { return this.read().find((d) => d.id === id) },
  save(draft) {
    draft.updated = Date.now()
    this.change((list) => (list.some((d) => d.id === draft.id) ? list.map((d) => (d.id === draft.id ? draft : d)) : [draft, ...list]))
  },
  remove(id) { this.change((list) => list.filter((d) => d.id !== id)) },
}

/**
 * Adds a question to an own set, or to a new one when `draftId` is null (`title` names it).
 * With blocked storage it still succeeds and `store.broken` says that the set lasts only for this visit.
 */
export function addQuestion(draftId, question, title) {
  const checked = validateSet({ v: 1, title: 'x', questions: [{ ...question, id: newId() }] }).set?.questions[0]
  if (!checked) return { error: 'bad' }
  // The builder tells "Najdi souřadnice" from "Najdi na glóbu" by this field, which the model drops.
  if (checked.type === 'globe' && !checked.target.name) checked.ui = 'coords'
  const old = draftId === null ? null : store.get(draftId)
  if (draftId !== null && !old) return { error: 'gone' }
  if (old && old.set.questions.length >= LIMITS.questions) return { error: 'full' }
  const name = String(title ?? '').trim().slice(0, LIMITS.title) || 'Nová sada'
  const draft = old
    ? { ...old, set: { ...old.set, questions: [...old.set.questions, checked] } }
    : { id: newId(), added: true, set: { v: 1, title: name, questions: [checked] } }
  store.save(draft)
  return { draft, question: checked }
}

/** Takes an added question back. A set that `addQuestion` made and that is empty again goes with it. */
export function dropQuestion(draftId, questionId) {
  const old = store.get(draftId)
  if (!old) return
  const questions = old.set.questions.filter((q) => q.id !== questionId)
  if (questions.length === old.set.questions.length) return
  if (!questions.length && old.added) store.remove(draftId)
  else store.save({ ...old, set: { ...old.set, questions } })
}
