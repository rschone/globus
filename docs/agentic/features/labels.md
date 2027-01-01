# Labels

[Index](../README.md). Code: `src/labels.js` (layout), `src/filter.js` (categories, detail, limits; no DOM), `src/names.js` (the panel), `src/popover.js`, `src/places.js`.

## What the user can do

- Read names on the globe. More appear when zooming in.
- The "Názvy" checkbox hides map names; pinned ones (poles, the open tool's marks) stay.
- The button next to it opens a panel: which categories show, "Kolik názvů" (Málo, Středně, Hodně; default Středně) and "Výchozí nastavení".
- Capitals have a square before the name, other cities a dot.

## Categories

`CATEGORIES` in `src/filter.js` maps kinds to Státy, Města, Hory a nížiny, Ostrovy a poloostrovy, Řeky a jezera, Moře a oceány. A kind in none of them (continents, time zones, plates, quakes, volcanoes, currents, belts, pins) is a map's own content, which no switch hides.

- A map's `labels(data)` returns every place it can show, usually through `named(ranks)` of `src/paint.js`. `names` of the map lists the categories that are on by default.
- The panel offers the categories the map has labels for; only the map of states has states.
- A switch set by hand holds on every map. It and the detail step are stored as `globus-names` in `localStorage`. "Výchozí nastavení" forgets both.
- Maps with values per city (temperature, rain) leave out cities without a value.

## Which names show

- `rank` sets the zoom where a label appears (`LIMIT`): 1 always, higher numbers only closer.
- The detail step (`DETAIL`) stretches `LIMIT` (half, 1.25 times, 2.2 times), sets the free room around a name and the `budget`: how many categorised names of rank 2 and higher fit the stage, with a lower figure (`far`) while the whole globe is in view. Larger text lowers the budget.
- Order of taking room: `priority` (higher first), rank, then the name already shown, then the list order. A shown name also needs only half the room of a new one, so names do not blink while the globe turns.
- Among one rank the capital, then the bigger city, comes first. A city whose place is taken tries right, left (dot behind the name), below and above its point. A state steps a line down or up.
- One name of one kind is not written twice closer than half the shorter side of the stage.
- `town` in `src/paint.js` and the rank functions in `src/maps.js` delay cities on maps that are not about them.

## How it works

- Labels are HTML spans over the canvas, placed by `Labels.layout` on every `move`.
- A map name has an element only while it shows (and for `IDLE` layouts after losing a collision). Category, rank and horizon are tested before projecting; sizes of new names are read in one batch and cached; taken boxes are sorted into a grid.
- Pinned labels come from `pin(id, list)`. They always have an element, are placed first, ignore rank, categories and the checkbox, and show even when no free position exists, except `quiet` ones (reference names such as "rovník"), which are then left out.
- `avoid(elements)` marks the legend, view buttons, rose, scale bar, month bar and first-visit hint as taken space. It re-measures through a `ResizeObserver` on them and the stage.
- Labels behind the globe are hidden. Overlapping map labels are dropped.

| Field | Effect |
|---|---|
| `kind` | CSS class `k-<kind>` (`quake` is styled in `src/layers/plates.css`); decides the category; `rank` markers are pushed apart and keep a leader line |
| `capital` | CSS class `capital` |
| `priority` | placed before lower ones (plate names) |
| `spots` | further `[lat, lon]` places; the last used, else the first free one |
| `slide` | pins only: points of a line; the label takes the one that covers the least important names, edges first, and keeps it until it leaves the view, or hides an important name while the globe rests; at most one hop per half second (`moves`) |
| `above` | drawn above its point, below when taken (current names) |
| `anchor: 'side'` | placed beside its point, avoiding numbered markers and the left and right edge of the stage |
| `live` | function giving the current text, refreshed periodically |
| `color`, `on`, `onClick` | colour variable, highlighted state, click handler |
| `r` | distance from the centre, used by the pole labels above the surface |

## Constraints and edge cases

- Text is set with `textContent`.
- Width is measured once and cached. Call `remeasure` after anything that changes label size.
- The layer is `aria-hidden` and ignores pointer events, except rank markers.

## Tests

`test/names.test.js` (merging, categories, defaults, zoom limits per step, budget). `test/data.test.js` checks that named places of `src/places.js` sit on what they name. Layout itself is checked in a browser.

## Extending

A new kind needs a name in `KIND`, a category in `CATEGORIES` and a `.label.k-<kind>` style in `src/style.css` or the layer's CSS, including the `.dark` variant.
