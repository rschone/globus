// The one part a live game replaces: the same three calls, with the reducer running on a server.
import { reduce } from './session.js'

export function localChannel(state0, { inside, distance, now = Date.now } = {}) {
  let state = state0
  let busy = false
  const listeners = new Set()
  const queue = []
  return {
    send(event) {
      queue.push(event)
      // A listener that sends must not overtake the listeners still waiting for this state.
      if (busy) return
      busy = true
      try {
        while (queue.length) {
          const next = reduce(state, queue.shift(), { inside, distance, now: now() })
          if (next === state) continue
          state = next
          for (const fn of listeners) fn(state)
        }
      } finally {
        busy = false
      }
    },
    subscribe(fn) {
      listeners.add(fn)
      fn(state)
      return () => listeners.delete(fn)
    },
    close() {
      listeners.clear()
      queue.length = 0
    },
  }
}
