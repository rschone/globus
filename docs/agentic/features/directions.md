# Cardinal directions

[Index](../README.md). Tab "Světové strany", opened at start. Code: `src/tools/directions.js`.

## What the user can do

Click the globe or pick a preset spot. Arrows show north, south, east and west from it, optionally the four in-between ones. A card gives distances to the poles, around the parallel, and where the noon Sun stands.

## How it works

- `select(point, fly)` stores `app.place`, flies there if asked, then `draw` and `explain`.
- `draw` builds the `tool` overlay and pins: arrows along the meridian and parallel, minor directions along `destination` bearings.
- `wanted` ties arrow length to zoom. A `move` listener from `mount` redraws after a real zoom change.

## Constraints and edge cases

- At a pole there is only one direction. Four arrows point away and there is no east or west.
- Near a pole the north or south arrow continues over it.
- `app.place` is shared with [find a place](find-place.md). A preset needs a `kind` for its card there to have a Wikipedia link; the equator spot in Kenya has none, because it is not a named place.

## Tests

None for the tool. `destination` is tested in `test/geo.test.js`.

## Extending

Preset spots are `SPOTS`. Texts are in `mount` and `explain`.
