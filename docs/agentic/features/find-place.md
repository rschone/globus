# Find a place

[Index](../README.md). Tab "Najdi místo". Code: `src/tools/place.js`, search and suggestions in `src/combo.js` (shared with [time difference](time-difference.md)), parsing in `src/geo.js`.

## What the user can do

- Type a name, with or without diacritics, and pick from suggestions.
- Type coordinates.
- Type a record question ("5 nejdelších řek") and jump to the [records](records.md) tab.
- Click the globe to learn what is there.
- From the card, unfold where the cardinal directions lead, or fly to the antipode.
- "Přidat do úlohy" on the card (`mountAdd` in `src/quiz/add.js`): add the place as a question ("Najdi na glóbu", or "Hádej podle nápověd" where clues exist; a bare point as "Najdi souřadnice") to an own set or a new one, undo it, or open the set in the builder ([tasks](tasks.md#drafts)).

## Search

- `placeIndex` indexes places (without `dup` entries) and countries. Places sharing a name get their state in the suggestion.
- `searchPlaces` ranks: exact, prefix, word prefix, substring. Ties sort by rank, then Czech collation.
- `Combo` is the text input with the suggestion list and its keyboard control.
- `rankings` adds matching record lists through `matchLists`.
- `submit` order: empty input error; coordinates; else the highlighted suggestion, best place, best list.

## Coordinate parsing (`parseCoords`)

Returns a point, `{error}` with a Czech message, or `null` when the text is not coordinates (does not start with a digit or sign).

| Rule | Detail |
|---|---|
| two numbers | latitude first unless letters say otherwise |
| decimals | point or comma; `50,14` is two integers |
| units | degrees, minutes, seconds, the word "stupňů" |
| Czech letters | S north, J south, V east, Z west |
| English letters | N, S, E, W |
| the S clash | S means north (sever). It means south when the input also has E, W or N |
| sign | a leading minus means south or west |
| limits | latitude up to 90, longitude up to 180; one of each |

If parsing fails but the text matches a record list, the list wins.

## Marking and the card

`select(point, altitude, view)` draws the point's parallel and meridian, the arcs from the equator and prime meridian, a dot and pinned labels. With an altitude it flies there. A globe click passes none, so the view stays. Rivers and areas are marked differently, below.

`describe` fills the card: name and kind, latitude and longitude with distances, country, height or sea depth, local time, climate belt, hemisphere, what is on the opposite side. Rows depend on `kind`; large areas, countries, continents and oceans skip rows that make no sense for them. At a pole there is no longitude or local time.

`ways` adds the folded part: distances to the poles, around the parallel, and where the noon Sun stands. It stays open from place to place once unfolded.

A deliberate choice (Najít, suggestion, antipode button, globe click) also calls `app.reveal?.(card)`; entering the tab does not.

## Rivers

A place of kind `river` shows its whole course as a highlighted line in the `tool` overlay, on every map and zoom, instead of the parallel, meridian and arcs.

- Courses come from `public/data/river-paths.json` ([rebuild data](../howto/rebuild-data.md)), fetched on first use by `riverPaths` in `src/data.js`.
- The dot and name sit on the point of the line nearest the listed one; the card keeps the listed coordinates.
- `fitView` in `src/data.js` aims and zooms so that the whole line shows in the part of the stage that `frame` finds free of the legend and buttons.
- A river without a course (Řeka svatého Vavřince) is marked like any other place.
- Terrain and water maps always draw the rivers listed in `LABELLED` in `src/paint.js`: they are named there, but their Natural Earth rank would hide the line.

## Areas

Kinds `continent`, `ocean`, `sea`, `lake`, `range`, `plain`, `desert` `plateau`, `basin`, `island`, `peninsula`, `strait`, `trench`, `seafloor` and `country` are filled over their whole shape ([areas](areas.md)) when they have one, with the dot and name at the listed point and no parallel, meridian or arcs. A search flies so that the area fits; a very large one gets the whole globe.

- `areas.json` is fetched on first use; a country needs none. Without a shape, or when the download fails, the place is marked like a point.
- The card says that the coordinates belong to the dot, and that the fill is approximate when `area.approx` is set.
- A globe click keeps the point marking and the view, and also fills the country under it; at sea nothing is filled.
- `token` drops a river or area that finishes loading after a newer choice or after the tab was left.

## The card of a named place

- A capital says of which state it is the capital (`stateOf` in `src/places.js`, with a table for points that miss their state on the coarse shapes).
- Height, highest point, depth, height of a waterfall and population show when the place carries them.
- A note of a place shows as a paragraph, set with `textContent`. A few places of `src/places.js` show theirs in the title instead of the kind.

## Wikipedia links

- `src/wiki.json` maps `kind:name` to a Czech Wikipedia article title. The card shows a short "wiki" link right of the name, only when the key exists; its `aria-label` has the full title.
- Clicked points and typed coordinates have no name, so no link.
- The file is generated: [add places](../howto/add-places.md).

## Constraints

- The card uses `innerHTML` with app data only. Never add the typed text to it.
- Heights without a listed value come from the coarse elevation grid, hence "asi".

## Tests

`test/geo.test.js` (parsing, formatting), `test/records.test.js` (list matching), `test/rivers.test.js` (every river has a course near its point, courses fit the view), `test/wiki.test.js` (ambiguous names). No UI tests.

## Extending

New card rows go into `describe`. New notations go into `parseCoords` with a test case. New kinds need `KIND` in `src/places.js`, `ALTITUDE` and `WIDE` in the tool, a category in `src/filter.js` and `HINT` and `KM` in `scripts/build-wiki.mjs`.
