import { fold } from '../geo.js'
import land from './land.js'
import water from './water.js'
import people from './people.js'

export default [...land, ...water, ...people]

const STOP = new Set('a i v ve na ze z u o je jsou co kde jaky jaka jake ktery ktera ktere svet sveta svete zem zeme zemi zemich nasi nase prvni prvnich top vsech vsechny ukaz najdi'.split(' '))
const NUMBERS = { jeden: 1, jedna: 1, jedno: 1, dva: 2, dve: 2, tri: 3, trech: 3, ctyri: 4, ctyr: 4, pet: 5, peti: 5, sest: 6, sesti: 6, sedm: 7, sedmi: 7, osm: 8, osmi: 8, devet: 9, deviti: 9, deset: 10, deseti: 10 }
const SAME = { svetadil: 'kontinent', vrch: 'hor', kopc: 'hor', cr: 'cesk', afric: 'afrik', americ: 'amerik' }
// Plural forms that do not end in -y, -ich or -ych.
const PLURAL = new Set('hor rek jezer jezera mest mesta pousti ostrovu statu sopek vodopadu mori'.split(' '))

function stem(word) {
  let s = word.replace(/^(.{3,}?)(ami|emi|imi|ymi|ich|ych|ech|ach|ove|um|am|em|im|ym|om|ou|a|e|i|o|u|y)$/, '$1')
  s = s.replace(/^(..+[^aeiouy])e([kc])$/, '$1$2')
  return SAME[s] ?? s
}

const words = (text) => fold(text).match(/[a-z]+|\d+/g) ?? []
const content = (text) => words(text).filter((w) => !STOP.has(w) && !(w in NUMBERS) && !/^\d/.test(w))
const isSuper = (w) => w.length > 4 && w.startsWith('nej')

/**
 * Lists answering the query, best first. `count` is how many items the query asks for:
 * a number, 1 for a singular question, or null for the default.
 */
export function matchLists(query, lists) {
  const raw = content(query)
  const asked = [...new Set(raw.map(stem))]
  if (!asked.length) return { lists: [], count: null }
  const nouns = asked.filter((w) => !isSuper(w))
  const supers = asked.filter(isSuper)

  const scored = []
  lists.forEach((list, order) => {
    const title = new Set(content(list.title).map(stem))
    const all = new Set([...title, ...(list.keywords ?? []).flatMap(content).map(stem)])
    const hit = (w) => all.has(w)
    // A shared "největší" alone says nothing about what the pupil is looking for.
    if ((nouns.length && !nouns.some(hit)) || (supers.length && !supers.some(hit))) return
    const inTitle = asked.filter((w) => title.has(w)).length
    scored.push({ list, order, score: asked.filter(hit).length, inTitle, extra: title.size - inTitle })
  })
  scored.sort((a, b) => b.score - a.score || b.inTitle - a.inTitle || a.extra - b.extra || a.order - b.order)

  const number = words(query).map((w) => NUMBERS[w] ?? Number(w)).find((n) => n >= 1 && n <= 50)
  const head = raw.find((w) => !isSuper(w))
  const plural = raw.some((w) => /(ich|ych)$/.test(w)) || (head ? head.endsWith('y') || PLURAL.has(head) : false)
  return { lists: scored.map((s) => s.list), count: number ?? (plural ? null : 1) }
}
