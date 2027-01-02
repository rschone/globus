// What the client and the game server agree on. No DOM: both import this.
import { isId } from '../quiz/model.js'

export const PIN_LENGTH = 6
export const isPin = (v) => typeof v === 'string' && /^[1-9]\d{5}$/.test(v)

export const NAME_MAX = 20
export const MAX_PLAYERS = 100
/** Characters of one WebSocket message from a client. */
export const MAX_MESSAGE = 4096
/** Bytes of the JSON of one question's shape, and of the whole body that creates a game. */
export const MAX_SHAPE = 300_000
export const MAX_BODY = 8_000_000
export const CODE_LENGTH = 6
export const CODE_MINUTES = 10
export const CODE_TRIES = 5
export const TOKEN_HOURS = 12
export const GAME_HOURS = 24
export const HELLO_MS = 10_000
export const MAX_TEACHERS = 200
export const TEACHER_NAME_MIN = 2
export const TEACHER_NAME_MAX = 60
export const MAX_REQUESTS = 100
export const REQUEST_DAYS = 30
export const MAILS_A_DAY = 50

/** Error code -> what to tell the person. The server sends the code only. */
export const ERRORS = {
  'bad-email': 'Tohle nevypadá jako e-mailová adresa.',
  'mail-off': 'Posílání e-mailů zatím není zapnuté.',
  'too-many': 'Moc pokusů za sebou. Chvíli počkej a zkus to znovu.',
  'bad-code': 'Kód nesouhlasí, nebo už neplatí.',
  login: 'Je potřeba se znovu přihlásit.',
  'bad-set': 'Tuhle sadu úloh nejde použít.',
  'too-big': 'Sada je na živou hru příliš velká.',
  'bad-pin': 'Hra s tímhle PINem neběží. Zkontroluj čísla.',
  full: 'Hra je už plná.',
  'bad-name': `Napiš jméno nebo přezdívku, nejvýš ${NAME_MAX} znaků.`,
  'bad-key': 'Do této hry se už nejde vrátit.',
  ended: 'Hra už skončila.',
  'not-admin': 'Tohle může dělat jen správce.',
  exists: 'Tenhle e-mail už v seznamu je.',
  'teachers-full': `Seznam je plný, vejde se ${MAX_TEACHERS} učitelů. Nejdřív někoho odeber.`,
  'email-accents': 'Adresa nesmí obsahovat písmena s háčky a čárkami. Napište ji prosím bez nich.',
  'bad-teacher-name': `Vyplňte jméno, ${TEACHER_NAME_MIN} až ${TEACHER_NAME_MAX} znaků.`,
  'requests-full': 'Čekajících žádostí je teď příliš mnoho. Zkuste to prosím později.',
  'no-request': 'Tahle žádost už v seznamu není. Obnovte stránku.',
  'mail-failed': 'E-mail se nepodařilo odeslat.',
  'mail-limit': `Dnes už odešlo ${MAILS_A_DAY} e-mailů, víc jich za 24 hodin neposíláme.`,
  'no-teacher': 'Tenhle záznam už v seznamu není. Obnov stránku.',
  offline: 'Nejde se spojit. Zkontroluj internet.',
  server: 'Server teď neodpovídá správně. Zkus to za chvíli.',
}

// Control, format, private and unassigned characters, and those that draw nothing, such as Hangul fillers.
const INVISIBLE = /[\p{C}\p{Default_Ignorable_Code_Point}\u2800]/gu

function visible(text, min, max) {
  if (typeof text !== 'string' || text.length > 200) return null
  const name = text.normalize('NFC')
    .replace(/\s+/g, ' ')
    .replace(INVISIBLE, '')
    // Piled-up accents would draw far outside their line.
    .replace(/(\p{M}{2})\p{M}+/gu, '$1')
    .replace(/ +/g, ' ')
    .trim()
  const length = [...name].length
  return length >= min && length <= max && /[\p{L}\p{N}\p{P}\p{S}]/u.test(name) ? name : null
}

/** A name fit for a projector, or null: 1 to 20 characters that can be seen. */
export const cleanName = (text) => visible(text, 1, NAME_MAX)
/** The name a teacher asks for access with, or null: 2 to 60 characters. */
export const cleanTeacherName = (text) => visible(text, TEACHER_NAME_MIN, TEACHER_NAME_MAX)

const LOCAL_PART = /^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+$/
const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/

/**
 * `{email}`, trimmed and in small letters, or `{error}`: 'email-accents' or 'bad-email'. The form and the server
 * use this one. Signing in is not checked with it: an address added before it keeps working.
 */
export function checkEmail(text) {
  const bad = { error: 'bad-email' }
  if (typeof text !== 'string' || text.length > 1000) return bad
  const email = text.trim().normalize('NFC').toLowerCase()
  const parts = email.split('@')
  if (parts.length !== 2 || email.length > 254 || /[\s\p{C}]/u.test(email)) return bad
  if (/[^\x00-\x7f]/.test(email) && /\p{L}/u.test(email.replace(/[a-z]/g, ''))) return { error: 'email-accents' }
  const [local, domain] = parts
  const labels = domain.split('.')
  const good = local.length <= 64 && LOCAL_PART.test(local) && !/^\.|\.$|\.\./.test(local) &&
    labels.length > 1 && labels.every((l) => LABEL.test(l)) && /^[a-z]{2,}$/.test(labels.at(-1))
  return good ? { email } : bad
}

const SLIPS = {
  'gmail.com': ['gmial.com', 'gmai.com', 'gamil.com', 'gnail.com', 'gmail.co', 'gmail.con', 'gmail.cz'],
  'seznam.cz': ['seznam.cy', 'seznma.cz', 'sezam.cz', 'seznam.cu', 'senzam.cz'],
  'centrum.cz': ['centrum.cy', 'centum.cz'],
  'email.cz': ['email.cy', 'emial.cz'],
  'hotmail.com': ['hotmial.com', 'hotmai.com'],
}

/** The address one probably meant, for a common slip after the @, or null. Only a hint: a person may ignore it. */
export function suggestEmail(text) {
  const { email } = checkEmail(text)
  if (!email) return null
  const [local, domain] = email.split('@')
  const meant = Object.keys(SLIPS).find((right) => SLIPS[right].includes(domain))
  return meant ? `${local}@${meant}` : null
}

/** `name`, or with the first free number after it when somebody already has it. */
export function uniqueName(name, names) {
  const key = (s) => s.toLocaleLowerCase('cs')
  const taken = new Set(names.map(key))
  if (!taken.has(key(name))) return name
  for (let n = 2; ; n++) {
    const next = `${[...name].slice(0, NAME_MAX - String(n).length - 1).join('').trim()} ${n}`
    if (!taken.has(key(next))) return next
  }
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const isKey = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{8,100}$/.test(v)
// A child's key is made by the phone, so that joining again after a lost answer finds the same place.
const isJoinKey = (v) => isKey(v) && v.length >= 22
const isIndex = (v) => Number.isInteger(v) && v >= 0 && v < 10

function parseAnswer(a) {
  if (!isObject(a)) return null
  if (Number.isFinite(a.lat) && Number.isFinite(a.lon)) return { lat: a.lat, lon: a.lon }
  if (isIndex(a.option)) return { option: a.option }
  if (Number.isFinite(a.value)) return { value: a.value }
  if (Array.isArray(a.order) && a.order.length <= 10 && a.order.every(isIndex)) return { order: [...a.order] }
  if (Array.isArray(a.chosen) && a.chosen.length && a.chosen.length <= 10 && a.chosen.every(isIndex) && new Set(a.chosen).size === a.chosen.length)
    return { chosen: [...a.chosen] }
  return null
}

const EVENTS = {
  // The server puts the sender's own id in `player`.
  answer: (e) => {
    const answer = parseAnswer(e.answer)
    return isId(e.question) && answer ? { question: e.question, answer } : null
  },
  start: () => ({}),
  clue: () => ({}),
  reveal: () => ({}),
  next: () => ({}),
  end: () => ({}),
  adjust: (e) => (isId(e.player) && Number.isInteger(e.by) && Math.abs(e.by) <= 100_000 ? { player: e.player, by: e.by } : null),
  // Without an id the sender leaves.
  leave: (e) => (e.id === undefined ? {} : isId(e.id) ? { id: e.id } : null),
}

/**
 * A message from a client, rebuilt from known fields only, or null when it is not one.
 * The `name` of a join is already cleaned and is null when it is no usable name: answer `bad-name`.
 */
export function parseMessage(text) {
  if (typeof text !== 'string' || text.length > MAX_MESSAGE) return null
  let m
  try { m = JSON.parse(text) } catch { return null }
  if (!isObject(m)) return null
  if (m.type === 'host') return isKey(m.key) ? { type: 'host', key: m.key } : null
  if (m.type === 'join') return typeof m.name === 'string' && isJoinKey(m.key) ? { type: 'join', name: cleanName(m.name), key: m.key } : null
  if (m.type === 'rejoin') return isId(m.id) && isKey(m.key) ? { type: 'rejoin', id: m.id, key: m.key } : null
  if (m.type === 'close') return { type: 'close' }
  const e = m.type === 'event' ? m.event : null
  if (!isObject(e) || !Object.hasOwn(EVENTS, e.type)) return null
  const fields = EVENTS[e.type](e)
  return fields && { type: 'event', event: { type: e.type, ...fields } }
}

const PLAYER = ['answer', 'leave']
const HOST = ['start', 'clue', 'reveal', 'next', 'adjust', 'leave', 'end']

/** May this role send this event? A host names whom to remove; a player only leaves. */
export function allowed(role, event) {
  if (role === 'player') return PLAYER.includes(event?.type) && (event.type !== 'leave' || event.id === undefined)
  if (role === 'host') return HOST.includes(event?.type) && (event.type !== 'leave' || event.id !== undefined)
  return false
}
