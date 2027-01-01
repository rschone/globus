# Globe and zoom

[Index](../README.md)

## What the user can do

- Drag to turn. Click to choose a point (what happens depends on the open tab).
- Zoom with the wheel or trackpad pinch (the place under the pointer stays put), two-finger pinch, the plus and minus buttons, or the plus and minus keys. Arrow keys turn when the globe has focus.
- "Celá Země" returns to the whole globe.
- A scale bar appears when close enough. The pointer's coordinates show in the lower left.
- Zooming in gets sharper a moment after the camera stops.

## How it works (`src/globe.js`)

| Thing | Where | Note |
|---|---|---|
| zoom level | `altitude` getter | 1 is the whole globe, near 0 is the surface. `home` depends on the stage shape |
| height in Earth radii, km per pixel | `height`, `kmPerPixel` | `MIN` limits the closest approach |
| animated travel | `flyTo(lat, lon, altitude)` | jumps instantly with reduced motion; a drag cancels it |
| button and key zoom | `zoomBy` | |
| wheel and pinch zoom | `zoomAt`, `stepZoom` | keeps the anchored place under the pointer, gives up near the limb |
| drag speed | `tick` | slower near the ground so the surface follows the pointer |
| click or drag | `bindPointer` | a release within a few pixels of the press is a click |
| markers stay small | `fitOverlays` | caps the size of dots, arrow heads, the axis; stretches dashes |

`OrbitControls` does rotation only. Its zoom and pan are off.

The scale bar is in `src/main.js`: a round length in km for the middle of the view, hidden when far out.

## The detail patch (`src/detail.js`)

A second mesh over the visible part of the globe, with the current map drawn again at screen resolution.

1. `Detail.moved` runs after every render and waits until the camera is still.
2. `plan(visibleWindow(camera), ...)` picks the lon/lat window and canvas size. It returns nothing when the base texture (`globe.baseWidth`, see [maps](maps.md)) is sharp enough. A `coarse` map gets a patch sooner. With a base under 8192 px the patch starts only past about 1.7 times its resolution, so that the whole Earth needs none.
3. `covers` keeps the old patch if it still fits.
4. `draw` loads what it needs: tiles from `public/tiles/` for maps with `image` (`pickLevels`, `tilesIn`), and at higher resolution the finer shapes from `public/data/detail/`.
5. It calls `map.draw` on a virtual world-sized canvas shifted to the window, with data cut down by `cull`. `damped` makes lines and dashes grow slower than the map. `data.deeper` lets `water` in `src/paint.js` add smaller rivers.
6. `worlds` handles a window that crosses the 180th meridian.

## Constraints and edge cases

- Tool queries (`data.country`, elevation, the lists of countries on a line) always use the coarse data, never the fine shapes. A border near a click can differ slightly from the drawn one.
- The finest relief tile levels cover only Europe and Czechia (windows in `scripts/build-tiles.py`). Elsewhere the coarser level is stretched.
- Tiles are looked up by the image file name without its extension, as keys of `public/tiles/index.json`.
- The patch is drawn with no depth test and a negative render order, so overlays stay on top.
- A stale draw is discarded by a token. A failed fetch is logged and the base texture stays.
- Decoded tiles are cached in a small LRU.
- For debugging, `app.globe.detail.stats` holds the last draw's time, size and tile count.

## Tests

`test/detail.test.js`: window, planning, culling, tiles exist (`test/atlas.test.js` for the night tiles). `src/globe.js` has no tests.

## Extending

New tile levels or regions: edit the tables in `scripts/build-tiles.py` (night tiles: `scripts/build-atlas.py`) and [rebuild](../howto/rebuild-data.md). Deeper zoom needs a lower `MIN` and data sharp enough for it.
