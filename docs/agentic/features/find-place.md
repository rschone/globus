# Find a place

[Index](../README.md). Tab "Najdi místo". Code: `src/tools/place.js`, search and suggestions in `src/combo.js` (shared with [time difference](time-difference.md)), parsing in `src/geo.js`.

## What the user can do

- Type a name, with or without diacritics, and pick from suggestions.
- Type coordinates.
- Type a record question ("5 nejdelších řek") and jump to the [records](records.md) tab.
- Click the globe to learn what is there.
- From the card, unfold where the cardinal directions lead, or fly to the antipode.

## Search

- `placeIndex` indexes places (without `dup` entries) and countries.
- `searchPlaces` ranks: exact, prefix, word prefix, substring. Ties sort by Czech collation.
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

`select(point, altitude, view)` draws the point's parallel and meridian, the arcs from the equator and prime meridian, a dot and pinned labels. With an altitude it flies there. A globe click passes none, so the view stays.

`describe` fills the card: name and kind, latitude and longitude with distances, country, height or sea depth, local time, climate belt, hemisphere, what is on the opposite side. Rows depend on `kind`; large areas, countries, continents and oceans skip rows that make no sense for them. At a pole there is no longitude or local time.

`ways` adds the folded part: distances to the poles, around the parallel, and where the noon Sun stands. It stays open from place to place once unfolded.

## Wikipedia links

- `src/wiki.json` maps `kind:name` to a Czech Wikipedia article title. The card shows a short "wiki" link right of the name, only when the key exists; its `aria-label` has the full title.
- Clicked points and typed coordinates have no name, so no link.
- The file is generated: [add places](../howto/add-places.md).

## Constraints

- The card uses `innerHTML` with app data only. Never add the typed text to it.
- Heights without a listed value come from the coarse elevation grid, hence "asi".

## Tests

`test/geo.test.js` (parsing, formatting), `test/records.test.js` (list matching), `test/wiki.test.js` (ambiguous names). No UI tests.

## Extending

New card rows go into `describe`. New notations go into `parseCoords` with a test case. New kinds need `KIND` in `src/places.js`, `ALTITUDE` in the tool and `HINT` and `KM` in `scripts/build-wiki.mjs`.
