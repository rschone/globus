# Maps

[Index](../README.md)

## What the user can do

Pick one map from the menu that the map button in the side panel opens, sorted by theme. The legend box in the corner of the globe shows its name, a short explanation, a colour key and, on some maps, extra controls. The names on the globe change with the map, and each map has its own default categories of names ([labels](labels.md)). Names and grid have their own checkboxes and stay across maps.

## How switching works

`showMap` in `src/main.js`: show a status line, `map.load()`, `globe.setMap`, `unmount` the old map, set `app.map`, replace labels, set the dark class, fill the legend, `mount` the new map. It checks the checked radio after each await, so a fast second click wins.

A control that changes what `draw` paints calls `app.redraw()`. Contract: [architecture](../architecture.md#module-contracts).

`Globe.setMap` draws `image` and then `draw` into a canvas that becomes the sphere texture. The canvas is 8192 px wide, and 4096 on phones and tablets (`src/device.js`): older iOS draws nothing, with no error, on a canvas over 16 777 216 px, and every iPad browser is WebKit. The canvas is freed right after the upload, so when the WebGL context is lost and restored, `Globe.restore` draws the requested or shown map and its detail patch again; lines and overlays come back from their geometry. A `draw` must therefore work when called again later. It draws the [detail patch](globe-and-zoom.md) first, so both appear together.

## The maps

| Theme | Menu name | id | Defined in | Behaviour |
|---|---|---|---|---|
| Povrch a nitro Země | Terénní | `terrain` | `src/maps.js` | prebuilt relief picture plus lakes and larger rivers. Cities, rivers and lakes are named only when zoomed in |
| | Litosférické desky | `plates` | `src/layers/plates.js` | see below |
| | Zemětřesení a sopky | `quakes` | `src/layers/quakes.js` | see below |
| Podnebí | Podnebné pásy | `climate` | `src/maps.js` | bands bounded by tropics and polar circles, darker on land |
| | Teplota | `temperature` | `src/layers/grids.js` | mean of January or July, switched in a bar on the globe. City labels carry the value |
| | Srážky | `rain` | `src/layers/grids.js` | yearly total. City labels carry the value |
| Voda | Oceány a vodstvo | `water` | `src/layers/water.js` | see below |
| Živá příroda | Přírodní krajiny | `biomes` | `src/layers/biomes.js` | natural vegetation in grouped biomes |
| Lidé a státy | Státy | `political` | `src/maps.js` | one colour per country (colour index from the data), borders, lakes. Crimea is part of Ukraine, as Czechia and the UN regard it; every other border follows Natural Earth's de facto view |
| | Časová pásma | `time` | `src/maps.js` | zones by standard offset, striped when not a whole hour. City labels show the current local time |
| | Hustota zalidnění | `people` | `src/layers/grids.js` | people per square kilometre |
| Celá Země | Z vesmíru | `satellite` | `src/maps.js` | satellite picture only, dark label style |
| | Noční světla | `night` | `src/maps.js` | night lights picture only, dark label style |

### Water and ocean currents

- Land is flat, sea depth comes from the terrain picture, rivers and lakes are highlighted. Here and on the terrain map, the rivers in `LABELLED` (`src/paint.js`) are drawn whatever their rank, so that no name stands without a line.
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

### Temperature, rain and population

- `data/atlas/*.png` hold one class number per cell. `picture` recolours them in the browser and keeps only the last few, because each takes much memory.
- `paint` clips the picture to the countries. Cells without data stay grey ("bez údajů").
- City values come from `data/atlas/cities.json`: the mean of the surrounding grid cell. A city whose neighbouring cells differ too much (mountains) has `null` and shows no number; the limits are in `climate()` of `scripts/build-atlas.py`.
- The month bar is `#mapbar` on the stage, not in the legend, which starts folded on small screens. `mount` fills it, `unmount` empties and hides it.
- The chosen month survives map switches. It is drawn only once its picture is loaded; after a failed load the switch goes back.
- The class bounds are in `scripts/build-atlas.py`, their colours and texts in `src/layers/grids.js`, in the same order. Change both and [rebuild](../howto/rebuild-data.md).

### Natural landscapes

- `data/atlas/biomes.json` holds areas by group id. Islands too small for it stay in the neutral colour. Names and colours are `BIOMES` in `src/layers/biomes.js`; the grouping of the source biomes is `BIOMES` in `scripts/build-atlas.py`.
- Each area is stroked before filling, to close slivers between its coast and the country shapes.

### Earthquakes and volcanoes

- `draw` paints everything, including plate boundaries (`loadPlates` from `src/layers/plates.js`). Circle size grows with magnitude, colour shows depth.
- Named earthquakes are `GREAT` in `src/layers/quakes-data.js`; each must exist in `data/atlas/quakes.json`. Volcano names come from `VOLCANOES` in `src/layers/plates-data.js`, without those that have no triangle here.
- Two checkboxes hide earthquakes and volcanoes, with their labels, and redraw. They survive map switches.
- Its label and legend styles are in `src/layers/plates.css`.

## Constraints

- The relief colour bands exist three times: the legend in `src/maps.js`, `scripts/build-terrain.py` and `scripts/build-tiles.py`. Change all three and rebuild.
- `ctx.damp` and `ctx.shrink` are set only while a detail patch is drawn. Use them for patterns and for sizes given in degrees.
- A control that changes only overlays or labels needs no `app.redraw()`.

## Tests

`test/currents.test.js` (currents stay in the sea, curves are continuous), `test/plates.test.js` (plate coverage, labels on the right plate, teeth side, motion), `test/data.test.js` (zone offsets and coverage), `test/atlas.test.js` (biomes of known places, city climate, named earthquakes, night tiles). Drawing itself is checked by eye.

## Extending

[Add a map](../howto/add-a-map.md).
