# Tasks

[Index](../README.md). Tab "Úlohy". Code: `src/tools/tasks.js`, everything else in `src/quiz/`.

## What the user can do

- Play a ready set, or an own one, alone or in teams on one screen; change a copy of a ready set.
- Build a set: "Najdi na glóbu", "Najdi souřadnice", "Vyber z možností", "Vyber všechny správné", "Tipni číslo", "Seřaď", "Hádej podle nápověd"; reorder, try one question, delete with undo.
- Fill a question from a place of the app, a record list, the distance or the time difference of two places.
- Share a set as a link, and save a set that came by a link.
- "Sestavit sadu": a whole set from a theme, region, level and count, shown with its answers before it is saved.
- "Přidat do úlohy": add the found place to an own set from its card ([find place](find-place.md)).

## Data

```
Set      = { v: 1, title, questions: Question[] }        // 1 to 40
Question = { id, type, text, map, names, explain, seconds, view?, show?, borders?, line?, ...by type }
  globe:  target: { name?, kind?, lat, lon }, full, zero   // km
  choice: options: [{ text, lat?, lon? }] (2 to 6), correct: index
  several: options as in choice (3 to 6), correct: sorted indices, at least 1 and not all
  number: value, unit, full, zero                          // in the unit
  order:  items: [{ text, note?, lat?, lon? }] (3 to 6), correct: indices first to last, from, to
  clues:  clues: string[] (2 to 5, hardest first), by: 'globe' | 'choice', then the fields of that type
Answer   = { lat, lon } | { option: index in the stored order } | { chosen: option indices } | { value } | { order: item indices }
Result   = { score: 0..1, correct, km?, dLat?, dLon?, diff?, inside?, right? }
```

| Field | Meaning |
|---|---|
| `map` | id from `src/maps.js`, or `null` to keep the shown map |
| `names` | names stay on the globe; off by default, they give answers away |
| `full`, `zero` | up to `full` off gives all points, from `zero` none, between them linear |
| `target.name` with `kind` | a place of the app: measured to its area or river where it has one |
| `seconds` | `null` or 10 to 300 |
| `view` | `{ lat, lon, altitude }`: where the globe starts; altitude clamped to 0.01 to 1.2 (1 is the whole Earth). Without it the set's common view, else the whole Earth |
| `show` | `{ river }`: a river highlighted while the question is open; only names of `src/quiz/river-names.js`, an unknown one is dropped |
| `borders` | `true`: state borders drawn over a map that has none |
| `line` | `'equator'` or `'prime'` (the prime meridian with the 180th): drawn with the answer only |
| `note` of an item | its value, shown only after the answer |

`answerType` in `src/quiz/model.js` says how a question is answered: its type, or `by` for clues.

## Choose all that are right

- Type `several`. Score is (right chosen minus wrong chosen) divided by the number of right ones, never below 0, so ticking everything does not pay; `correct` only when exactly right.
- Before the answer nothing tells how many are right: the options are mixed by the seed, and the screens and the builder's default say `SEVERAL_HINT` ("Vyber všechny správné. Může jich být víc.").
- A pupil toggles the tiles and presses "Potvrdit"; an empty choice cannot be sent. After the answer each tile says in words and signs whether it was right and chosen, right and missed, or wrong and chosen.
- On the globe an option named like a state is coloured as its area: right ones one colour, wrongly chosen ones another. With `line`, the dividing line is drawn strong.
- The builder has the form of "Vyber z možností" with ticks; it has no control for `line` and cannot fill the question from a record list. `src/quiz/options.js` keeps the ticks on their options when they are mixed or one is removed.

## View, river and borders

- All three may be on any type and are absent in most sets; they go through links, drafts and the live server by the same `validateSet`. The builder has no controls for them and keeps them when a set is copied or edited.
- While the question is open, the river is drawn without the stretch before its mouth (`withoutMouth` in `play-logic.js`: the lowest end of its lines, 15% of the length, 40 to 500 km), and the names on the map are off. After the answer the whole river is drawn.
- Without `view` and a common view, the globe turns to the highlighted river.
- `src/quiz/river-names.js` repeats the keys of `public/data/river-paths.json`, as the server has no map data; `test/quiz-model.test.js` keeps them the same.

## The common view of a set

A question opens on, in this order: its own `view`; the region the whole set lies in; the whole Earth.

- `commonView(questions)` (`model.js`) picks from a fixed list, smallest first: Czechia, Europe, Africa, Asia, North America, South America, Australia and Oceania. The region must hold every place of every question (target, places of options and items). Never work a centre out of the places: it would point at the answers.
- Null with fewer than two questions that have a place, or with places in several regions. Questions without a place do not count. The boxes overlap, so a place on a border (Ural, Istanbul, Sinai) belongs to both.
- Nothing is stored in a set, so old sets and links get it. The game keeps it in its state; "Zkusit znovu jen chyby" uses the view of the whole set.
- Each region lists its outermost real points (`fit` in `REGIONS`, `model.js`); `fitView` centres them and zooms so that none is off the map or, on a narrow one, under the compass, buttons, legend or scale (`covers`), and the globe does not move when it already shows about the same (`aboutSame` in `play-logic.js`). A smaller Europe comes before the whole one, for sets that reach neither Iceland nor the Urals.

## Points

- A question is worth 0 to 100 (`MAX_POINTS`), whole. Speed points and clues take off up to half each.
- The end shows `Průměr N %` beside the points: for one player, each team, and each child of a live game. It is the points of all revealed questions against 100 each, an unanswered one as 0, without the host's corrections, 0 to 100.
- In teams the host may correct by −10 or +10.
- A saved run and a stored live game carry `STATE_VERSION` (`session.js`); one of another version is not continued, as its points are on another scale.

## Ordering and clues

- Ordering scores the better of two counts, each less chance: item pairs in the right mutual order and items in their own place, `max(0, 2 * share - 1, (right - 1) / (n - 1))`.
- Clues are uncovered one at a time for everybody (`clue` event, `state.clues`). Points fall from full with one clue to half with all, by the count at the moment of the answer.
- The builder shows items first to last; they are stored mixed and `correct` holds the order, so moving an item swaps `correct` only.
- "Navrhnout nápovědy" fills a draft from app data (`cluesFor`, given the area shapes and river lines, loaded on the press) or says it knows too little or could not load them. A clue that says the name of the answer is warned about.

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
| `src/quiz/make.js` | question generators from record lists and places, ordering, clue drafts |
| `src/quiz/reach.js` | distance from a tap to an area's edge or a river's line |
| `src/quiz/samples.js` | ready sets |
| `src/quiz/hemispheres.js` | generated: the states on each side of the equator and the prime meridian |
| `src/quiz/options.js` | mixing and removing options, the right ones in words |
| `src/quiz/compose.js` | puts a set together: `available`, `composeSet`, `another` |
| `src/quiz/drafts.js` | own sets in the browser: `store`, `addQuestion`, `dropQuestion` |
| `src/quiz/add.js`, `src/quiz/add.css` | the "Přidat do úlohy" button and form on the card of a place |
| `src/quiz/play.js`, `src/quiz/play-logic.js`, `src/quiz/play.css` | the running game, its globe drawing and the unfinished run |
| `src/quiz/build.js`, `src/quiz/build.css` | the builder of one draft; it shows the area or river of a target, or a ring of `full` around a point |

`model`, `codec`, `session`, `channel`, `make`, `samples`, `compose`, `drafts`, `reach`, `options`, `hemispheres` and `play-logic` have no DOM.

## Modes

| Mode | Screen |
|---|---|
| `solo` | one player answers and sees the result at once |
| `teams` | one projector: the game asks for team names, teams answer in turn, the host reveals and may adjust points |
| `live` | a projector and the children's devices, with a server ([live game](live.md)) |

The game takes the whole panel: tabs, map menu and name switches are hidden until it ends, and the map and the names are then put back.

## Ready sets

- In "Česko" every question with places on the map starts from one view of Czechia with state borders, the same for all, so that it hints at nothing.
- Clues go from the hardest to the easiest, and the first allows only one answer.
- Places come from the app's lists through the helpers at the top of `src/quiz/samples.js`, not as typed coordinates, where the app has them.
- An option that names a place carries its point. Without it the reveal leaves the globe where it was.
- Questions about rivers use the terrain map: on the water map the currents cover them.
- An explanation must not give away a later answer of the same set.

## States and hemispheres

`src/quiz/hemispheres.js` says for each state of the quiz, by level, whether it lies whole north or south of the equator and east or west of the prime meridian, or on both sides. `scripts/build-hemispheres.mjs` writes it from `public/data/countries.json`; do not edit it by hand.

- A state is left out of an axis when its edge is within 1° of the line, when it reaches 180° (longitude), or by `LEFT_OUT` (far territories).
- "On both sides" is marked only for the states listed in `ACROSS`, where a pupil can know it.
- A made question has four options (easy) or five (hard), one to three right, and its explanation says where each wrong one lies.

## A set put together by the app

- "Vyber všechny správné" comes only as a hemisphere question (`fromHemisphere` in `make.js`), for the theme of states or the mix over the whole world, at most one in ten questions.
- The form offers 5, 10, 15 or 20 questions; `available` says how many a choice can give; a few choices at times come out one short.
- The names it may use are pools in `src/quiz/compose.js`, by level. A place added to the app is not used until it is in one.
- A place is the subject of one question of a set only, and no type fills more than half of it.
- A wrong option must be wrong beyond argument: seas carry every continent they touch, namesakes in the asked region are left out.
- Arguable cases are left out of single continents (border countries, Easter Island), and disputed or multiple capitals are neither asked nor told.
- Area shapes and river lines are fetched on "Sestavit". When that fails the set is made without them.
- Nothing is stored until "Uložit a upravit". "Hrát" plays the unsaved set.

## Drafts

- Own sets are kept in `localStorage` under `globus-sets` as `[{ id, set, updated }]`, saved after every change. A draft with errors is kept; it cannot be played or shared.
- `openDraft(id)` in `src/tools/tasks.js` opens the tab with that set in the builder.
- `dropQuestion` also removes a set that `addQuestion` made (`added: true`) once it is empty.
- An unreadable store is copied to `globus-sets-damaged` before anything is written.
- With storage blocked the drafts live until the page is closed, and the tab says so.
- A draft question may carry builder-only fields (`ui`, `auto`, `base`, `rec`, `fresh`, `unmixed`, `answer`, `autoExplain`, `autoMap`). `validateSet` drops them.
- A field complains only after it was used, or after an attempt to play, share or leave.
- Options are stored mixed: a player's screen gets the stored index. The builder mixes what was written by hand when the question is left.

## Links

- The whole set is after `#`, which is never sent to a server. A changed set needs a new link.
- A link can be read by a skilled pupil, answers included. The share screen says so.
- The text of a link is untrusted: only `decode` output is used, shown with `textContent`.
- The link is made before the copy button is pressed, because Safari copies only straight from a tap.

## Live game

The same sets and rules with children on their own devices: [live game](live.md).

## Tests

`test/quiz-model.test.js`, `test/quiz-codec.test.js`, `test/quiz-session.test.js`, `test/quiz-make.test.js`, `test/quiz-samples.test.js`, `test/quiz-play.test.js`, `test/quiz-reach.test.js`, `test/quiz-compose.test.js`, `test/quiz-drafts.test.js`, `test/quiz-options.test.js`, `test/quiz-hemispheres.test.js`. The builder and the screens have none: check them in a browser.

## Extending

[Add a question type](../howto/add-a-question-type.md).
