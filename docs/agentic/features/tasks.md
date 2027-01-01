# Tasks

[Index](../README.md). Tab "Úlohy". Code: `src/tools/tasks.js`, everything else in `src/quiz/`.

## What the user can do

- Play a ready set, or an own one, alone or in teams on one screen; change a copy of a ready set.
- Build a set: "Najdi na glóbu", "Najdi souřadnice", "Vyber z možností", "Tipni číslo"; reorder, try one question, delete with undo.
- Fill a question from a place of the app, a record list, the distance or the time difference of two places.
- Share a set as a link, and save a set that came by a link.

## Data

```
Set      = { v: 1, title, questions: Question[] }        // 1 to 40
Question = { id, type, text, map, names, explain, seconds, ...by type }
  globe:  target: { name?, kind?, lat, lon }, full, zero   // km
  choice: options: [{ text, lat?, lon? }] (2 to 6), correct: index
  number: value, unit, full, zero                          // in the unit
Answer   = { lat, lon } | { option: index in the stored order } | { value }
Result   = { score: 0..1, correct, km?, dLat?, dLon?, diff?, inside? }
```

| Field | Meaning |
|---|---|
| `map` | id from `src/maps.js`, or `null` to keep the shown map |
| `names` | names stay on the globe; off by default, they give answers away |
| `full`, `zero` | up to `full` off gives all points, from `zero` none, between them linear |
| `target.name` with `kind` | a place of the app: measured to its area or river where it has one |
| `seconds` | `null` or 10 to 300 |

## Grading a globe answer

- `grade(question, answer, { distance, inside })`. `distance(target, lat, lon)` gives km to the area or river of a named target, 0 inside; `Result.km` is then that, and `full`, `zero` apply to it.
- It comes from `measurer` in `src/quiz/reach.js`: inside the area, else the nearest point of its edge (cuts along the 180th meridian left out) or of the river's line.
- Where it gives `null` (a town, a bare point, a place without a shape) or is not passed, `km` is to the point, and `inside` may still count a hit.
- `tolerance` in `src/quiz/make.js` is tight for places with a shape and wider for points; `hasShape` there says which is which, and `test/quiz-reach.test.js` checks it against the shapes. A set made before keeps its own limits.

Limits and checks are in `validateSet`. It rebuilds a set from known fields only and returns `set: null` on any error.

## Modules

| File | Role |
|---|---|
| `src/quiz/model.js` | types, limits, `validateSet`, `grade`, `points`, `publicQuestion`, seeded shuffle |
| `src/quiz/codec.js` | `encode`, `decode`, `linkOf`, `readHash`: a set as `#uloha=` (deflated JSON, size limited) |
| `src/quiz/session.js` | state machine of one game: `create`, `reduce`, `view`, `standings`, `summary` |
| `src/quiz/channel.js` | `localChannel`: holds the state, takes events, tells subscribers |
| `src/quiz/make.js` | question generators from record lists and places |
| `src/quiz/reach.js` | distance from a tap to an area's edge or a river's line |
| `src/quiz/samples.js` | ready sets |
| `src/quiz/play.js`, `src/quiz/play-logic.js`, `src/quiz/play.css` | the running game, its globe drawing and the unfinished run |
| `src/quiz/build.js`, `src/quiz/build.css` | the builder of one draft; it shows the area or river of a target, or a ring of `full` around a point |

`model`, `codec`, `session`, `channel`, `make`, `samples`, `reach` and `play-logic` have no DOM.

## Modes

| Mode | Screen |
|---|---|
| `solo` | one player answers and sees the result at once |
| `teams` | one projector: the game asks for team names, teams answer in turn, the host reveals and may adjust points |
| `live` | only in `src/quiz/session.js`; no screen exists |

The game takes the whole panel: tabs, map menu and name switches are hidden until it ends, and the map and the names are then put back.

## Drafts

- Own sets are kept in `localStorage` under `globus-sets` as `[{ id, set, updated }]`, saved after every change. A draft with errors is kept; it cannot be played or shared.
- An unreadable store is copied to `globus-sets-damaged` before anything is written.
- With storage blocked the drafts live until the page is closed, and the tab says so.
- A draft question may carry builder-only fields (`ui`, `auto`, `base`, `rec`, `fresh`, `unmixed`). `validateSet` drops them.
- A field complains only after it was used, or after an attempt to play, share or leave.
- Options are stored mixed: a player's screen gets the stored index. The builder mixes what was written by hand when the question is left.

## Links

- The whole set is after `#`, which is never sent to a server. A changed set needs a new link.
- A link can be read by a skilled pupil, answers included. The share screen says so.
- The text of a link is untrusted: only `decode` output is used, shown with `textContent`.
- The link is made before the copy button is pressed, because Safari copies only straight from a tap.

## Live game later

Only two things are new: a channel with the same `send`, `subscribe`, `close` that runs `reduce` on a server, and a join screen (code, nickname). `view(state, 'player', id)` already hides answers before the reveal. The share screen in `src/tools/tasks.js` is where it starts.

## Tests

`test/quiz-model.test.js`, `test/quiz-codec.test.js`, `test/quiz-session.test.js`, `test/quiz-make.test.js`, `test/quiz-samples.test.js`, `test/quiz-play.test.js`, `test/quiz-reach.test.js`. The builder and the screens have none: check them in a browser.

## Extending

[Add a question type](../howto/add-a-question-type.md).
