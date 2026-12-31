# Maps

[Index](../README.md)

## What the user can do

Pick one map in the side panel. The legend box in the corner of the globe shows its name, a short explanation, a colour key and, on some maps, extra controls. The names on the globe change with the map. Names and grid have their own checkboxes and stay across maps.

## How switching works

`showMap` in `src/main.js`: show a status line, `map.load()`, `globe.setMap`, `unmount` the old map, set `app.map`, replace labels, set the dark class, fill the legend, `mount` the new map. It checks the checked radio after each await, so a fast second click wins. Contract: [architecture](../architecture.md#module-contracts).

`Globe.setMap` draws `image` and then `draw` into a canvas that becomes the sphere texture. It draws the [detail patch](globe-and-zoom.md) first, so both appear together.

## The maps

| Menu name | id | Defined in | Behaviour |
|---|---|---|---|
| Terénní | `terrain` | `src/maps.js` | prebuilt relief picture plus lakes and larger rivers. Cities, rivers and lakes are named only when zoomed in |
| Oceány a vodstvo | `water` | `src/layers/water.js` | see below |
| Státy | `political` | `src/maps.js` | one colour per country (colour index from the data), borders, lakes |
| Časová pásma | `time` | `src/maps.js` | zones by standard offset, striped when not a whole hour. City labels show the current local time |
| Podnebné pásy | `climate` | `src/maps.js` | bands bounded by tropics and polar circles, darker on land |
| Litosférické desky | `plates` | `src/layers/plates.js` | see below |
| Z vesmíru | `satellite` | `src/maps.js` | satellite picture only, dark label style |

### Water and ocean currents

- Land is flat, sea depth comes from the terrain picture, rivers and lakes are highlighted.
- Controls in the legend (`map.mount`): a checkbox for currents and a select that picks one. The picked current is drawn thicker, the others fade, the globe flies to it and its text appears.
- Warm currents are solid, cold ones dashed, so colour is not the only cue. The dashes flow, except with reduced motion or a hidden tab.
- Data: `src/layers/currents.js`. Each has a few control points `[lat, lon]`, smoothed in 3D by `smooth`.
- Arrows and dashes are resized on zoom. Dash materials are marked `userData.fitted` so `Globe.fitOverlays` leaves them alone.
- Whether currents are shown survives map switches. The picked current does not.

### Lithospheric plates

- `load` fetches `data/plates.json` once. `draw` colours plates and strokes boundaries by kind: apart, collide, slide. Subduction lines carry triangles on the plate that stays on top (`teeth`).
- Overlay `plate-motion` holds arrows computed by `motion` in `src/layers/plates-data.js`. Speed labels sit at the arrows.
- Checkboxes toggle arrows and volcanoes. Speed and volcano labels are hidden by CSS classes on the stage (`src/layers/plates.css`).
- Small plates are a paler shade of a main plate (`PARENT`).

### Time zones

- `makeData` gives each zone its standard (winter) offset with `standardOffset`, computed for the current year by the browser's `Intl`.
- Zone fill and offset numbers use standard time. City clocks use real time including summer time, refreshed by `labels.refreshClocks`.
- An extra catch-all polygon at the far west is added by `scripts/build-data.mjs`.

## Constraints

- The relief colour bands exist three times: the legend in `src/maps.js`, `scripts/build-terrain.py` and `scripts/build-tiles.py`. Change all three and rebuild.
- `ctx.damp` and `ctx.shrink` are set only while a detail patch is drawn. Use them for patterns and for sizes given in degrees.
- Controls that change what `draw` paints do not redraw the texture or patch by themselves. Today all map controls change only overlays and labels.

## Tests

`test/currents.test.js` (currents stay in the sea, curves are continuous), `test/plates.test.js` (plate coverage, labels on the right plate, teeth side, motion), `test/data.test.js` (zone offsets and coverage). Drawing itself is checked by eye.

## Extending

[Add a map](../howto/add-a-map.md).
