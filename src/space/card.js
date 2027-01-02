// The card of a body, as a list of elements to put into it.
import { h } from '../dom.js'
import { cardRows } from './system-logic.js'

/** What is missing is left out of the list: the DOM would write a bare `false` as a word. */
export function card(body, drawn) {
  return [
    h('h3', {}, body.name),
    h('p', { className: 'hint' }, body.kind[0].toUpperCase() + body.kind.slice(1)),
    h('dl', {}, ...cardRows(body).flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
    h('ul', {}, ...body.facts.map((f) => h('li', {}, f))),
    h('p', {}, h('b', {}, 'Častý omyl: '), body.mistake),
    !drawn && h('p', { className: 'sp-note' }, body.id === 'moon' ? 'Měsíc tu zvlášť nakreslený není, obíhá těsně kolem Země.' : 'Pluto na modelu nakreslené není.'),
  ].filter(Boolean)
}
