# Architecture

[Index](README.md)

A static page. All data is files under `public/`, fetched by the browser. Only the [live game](features/live.md) has a backend, in `server/`, and the published page has it only when `LIVE_URL` is set.

## Module map

| File | Role |
|---|---|
| `index.html` | static skeleton: stage, side panel, legend |
| `src/main.js` | start-up, map switching, tabs, grid, axis, pole labels, view buttons, scale bar, cursor readout |
| `src/globe.js` | `Globe`: scene, camera, controls, overlays; drawing helpers `line`, `parallel`, `meridian`, `dot`, `arrowHead`, `axis`, `areaFill` |
| `src/areas.js` | shapes of named areas and their geometry ([areas](features/areas.md)). No DOM |
| `src/detail.js` | `Detail`: sharp patch over the visible part ([globe and zoom](features/globe-and-zoom.md)) |
| `src/device.js` | `compact` (phone or tablet), which sizes the whole-Earth canvas and the grid cache. Node tests import it |
| `src/labels.js` | `Labels`: HTML names over the canvas ([labels](features/labels.md)) |
| `src/dom.js` | `h`, the element builder that never makes markup from strings |
| `src/quiz/` | question sets: model, link codec, game state, builder and game screens ([tasks](features/tasks.md)) |
| `src/space/` | the "Vesmír" tab: its scenes, the stage they are drawn on, the shared clock and the astronomy ([space](features/space.md)) |
| `src/live/` | the browser's side of a live game ([live game](features/live.md)) |
| `server/` | the live game's server, with its own `package.json` |
| `src/about.js` | "O aplikaci" dialog ([about](features/about.md)) |
| `src/maps.js` | list of maps and `groups`, the themes of the map menu |
| `src/menu.js` | `mountMenu`: the map button and its popover ([layout](features/layout.md)) |
| `src/icons.js` | icon and short label of each tab, by tool id |
| `src/paint.js` | shared canvas drawing: `pathOf`, `water`, `borders`, `colorRow`; place lists `kinds`, `named`, `town` |
| `src/layers/water.js`, `src/layers/plates.js`, `src/layers/quakes.js`, `src/layers/biomes.js`, `src/layers/grids.js` | maps with their own module; `grids.js` holds temperature, rain and population |
| `src/layers/quakes-data.js` | earthquakes named on the map |
| `src/data.js` | loading and queries: `loadData`, `makeData`, time zone helpers |
| `src/geo.js` | pure geography: conversions, formatting, coordinate parsing, point in polygon. No DOM |
| `src/places.js` | named places; merges in `src/places/` |
| `src/places/` | the bulk of the names: settlements, land, water |
| `src/filter.js` | name categories, detail steps, zoom limits ([labels](features/labels.md)). No DOM |
| `src/names.js`, `src/popover.js` | the panel of name switches; popover placement shared with the map menu |
| `src/tools/place.js`, `src/tools/lines.js`, `src/tools/time.js`, `src/tools/records.js`, `src/tools/tasks.js` | five of the six tabs; the sixth is `src/space/index.js` |
| `src/rose.js` | compass rose on the stage and its checkbox ([layout](features/layout.md)) |
| `src/combo.js` | search by name and the suggestion list, shared by tabs |
| `src/timediff.js` | time difference calculation, no DOM |
| `src/records/index.js` | record lists and the query matcher |
| `src/records/view.js` | button texts of a list, and the political map borrowed for lists of states |

`src/geo.js`, `src/data.js`, `src/timediff.js`, `src/places.js`, `src/filter.js`, `src/records/index.js`, `src/layers/currents.js`, `src/layers/plates-data.js`, `src/layers/quakes-data.js` and `src/layers/biomes.js` are imported by Node tests, as is `src/areas.js` (`src/places.js` also by `scripts/build-atlas.py`). Keep DOM and CSS imports out of them; `src/space/astro.js`, `src/space/bodies.js`, `src/space/clock.js` and `src/space/system-logic.js` are imported by tests too.

## Start-up (`start` in `src/main.js`)

1. Create `Globe` and `Labels`, then `await loadData()`.
2. Build the `app` object, the map menu and the tabs. Every tool's `mount` runs once here.
3. Add the axis, pole labels and grid overlays. Wire globe events and controls.
4. `await showMap(maps[0])`, then open a tab if none is open yet: the first whose `wants()` says so (tasks, for a set or a live game in the address or a held place), otherwise meridians and parallels.
5. In dev mode only, set `window.app`.

An error at start lands in `fail`. A map that fails to load shows its own message and the menu goes back to the map still on the globe. Both use the status line.

## The app object

| Field | Meaning |
|---|---|
| `globe`, `labels`, `data` | the instances above |
| `place` | last chosen point `{lat, lon, name?, kind?}`, set by the place tab |
| `tool` | the open tool |
| `map` | the shown map |
| `setMap(id)` | shows another map as the menu would; an unknown id changes nothing |
| `redraw()` | paints the shown map again after its own control changed what `draw` paints: `load`, `globe.setMap`, fresh labels. The legend and `mount` stay |
| `reveal(el)` | scrolls the panel, not the page, to show `el`; focus stays ([layout](features/layout.md#showing-answers)) |
| `openTool(id)` | calls `exit` on the old tool, `enter` on the new one, updates tabs |

## Stored in the browser

| `localStorage` key | Content |
|---|---|
| `globus-text` | text size |
| `globus-turned` | the first-visit hint is done |
| `globus-names` | name switches ([labels](features/labels.md)) |
| `globus-sets`, `globus-sets-damaged` | own question sets ([tasks](features/tasks.md)) |
| `globus-play` | the unfinished game |

Outside a live game the page sends nothing anywhere. Every access is inside `try`. A live game keeps its sign-in and its place in `sessionStorage` ([live game](features/live.md#what-is-stored-and-for-how-long)).

## Coordinates

- Points in app code are `lat, lon` in degrees. North and east are positive.
- `toXYZ(lat, lon, r)`: the Earth has radius 1, `x = cos(lat) cos(lon)`, `y = sin(lat)`, `z = -cos(lat) sin(lon)`. `fromXYZ` is the inverse.
- Shapes in `public/data` and `raw/` are `[lon, lat]`.
- Base textures are equirectangular: north at the top, longitude -180 at the left.
- `data.elevation` reads a coarse grid. Summits read far below their real height.
- Polygons are cut at the 180th meridian. `contains` does no wrapping.

## Rendering on demand

`Globe.tick` runs every animation frame but renders only when `globe.dirty` is true or the controls moved. **Anything that changes what is on screen must set `globe.dirty = true`.** `setOverlay`, `lookAt`, `labels.setMap` and `labels.pin` already do.

A render does, in order: fit markers to the zoom, emit `move`, tell `Detail`, draw. Labels are laid out on `move`.

## Events

| `globe.on(...)` | Payload | Listeners |
|---|---|---|
| `move` | none, after camera or content changes | labels, scale bar, tools and maps that resize their drawings |
| `click` | `{lat, lon}`, a press released without dragging | `main.js` forwards it to `app.tool.click` |
| `hover` | `{lat, lon}` or `null` | cursor readout |

There is no `off`. A module that unsubscribes splices `globe.listeners.move`, as the water and plates maps do.

## Overlays and pinned labels

`globe.setOverlay(id, objects)` replaces the whole group with that id and disposes the old geometry. No objects removes it.

| Overlay id | Owner |
|---|---|
| `axis`, `grid` | `main.js` |
| `tool` | the open tool (shared by all tabs) |
| `currents` | water map |
| `plate-motion` | plates map |

Only currents and plate motion are map overlays. Other map content is painted by `draw`.

`labels.pin(id, list)` works the same way for labels that always show. Ids in use: `poles`, `tool`, `current`.

## Module contracts

**Tool** (listed in `tools` in `src/main.js`): `{id, name, mount(el, app), enter(), exit(), click(point)}`. `mount` builds the panel once. Each tool also has an entry `{short, icon}` in `src/icons.js`. `exit` must clear the `tool` overlay and pin. An optional `wants()` opens the tab at start. `click` receives every globe click while the tab is open.

**Map** (listed in `maps` in `src/maps.js`):

| Member | Required | Meaning |
|---|---|---|
| `id`, `name`, `swatch` | yes | radio value, Czech name, CSS background for the menu |
| `group` | yes | key of `groups`; a map with another value is missing from the menu |
| `text` | yes | explanation in the legend box (trusted HTML) |
| `legend()` | yes | HTML string, may be empty |
| `labels(data)` | yes | list of `{name, lat, lon, kind, rank, live?}`, every category included |
| `names` | yes | categories of names that are on by default ([labels](features/labels.md#categories)) |
| `image` | no | file name in `public/textures/`, drawn under `draw` |
| `draw(ctx, W, H, data)` | no | paints a world map W by H pixels |
| `load()` | no | fetches own data; called on every switch and redraw, so it must cache |
| `mount(app, legendEl)`, `unmount(app)` | no | add and remove overlays, controls, listeners, timers |
| `dark` | no | light label text |
| `coarse` | no | the `image` is coarser than the drawn maps, so the detail patch starts sooner |

**Record list**: see [records](features/records.md).

## Invariants

| Rule | If broken |
|---|---|
| Set `globe.dirty` after a visual change | nothing updates until the globe moves |
| `draw` paints in proportion to `W`, never calls `setTransform` or `resetTransform` | the detail patch is offset or wrongly scaled |
| `draw` reads shapes from its `data` argument | the patch loses the fine shapes and draws everything |
| A map's picture is opaque: `image` with tiles, or `draw` covering the whole canvas | the patch shows black areas |
| `unmount` removes everything `mount` added | leftovers stay on the next map |
| `exit` of a tool clears its overlay and pin | another tab draws over them |
| Strings from input or URLs never reach `innerHTML` | script injection through a shared set |
| Fetch with `import.meta.env.BASE_URL` | files are missing on GitHub Pages |

## Tests

`npm test` runs `test/*.test.js` in Node. They cover pure logic and data consistency (places, shapes, records, currents, plates, atlas maps, detail planning, tiles, question sets, docs links). Nothing tests the DOM or WebGL: check UI changes in a browser.
