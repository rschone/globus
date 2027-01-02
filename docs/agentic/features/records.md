# Records and quiz

[Index](../README.md). Tab "Rekordy". Code: `src/tools/records.js`, lists and matcher in `src/records/index.js`, button texts and the borrowed map in `src/records/view.js`.

## What the user can do

- Browse rankings by group or search them in plain Czech.
- See the places as numbered markers, choose how many, fly to one from the list or the marker.
- A list of states shows on the political map; leaving the list gives the pupil's map back.
- Turn on "Zkoušení" (quiz): names and values are hidden until revealed.
- See the source link of each list.

## How it works

- `showResults` shows all lists by group, or matches for the typed text.
- `open(id, count)` shows one list. The place tab calls it before `app.openTool('records')`.
- Opening a list scrolls it into view with `app.reveal`.
- `render` rebuilds the detail with the builder `h` from `src/dom.js`, which only creates text nodes, and restores focus by `data-key`.
- `draw` puts dots and `rank` labels on the globe. `fit` and `overview` choose a view that holds all shown items.
- A globe click selects the nearest item within a zoom-dependent distance.

## The map of a list of states

`borrowedMap` switches to `political` when a list with `states` is open in the tab, and back when the list or the tab is left. A map the pupil picks from the menu meanwhile stays, also after coming back, until another list is opened.

## Quiz mode

`syncNames` unchecks the "Názvy" box while quizzing and restores the pupil's choice on leaving the tab or the list. Marker numbers stay, the selected item's name label is withheld until revealed.

## The query matcher (`matchLists`)

- Folds diacritics, drops stop words and number words, stems Czech endings (`stem`, `SAME`).
- A list must share a noun, and a superlative ("nej...") if the query has one.
- Returns lists best first and `count`: the asked number, 1 for a singular question, `null` for plural (default five).

## Record list contract

```
{ id, group, title, unit, keywords, note, why?, source, ranked?, states?, complete?, items: [
  { name, lat, lon, value, where, note, approx?, continent? } ] }
```

| Field | Rule |
|---|---|
| `keywords` | lowercase, no diacritics |
| `source` | absolute https URL |
| `value` | number, or `null` with an explaining `note` and empty `unit` |
| `approx` | prints "asi" |
| `ranked: false` | all items shown, lettered, no count chips |
| `note` | required where sources disagree; hidden during "Zkoušení" |
| `why` | shown under the title, also during "Zkoušení": why a list is short (peninsulas). It names no item |
| `states: true` | the items are states: the list is shown on the political map |
| `complete: true` | the items are all that exist (continents, oceans). Only then a button says "Všechny" or "Všech"; else "První" or "Prvních" |

A ranked list's items are already in order, rank 1 first. The tool does not sort.

## Constraints

- Several items may be inside one area or close together. Markers are pushed apart by the labels.
- List text never contains an em dash.

## Tests

`test/records.test.js` (matcher, every list found by its title and keywords), `test/records-view.test.js` (button texts, borrowed map, which lists have `states` and `complete`), `test/records-land.test.js`, `test/records-water.test.js`, `test/records-people.test.js` (shape, order, points on land, water or the right country).

## Extending

[Add a record list](../howto/add-a-record-list.md).
